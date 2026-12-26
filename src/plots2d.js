// High-DPI synced 2D Canvas instrument plots & equal-aspect cross-sections (sx === sy).
import {
  normalizeAngleRad,
  computeStraightWireB,
  computeSolenoidB,
  computeWireForce,
  computeParallelWires,
  computeChargeForce,
  computeMotorState,
  sampleMotorTorqueCurve,
  computeGeneratorState,
  sampleGeneratorWaveforms,
  computeEddyComparison,
  computeTransformer,
  computeGridTransmission,
  computeCatapultNull,
  computeCatapultField,
  formatSigFigs,
  formatAutoPrefix,
} from './emPhysics.js';

const C = {
  bg: '#0c1220',
  grid: '#1d293d',
  axis: '#475569',
  text: '#cbd5e1',
  muted: '#94a3b8',
  gold: '#f59e0b',
  cyan: '#22d3ee',
  violet: '#a855f7',
  green: '#10b981',
  red: '#ef4444',
  blue: '#3b82f6',
};

const _canvasSizeCache = new WeakMap();
const _canvasRenderKey = new WeakMap();

export function syncCanvas2DSize(canvas, width, height) {
  if (!canvas) return;
  const w = Math.max(120, Math.floor(width || canvas.clientWidth || 0));
  const h = Math.max(90, Math.floor(height || canvas.clientHeight || 0));
  _canvasSizeCache.set(canvas, { w, h });
  _canvasRenderKey.delete(canvas);
}

function getPlotStateKey(state, w, h, kind) {
  const s = state.sci;
  const p = state.pres || {};
  const mask = p.quizHideMask ? `${maskKey(p.quizHideMask)}` : '';
  const animFlow = p.animateCurrent !== false && (state.station === 5 || !p.paused);
  const flowBucket = animFlow ? Math.round((p._flowPhase || 0) * 60) : 0;
  return `${kind}|${w}x${h}|${state.prefs.lang}|${state.station}|${s.s1Mode}|${s.s1Current}|${s.s1Radius}|${s.s1Turns}|${s.s1SoftIron}|${s.s1SolLength}|${s.s2Mode}|${s.s2Current}|${s.s2Current2}|${s.s2Sep}|${s.s2SameDir}|${s.s2AngleDeg}|${s.s2ShowCatapult}|${s.s2FieldB}|${s.s2ParallelView}|${s.s2ParallelStep}|${s.s2ParallelTarget}|${s.fieldB}|${s.thetaRad.toFixed(3)}|${s.machineBuild}|${s.softIronCore}|${s.polesSwapped}|${s.motorCurrent}|${s.simpleTurns}|${s.motorRingType}|${s.batteryReversed}|${s.magnetEnabled}|${s.circuitClosed}|${s.backEmfEnabled}|${s.genRingType}|${s.genOmega}|${s.genLoadConnected}|${s.s5Laminated}|${s.txVp}|${s.txNp}|${s.txNs}|${s.s5VoltageKv}|${s.txSourceType}|${s.txLoadConnected}|${s.txCopperThick}|${s.txFluxClosed}|${s.txSoftIron}|${(s.txDcTransient || 0).toFixed(2)}|${p.s5PlotTab}|${p.viewingBack}|${p.paused}|${flowBucket}|${mask}`;
}

function maskKey(m) {
  return `${m.B ? 'B' : ''}${m.I ? 'I' : ''}${m.F ? 'F' : ''}${m.hand ? 'H' : ''}`;
}

function prepCanvas(canvas) {
  let cached = _canvasSizeCache.get(canvas);
  if (!cached) {
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    if (cw > 0 && ch > 0) {
      cached = { w: Math.max(120, Math.floor(cw)), h: Math.max(90, Math.floor(ch)) };
    } else {
      const rect = canvas.getBoundingClientRect();
      cached = { w: Math.max(120, Math.floor(rect.width)), h: Math.max(90, Math.floor(rect.height)) };
    }
    _canvasSizeCache.set(canvas, cached);
  }
  const { w, h } = cached;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, w, h);
  return { ctx, w, h };
}

/**
 * Current badge accepting 3-state sign: +1 (odot), -1 (otimes), 0 (empty dashed = zero current).
 */
function drawBadge(ctx, x, y, r, sign, color = C.gold) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  if (sign === 0) {
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = C.muted;
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.stroke();
  if (sign > 0) {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  } else {
    const d = r * 0.5;
    ctx.beginPath();
    ctx.moveTo(x - d, y - d);
    ctx.lineTo(x + d, y + d);
    ctx.moveTo(x + d, y - d);
    ctx.lineTo(x - d, y + d);
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

function drawArrow2D(ctx, x1, y1, x2, y2, color, lw = 2.4) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(8, len * 0.38);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - ux * head * 0.6, y2 - uy * head * 0.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ux * head - uy * head * 0.55, y2 - uy * head + ux * head * 0.55);
  ctx.lineTo(x2 - ux * head + uy * head * 0.55, y2 - uy * head - ux * head * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTitle(ctx, text, x = 10, y = 14, color = C.text, maxWidth = 0) {
  ctx.fillStyle = color;
  ctx.font = '600 11px "Noto Sans HK", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (maxWidth > 20) {
    ctx.fillText(text, x, y, maxWidth);
  } else {
    ctx.fillText(text, x, y);
  }
}

/**
 * Equal-aspect 2D Cross-Section Canvas (used for S1, S2, S3, S4 left slot).
 * Guarantees sx === sy across every geometric plot!
 */
export function renderCrossSection2D(canvas, state) {
  let cachedSize = _canvasSizeCache.get(canvas);
  if (!cachedSize) {
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    cachedSize = cw > 0 && ch > 0
      ? { w: Math.max(120, Math.floor(cw)), h: Math.max(90, Math.floor(ch)) }
      : null;
    if (cachedSize) _canvasSizeCache.set(canvas, cachedSize);
  }
  if (cachedSize) {
    const rKey = getPlotStateKey(state, cachedSize.w, cachedSize.h, 'cross');
    if (_canvasRenderKey.get(canvas) === rKey) return;
    _canvasRenderKey.set(canvas, rKey);
  }
  const { ctx, w, h } = prepCanvas(canvas);
  const zh = state.prefs.lang === 'zh';
  const s = state.sci;

  // Equal aspect square scale!
  const cx = w / 2;
  const cy = h / 2 + 8;
  const unit = Math.min(w, h - 22) * 0.36; // sx === sy === unit

  const mask = state.pres.quizHideMask || {};
  const back = Boolean(state.pres.viewingBack);

  if (state.station === 1) {
    if (s.s1Mode === 'wire') {
      drawTitle(
        ctx,
        back
          ? (zh ? '1:1 紙背截面 (−Y 觀察)' : '1:1 Paper-Back (−Y View)')
          : (zh ? '1:1 橫截面 · 磁場方向' : '1:1 Cross-Section · B Direction'),
        10,
        14,
        back ? C.gold : C.text
      );
      const res = computeStraightWireB({ I: s.s1Current, r: s.s1Radius });
      const visDir = back
        ? res.direction === 'ccw'
          ? 'cw'
          : res.direction === 'cw'
            ? 'ccw'
            : 'none'
        : res.direction;
      const visSign = Math.abs(s.s1Current) < 1e-6 ? 0 : (back ? -Math.sign(s.s1Current) : Math.sign(s.s1Current));

      if (!mask.B) {
        for (const f of [0.45, 0.78, 1.08]) {
          ctx.strokeStyle = visDir === 'none' ? 'rgba(100,116,139,0.28)' : 'rgba(34,211,238,0.48)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cx, cy, unit * f, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (visDir !== 'none') {
          const sgn = visDir === 'ccw' ? -1 : 1;
          drawArrow2D(ctx, cx, cy - unit * 0.78, cx + sgn * 14, cy - unit * 0.78, C.cyan, 2);
          drawArrow2D(ctx, cx, cy + unit * 0.78, cx - sgn * 14, cy + unit * 0.78, C.cyan, 2);
        }
      }
      if (!mask.I) {
        drawBadge(ctx, cx, cy, 13, visSign, C.gold);
      } else {
        drawBadge(ctx, cx, cy, 13, 0, C.muted);
      }

      const pr = Math.min(1.05, Math.max(0.22, (s.s1Radius / 0.12) * 0.95)) * unit;
      const phi = Number(s.s1ProbePhi) || 0;
      const px = back ? cx - pr * Math.cos(phi) : cx + pr * Math.cos(phi);
      const py = cy - pr * Math.sin(phi);
      ctx.strokeStyle = 'rgba(245,158,11,0.75)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.setLineDash([]);
      if (!mask.B && visDir !== 'none') {
        // Tangent at probe matching observer-relative sense
        const sgn = visDir === 'ccw' ? -1 : 1;
        const rx = (px - cx) / Math.max(1, pr);
        const ry = (py - cy) / Math.max(1, pr);
        const tx = -sgn * ry;
        const ty = sgn * rx;
        drawArrow2D(ctx, px, py, px + tx * 24, py + ty * 24, C.cyan, 2.2);
      }
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = back ? C.gold : C.muted;
      ctx.font = '10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(
        mask.B || mask.I
          ? (zh ? '已遮罩（作答後揭示）' : 'Hidden until submit')
          : visDir === 'ccw'
            ? (back ? (zh ? '紙背視：CCW (⊙)' : 'Back: CCW (⊙)') : 'CCW (⊙)')
            : visDir === 'cw'
              ? (back ? (zh ? '紙背視：CW (⊗)' : 'Back: CW (⊗)') : 'CW (⊗)')
              : 'I = 0',
        cx,
        h - 8
      );
    } else if (s.s1Mode === 'solenoid') {
      const solLen = Math.max(0.08, Math.min(0.4, Number(s.s1SolLength) || 0.2));
      const res = computeSolenoidB({
        I: s.s1Current,
        N: s.s1Turns,
        length: solLen,
        softIronCore: s.s1SoftIron,
      });
      const bw = Math.min(w - 58, unit * (0.68 + ((solLen - 0.08) / 0.32) * 1.12));
      const bh = unit * 0.68;

      // Title & core regime badge (stack cleanly on narrow mobile canvases)
      drawTitle(ctx, zh ? (w < 260 ? '螺線管截面' : '1:1 截面 · 長螺線管磁極') : (w < 260 ? 'Solenoid Section' : '1:1 Section · Solenoid Poles'));
      ctx.save();
      ctx.font = '700 9.5px system-ui';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillStyle = s.s1SoftIron ? C.gold : C.muted;
      ctx.fillText(
        s.s1SoftIron
          ? (w < 260 ? (zh ? '鐵芯×200' : 'Iron×200') : (zh ? '軟鐵芯 μᵣ=200' : 'Iron μᵣ=200'))
          : (w < 260 ? (zh ? '空氣芯' : 'Air') : (zh ? '空氣芯 μᵣ=1' : 'Air μᵣ=1')),
        w - 8,
        7
      );
      ctx.restore();

      const hasI = Math.abs(s.s1Current) >= 1e-6;
      const dir = s.s1Current > 0 ? 1 : -1;

      // Outer dashed return arcs (brighter/double when soft iron concentrates flux)
      if (!mask.B && hasI) {
        const arcCount = s.s1SoftIron ? 2 : 1;
        ctx.save();
        ctx.setLineDash([4, 3]);
        for (const sgn of [-1, 1]) {
          for (let ai = 0; ai < arcCount; ai++) {
            const lift = bh * (0.68 + ai * 0.36);
            ctx.strokeStyle = s.s1SoftIron
              ? (ai === 0 ? 'rgba(56,189,248,0.88)' : 'rgba(103,232,249,0.58)')
              : 'rgba(34,211,238,0.36)';
            ctx.lineWidth = s.s1SoftIron ? (ai === 0 ? 1.7 : 1.2) : 1.1;
            ctx.beginPath();
            ctx.moveTo(cx - bw * 0.48, cy + sgn * bh * 0.16);
            ctx.bezierCurveTo(
              cx - bw * 0.56, cy + sgn * lift,
              cx + bw * 0.56, cy + sgn * lift,
              cx + bw * 0.48, cy + sgn * bh * 0.16
            );
            ctx.stroke();
          }
        }
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Solenoid coil frame & soft-iron core interior contrast
      if (s.s1SoftIron) {
        ctx.save();
        ctx.fillStyle = 'rgba(148,163,184,0.34)';
        ctx.fillRect(cx - bw * 0.46, cy - bh * 0.34, bw * 0.92, bh * 0.68);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(cx - bw * 0.46, cy - bh * 0.34, bw * 0.92, bh * 0.68);
        ctx.strokeStyle = 'rgba(226,232,240,0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let hx = cx - bw * 0.42; hx < cx + bw * 0.44; hx += 9) {
          ctx.moveTo(hx, cy - bh * 0.32);
          ctx.lineTo(hx + 6, cy + bh * 0.32);
        }
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = 'rgba(9,13,22,0.45)';
        ctx.fillRect(cx - bw / 2, cy - bh / 2, bw, bh);
      }

      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(cx - bw / 2, cy - bh / 2, bw, bh);

      // Dynamic winding cross-section dots/crosses reflecting N
      const turnCount = Math.max(3, Math.min(13, Math.round(3 + ((s.s1Turns - 40) / 360) * 10)));
      const badgeR = Math.min(5.2, Math.max(2.9, (bw * 0.42) / turnCount));
      for (let i = 0; i < turnCount; i++) {
        const u = turnCount === 1 ? 0.5 : i / (turnCount - 1);
        const wx = cx - bw * 0.42 + bw * 0.84 * u;
        drawBadge(ctx, wx, cy - bh / 2, badgeR, !mask.I && hasI ? dir : 0, C.gold);
        drawBadge(ctx, wx, cy + bh / 2, badgeR, !mask.I && hasI ? -dir : 0, C.gold);
      }

      // Dynamic axial field-line density & brightness
      if (!mask.B && hasI) {
        const nArr = s.s1SoftIron
          ? (res.B_center >= 0.8 ? 7 : 5)
          : (res.B_air >= 0.015 ? 5 : res.B_air >= 0.004 ? 3 : 1);
        const arrCol = s.s1SoftIron ? '#38bdf8' : 'rgba(34,211,238,0.85)';
        const arrLw = s.s1SoftIron ? 2.0 : 1.4;
        const innerHalf = bh * 0.30;
        for (let ai = 0; ai < nArr; ai++) {
          const frac = nArr === 1 ? 0 : (ai / (nArr - 1)) * 2 - 1;
          const ay = cy + frac * innerHalf;
          drawArrow2D(ctx, cx - bw * 0.41 * dir, ay, cx + bw * 0.41 * dir, ay, arrCol, arrLw);
        }
        ctx.fillStyle = C.text;
        ctx.font = '700 12px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(dir > 0 ? 'S' : 'N', cx - bw / 2 - 13, cy);
        ctx.fillText(dir > 0 ? 'N' : 'S', cx + bw / 2 + 13, cy);
        ctx.fillStyle = s.s1SoftIron ? C.gold : C.muted;
        ctx.font = '10px system-ui';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(`N=${s.s1Turns} · ℓ=${formatSigFigs(solLen * 100, 3)} cm`, cx, h - 7);
      } else if (!hasI) {
        ctx.fillStyle = C.muted;
        ctx.font = '10px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('I = 0 · B = 0', cx, h - 7);
      }
    } else {
      drawTitle(ctx, zh ? '1:1 橫截面 · 磁場方向' : '1:1 Cross-Section · B Direction');
      const hasI = Math.abs(s.s1Current) >= 1e-6;
      const dir = s.s1Current > 0 ? 1 : -1;
      const rLoop = unit * 0.75;
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, rLoop, 0, Math.PI * 2);
      ctx.stroke();
      if (!mask.I && hasI) {
        drawArrow2D(ctx, cx, cy - rLoop, cx - dir * 16, cy - rLoop, C.gold, 2.2);
        drawArrow2D(ctx, cx, cy + rLoop, cx + dir * 16, cy + rLoop, C.gold, 2.2);
      }
      drawBadge(ctx, cx, cy, 12, !mask.B && hasI ? dir : 0, C.cyan);
      ctx.fillStyle = C.muted;
      ctx.font = '10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(hasI && !mask.B ? (dir > 0 ? (zh ? '前端 N 極 (⊙)' : 'Front: N (⊙)') : (zh ? '前端 S 極 (⊗)' : 'Front: S (⊗)')) : 'I = 0', cx, h - 8);
    }
    return;
  }

  if (state.station === 2) {
    drawTitle(
      ctx,
      s.s2Mode === 'parallel'
        ? (zh ? '1:1 俯視截面（從上方看）' : '1:1 Top-Down View (from +Y)')
        : s.s2Mode === 'wire' && s.s2ShowCatapult
          ? (zh ? '1:1 截面 · 彈弓場與中性點' : '1:1 Section · Catapult Field')
          : (zh ? '1:1 截面 · 磁力方向' : '1:1 Section · Force Vector')
    );
    if (s.s2Mode === 'parallel') {
      const res = computeParallelWires({ I1: s.s2Current, I2: s.s2Current2, d: s.s2Sep, sameDirection: s.s2SameDir });
      const viewMode = s.s2ParallelView === 'net' ? 'net' : 'causal';
      const step = viewMode === 'net' ? 3 : (Number(s.s2ParallelStep) || 3);
      const targetWire = Number(s.s2ParallelTarget) === 1 ? 1 : 2;
      const srcWire = targetWire === 1 ? 2 : 1;
      const sepNorm = Math.max(0, Math.min(1, ((s.s2Sep || 0.04) - 0.015) / 0.085));
      const off = Math.max(24, Math.min(unit * (0.48 + 0.18 * sepNorm), (h - 54) * 0.25, (w - 48) * 0.22));
      const cyP = cy + 1;
      const x1 = cx - off;
      const x2 = cx + off;
      const Rd = x2 - x1;
      const s1 = Math.abs(s.s2Current) < 1e-6 ? 0 : s.s2Current > 0 ? 1 : -1;
      const s2 = Math.abs(s.s2Current2) < 1e-6 ? 0 : s.s2SameDir ? s1 : -s1;
      const sSrc = srcWire === 1 ? s1 : s2;
      const sTgt = targetWire === 1 ? s1 : s2;
      const xSrc = srcWire === 1 ? x1 : x2;
      const xTgt = targetWire === 1 ? x1 : x2;
      const bDirY = -sSrc * Math.sign(xTgt - xSrc); // -1 = UP ↑ on canvas, +1 = DOWN ↓
      const bSub = srcWire === 1 ? '₁' : '₂';
      const iSub = targetWire === 1 ? '₁' : '₂';

      const drawArcHead = (px, py, tx, ty, color, sz = 5.5) => {
        const len = Math.hypot(tx, ty) || 1;
        const ux = tx / len;
        const uy = ty / len;
        const nx = -uy;
        const ny = ux;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(px + ux * sz * 0.9, py + uy * sz * 0.9);
        ctx.lineTo(px - ux * sz * 0.55 + nx * sz * 0.52, py - uy * sz * 0.55 + ny * sz * 0.52);
        ctx.lineTo(px - ux * sz * 0.55 - nx * sz * 0.52, py - uy * sz * 0.55 - ny * sz * 0.52);
        ctx.closePath();
        ctx.fill();
      };

      if (viewMode === 'causal') {
        if (!mask.B && sSrc !== 0) {
          // Subtle inner dashed ring centered solely on source wire
          ctx.save();
          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = 'rgba(34,211,238,0.42)';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(xSrc, cyP, Rd * 0.48, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          // Hero pass-through circle centered on source wire hitting target wire center
          ctx.save();
          ctx.strokeStyle = 'rgba(34,211,238,0.92)';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(xSrc, cyP, Rd, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          // Directional CCW (sSrc=+1) / CW (sSrc=-1) circulation arrowheads at top & bottom
          for (const ang of [-Math.PI / 2, Math.PI / 2]) {
            const ax = xSrc + Rd * Math.cos(ang);
            const ay = cyP + Rd * Math.sin(ang);
            const tx = sSrc * Math.sin(ang);
            const ty = -sSrc * Math.cos(ang);
            drawArcHead(ax, ay, tx, ty, C.cyan, 5.5);
          }

          // Bold tangent vector B_src at exact target wire position
          const arrowBLen = Math.max(20, Math.min(38, (h - 52) * 0.28));
          const bStartY = cyP + bDirY * 13;
          const bEndY = bStartY + bDirY * arrowBLen;
          drawArrow2D(ctx, xTgt, bStartY, xTgt, bEndY, C.cyan, 2.8);
          ctx.fillStyle = C.cyan;
          ctx.font = '700 10.5px system-ui';
          ctx.textAlign = targetWire === 2 ? 'left' : 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(`B${bSub}`, xTgt + (targetWire === 2 ? 9 : -9), bEndY - bDirY * 4);
        }
      } else if (!mask.B && (s1 !== 0 || s2 !== 0)) {
        // Net superposed field contours clipped safely to plot region
        const evalNet2D = (px, py) => {
          const dx1 = px - x1;
          const dx2 = px - x2;
          const dy = py - cyP;
          const r1sq = Math.max(28, dx1 * dx1 + dy * dy);
          const r2sq = Math.max(28, dx2 * dx2 + dy * dy);
          const bx = (s1 * dy) / r1sq + (s2 * dy) / r2sq;
          const by = (-s1 * dx1) / r1sq - (s2 * dx2) / r2sq;
          return { bx, by, m: Math.hypot(bx, by) };
        };
        const seeds = s1 !== 0 && s2 !== 0 && s.s2SameDir
          ? [
              [x1 + Rd * 0.24, cyP],
              [x2 - Rd * 0.24, cyP],
              [x1 - Rd * 0.44, cyP],
              [x1 - Rd * 0.72, cyP],
            ]
          : [
              [x1 + Rd * 0.19, cyP],
              [x1 + Rd * 0.37, cyP],
              [x1 - Rd * 0.45, cyP],
              [x2 - Rd * 0.19, cyP],
              [x2 - Rd * 0.37, cyP],
              [x2 + Rd * 0.45, cyP],
            ];
        ctx.save();
        ctx.beginPath();
        ctx.rect(8, 22, w - 16, h - 42);
        ctx.clip();
        ctx.strokeStyle = 'rgba(34,211,238,0.62)';
        ctx.lineWidth = 1.35;
        const ds = 3.2;
        for (const [sx, sy] of seeds) {
          let px = sx;
          let py = sy;
          ctx.beginPath();
          ctx.moveTo(px, py);
          for (let k = 0; k < 240; k++) {
            const f1 = evalNet2D(px, py);
            if (f1.m < 1e-4) break;
            const mx = px + (f1.bx / f1.m) * ds * 0.5;
            const my = py + (f1.by / f1.m) * ds * 0.5;
            const f2 = evalNet2D(mx, my);
            if (f2.m < 1e-4) break;
            px += (f2.bx / f2.m) * ds;
            py += (f2.by / f2.m) * ds;
            ctx.lineTo(px, py);
            if (k > 14 && Math.hypot(px - sx, py - sy) < ds * 1.4) break;
            if (px < -40 || px > w + 40 || py < -40 || py > h + 40) break;
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      drawBadge(ctx, x1, cyP, 11.5, mask.I ? 0 : s1, C.gold);
      drawBadge(ctx, x2, cyP, 11.5, mask.I ? 0 : s2, C.gold);

      // Subtle I₁ / I₂ tags positioned on the quiet side of each wire badge
      ctx.fillStyle = C.gold;
      ctx.font = '700 9.5px ui-monospace, monospace';
      const isRepel2D = res.interaction === 'repel';
      const labelDy = isRepel2D ? (bDirY < 0 ? 17 : -17) : 1;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      ctx.fillText('I₁', x1 - 15, cyP + labelDy);
      ctx.textAlign = 'left';
      ctx.fillText('I₂', x2 + 15, cyP + labelDy);

      const showF1 = !mask.F && res.interaction !== 'zero' && (viewMode === 'net' || step === 3 || (step === 2 && targetWire === 1));
      const showF2 = !mask.F && res.interaction !== 'zero' && (viewMode === 'net' || step === 3 || (step === 2 && targetWire === 2));
      if (showF1 || showF2) {
        const sgn = res.interaction === 'attract' ? 1 : -1;
        const rawPx = 14 + 24 * (1 - Math.exp(-res.F_uN / 85));
        const maxInPx = Math.max(10, off - 20);
        const arrowPx = res.interaction === 'attract' ? Math.min(rawPx, maxInPx) : Math.min(rawPx, Math.max(14, x1 - 16));
        if (showF1) {
          const ex = x1 + sgn * (13 + arrowPx);
          drawArrow2D(ctx, x1 + sgn * 13, cyP, ex, cyP, C.violet, 2.5);
          if (viewMode === 'causal' && step === 2 && targetWire === 1) {
            ctx.fillStyle = '#c084fc';
            ctx.font = '700 10px system-ui';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText('F₁', (x1 + sgn * 13 + ex) / 2, cyP - 7);
          }
        }
        if (showF2) {
          const ex = x2 - sgn * (13 + arrowPx);
          drawArrow2D(ctx, x2 - sgn * 13, cyP, ex, cyP, C.violet, 2.5);
          if (viewMode === 'causal' && step === 2 && targetWire === 2) {
            ctx.fillStyle = '#c084fc';
            ctx.font = '700 10px system-ui';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText('F₂', (x2 - sgn * 13 + ex) / 2, cyP - 7);
          }
        }
      }

      ctx.fillStyle = C.muted;
      ctx.font = '9.5px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      let caption = '';
      if (mask.F && (viewMode === 'net' || step >= 2)) {
        caption = zh ? '磁力已遮罩' : 'Force hidden';
      } else if (viewMode === 'net') {
        caption = res.interaction === 'attract'
          ? (zh ? '中間抵消(疏) · 外側密 ⇒ 同向相吸' : 'Weak center · Dense outer ⇒ Attract')
          : res.interaction === 'repel'
            ? (zh ? '中間疊加(密) · 外側疏 ⇒ 反向相斥' : 'Dense center · Weak outer ⇒ Repel')
            : 'F = 0';
      } else if (sSrc === 0) {
        caption = zh ? `I${bSub} = 0 ⇒ 無磁場 B${bSub}` : `I${bSub} = 0 ⇒ B${bSub} = 0`;
      } else {
        const srcSym = sSrc > 0 ? '⊙' : '⊗';
        const tgtSym = sTgt > 0 ? '⊙' : sTgt < 0 ? '⊗' : '0';
        const bArr = bDirY < 0 ? '↑' : '↓';
        const bWordZh = bDirY < 0 ? '向上' : '向下';
        const bWordEn = bDirY < 0 ? 'UP' : 'DOWN';
        const fArr = targetWire === 2
          ? (res.interaction === 'attract' ? '←' : '→')
          : (res.interaction === 'attract' ? '→' : '←');
        if (step === 1) {
          caption = zh
            ? `① 右手：I${bSub}(${srcSym}) ⇒ B${bSub} 於導線 ${targetWire} ${bWordZh} (${bArr})`
            : `① R-Hand: I${bSub}(${srcSym}) ⇒ B${bSub} at W${targetWire} is ${bWordEn} (${bArr})`;
        } else if (res.interaction === 'zero') {
          caption = 'F = 0';
        } else if (step === 2) {
          caption = zh
            ? `② 左手：B${bSub}(${bArr}) + I${iSub}(${tgtSym}) ⇒ F${iSub}(${fArr})`
            : `② L-Hand: B${bSub}(${bArr}) + I${iSub}(${tgtSym}) ⇒ F${iSub}(${fArr})`;
        } else {
          caption = zh
            ? `B${bSub}(${bArr})+I${iSub}(${tgtSym}) ⇒ ${res.interaction === 'attract' ? '同向相吸' : '反向相斥'} (F₁=F₂)`
            : `B${bSub}(${bArr})+I${iSub}(${tgtSym}) ⇒ ${res.interaction === 'attract' ? 'Attract' : 'Repel'} (F₁=F₂)`;
        }
      }
      ctx.fillText(caption, cx, h - 7);
    } else if (s.s2Mode === 'wire') {
      const bVal = Number(s.s2FieldB ?? s.fieldB);
      const hasB = Math.abs(bVal) >= 0.01;
      const bSign = bVal >= 0 ? 1 : -1;
      const bMag = Math.abs(bVal);

      const poleX = unit * 1.15;
      const poleW = 16;
      const leftColor = !hasB ? 'rgba(71,85,105,0.65)' : bSign > 0 ? 'rgba(220,38,38,0.88)' : 'rgba(37,99,235,0.88)';
      const rightColor = !hasB ? 'rgba(71,85,105,0.65)' : bSign > 0 ? 'rgba(37,99,235,0.88)' : 'rgba(220,38,38,0.88)';
      ctx.fillStyle = leftColor;
      ctx.fillRect(cx - poleX, cy - unit * 0.85, poleW, unit * 1.7);
      ctx.fillStyle = rightColor;
      ctx.fillRect(cx + poleX - poleW, cy - unit * 0.85, poleW, unit * 1.7);
      ctx.fillStyle = hasB ? '#fff' : '#cbd5e1';
      ctx.font = '700 11px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(!hasB ? '0' : bSign > 0 ? 'N' : 'S', cx - poleX + poleW / 2, cy);
      ctx.fillText(!hasB ? '0' : bSign > 0 ? 'S' : 'N', cx + poleX - poleW / 2, cy);

      const res = computeWireForce({ B: bVal, I: s.s2Current, L: 0.2, angleDeg: s.s2AngleDeg });
      const iSign = Math.abs(s.s2Current) < 1e-6 ? 0 : s.s2Current > 0 ? 1 : -1;
      const fSign = iSign * bSign;
      const nullInfo = computeCatapultNull({ B_ext: bVal, I: s.s2Current, angleDeg: s.s2AngleDeg });
      const showCatapult = hasB && Boolean(s.s2ShowCatapult) && !res.isParallel && iSign !== 0 && !mask.B;
      let nullRingY = null;

      if (showCatapult) {
        const kMag = Math.min(0.62, Math.max(0.22, 0.22 + (Math.abs(s.s2Current) / 8) * 0.36 * Math.abs(res.sinTheta)));
        const bVis = bSign * Math.min(1.2, Math.max(0.7, 0.7 + (bMag / 0.8) * 0.5));
        const kVis = iSign * kMag;
        const xSpan = poleX - poleW - 3;
        const ySpan = unit * 0.84;
        const ySeeds = [-0.72, -0.54, -0.37, -0.21, -0.07, 0.09, 0.27, 0.48, 0.68];
        ctx.save();
        ctx.strokeStyle = 'rgba(34,211,238,0.78)';
        ctx.lineWidth = 1.45;
        const ds = 0.045;
        for (const sy of ySeeds) {
          let x = bSign > 0 ? -0.95 : 0.95;
          let y = sy;
          ctx.beginPath();
          ctx.moveTo(cx + (x / 0.95) * xSpan, cy - (y / 0.85) * ySpan);
          for (let step = 0; step < 72; step++) {
            const f1 = computeCatapultField({ B_vis: bVis, k_vis: kVis, x, y, minR: 0.06 });
            if (f1.Bmag < 0.015) break;
            const mx = x + (f1.Bx / f1.Bmag) * ds * 0.5;
            const my = y + (f1.By / f1.Bmag) * ds * 0.5;
            const f2 = computeCatapultField({ B_vis: bVis, k_vis: kVis, x: mx, y: my, minR: 0.06 });
            if (f2.Bmag < 0.015) break;
            x += (f2.Bx / f2.Bmag) * ds;
            y += (f2.By / f2.Bmag) * ds;
            if (Math.abs(y) > 0.88 || (bSign > 0 ? x < -0.98 : x > 0.98) || Math.hypot(x, y) < 0.08) break;
            const pxCl = Math.max(-0.95, Math.min(0.95, x));
            ctx.lineTo(cx + (pxCl / 0.95) * xSpan, cy - (y / 0.85) * ySpan);
            if (bSign > 0 ? x >= 0.95 : x <= -0.95) break;
          }
          ctx.stroke();
        }
        // Option A: Hollow dashed cyan-white Neutral / Null Point ring (B_net = 0, never X/cross!)
        const rawNullNorm = kVis / bVis;
        const yNullNorm = fSign > 0
          ? Math.max(0.42, Math.min(0.72, rawNullNorm))
          : Math.min(-0.42, Math.max(-0.72, rawNullNorm));
        const nx = cx;
        const ny = cy - (yNullNorm / 0.85) * ySpan;
        nullRingY = ny;
        const sparseY = fSign > 0 ? cy - ySpan * 0.78 : cy + ySpan * 0.78;
        const denseY = fSign > 0 ? cy + ySpan * 0.78 : cy - ySpan * 0.78;
        ctx.save();
        ctx.fillStyle = 'rgba(103,232,249,0.12)';
        ctx.beginPath();
        ctx.arc(nx, ny, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.setLineDash([3, 2.2]);
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(nx, ny, 6.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        ctx.fillStyle = '#bae6fd';
        ctx.font = '700 9px system-ui';
        ctx.textBaseline = 'middle';
        const crowdedRight = fSign < 0 && Math.abs(ny - sparseY) < 22;
        if (crowdedRight) {
          ctx.textAlign = 'right';
          ctx.fillText('B=0', nx - 9, ny);
        } else {
          ctx.textAlign = 'left';
          ctx.fillText('B=0', nx + 9, ny);
        }

        // Dense / Sparse visual badges with dark pill backing
        const drawPill = (label, py, color) => {
          ctx.font = '700 9px system-ui';
          const tw = ctx.measureText(label).width + 8;
          const rx = cx + xSpan - 4 - tw;
          ctx.fillStyle = 'rgba(9,13,22,0.82)';
          ctx.fillRect(rx, py - 7, tw, 13);
          ctx.fillStyle = color;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, cx + xSpan - 8, py);
        };
        drawPill(zh ? '疏 · 抵消' : 'Sparse', sparseY, 'rgba(253,164,175,0.96)');
        drawPill(zh ? '密 · 疊加' : 'Dense', denseY, 'rgba(103,232,249,0.98)');
        ctx.restore();
      } else if (!mask.B && hasB) {
        if (bSign > 0) drawArrow2D(ctx, cx - unit * 0.85, cy, cx + unit * 0.85, cy, C.cyan, 1.8);
        else drawArrow2D(ctx, cx + unit * 0.85, cy, cx - unit * 0.85, cy, C.cyan, 1.8);
      }

      drawBadge(ctx, cx, cy, 11.5, mask.I ? 0 : iSign, iSign < 0 ? '#fb7185' : C.gold);
      if (!mask.F && hasB && !res.isParallel && iSign !== 0) {
        const dir = fSign > 0 ? -1 : 1; // (+Z x +X = +Y; canvas -Y is up)
        const rawEnd = cy + dir * (22 + 34 * Math.abs(res.sinTheta));
        let clampedEnd = Math.max(cy - unit * 0.80, Math.min(cy + unit * 0.80, rawEnd));
        if (nullRingY !== null) {
          clampedEnd = dir < 0 ? Math.max(clampedEnd, nullRingY + 8.5) : Math.min(clampedEnd, nullRingY - 8.5);
        }
        if (Math.abs(clampedEnd - (cy + dir * 13)) > 4) {
          drawArrow2D(ctx, cx, cy + dir * 13, cx, clampedEnd, C.violet, 2.8);
        }
      }

      // Compact top-left top-view θ corner inset so wire rotation angle & B polarity stay visible in 2D
      {
        const ix = 10;
        const iy = 24;
        const iw = 62;
        const ih = 38;
        ctx.save();
        ctx.fillStyle = 'rgba(9,13,22,0.86)';
        ctx.strokeStyle = 'rgba(148,163,184,0.35)';
        ctx.lineWidth = 1;
        ctx.fillRect(ix, iy, iw, ih);
        ctx.strokeRect(ix, iy, iw, ih);
        const ocx = bSign > 0 ? ix + 18 : ix + iw - 18;
        const ocy = iy + ih - 12;
        const tRad = (s.s2AngleDeg * Math.PI) / 180;
        const wireA = bSign > 0 ? tRad : Math.PI - tRad;
        if (hasB) {
          drawArrow2D(ctx, ocx - bSign * 6, ocy, ocx + bSign * 34, ocy, C.cyan, 1.5);
          if (Math.sin(tRad) > 0.04) {
            ctx.fillStyle = 'rgba(251,191,36,0.28)';
            ctx.beginPath();
            ctx.moveTo(ocx, ocy);
            if (bSign > 0) ctx.arc(ocx, ocy, 15, 0, -tRad, true);
            else ctx.arc(ocx, ocy, 15, -Math.PI, -Math.PI + tRad, false);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.strokeStyle = iSign < 0 ? '#fb7185' : '#f59e0b';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(ocx, ocy);
        ctx.lineTo(ocx + Math.cos(wireA) * 24, ocy - Math.sin(wireA) * 24);
        ctx.stroke();
        ctx.fillStyle = '#fde68a';
        ctx.font = '700 8.5px system-ui';
        ctx.textAlign = bSign > 0 ? 'right' : 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`θ ${Math.round(s.s2AngleDeg)}°`, bSign > 0 ? ix + iw - 4 : ix + 4, iy + 3);
        ctx.restore();
      }

      const iSymTxt = mask.I ? 'I:?' : iSign > 0 ? 'I:⊙' : iSign < 0 ? 'I:⊗' : 'I:0';
      ctx.fillStyle = C.muted;
      ctx.font = '10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(
        !hasB
          ? (zh ? `B = 0 ⇒ 零磁力 · ${iSymTxt}` : `B = 0 ⇒ F = 0 · ${iSymTxt}`)
          : res.isParallel
            ? (zh ? `平行 B ⇒ F = 0 · ${iSymTxt}` : `Parallel ⇒ F = 0 · ${iSymTxt}`)
            : nullInfo.hasNull
              ? `${iSymTxt} · θ=${s.s2AngleDeg}° · r₀=${formatAutoPrefix(nullInfo.rNullSI, 'm')}`
              : `${iSymTxt} · θ = ${s.s2AngleDeg}°`,
        cx,
        h - 8
      );
    } else {
      // Moving electron (chargeSign = -1): 2-zone vector decomposition + top-down orbit
      const cf = computeChargeForce({ B: s.fieldB, angleDeg: s.s2AngleDeg, chargeSign: -1 });
      const tRad = (s.s2AngleDeg * Math.PI) / 180;
      const sinT = Math.sin(tRad);
      const cosT = Math.cos(tRad);
      const degInt = Math.round(s.s2AngleDeg);

      const splitX = Math.round(w * 0.51);
      ctx.save();
      ctx.strokeStyle = 'rgba(71,85,105,0.45)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(splitX, 24);
      ctx.lineTo(splitX, h - 18);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // ---- LEFT ZONE: v & B angle θ decomposition ----
      const lcx = Math.round(splitX * 0.44);
      const lcy = Math.round(h * 0.46);
      const vecLen = Math.min(splitX * 0.36, h * 0.30, 52);
      ctx.fillStyle = C.muted;
      ctx.font = '600 9px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(zh ? 'v 與 B 夾角分解' : 'v & B Angle Split', splitX * 0.5, 29);

      // Reference B arrow pointing straight down (+Y canvas)
      drawArrow2D(ctx, lcx, lcy - vecLen * 0.15, lcx, lcy + vecLen * 0.96, C.cyan, 2.0);
      ctx.fillStyle = C.cyan;
      ctx.font = '700 9.5px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('B', lcx, lcy + vecLen * 1.12);

      // Velocity vector tilted by θ away from B (down = +π/2 in canvas coords)
      const vx = lcx + sinT * vecLen;
      const vy = lcy + cosT * vecLen;

      // Translucent amber angle sector from B (+Y) to v
      if (sinT > 0.03) {
        ctx.save();
        ctx.fillStyle = 'rgba(251,191,36,0.24)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(lcx, lcy);
        ctx.arc(lcx, lcy, Math.min(26, vecLen * 0.52), Math.PI / 2, Math.PI / 2 - tRad, true);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(lcx, lcy, Math.min(26, vecLen * 0.52), Math.PI / 2, Math.PI / 2 - tRad, true);
        ctx.stroke();
        ctx.restore();
      }

      // Dashed projections for v⊥ (teal) and v∥ (amber) when oblique
      if (sinT > 0.04 && Math.abs(cosT) > 0.04) {
        ctx.save();
        ctx.setLineDash([2.5, 2.5]);
        ctx.strokeStyle = 'rgba(45,212,191,0.72)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(lcx, vy);
        ctx.lineTo(vx, vy);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(251,191,36,0.72)';
        ctx.beginPath();
        ctx.moveTo(vx, lcy);
        ctx.lineTo(vx, vy);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        drawArrow2D(ctx, lcx, lcy, vx, lcy, '#2dd4bf', 1.6);
        drawArrow2D(ctx, lcx, lcy, lcx, vy, '#fbbf24', 1.6);
        ctx.fillStyle = '#5eead4';
        ctx.font = '700 8.5px system-ui';
        ctx.textAlign = 'left';
        ctx.fillText('v⊥', vx + 3, lcy + 2);
        ctx.fillStyle = '#fde68a';
        ctx.textAlign = 'right';
        ctx.fillText('v∥', lcx - 7, (lcy + vy) * 0.5 + 3);
      }

      drawArrow2D(ctx, lcx, lcy, vx, vy, C.green, 2.4);
      ctx.fillStyle = C.green;
      ctx.font = '700 9.5px system-ui';
      ctx.textAlign = 'left';
      ctx.fillText('v', vx + 4, vy - 2);

      // Electron dot at vertex
      ctx.fillStyle = C.gold;
      ctx.beginPath();
      ctx.arc(lcx, lcy, 5, 0, Math.PI * 2);
      ctx.fill();

      // Clear θ pill readout
      ctx.fillStyle = '#fde68a';
      ctx.font = '700 10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(`θ = ${degInt}°`, splitX * 0.5, h - 8);

      // ---- RIGHT ZONE: B (⊗) top-down orbit ----
      const rcx = Math.round(splitX + (w - splitX) * 0.5);
      const rcy = Math.round(h * 0.50);
      const rBase = Math.min((w - splitX) * 0.36, h * 0.30, 46);
      ctx.fillStyle = C.muted;
      ctx.font = '600 9px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(zh ? 'B(⊗) 俯視軌道' : 'Top Orbit (B ⊗)', rcx, 29);

      drawBadge(ctx, rcx + rBase * 0.88, rcy - rBase * 0.82, 6.5, -1, C.cyan);

      if (cf.isStraight || sinT < 0.03) {
        ctx.strokeStyle = C.green;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rcx, rcy, 5.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = C.gold;
        ctx.beginPath();
        ctx.arc(rcx, rcy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = C.muted;
        ctx.font = '9.5px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(zh ? '直線 (F = 0)' : 'Line (F = 0)', rcx, h - 8);
      } else {
        const bFactor = Math.min(1.0, Math.max(0.55, 0.22 / Math.max(0.05, s.fieldB)));
        const rPlot = Math.max(15, (0.30 + 0.56 * sinT) * rBase * bFactor);
        const isOblique = Math.abs(cosT) > 0.03;
        if (isOblique) {
          ctx.save();
          ctx.strokeStyle = 'rgba(56,189,248,0.28)';
          ctx.setLineDash([2, 3]);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(rcx, rcy, rPlot * 0.72, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
        ctx.strokeStyle = 'rgba(34,211,238,0.68)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rcx, rcy, rPlot, 0, Math.PI * 2);
        ctx.stroke();
        const px = rcx;
        const py = rcy - rPlot;
        const fArrowPx = Math.min(20, Math.max(9, rPlot - 4));
        drawArrow2D(ctx, px, py, px + Math.max(14, 24 * sinT), py, C.green, 2.0);
        drawArrow2D(ctx, px, py, px, py + fArrowPx, C.violet, 2.0);
        ctx.fillStyle = C.gold;
        ctx.beginPath();
        ctx.arc(px, py, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 7px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('−', px, py + 0.5);
        ctx.fillStyle = C.muted;
        ctx.font = '9.5px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(
          isOblique
            ? (zh ? '3D 螺旋 (v∥≠0)' : '3D Helix (v∥≠0)')
            : (zh ? 'e⁻ 順時針圓周' : 'e⁻ CW circle'),
          rcx,
          h - 8
        );
      }
    }
    return;
  }

  if (state.station === 5) {
    const sourceType = s.txSourceType === 'dc' ? 'dc' : 'ac';
    const fluxClosed = s.txFluxClosed !== false;
    const copperThick = s.txCopperThick !== false;
    const softIron = s.txSoftIron !== false;
    const transient = Number(s.txDcTransient) || 0;
    const tx = computeTransformer({
      Vp: s.txVp,
      Np: s.txNp,
      Ns: s.txNs,
      coreType: s.s5Laminated ? 'laminated' : 'solid',
      loadConnected: s.txLoadConnected !== false,
      sourceType,
      transientPulse: transient,
      copperThick,
      fluxClosed,
      softIron,
    });
    const dcSteady = tx.dcSteadyZero;
    const isNarrowLeft = w < 260;
    drawTitle(
      ctx,
      isNarrowLeft
        ? (zh ? '1:1 變壓器剖面' : '1:1 Transformer')
        : (zh ? '1:1 變壓器剖面 · 磁通與渦流' : '1:1 Transformer Core & Flux'),
      10,
      14,
      C.text,
      w - 20
    );
    const bw = Math.min(unit * 1.40, Math.max(88, w - 82));
    const bh = Math.min(unit * 1.04, h - 52);
    const limb = bw * 0.21;
    const xL = cx - bw / 2;
    const yT = cy - bh / 2;
    ctx.fillStyle = !softIron ? '#3b485a' : (s.s5Laminated ? '#475569' : '#64748b');
    ctx.fillRect(xL, yT, bw, bh);
    ctx.fillStyle = C.bg;
    ctx.fillRect(xL + limb, yT + limb, bw - limb * 2, bh - limb * 2);

    // Air-gap notch in top yoke when fluxClosed is false
    if (!fluxClosed) {
      ctx.fillStyle = C.bg;
      ctx.fillRect(cx - 5, yT - 1, 10, limb + 2);
      ctx.strokeStyle = 'rgba(192,132,252,0.8)';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - 5, yT, 10, limb);
    }

    // Core laminations or solid eddy loops (hidden during steady D.C.)
    if (s.s5Laminated) {
      ctx.strokeStyle = 'rgba(15,23,42,0.78)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 6; i++) {
        const lx = xL + (limb * i) / 6;
        ctx.beginPath();
        ctx.moveTo(lx, yT);
        ctx.lineTo(lx, yT + bh);
        ctx.stroke();
        const rx = xL + bw - (limb * i) / 6;
        ctx.beginPath();
        ctx.moveTo(rx, yT);
        ctx.lineTo(rx, yT + bh);
        ctx.stroke();
      }
      if (!dcSteady) {
        ctx.strokeStyle = 'rgba(251,191,36,0.45)';
        ctx.lineWidth = 0.9;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.ellipse(cx - 24 + i * 16, yT + limb * 0.5, 4.5, limb * 0.30, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    } else if (!dcSteady) {
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 1.8;
      for (const ex of [-bw * 0.14, bw * 0.14]) {
        ctx.beginPath();
        ctx.ellipse(cx + ex, yT + limb * 0.5, 11, limb * 0.32, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Main flux Φ(t) dashed loop + directional arrow inside the iron core
    const ph = state.pres._flowPhase || 0;
    const fSign = sourceType === 'dc' ? 1 : (Math.sin(ph * 1.4) >= 0 ? 1 : -1);
    const fx0 = xL + limb * 0.5;
    const fy0 = yT + limb * 0.5;
    const fx1 = xL + bw - limb * 0.5;
    const fy1 = yT + bh - limb * 0.5;
    ctx.save();
    ctx.strokeStyle = dcSteady ? 'rgba(34,211,238,0.68)' : 'rgba(34,211,238,0.92)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(fx0, fy0, fx1 - fx0, fy1 - fy0);
    ctx.restore();
    // Top and bottom flux arrowheads showing instantaneous Φ direction
    drawArrow2D(ctx, cx - fSign * 14, fy0, cx + fSign * 14, fy0, C.cyan, 1.8);
    drawArrow2D(ctx, cx + fSign * 14, fy1, cx - fSign * 14, fy1, C.cyan, 1.8);

    // Stray leakage arcs on left primary limb when air-gap / leakage enabled
    if (!fluxClosed) {
      ctx.save();
      ctx.strokeStyle = 'rgba(192,132,252,0.85)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.ellipse(xL - 8, cy, 18, bh * 0.36, 0, Math.PI * 0.55, Math.PI * 1.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, yT - 2, bw * 0.28, 12, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.restore();
    }

    const pFrac = Math.max(0.24, Math.min(0.84, 0.24 + (((Number(s.txNp) || 1000) - 100) / 1900) * 0.60));
    const sFrac = Math.max(0.24, Math.min(0.84, 0.24 + (((Number(s.txNs) || 50) - 20) / 1980) * 0.60));
    const drawCoil2D = (x, coilH, turnsVal, maxT, fillCol, tagText, tagX, align) => {
      const yTop = cy - coilH / 2;
      ctx.fillStyle = fillCol;
      ctx.fillRect(x, yTop, limb + 10, coilH);
      ctx.strokeStyle = copperThick ? 'rgba(15, 23, 42, 0.72)' : 'rgba(254, 215, 170, 0.65)';
      ctx.lineWidth = copperThick ? 1.5 : 0.9;
      const nLines = Math.max(3, Math.min(14, Math.round(3 + (turnsVal / maxT) * 11)));
      for (let i = 1; i < nLines; i++) {
        const ly = yTop + (coilH * i) / nLines;
        ctx.beginPath();
        ctx.moveTo(x, ly);
        ctx.lineTo(x + limb + 10, ly);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.strokeRect(x, yTop, limb + 10, coilH);
      ctx.fillStyle = align === 'right' ? '#fde68a' : '#cffafe';
      ctx.font = 'bold 9.5px system-ui';
      ctx.textAlign = align;
      ctx.fillText(tagText, tagX, cy - 3);
      ctx.fillStyle = C.muted;
      ctx.font = '8.5px system-ui';
      ctx.fillText(`${turnsVal}`, tagX, cy + 8);
    };
    const pTagX = Math.max(26, xL - 12);
    const sTagX = Math.min(w - 26, xL + bw + 12);
    drawCoil2D(xL - 5, bh * pFrac, Number(s.txNp) || 1000, 2000, C.gold, 'Nₚ', pTagX, 'right');
    drawCoil2D(xL + bw - limb - 5, bh * sFrac, Number(s.txNs) || 50, 2000, '#0ea5e9', 'Nₛ', sTagX, 'left');

    const ratioTxt = tx.kind === 'step_up'
      ? (zh ? '升壓' : 'Step-Up')
      : tx.kind === 'step_down'
        ? (zh ? '降壓' : 'Step-Down')
        : '1:1';
    ctx.fillStyle = dcSteady ? C.red : C.muted;
    ctx.font = '10px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(
      dcSteady
        ? (zh ? 'D.C. 恆定磁通 · ΔΦ/Δt = 0（無感應）' : 'Steady D.C. · ΔΦ/Δt = 0')
        : `${ratioTxt} · Φ(t) ${s.s5Laminated ? (zh ? '疊層減渦流' : 'Laminated') : (zh ? '實心大渦流' : 'Solid eddy')}`,
      cx,
      h - 8
    );
    return;
  }

  // S0 / S3 / S4 Equal-Aspect Motor/Generator Front Cross-Section
  const isGen = state.station === 4;
  const isPractical = s.machineBuild === 'practical';
  drawTitle(ctx, zh ? '1:1 端視截面（前視）' : '1:1 Front Section');

  const poleLeftColor = s.polesSwapped ? C.blue : C.red;
  const poleRightColor = s.polesSwapped ? C.red : C.blue;
  const poleLeftText = s.polesSwapped ? 'S' : 'N';
  const poleRightText = s.polesSwapped ? 'N' : 'S';

  if (isPractical) {
    // Curved pole shoes (radial B-field)
    for (const [isLeft, col] of [[true, poleLeftColor], [false, poleRightColor]]) {
      ctx.beginPath();
      const base = isLeft ? Math.PI : 0;
      ctx.arc(cx, cy, unit * 1.12, base - 0.92, base + 0.92);
      ctx.arc(cx, cy, unit * 0.86, base + 0.92, base - 0.92, true);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
    }
    // Laminated core circle hint
    ctx.beginPath();
    ctx.arc(cx, cy, unit * 0.68, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(100,116,139,0.28)';
    ctx.fill();
  } else {
    ctx.fillStyle = poleLeftColor;
    ctx.fillRect(cx - unit * 1.18, cy - unit * 0.62, unit * 0.24, unit * 1.24);
    ctx.fillStyle = poleRightColor;
    ctx.fillRect(cx + unit * 0.94, cy - unit * 0.62, unit * 0.24, unit * 1.24);
  }
  ctx.fillStyle = '#fff';
  ctx.font = '700 12px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(poleLeftText, cx - unit * 1.04, cy);
  ctx.fillText(poleRightText, cx + unit * 1.04, cy);

  // B-field guide lines
  if (isGen || s.magnetEnabled) {
    ctx.strokeStyle = 'rgba(34,211,238,0.42)';
    ctx.lineWidth = 1.3;
    const bSgn = s.polesSwapped ? -1 : 1;
    for (const dy of [-0.42, 0, 0.42]) {
      drawArrow2D(ctx, cx - unit * 0.8 * bSgn, cy + dy * unit, cx + unit * 0.8 * bSgn, cy + dy * unit, 'rgba(34,211,238,0.52)', 1.2);
    }
  }

  // Coil plane & Side A / B positions (exact match to emPhysics!)
  const cosT = Math.cos(s.thetaRad);
  const sinT = Math.sin(s.thetaRad);
  const rC = unit * 0.62;
  const fLenPx = Math.min(28, Math.max(14, unit * 0.48));
  const badgeR = Math.min(10, Math.max(7.5, unit * 0.18));
  const ax = cx - rC * cosT;
  const ay = cy - rC * sinT; // canvas +Y is down!
  const bx = cx + rC * cosT;
  const by = cy + rC * sinT;

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();

  const flowPhase = ((state.pres._flowPhase || 0) % 1 + 1) % 1;
  const animFlow = state.pres.animateCurrent !== false;

  if (isGen) {
    const gs = computeGeneratorState({
      thetaRad: s.thetaRad,
      omegaRadS: s.genOmega,
      B: s.fieldB,
      N: isPractical ? 60 : (s.simpleTurns || 4) * 5,
      ringType: s.genRingType,
      poleType: isPractical ? 'curved' : 'flat',
      coilCount: isPractical ? 6 : 1,
      polesSwapped: s.polesSwapped,
      softIronCore: s.softIronCore,
      loadConnected: s.genLoadConnected,
    });
    // Velocity tangent arrows (emerald v)
    drawArrow2D(ctx, ax, ay, ax + fLenPx * 0.85 * sinT, ay - fLenPx * 0.85 * cosT, C.green, 2.2);
    drawArrow2D(ctx, bx, by, bx - fLenPx * 0.85 * sinT, by + fLenPx * 0.85 * cosT, C.green, 2.2);
    // Show induced current direction only when load connected (empty dashed badge on open circuit)
    const iA = s.genLoadConnected ? gs.iA_sign : 0;
    const iB = s.genLoadConnected ? gs.iB_sign : 0;
    drawBadge(ctx, ax, ay, badgeR, iA, '#fb923c');
    drawBadge(ctx, bx, by, badgeR, iB, '#38bdf8');
    if (s.genLoadConnected && gs.fLenzA_sign !== 0) {
      const dirYA = -gs.fLenzA_sign;
      const inwardClamp = Math.abs(ax - bx) < 20 && (ay - cy) * dirYA < 0 ? Math.max(10, Math.abs(ay - cy) - 8) : fLenPx * 0.9;
      drawArrow2D(ctx, ax, ay, ax, ay + dirYA * inwardClamp, C.violet, 2);
      drawArrow2D(ctx, bx, by, bx, by - dirYA * inwardClamp, C.violet, 2);
    }
  } else {
    const ms = computeMotorState({
      thetaRad: s.thetaRad,
      B: s.fieldB,
      I: s.motorCurrent,
      N: isPractical ? 60 : (s.simpleTurns || 4),
      poleType: isPractical ? 'curved' : 'flat',
      ringType: s.motorRingType,
      coilCount: isPractical ? 6 : 1,
      batteryReversed: s.batteryReversed,
      polesSwapped: s.polesSwapped,
      magnetEnabled: s.magnetEnabled,
      circuitClosed: s.circuitClosed,
      softIronCore: s.softIronCore,
    });

    // Mini Commutator / Direct Leads / Slip Rings + DC Battery Circuit in S3 Simple Build
    if (state.station === 3 && !isPractical) {
      const ringR = unit * 0.22;
      const batY = Math.min(h - 26, cy + unit * 0.86);
      const wireX = Math.min(cx - ringR - 14, unit * 0.72);
      const posCol = '#ef4444';
      const negCol = '#3b82f6';
      const rightWireCol = ms.allInGap || !s.circuitClosed ? '#64748b' : (s.batteryReversed ? negCol : posCol);
      const leftWireCol = ms.allInGap || !s.circuitClosed ? '#64748b' : (s.batteryReversed ? posCol : negCol);

      const drawBattery2D = () => {
        const rightLong = !s.batteryReversed;
        const longH = Math.min(9, unit * 0.14);
        const shortH = longH * 0.5;
        ctx.save();
        // Long thin plate (+) is ALWAYS red; short thick plate (-) is ALWAYS grey
        ctx.strokeStyle = rightLong ? C.red : '#94a3b8';
        ctx.lineWidth = rightLong ? 2.4 : 4.2;
        ctx.beginPath();
        ctx.moveTo(cx + 8, batY - (rightLong ? longH : shortH));
        ctx.lineTo(cx + 8, batY + (rightLong ? longH : shortH));
        ctx.stroke();

        ctx.strokeStyle = rightLong ? '#94a3b8' : C.red;
        ctx.lineWidth = rightLong ? 4.2 : 2.4;
        ctx.beginPath();
        ctx.moveTo(cx - 8, batY - (rightLong ? shortH : longH));
        ctx.lineTo(cx - 8, batY + (rightLong ? shortH : longH));
        ctx.stroke();
        ctx.restore();
      };

      if (s.motorRingType === 'direct') {
        const lxA = cx - ringR * cosT;
        const lyA = cy - ringR * sinT;
        const lxB = cx + ringR * cosT;
        const lyB = cy + ringR * sinT;
        const dirLeftCol = !s.circuitClosed ? '#64748b' : (s.batteryReversed ? posCol : negCol);
        const dirRightCol = !s.circuitClosed ? '#64748b' : (s.batteryReversed ? negCol : posCol);
        ctx.save();
        ctx.lineWidth = 2;
        ctx.strokeStyle = dirLeftCol;
        ctx.beginPath();
        ctx.moveTo(lxA, lyA);
        ctx.bezierCurveTo(lxA - 22, cy + unit * 0.42, cx - wireX * 0.9, batY - 8, cx - 9, batY);
        ctx.stroke();
        ctx.strokeStyle = dirRightCol;
        ctx.beginPath();
        ctx.moveTo(lxB, lyB);
        ctx.bezierCurveTo(lxB + 22, cy + unit * 0.52, cx + wireX * 0.9, batY - 4, cx + 9, batY);
        ctx.stroke();

        if (s.circuitClosed && ms.iA !== 0 && animFlow) {
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([5, 9]);
          ctx.lineDashOffset = -flowPhase * 14 * ms.batSign;
          ctx.beginPath();
          ctx.moveTo(lxA, lyA);
          ctx.bezierCurveTo(lxA - 22, cy + unit * 0.42, cx - wireX * 0.9, batY - 8, cx - 9, batY);
          ctx.stroke();
          ctx.lineDashOffset = flowPhase * 14 * ms.batSign;
          ctx.beginPath();
          ctx.moveTo(lxB, lyB);
          ctx.bezierCurveTo(lxB + 22, cy + unit * 0.52, cx + wireX * 0.9, batY - 4, cx + 9, batY);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = C.red;
        ctx.beginPath();
        ctx.arc(lxA, lyA, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = C.blue;
        ctx.beginPath();
        ctx.arc(lxB, lyB, 3.2, 0, Math.PI * 2);
        ctx.fill();
        drawBattery2D();
        ctx.restore();
      } else {
        ctx.save();
        ctx.lineWidth = 2;
        ctx.strokeStyle = leftWireCol;
        ctx.beginPath();
        ctx.moveTo(cx - ringR - 9, cy);
        ctx.lineTo(cx - wireX, cy);
        ctx.lineTo(cx - wireX, batY);
        ctx.lineTo(cx - 9, batY);
        ctx.stroke();
        ctx.strokeStyle = rightWireCol;
        ctx.beginPath();
        ctx.moveTo(cx + ringR + 9, cy);
        ctx.lineTo(cx + wireX, cy);
        if (s.circuitClosed) {
          ctx.lineTo(cx + wireX, batY);
          ctx.lineTo(cx + 9, batY);
        } else {
          ctx.lineTo(cx + wireX, cy + unit * 0.34);
          ctx.moveTo(cx + wireX, cy + unit * 0.56);
          ctx.lineTo(cx + wireX, batY);
          ctx.lineTo(cx + 9, batY);
        }
        ctx.stroke();

        if (!s.circuitClosed) {
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx + wireX, cy + unit * 0.56);
          ctx.lineTo(cx + wireX + 10, cy + unit * 0.4);
          ctx.stroke();
        } else if (!ms.allInGap && ms.iA !== 0 && animFlow) {
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([5, 9]);
          ctx.lineDashOffset = -flowPhase * 14 * ms.batSign;
          ctx.beginPath();
          ctx.moveTo(cx - ringR - 9, cy);
          ctx.lineTo(cx - wireX, cy);
          ctx.lineTo(cx - wireX, batY);
          ctx.lineTo(cx - 9, batY);
          ctx.stroke();
          ctx.lineDashOffset = flowPhase * 14 * ms.batSign;
          ctx.beginPath();
          ctx.moveTo(cx + ringR + 9, cy);
          ctx.lineTo(cx + wireX, cy);
          ctx.lineTo(cx + wireX, batY);
          ctx.lineTo(cx + 9, batY);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        drawBattery2D();

        // Stationary carbon brushes
        ctx.fillStyle = '#475569';
        ctx.fillRect(cx - ringR - 11, cy - 4.5, 10, 9);
        ctx.fillRect(cx + ringR + 1, cy - 4.5, 10, 9);

        if (s.motorRingType === 'commutator') {
          const rot = s.thetaRad;
          const halfArc = (74 * Math.PI) / 180;
          ctx.lineWidth = 5.5;
          ctx.beginPath();
          ctx.strokeStyle = C.red;
          ctx.arc(cx, cy, ringR, Math.PI + rot - halfArc, Math.PI + rot + halfArc);
          ctx.stroke();
          ctx.beginPath();
          ctx.strokeStyle = '#0ea5e9';
          ctx.arc(cx, cy, ringR, rot - halfArc, rot + halfArc);
          ctx.stroke();
        } else {
          // Concentric dual brass slip rings
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#eab308';
          ctx.beginPath();
          ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#ca8a04';
          ctx.beginPath();
          ctx.arc(cx, cy, ringR * 0.72, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    const bundleCount = !isPractical && s.simpleTurns === 4 ? 4 : 1;
    const fScale = bundleCount === 4 ? 1.12 : 0.85;
    if (ms.fA_sign !== 0) {
      const dirYA = -ms.fA_sign;
      const inwardClamp = Math.abs(ax - bx) < 20 && (ay - cy) * dirYA < 0 ? Math.max(10, Math.abs(ay - cy) - 8) : fLenPx * fScale;
      drawArrow2D(ctx, ax, ay, ax, ay + dirYA * inwardClamp, C.violet, 2.4);
      drawArrow2D(ctx, bx, by, bx, by - dirYA * inwardClamp, C.violet, 2.4);
    }

    const drawBundle = (wx, wy, iVal, col) => {
      if (bundleCount === 1) {
        drawBadge(ctx, wx, wy, badgeR, iVal, col);
        return;
      }
      const subR = Math.max(5.2, badgeR * 0.62);
      const spacing = subR * 1.45;
      const tx = -sinT;
      const ty = cosT;
      for (let k = 0; k < 4; k++) {
        const off = (k - 1.5) * spacing * 0.55;
        drawBadge(ctx, wx + tx * off, wy + ty * off, subR, iVal, col);
      }
    };
    drawBundle(ax, ay, ms.iA, '#fb923c');
    drawBundle(bx, by, ms.iB, '#38bdf8');

    // Pink Inertia Pill strictly during 90° insulating gap
    if (state.station === 3 && ms.inGap) {
      ctx.save();
      const label = zh ? '⇒ 靠慣性衝過 90°' : '⇒ Inertia past 90°';
      ctx.font = '700 10px "Noto Sans HK", system-ui, sans-serif';
      const tw = ctx.measureText(label).width + 16;
      const py = 26;
      ctx.fillStyle = 'rgba(244, 114, 182, 0.22)';
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(cx - tw / 2, py - 9, tw, 18, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbcfe8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, py + 0.5);
      ctx.restore();
    }
  }

  ctx.fillStyle = C.muted;
  ctx.font = '10px system-ui';
  ctx.textAlign = 'center';
  const deg = Math.round((normalizeAngleRad(s.thetaRad) * 180) / Math.PI);
  ctx.fillText(`θ = ${deg}°  (1:1)`, cx, h - 8);
}

/**
 * Right / Secondary Canvas: Live Waveform / Torque / B(r) / Oscilloscope / Loss Chart.
 */
export function renderGraph2D(canvas, state) {
  let cachedSize = _canvasSizeCache.get(canvas);
  if (!cachedSize) {
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    cachedSize = cw > 0 && ch > 0
      ? { w: Math.max(120, Math.floor(cw)), h: Math.max(90, Math.floor(ch)) }
      : null;
    if (cachedSize) _canvasSizeCache.set(canvas, cachedSize);
  }
  if (cachedSize) {
    const rKey = getPlotStateKey(state, cachedSize.w, cachedSize.h, 'graph');
    if (_canvasRenderKey.get(canvas) === rKey) return;
    _canvasRenderKey.set(canvas, rKey);
  }
  const { ctx, w, h } = prepCanvas(canvas);
  const zh = state.prefs.lang === 'zh';
  const s = state.sci;
  const mask = (state.pres && state.pres.quizHideMask) || {};
  if ((state.station === 1 && mask.B) || (state.station === 2 && mask.F)) {
    ctx.save();
    ctx.fillStyle = 'rgba(9,13,22,0.88)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(245,158,11,0.45)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(12, 12, Math.max(10, w - 24), Math.max(10, h - 24));
    ctx.fillStyle = C.gold;
    ctx.font = '600 11.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const msg = zh
      ? '防劇透遮罩啟用中 · 作答或按「揭示 3D 答案」顯示曲線'
      : 'Anti-spoiler active · Submit or click "Reveal 3D Answer"';
    ctx.fillText(msg, w / 2, h / 2, Math.max(80, w - 40));
    ctx.restore();
    return;
  }
  const padL = 62;
  const padR = 14;
  const padT = 26;
  const padB = 22;
  const gw = Math.max(40, w - padL - padR);
  const gh = Math.max(40, h - padT - padB);

  const drawAxes = (zeroY) => {
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padT + (gh * i) / 4;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + gw, y);
      ctx.stroke();
    }
    ctx.strokeStyle = C.axis;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + gh);
    ctx.moveTo(padL, zeroY);
    ctx.lineTo(padL + gw, zeroY);
    ctx.stroke();
  };

  if (state.station === 1) {
    if (s.s1Mode === 'solenoid') {
      const solLen = Math.max(0.08, Math.min(0.4, Number(s.s1SolLength) || 0.2));
      const res = computeSolenoidB({ I: s.s1Current, N: s.s1Turns, length: solLen, softIronCore: s.s1SoftIron });
      const bScale = s.s1SoftIron ? (res.B_center > 3.85 ? 10.5 : 4.0) : 0.05;
      const barW = w >= 300 ? 34 : 0;
      const gwPlot = Math.max(60, gw - (barW ? barW + 16 : 0));
      const span = 0.56;

      const narrow = w < 380;
      drawTitle(
        ctx,
        narrow
          ? `B(x) · ℓ=${formatSigFigs(solLen * 100, 3)}cm`
          : zh
            ? `螺線管軸向 B(x) · ℓ=${formatSigFigs(solLen * 100, 3)} cm`
            : `Solenoid B(x) · ℓ=${formatSigFigs(solLen * 100, 3)} cm`
      );
      // Fixed-regime scale badge on top right of plot area
      ctx.save();
      ctx.font = '700 9.5px system-ui';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillStyle = s.s1SoftIron ? C.gold : C.cyan;
      ctx.fillText(
        s.s1SoftIron
          ? narrow
            ? `×200 · ${formatAutoPrefix(bScale, 'T')}`
            : zh
              ? `軟鐵芯 ×200 · 滿量程 ${formatAutoPrefix(bScale, 'T')}`
              : `Iron ×200 · Scale ${formatAutoPrefix(bScale, 'T')}`
          : narrow
            ? `${zh ? '空氣' : 'Air'} · ${formatAutoPrefix(bScale, 'T')}`
            : zh
              ? `空氣芯 · 滿量程 ${formatAutoPrefix(bScale, 'T')}`
              : `Air · Scale ${formatAutoPrefix(bScale, 'T')}`,
        narrow ? w - 8 : padL + gwPlot,
        8
      );
      ctx.restore();

      // Grid & axes confined to gwPlot so log10 bar sits cleanly right
      ctx.strokeStyle = C.grid;
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const y = padT + (gh * i) / 4;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(padL + gwPlot, y);
        ctx.stroke();
      }
      ctx.strokeStyle = C.axis;
      ctx.beginPath();
      ctx.moveTo(padL, padT);
      ctx.lineTo(padL, padT + gh);
      ctx.lineTo(padL + gwPlot, padT + gh);
      ctx.stroke();

      const yBase = padT + gh;
      const yOf = (bVal) => yBase - Math.min(1, Math.max(0, bVal / bScale)) * gh * 0.92;
      const xOf = (xM) => padL + ((xM + span / 2) / span) * gwPlot;
      const xL = xOf(-solLen / 2);
      const xR = xOf(solLen / 2);

      // Coil mouth markers (±ℓ/2)
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(148,163,184,0.45)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(xL, padT);
      ctx.lineTo(xL, yBase);
      ctx.moveTo(xR, padT);
      ctx.lineTo(xR, yBase);
      ctx.stroke();

      // Sample curve points across [-span/2, +span/2]
      const pts = [];
      const airPts = [];
      for (let i = 0; i <= 120; i++) {
        const u = i / 120;
        const xM = (u - 0.5) * span;
        const bVal = res.B_center < 1e-9 ? 0 : res.sampleAxialB(xM);
        pts.push([padL + u * gwPlot, yOf(bVal)]);
        if (s.s1SoftIron) {
          const bAirAtX = res.B_center < 1e-9 ? 0 : bVal / Math.max(1, res.muR);
          airPts.push([padL + u * gwPlot, yOf(bAirAtX)]);
        }
      }

      // Area gradient fill under active curve
      ctx.setLineDash([]);
      const grad = ctx.createLinearGradient(0, padT, 0, yBase);
      if (s.s1SoftIron) {
        grad.addColorStop(0, 'rgba(245,158,11,0.30)');
        grad.addColorStop(1, 'rgba(34,211,238,0.04)');
      } else {
        grad.addColorStop(0, 'rgba(34,211,238,0.16)');
        grad.addColorStop(1, 'rgba(34,211,238,0.02)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(padL, yBase);
      for (const [px, py] of pts) ctx.lineTo(px, py);
      ctx.lineTo(padL + gwPlot, yBase);
      ctx.closePath();
      ctx.fill();

      // Same-scale air baseline when soft iron core is inserted
      if (s.s1SoftIron && res.B_center > 1e-9) {
        ctx.strokeStyle = 'rgba(34,211,238,0.72)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        airPts.forEach(([px, py], i) => {
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Active B(x) stroke
      ctx.strokeStyle = s.s1SoftIron ? '#38bdf8' : C.cyan;
      ctx.lineWidth = s.s1SoftIron ? 2.6 : 2.1;
      ctx.beginPath();
      pts.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      // Dynamic B/2 dashed line & peak highlight
      const yPeak = yOf(res.B_center);
      const yHalf = yOf(res.B_center * 0.5);
      if (res.B_center > 1e-9) {
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = 'rgba(245,158,11,0.72)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(padL, yHalf);
        ctx.lineTo(padL + gwPlot, yHalf);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = C.gold;
        ctx.font = '9px system-ui';
        ctx.textAlign = 'left';
        ctx.fillText('B/2', padL + 3, Math.max(padT + 8, yHalf - 4));

        // Center peak dot & readout pill
        const cxPlot = padL + gwPlot * 0.5;
        ctx.fillStyle = s.s1SoftIron ? C.gold : C.cyan;
        ctx.beginPath();
        ctx.arc(cxPlot, yPeak, 3.8, 0, Math.PI * 2);
        ctx.fill();

        const peakTxt = formatAutoPrefix(res.B_center, 'T');
        ctx.font = '700 9.5px system-ui';
        const ptw = ctx.measureText(peakTxt).width + 8;
        const pby = Math.max(padT + 1, yPeak - 17);
        ctx.fillStyle = 'rgba(9,13,22,0.88)';
        ctx.fillRect(cxPlot - ptw / 2, pby, ptw, 13);
        ctx.fillStyle = s.s1SoftIron ? '#fde68a' : '#cffafe';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(peakTxt, cxPlot, pby + 6.5);

        // Upward ×200 gain arrow & pill when iron core is inserted
        if (s.s1SoftIron) {
          const ax = xR + Math.min(26, Math.max(10, (padL + gwPlot - xR) * 0.35));
          const yAirTop = yOf(res.B_air);
          if (yAirTop - yPeak > 20 && ax < padL + gwPlot - 18) {
            drawArrow2D(ctx, ax, yAirTop - 2, ax, yPeak + 4, C.gold, 1.8);
          }
          const badgeTxt = narrow ? '▲ ×200' : (zh ? '▲ ×200 軟鐵芯' : '▲ ×200 Iron');
          ctx.font = '700 9px system-ui';
          const btw = ctx.measureText(badgeTxt).width + 8;
          const bxPrefer = ax + 7 + btw <= padL + gwPlot - 2 ? ax + 7 : Math.max(padL + 28, ax - btw - 6);
          const bx = Math.min(padL + gwPlot - btw - 2, bxPrefer);
          const by = Math.min(yBase - 28, Math.max(padT + 16, (yPeak + yAirTop) * 0.5 - 6));
          ctx.fillStyle = 'rgba(15,23,42,0.92)';
          ctx.strokeStyle = 'rgba(245,158,11,0.75)';
          ctx.lineWidth = 1;
          ctx.fillRect(bx, by, btw, 13);
          ctx.strokeRect(bx, by, btw, 13);
          ctx.fillStyle = '#fde68a';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(badgeTxt, bx + btw / 2, by + 6.5);
        }
      }

      // Axis ticks
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = s.s1SoftIron ? C.gold : C.muted;
      ctx.font = '9.5px system-ui';
      ctx.textAlign = 'right';
      ctx.fillText(formatAutoPrefix(bScale, 'T'), padL - 5, padT + 7);
      ctx.fillStyle = C.muted;
      ctx.fillText('0', padL - 5, yBase);
      ctx.textAlign = 'center';
      ctx.fillText('−ℓ/2', xL, h - 6);
      ctx.fillText('+ℓ/2', xR, h - 6);
      if (s.s1SoftIron && res.B_air > 1e-9 && xL - padL > 92) {
        ctx.font = '9px system-ui';
        ctx.fillStyle = 'rgba(34,211,238,0.85)';
        ctx.textAlign = 'left';
        ctx.fillText(`${zh ? '空氣芯' : 'Air'}: ${formatAutoPrefix(res.B_air, 'T')}`, padL + 3, h - 6);
      }

      // Right-side vertical log10(B) Absolute Intensity Bar (0.1 mT -> 10 T, 5 decades)
      if (barW > 0) {
        const bx = padL + gwPlot + 14;
        const bwBar = 10;
        const logMin = -4; // 0.1 mT
        const logMax = 1;  // 10 T
        const yLog = (bVal) => {
          const lv = Math.min(logMax, Math.max(logMin, Math.log10(Math.max(bVal, 1e-5))));
          return yBase - ((lv - logMin) / (logMax - logMin)) * gh;
        };

        ctx.fillStyle = 'rgba(15,23,42,0.9)';
        ctx.strokeStyle = 'rgba(148,163,184,0.35)';
        ctx.lineWidth = 1;
        ctx.fillRect(bx, padT, bwBar, gh);
        ctx.strokeRect(bx, padT, bwBar, gh);

        if (res.B_air > 1e-6) {
          const yAir = yLog(res.B_air);
          // Cool cyan base up to B_air
          ctx.fillStyle = 'rgba(34,211,238,0.85)';
          ctx.fillRect(bx + 1, yAir, bwBar - 2, Math.max(1, yBase - yAir));
          if (s.s1SoftIron && res.B_center > res.B_air) {
            const yIron = yLog(res.B_center);
            const gBar = ctx.createLinearGradient(0, yIron, 0, yAir);
            gBar.addColorStop(0, '#f59e0b');
            gBar.addColorStop(1, '#22d3ee');
            ctx.fillStyle = gBar;
            ctx.fillRect(bx + 1, yIron, bwBar - 2, Math.max(2, yAir - yIron));
            ctx.fillStyle = '#fde68a';
            ctx.fillRect(bx - 2, yIron - 1, bwBar + 4, 2.5);
          }
          ctx.fillStyle = '#67e8f9';
          ctx.fillRect(bx - 2, yAir - 1, bwBar + 4, 2);
        }

        ctx.fillStyle = C.muted;
        ctx.font = '8px system-ui';
        ctx.textAlign = 'left';
        ctx.fillText('10T', bx + bwBar + 3, padT + 4);
        ctx.fillText('0.1T', bx + bwBar + 3, yLog(0.1) + 3);
        ctx.fillText('1mT', bx + bwBar + 3, yLog(1e-3) + 3);
        ctx.textAlign = 'center';
        ctx.fillStyle = s.s1SoftIron ? C.gold : C.cyan;
        ctx.fillText('log B', bx + bwBar / 2, h - 6);
      }
      ctx.restore();
    } else if (s.s1Mode === 'coil') {
      drawTitle(ctx, zh ? '圓形線圈圓心 B(I) ∝ |I| (N=10, R=6.00 cm)' : 'Coil Center B(I) ∝ |I| (N=10, R=6.00 cm)');
      const mu0 = 4 * Math.PI * 1e-7;
      const bMax = (mu0 * 10 * 8) / (2 * 0.06);
      drawAxes(padT + gh);
      ctx.strokeStyle = C.cyan;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(padL, padT + gh);
      ctx.lineTo(padL + gw, padT + gh * 0.08);
      ctx.stroke();
      const absI = Math.min(8, Math.abs(s.s1Current));
      const bCur = (mu0 * 10 * absI) / (2 * 0.06);
      const px = padL + (absI / 8) * gw;
      const py = padT + gh - (bCur / bMax) * gh * 0.92;
      ctx.fillStyle = C.gold;
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.muted;
      ctx.font = '9.5px system-ui';
      ctx.textAlign = 'right';
      ctx.fillText(formatAutoPrefix(bMax, 'T'), padL - 5, padT + 7);
      ctx.textAlign = 'center';
      ctx.fillText('0 A', padL, h - 6);
      ctx.fillText('4 A', padL + gw * 0.5, h - 6);
      ctx.fillText('8 A', padL + gw, h - 6);
    } else {
      // Side-by-side dual plots: B–I (linear through origin) & B–r (inverse 1/r curve)
      const gap = 16;
      const leftPad = 50;
      const subW = Math.max(44, (w - leftPad - 12 - gap - 44) / 2);
      const lX0 = leftPad;
      const rX0 = leftPad + subW + gap + 44;

      // Left: B–I (fixed r)
      const iMax = 8;
      const bMaxI = computeStraightWireB({ I: iMax, r: s.s1Radius }).B;
      drawTitle(ctx, zh ? 'B–I (固定 r)' : 'B–I (fixed r)', lX0 - 4, 14, C.gold);
      ctx.strokeStyle = C.grid;
      ctx.lineWidth = 1;
      for (let i = 0; i <= 2; i++) {
        const y = padT + (gh * i) / 2;
        ctx.beginPath();
        ctx.moveTo(lX0, y);
        ctx.lineTo(lX0 + subW, y);
        ctx.stroke();
      }
      ctx.strokeStyle = C.axis;
      ctx.beginPath();
      ctx.moveTo(lX0, padT);
      ctx.lineTo(lX0, padT + gh);
      ctx.lineTo(lX0 + subW, padT + gh);
      ctx.stroke();
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lX0, padT + gh);
      ctx.lineTo(lX0 + subW, padT + gh * 0.08);
      ctx.stroke();
      const absI = Math.min(iMax, Math.abs(s.s1Current));
      const bNowI = computeStraightWireB({ I: absI, r: s.s1Radius }).B;
      ctx.fillStyle = C.gold;
      ctx.beginPath();
      ctx.arc(lX0 + (absI / iMax) * subW, padT + gh - (bNowI / Math.max(bMaxI, 1e-9)) * gh * 0.92, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.muted;
      ctx.font = '9px system-ui';
      ctx.textAlign = 'right';
      ctx.fillText(formatAutoPrefix(bMaxI, 'T'), lX0 - 4, padT + 6);
      ctx.textAlign = 'left';
      ctx.fillText('0', lX0, h - 6);
      ctx.textAlign = 'right';
      ctx.fillText(`${iMax} A`, lX0 + subW, h - 6);

      // Right: B–r (fixed I, B ∝ 1/r)
      const rMin = 0.01;
      const rMax = 0.12;
      const rawRef = computeStraightWireB({ I: s.s1Current, r: rMin }).B;
      const bRef = Math.max(rawRef, 1e-9);
      drawTitle(ctx, zh ? 'B–r ∝ 1/r' : 'B–r ∝ 1/r', rX0 - 4, 14, C.cyan);
      ctx.strokeStyle = C.grid;
      ctx.lineWidth = 1;
      for (let i = 0; i <= 2; i++) {
        const y = padT + (gh * i) / 2;
        ctx.beginPath();
        ctx.moveTo(rX0, y);
        ctx.lineTo(rX0 + subW, y);
        ctx.stroke();
      }
      ctx.strokeStyle = C.axis;
      ctx.beginPath();
      ctx.moveTo(rX0, padT);
      ctx.lineTo(rX0, padT + gh);
      ctx.lineTo(rX0 + subW, padT + gh);
      ctx.stroke();
      ctx.strokeStyle = C.cyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const r = rMin + (i / 60) * (rMax - rMin);
        const b = computeStraightWireB({ I: s.s1Current, r }).B;
        const x = rX0 + ((r - rMin) / (rMax - rMin)) * subW;
        const y = rawRef < 1e-9 ? padT + gh : padT + gh - Math.min(1, b / bRef) * gh * 0.92;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      const curR = computeStraightWireB({ I: s.s1Current, r: s.s1Radius });
      const px = rX0 + ((Math.min(Math.max(curR.r, rMin), rMax) - rMin) / (rMax - rMin)) * subW;
      const py = rawRef < 1e-9 ? padT + gh : padT + gh - Math.min(1, curR.B / bRef) * gh * 0.92;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(px, py, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.muted;
      ctx.font = '9px system-ui';
      ctx.textAlign = 'right';
      ctx.fillText(rawRef < 1e-9 ? '0 T' : formatAutoPrefix(rawRef, 'T'), rX0 - 7, padT + 6);
      ctx.textAlign = 'left';
      ctx.fillText('1 cm', rX0, h - 6);
      ctx.textAlign = 'right';
      ctx.fillText('12 cm', rX0 + subW, h - 6);
    }
    return;
  }

  if (state.station === 2) {
    if (s.s2Mode === 'parallel') {
      drawTitle(ctx, zh ? '平行導線磁力 F(d) ∝ 1/d (L=0.5 m)' : 'Parallel Wires Force F(d) ∝ 1/d (L=0.5 m)');
      const dMin = 0.015;
      const dMax = 0.1;
      const rawRef = computeParallelWires({ I1: s.s2Current, I2: s.s2Current2, d: dMin }).F;
      const fRef = Math.max(rawRef, 1e-9);
      drawAxes(padT + gh);
      ctx.strokeStyle = C.violet;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const d = dMin + (i / 80) * (dMax - dMin);
        const f = computeParallelWires({ I1: s.s2Current, I2: s.s2Current2, d }).F;
        const x = padL + ((d - dMin) / (dMax - dMin)) * gw;
        const y = rawRef < 1e-9 ? padT + gh : padT + gh - Math.min(1, f / fRef) * gh * 0.92;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      const cur = computeParallelWires({ I1: s.s2Current, I2: s.s2Current2, d: s.s2Sep });
      const px = padL + ((Math.min(Math.max(cur.d, dMin), dMax) - dMin) / (dMax - dMin)) * gw;
      const py = rawRef < 1e-9 ? padT + gh : padT + gh - Math.min(1, cur.F / fRef) * gh * 0.92;
      ctx.fillStyle = C.gold;
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.muted;
      ctx.font = '9.5px system-ui';
      ctx.textAlign = 'right';
      ctx.fillText(rawRef < 1e-9 ? '0.00 N' : formatAutoPrefix(rawRef, 'N'), padL - 5, padT + 7);
      ctx.textAlign = 'center';
      ctx.fillText('1.5 cm', padL + 10, h - 6);
      ctx.fillText('5.8 cm', padL + gw / 2, h - 6);
      ctx.fillText('10 cm', padL + gw - 10, h - 6);
      return;
    }
    const isCharge = s.s2Mode === 'charge';
    drawTitle(ctx, isCharge ? (zh ? '洛倫茲力 F(θ) = BQv sin θ (e⁻)' : 'Charge Force F(θ) = BQv sin θ (e⁻)') : (zh ? '磁力 F(θ) = BIl sin θ' : 'Magnetic Force F(θ) = BIl sin θ'));
    const wireB = Number(s.s2FieldB ?? s.fieldB);
    const rawMax = isCharge
      ? computeChargeForce({ B: s.fieldB, angleDeg: 90 }).F
      : Math.abs(wireB * s.s2Current * 0.2);
    const fMax = Math.max(rawMax, isCharge ? 1e-22 : 1e-6);
    drawAxes(padT + gh);
    ctx.strokeStyle = C.violet;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * 180;
      const f = isCharge
        ? computeChargeForce({ B: s.fieldB, angleDeg: a }).F
        : computeWireForce({ B: wireB, I: s.s2Current, L: 0.2, angleDeg: a }).F;
      const x = padL + (a / 180) * gw;
      const y = rawMax <= 0 ? padT + gh : padT + gh - (f / fMax) * gh * 0.9;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    const curF = isCharge
      ? computeChargeForce({ B: s.fieldB, angleDeg: s.s2AngleDeg }).F
      : computeWireForce({ B: wireB, I: s.s2Current, L: 0.2, angleDeg: s.s2AngleDeg }).F;
    const px = padL + (Math.min(180, Math.max(0, s.s2AngleDeg)) / 180) * gw;
    const py = rawMax <= 0 ? padT + gh : padT + gh - (curF / fMax) * gh * 0.9;
    ctx.save();
    ctx.strokeStyle = 'rgba(245,158,11,0.45)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, padT + gh);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    ctx.fillStyle = C.gold;
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fill();
    const angLbl = `θ=${Math.round(s.s2AngleDeg)}°`;
    const angX = Math.min(padL + gw - 22, Math.max(padL + 22, px));
    const angY = Math.max(padT + 11, py - 11);
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 9px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(angLbl, angX, angY);
    ctx.fillStyle = C.muted;
    ctx.font = '9.5px system-ui';
    ctx.textAlign = 'right';
    ctx.fillText(rawMax <= 0 ? '0.00 N' : formatAutoPrefix(rawMax, 'N'), padL - 5, padT + 7);
    ctx.textAlign = 'center';
    ctx.fillText('0°', padL, h - 6);
    ctx.fillText('90°', padL + gw / 2, h - 6);
    ctx.fillText('180°', padL + gw, h - 6);
    return;
  }

  if (state.station === 4) {
    // Dual-channel Digital Oscilloscope: Phi(t) + emf(t) showing exact 90° phase quadrature!
    const isPractical = s.machineBuild === 'practical';
    const params = {
      omegaRadS: s.genOmega,
      B: s.fieldB,
      N: isPractical ? 60 : (s.simpleTurns || 4) * 5,
      ringType: s.genRingType,
      poleType: isPractical ? 'curved' : 'flat',
      coilCount: isPractical ? 6 : 1,
      polesSwapped: s.polesSwapped,
      softIronCore: s.softIronCore,
      loadConnected: s.genLoadConnected,
    };
    const wave = sampleGeneratorWaveforms(params, 2, 180);
    const cur = computeGeneratorState({ ...params, thetaRad: s.thetaRad });
    const midY = padT + gh / 2;
    const phiTag = cur.fluxIsApprox
      ? (zh ? 'Φ₀(t)(近似)' : 'Φ₀(t)(approx)')
      : 'Φ(t)';
    drawTitle(
      ctx,
      zh
        ? `示波器：${phiTag} 青 vs ε_out(t) 金（ε=−NΔΦ/Δt）`
        : `Scope: ${phiTag} Cyan vs ε_out(t) Gold (ε=−NΔΦ/Δt)`
    );
    drawAxes(midY);

    const fluxMax = Math.max(cur.totalFluxLinkageMax, 1e-6);
    const emfMax = Math.max(cur.emfPeak, 1e-6);

    // Phi(t)
    ctx.strokeStyle = C.cyan;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    wave.points.forEach((pt, i) => {
      const x = padL + (i / (wave.points.length - 1)) * gw;
      const y = midY - (pt.fluxLinkage / fluxMax) * (gh * 0.42);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // V_rms dashed reference for sinusoidal AC
    if (cur.emfRms !== null) {
      const ry = midY - (cur.emfRms / emfMax) * (gh * 0.44);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(245,158,11,0.45)';
      ctx.beginPath();
      ctx.moveTo(padL, ry);
      ctx.lineTo(padL + gw, ry);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = C.gold;
      ctx.font = '9px system-ui';
      ctx.textAlign = 'right';
      ctx.fillText('Vrms', padL + gw - 2, ry - 3);
    }

    // emfOut(t)
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    wave.points.forEach((pt, i) => {
      const x = padL + (i / (wave.points.length - 1)) * gw;
      const y = midY - (pt.emfOut / emfMax) * (gh * 0.44);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Live cursor wrapped safely to [0, 360)
    const degMod = (normalizeAngleRad(s.thetaRad) * 180) / Math.PI;
    const cxPos = padL + (degMod / 720) * gw;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.moveTo(cxPos, padT);
    ctx.lineTo(cxPos, padT + gh);
    ctx.stroke();
    ctx.fillStyle = C.gold;
    ctx.beginPath();
    ctx.arc(cxPos, midY - (cur.emfOut / emfMax) * (gh * 0.44), 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = C.muted;
    ctx.font = '9.5px system-ui';
    ctx.textAlign = 'right';
    ctx.fillText(`${formatSigFigs(cur.emfPeak, 3)} V`, padL - 5, padT + 7);
    ctx.textAlign = 'center';
    ctx.fillText('0°', padL, h - 6);
    ctx.fillText('360°', padL + gw / 2, h - 6);
    ctx.fillText('720°', padL + gw, h - 6);
    return;
  }

  if (state.station === 5) {
    const sourceType = s.txSourceType === 'dc' ? 'dc' : 'ac';
    const transient = Number(s.txDcTransient) || 0;
    const ed = computeEddyComparison({ B: 0.5, f: 50, laminated: s.s5Laminated, sourceType });
    const tx = computeTransformer({
      Vp: s.txVp,
      Np: s.txNp,
      Ns: s.txNs,
      coreType: s.s5Laminated ? 'laminated' : 'solid',
      loadConnected: s.txLoadConnected !== false,
      sourceType,
      transientPulse: transient,
      copperThick: s.txCopperThick !== false,
      fluxClosed: s.txFluxClosed !== false,
      softIron: s.txSoftIron !== false,
    });
    const gLo = computeGridTransmission({ P_gen: 1e6, V_trans: 10e3, R_cable: 2 });
    const gCur = computeGridTransmission({ P_gen: 1e6, V_trans: s.s5VoltageKv * 1000, R_cable: 2 });
    const tab = (state.pres && state.pres.s5PlotTab) || 'wave';

    if (tab === 'wave') {
      const narrow = w < 320;
      ctx.fillStyle = C.text;
      ctx.font = '600 10.5px "Noto Sans HK", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        sourceType === 'dc'
          ? (zh ? 'D.C. 直流輸入 vs Vₛ(t) 輸出' : 'D.C. Input vs Vₛ(t) Output')
          : narrow
            ? (zh ? '示波器 Vₚ(金) / Vₛ(青)' : 'Scope Vₚ vs Vₛ')
            : (zh ? '示波器：Vₚ(t) 金 vs Vₛ(t) 青（50 Hz 同頻）' : 'Scope: Vₚ(t) Gold vs Vₛ(t) Cyan (50 Hz)'),
        10,
        15,
        Math.max(80, w - 20)
      );
      const px0 = 42;
      const px1 = w - 12;
      const py0 = 32;
      const py1 = h - 22;
      const pw = Math.max(40, px1 - px0);
      const ph = Math.max(40, py1 - py0);
      const midY = (py0 + py1) * 0.5;
      const peakVp = Math.max(12, Math.abs(tx.Vp));
      const peakVsIdeal = peakVp * tx.turnsRatio * tx.fluxCoupling;
      const scaleV = Math.max(peakVp, peakVsIdeal, 20) * 1.18;

      ctx.strokeStyle = C.grid;
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= 4; gx++) {
        const x = px0 + (pw * gx) / 4;
        ctx.beginPath();
        ctx.moveTo(x, py0);
        ctx.lineTo(x, py1);
        ctx.stroke();
      }
      ctx.strokeStyle = C.axis;
      ctx.beginPath();
      ctx.moveTo(px0, midY);
      ctx.lineTo(px1, midY);
      ctx.moveTo(px0, py0);
      ctx.lineTo(px0, py1);
      ctx.stroke();

      const steps = 120;
      const phase = (state.pres._flowPhase || 0) * 1.2;
      // Primary Vp(t) (Gold)
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = px0 + u * pw;
        const v = sourceType === 'dc' ? tx.Vp : tx.Vp * Math.sin(u * Math.PI * 4 - phase);
        const y = midY - (v / scaleV) * (ph * 0.45);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Secondary Vs(t) (Cyan)
      ctx.strokeStyle = C.cyan;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = px0 + u * pw;
        let v = 0;
        if (sourceType === 'dc') {
          if (transient > 0.01) {
            const spike = Math.exp(-Math.pow((u - 0.52) / 0.06, 2));
            v = peakVsIdeal * transient * spike;
          } else {
            v = 0;
          }
        } else {
          v = peakVsIdeal * Math.sin(u * Math.PI * 4 - phase);
        }
        const y = midY - (v / scaleV) * (ph * 0.45);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.fillStyle = C.muted;
      ctx.font = '9.5px system-ui';
      ctx.textAlign = 'right';
      ctx.fillText(`+${formatSigFigs(scaleV, 3)}`, px0 - 4, py0 + 8);
      ctx.fillText(`−${formatSigFigs(scaleV, 3)}`, px0 - 4, py1 - 2);
      ctx.fillText('0 V', px0 - 4, midY + 3);
      ctx.textAlign = 'left';
      const summary = sourceType === 'dc'
        ? (transient > 0.01
            ? (zh ? `開關瞬態脈衝 Vₛ ≈ ${formatSigFigs(tx.Vs, 3)} V` : `Transient spike Vₛ ≈ ${formatSigFigs(tx.Vs, 3)} V`)
            : (zh ? 'D.C. 穩定態：ΔΦ/Δt = 0 ⇒ Vₛ = 0.00 V' : 'Steady D.C.: ΔΦ/Δt = 0 ⇒ Vₛ = 0.00 V'))
        : (zh
            ? `Vₚ ${formatSigFigs(tx.Vp, 3)}V → Vₛ ${formatSigFigs(tx.Vs, 3)}V · ${s.txLoadConnected === false ? '開路 η=N/A' : `η=${formatSigFigs(tx.efficiency * 100, 3)}%`}`
            : `Vₚ ${formatSigFigs(tx.Vp, 3)}V → Vₛ ${formatSigFigs(tx.Vs, 3)}V · ${s.txLoadConnected === false ? 'Open η=N/A' : `η=${formatSigFigs(tx.efficiency * 100, 3)}%`}`);
      ctx.fillStyle = tx.dcSteadyZero ? C.red : C.muted;
      ctx.fillText(summary, px0, h - 6, Math.max(80, w - px0 - 8));
      return;
    }

    if (tab === 'loss') {
      const narrow = w < 320;
      const drawBarRow = (y, label, val, maxVal, col, txt) => {
        const bx = narrow ? 66 : 76;
        const maxBw = Math.max(40, w - bx - (narrow ? 62 : 78));
        ctx.fillStyle = C.text;
        ctx.font = '10px "Noto Sans HK", system-ui';
        ctx.textAlign = 'left';
        ctx.fillText(label, 10, y + 8);
        ctx.fillStyle = '#162033';
        ctx.fillRect(bx, y, maxBw, 11);
        const rawW = (val / Math.max(1e-6, maxVal)) * maxBw;
        const barW = Math.min(maxBw, Math.max(rawW > 0 ? 2 : 0, rawW));
        ctx.fillStyle = col;
        ctx.fillRect(bx, y, barW, 11);
        ctx.fillStyle = C.muted;
        ctx.textAlign = 'right';
        ctx.fillText(txt, w - 8, y + 8);
      };

      ctx.fillStyle = C.text;
      ctx.font = '600 10.5px "Noto Sans HK", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        sourceType === 'dc'
          ? (zh ? '渦流損耗（D.C. 穩定態 = 0 W）' : 'Eddy Loss (D.C. steady = 0 W)')
          : narrow
            ? (zh ? '渦流基準（獨立 100 W）' : 'Eddy Ref (100 W scale)')
            : (zh ? '渦流對比（獨立 100 W 基準，N=20 疊層）' : 'Eddy Ref (independent 100 W scale, N=20)'),
        10,
        15,
        Math.max(80, w - 20)
      );
      drawBarRow(26, zh ? '實心鐵芯' : 'Solid', sourceType === 'dc' ? 0 : ed.P_solid, 100, C.red, sourceType === 'dc' ? '0.00 W' : `${formatSigFigs(ed.P_solid, 3)} W`);
      drawBarRow(42, zh ? '疊層鐵芯' : 'Laminated', sourceType === 'dc' ? 0 : ed.P_laminated, 100, C.green, sourceType === 'dc' ? '0.00 W' : `${formatSigFigs(ed.P_laminated, 3)} W`);

      const sepY = 60;
      ctx.strokeStyle = C.grid;
      ctx.beginPath();
      ctx.moveTo(10, sepY);
      ctx.lineTo(w - 10, sepY);
      ctx.stroke();

      const lb = tx.lossBreakdown;
      const effTxt = (tx.dcSteadyZero || s.txLoadConnected === false)
        ? 'N/A'
        : `${formatSigFigs(tx.efficiency * 100, 3)}%`;
      ctx.fillStyle = C.text;
      ctx.font = '600 10px "Noto Sans HK", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        zh ? `四大能量損耗 · 效率 η = ${effTxt}` : `4 Loss Factors · Efficiency η = ${effTxt}`,
        10,
        sepY + 13,
        Math.max(80, w - 20)
      );
      const scaleL = 22;
      drawBarRow(sepY + 20, zh ? '渦流損耗' : 'Eddy', lb.eddyPct, scaleL, s.s5Laminated ? C.green : C.red, `${formatSigFigs(lb.eddyPct, 3)}%`);
      drawBarRow(sepY + 36, zh ? '銅損 I²R' : 'Copper', lb.copperPct, scaleL, s.txCopperThick !== false ? C.green : C.gold, `${formatSigFigs(lb.copperPct, 3)}%`);
      drawBarRow(sepY + 52, zh ? '漏磁損耗' : 'Leakage', lb.leakagePct, scaleL, s.txFluxClosed !== false ? C.green : C.violet, `${formatSigFigs(lb.leakagePct, 3)}%`);
      drawBarRow(sepY + 68, zh ? '磁滯損耗' : 'Hysteresis', lb.hysteresisPct, scaleL, s.txSoftIron !== false ? C.green : C.gold, `${formatSigFigs(lb.hysteresisPct, 3)}%`);
      return;
    }

    // 'grid' tab: End-to-end HV A.C. transmission schematic + baseline 10 kV vs current V comparison
    const narrowGrid = w < 340;
    ctx.fillStyle = C.text;
    ctx.font = '600 10.5px "Noto Sans HK", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      narrowGrid
        ? (zh ? '高壓輸電網（1 MW, 2 Ω）' : 'HV Grid (1 MW, 2 Ω)')
        : (zh ? '高壓輸電網因果圖（1 MW, R = 2 Ω）' : 'HV A.C. Grid Flow (1 MW, R = 2 Ω)'),
      10,
      15,
      Math.max(80, w - 20)
    );

    const midSchY = Math.round(h * 0.42);
    const padX = narrowGrid ? 10 : 14;
    const spanW = Math.max(200, w - padX * 2);
    const homeEffTxt = gCur.effPct >= 99.95 ? `${gCur.effPct.toFixed(2)}%` : `${formatSigFigs(gCur.effPct, 3)}%`;
    const nodeSpecs = [
      { f: 0.0, wf: 0.17, title: zh ? '發電廠' : 'Plant', sub: '1 MW', col: '#1e293b', stroke: C.gold },
      { f: 0.21, wf: 0.16, title: zh ? '升壓' : 'Step-Up', sub: `${s.s5VoltageKv} kV`, col: '#172554', stroke: C.cyan },
      { f: 0.63, wf: 0.16, title: zh ? '降壓' : 'Step-Dn', sub: '220 V', col: '#172554', stroke: C.cyan },
      { f: 0.83, wf: 0.17, title: zh ? '用戶' : 'Home', sub: homeEffTxt, col: '#0f2d25', stroke: C.green },
    ];
    const boxes = nodeSpecs.map((n) => {
      const nw = Math.max(narrowGrid ? 40 : 44, n.wf * spanW);
      const nx = padX + n.f * spanW;
      return { ...n, nx, nw };
    });
    // Ensure Step-Up right edge never squeezes the cable gap on narrow canvases
    const cX0 = boxes[1].nx + boxes[1].nw;
    const cX1 = boxes[2].nx;
    const cableGap = Math.max(24, cX1 - cX0);
    boxes.forEach((n) => {
      ctx.fillStyle = n.col;
      ctx.strokeStyle = n.stroke;
      ctx.lineWidth = 1.4;
      ctx.fillRect(n.nx, midSchY - 22, n.nw, 40);
      ctx.strokeRect(n.nx, midSchY - 22, n.nw, 40);
      ctx.fillStyle = C.text;
      ctx.font = narrowGrid ? 'bold 9px "Noto Sans HK", system-ui' : 'bold 9.5px "Noto Sans HK", system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(n.title, n.nx + n.nw / 2, midSchY - 5, n.nw - 4);
      ctx.fillStyle = n.stroke;
      ctx.font = narrowGrid ? '8.5px system-ui' : '9px system-ui';
      ctx.fillText(n.sub, n.nx + n.nw / 2, midSchY + 9, n.nw - 4);
    });
    // Cable line between actual clamped Step-Up & Step-Down edges
    const hot = Math.min(1, gCur.lossPct / 2.0);
    const cableCol = hot > 0.45 ? C.red : hot > 0.15 ? C.gold : C.cyan;
    ctx.strokeStyle = cableCol;
    ctx.lineWidth = 2.5 + hot * 2.5;
    ctx.beginPath();
    ctx.moveTo(cX0, midSchY - 2);
    ctx.lineTo(cX1, midSchY - 2);
    ctx.stroke();
    drawArrow2D(ctx, boxes[0].nx + boxes[0].nw, midSchY - 2, boxes[1].nx, midSchY - 2, C.gold, 1.5);
    drawArrow2D(ctx, boxes[2].nx + boxes[2].nw, midSchY - 2, boxes[3].nx, midSchY - 2, C.green, 1.5);
    ctx.fillStyle = cableCol;
    ctx.font = narrowGrid ? 'bold 8.5px system-ui' : 'bold 9.5px system-ui';
    ctx.textAlign = 'center';
    const cableLabel = narrowGrid
      ? `${formatSigFigs(gCur.I_line, 3)} A`
      : `I = ${formatSigFigs(gCur.I_line, 3)} A`;
    ctx.fillText(cableLabel, (cX0 + cX1) * 0.5, midSchY - 10, cableGap - 4);
    ctx.fillStyle = C.muted;
    ctx.font = narrowGrid ? '8px system-ui' : '9px system-ui';
    const lossLabel = narrowGrid
      ? `${formatSigFigs(gCur.P_loss, 3)} W`
      : `P_loss = ${formatSigFigs(gCur.P_loss, 3)} W`;
    ctx.fillText(lossLabel, (cX0 + cX1) * 0.5, midSchY + 14, cableGap - 4);

    // Bottom comparison bars (explicitly distinguishing baseline 10 kV vs current V!)
    const barTop = Math.round(h * 0.66);
    ctx.strokeStyle = C.grid;
    ctx.beginPath();
    ctx.moveTo(10, barTop - 8);
    ctx.lineTo(w - 10, barTop - 8);
    ctx.stroke();
    const drawGridRow = (y, label, val, col, txt) => {
      const bx = 92;
      const maxBw = Math.max(40, w - bx - 64);
      ctx.fillStyle = C.text;
      ctx.font = '10px "Noto Sans HK", system-ui';
      ctx.textAlign = 'left';
      ctx.fillText(label, 10, y + 8);
      ctx.fillStyle = '#162033';
      ctx.fillRect(bx, y, maxBw, 12);
      const rawW = (val / 2.5) * maxBw;
      ctx.fillStyle = col;
      ctx.fillRect(bx, y, Math.min(maxBw, Math.max(rawW > 0 ? 1.5 : 0, rawW)), 12);
      ctx.fillStyle = C.muted;
      ctx.textAlign = 'right';
      ctx.fillText(txt, w - 8, y + 8);
    };
    drawGridRow(barTop, zh ? '基準 10 kV' : 'Base 10 kV', gLo.lossPct, C.gold, `${formatSigFigs(gLo.lossPct, 3)}%`);
    drawGridRow(barTop + 18, zh ? `當前 ${s.s5VoltageKv} kV` : `Now ${s.s5VoltageKv} kV`, gCur.lossPct, C.cyan, `${formatSigFigs(gCur.lossPct, 3)}%`);
    return;
  }

  // S0 / S3 Motor Torque Curve τ(θ)
  const isPractical = s.machineBuild === 'practical';
  const params = {
    B: s.fieldB,
    I: s.motorCurrent,
    N: isPractical ? 60 : (s.simpleTurns || 4),
    poleType: isPractical ? 'curved' : 'flat',
    ringType: s.motorRingType,
    coilCount: isPractical ? 6 : 1,
    batteryReversed: s.batteryReversed,
    polesSwapped: s.polesSwapped,
    magnetEnabled: s.magnetEnabled,
    circuitClosed: s.circuitClosed,
    softIronCore: s.softIronCore,
  };
  const curve = sampleMotorTorqueCurve(params, 180);
  const cur = computeMotorState({ ...params, thetaRad: s.thetaRad });
  const ref4Turn = 4 * s.fieldB * (s.softIronCore ? 2.5 : 1) * Math.max(0.05, Math.abs(s.motorCurrent)) * 0.004;
  const scaleMax = Math.max(
    Math.abs(curve.maxTorque),
    Math.abs(curve.minTorque),
    isPractical ? cur.peakRefTorque * 0.4 : ref4Turn,
    1e-4
  );
  const midY = padT + gh / 2;
  const rippleLabel = curve.reversesSign
    ? zh
      ? '力矩曲線 τ(θ) · 紋波 N/A（反向力矩）'
      : 'Torque τ(θ) · Ripple N/A (Reversing)'
    : !curve.hasTorque || curve.ripplePct === null
    ? zh
      ? '力矩曲線 τ(θ) · 紋波 N/A（零力矩）'
      : 'Torque τ(θ) · Ripple N/A (Zero Torque)'
    : zh
    ? `力矩曲線 τ(θ) · 紋波 ${formatSigFigs(curve.ripplePct, 3)}%`
    : `Torque τ(θ) · Ripple ${formatSigFigs(curve.ripplePct, 3)}%`;
  drawTitle(ctx, rippleLabel);
  drawAxes(midY);

  // Average torque dashed line
  const avgY = midY - (curve.avgTorque / scaleMax) * (gh * 0.44);
  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = 'rgba(16,185,129,0.65)';
  ctx.beginPath();
  ctx.moveTo(padL, avgY);
  ctx.lineTo(padL + gw, avgY);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle =
    !s.magnetEnabled || !s.circuitClosed
      ? '#64748b'
      : s.motorRingType === 'direct' || s.motorRingType === 'slip'
      ? C.red
      : C.violet;
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  curve.points.forEach((pt, i) => {
    const x = padL + (pt.deg / 360) * gw;
    const y = midY - (pt.torque / scaleMax) * (gh * 0.44);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  const deg = (normalizeAngleRad(s.thetaRad) * 180) / Math.PI;
  const cxPos = padL + (deg / 360) * gw;
  const cyPos = midY - (cur.torque / scaleMax) * (gh * 0.44);
  ctx.fillStyle = C.gold;
  ctx.beginPath();
  ctx.arc(cxPos, cyPos, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = C.muted;
  ctx.font = '9.5px system-ui';
  ctx.textAlign = 'right';
  ctx.fillText(`${formatSigFigs(scaleMax * 1e3, 3)} mN m`, padL - 5, padT + 7);
  ctx.textAlign = 'center';
  ctx.fillText('0°', padL, h - 6);
  ctx.fillText('90°', padL + gw * 0.25, h - 6);
  ctx.fillText('180°', padL + gw * 0.5, h - 6);
  ctx.fillText('270°', padL + gw * 0.75, h - 6);
  ctx.fillText('360°', padL + gw, h - 6);
}
