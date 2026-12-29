// Main application wiring for HKDSE E&M 3D Cutaway Lab (Motor & AC/DC Generator V2).
// Connects EmSceneEngine, SSOT emPhysics, synced 2D plots, SessionStateStack, Tour, POE Quiz,
// and exposes window.__app, window.__sim, and window.__ready.

import {
  normalizeAngleRad,
  computeStraightWireB,
  computeCircularCoilCenterB,
  computeSolenoidB,
  computeWireForce,
  computeCatapultNull,
  computeParallelWires,
  computeChargeForce,
  computeMotorState,
  sampleMotorTorqueCurve,
  computeGeneratorState,
  computeEddyComparison,
  computeTransformer,
  computeGridTransmission,
  checkNumericAnswer,
  formatSigFigs,
  formatAutoPrefix,
} from './emPhysics.js';
import { EmSceneEngine } from './sceneFactory.js?v=20261229b';
import { renderCrossSection2D, renderGraph2D, syncCanvas2DSize } from './plots2d.js?v=20261229b';
import {
  createInitialState,
  saveLang,
  saveQuizProgress,
  clearQuizProgress,
  resetStationSci,
  SessionStateStack,
  applyAllowlistedDeepLinks,
} from './stateManager.js';
import {
  STATIONS,
  UI_COPY,
  PART_INFO,
  PRESETS,
  TOUR_CHAPTERS,
  QUIZ_QUESTIONS,
  STUDY_CONTENT,
} from './i18nData.js?v=20261229b';
import { TourAudioMaster, AUDIO_STATES } from './tourAudio.js?v=20261229b';
import { TOUR_CHOREOGRAPHY, evaluateTourCue } from './tourChoreography.js?v=20261229b';

// Camera presets per station
const CAM_PRESETS = {
  machine: {
    iso: { pos: [2.85, 2.05, 4.35], target: [0, 0, 0.1] },
    front: { pos: [0, 0.12, 4.75], target: [0, 0, 0] },
    comm: { pos: [1.55, 0.85, 2.35], target: [0, 0, 0.6] },
    back: { pos: [-2.15, 1.45, -3.55], target: [0, 0, -0.5] },
  },
  s1: { pos: [2.6, 2.0, 3.8], target: [0, 0, 0] },
  s1Wire: { pos: [0.65, 2.85, 3.35], target: [0, 0.14, 0] },
  s2: { pos: [2.4, 1.85, 3.9], target: [0, 0, 0] },
  s2ParallelTop: { pos: [1.35, 3.65, 2.55], target: [0.0, 0.15, -0.05] },
  s2Charge: { pos: [2.45, 3.25, 3.35], target: [0, -0.05, 0] },
  s5: { pos: [3.05, 1.95, 4.45], target: [0, -0.14, 0.08] },
};

const CAM_EXPLODED = {
  iso: { pos: [9.8, 4.9, 8.0], target: [0, 0.25, 0.35] },
  front: { pos: [0, 0.55, 11.4], target: [0, 0.25, 0.55] },
  comm: { pos: [2.9, 1.35, 5.4], target: [0, 0, 3.52] },
  back: { pos: [-6.4, 3.5, -9.2], target: [0, 0.25, -0.8] },
};

function getMachineCamForExplode(camName, explodeT) {
  const base = CAM_PRESETS.machine[camName] || CAM_PRESETS.machine.iso;
  const exp = CAM_EXPLODED[camName] || CAM_EXPLODED.iso;
  // Match Exploder stage-0 smoothstep curve (completes by t = 2/3) so outer shells never crop mid-drag
  const raw = Math.max(0, Math.min(1, (Number(explodeT) || 0) / (2 / 3)));
  const e = raw * raw * (3 - 2 * raw);
  const lerpArr = (a, b) => a.map((v, i) => v + (b[i] - v) * e);
  return {
    pos: lerpArr(base.pos, exp.pos),
    target: lerpArr(base.target, exp.target),
  };
}

function getAllowedCamPresets(station = state.station, s1Mode = state.sci.s1Mode, s2Mode = state.sci.s2Mode) {
  if (station === 1 && s1Mode === 'wire') {
    return ['iso', 'front', 'paper-front', 'paper-back'];
  }
  if (station === 2 && s2Mode === 'parallel') {
    return ['iso', 'top-proof', 'front'];
  }
  if (station === 0 || station === 3 || station === 4) {
    return ['iso', 'front', 'comm', 'back'];
  }
  return ['iso', 'front'];
}

function getStageAspect() {
  const rect = typeof dom !== 'undefined' && dom.stage3d ? dom.stage3d.getBoundingClientRect() : null;
  if (rect && rect.width > 0 && rect.height > 0) return rect.width / rect.height;
  return window.innerWidth / Math.max(1, window.innerHeight);
}

function isPortraitStage() {
  return getStageAspect() < 0.95;
}

function applyPortraitFraming(cam, station, camName, explodeT) {
  const aspect = getStageAspect();
  if (aspect >= 0.95) return cam;
  const isParTop = station === 2 && state.sci.s2Mode === 'parallel' && camName === 'top-proof';
  const target = (station === 0 && camName === 'iso' && explodeT < 0.15)
    ? [0, -0.1, 0]
    : cam.target;
  const scale = isParTop
    ? Math.min(2.25, Math.max(1.35, 1.24 / Math.max(0.52, aspect)))
    : Math.min(1.52, Math.max(1.18, 0.96 / Math.max(0.55, aspect)));
  const pos = target.map((tVal, i) => tVal + (cam.pos[i] - tVal) * scale);
  return { pos, target, up: cam.up || [0, 1, 0] };
}

function getCameraForStation(station, camName = 'iso', explodeT = 0) {
  const ex = Math.max(0, Math.min(1, Number(explodeT) || 0));
  const lerpArr = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  let cam;
  if (station === 0) {
    if (camName === 'iso') {
      const hero = { pos: [3.2, 2.0, 4.65], target: [-0.5, -0.1, 0] };
      const raw = Math.max(0, Math.min(1, ex / (2 / 3)));
      const e = raw * raw * (3 - 2 * raw);
      cam = {
        pos: lerpArr(hero.pos, CAM_EXPLODED.iso.pos, e),
        target: lerpArr(hero.target, CAM_EXPLODED.iso.target, e),
        up: [0, 1, 0],
      };
    } else {
      cam = { ...getMachineCamForExplode(camName, ex), up: [0, 1, 0] };
    }
  } else if (station === 3 || station === 4) {
    cam = { ...getMachineCamForExplode(camName, ex), up: [0, 1, 0] };
  } else if (station === 5) {
    if (camName === 'front') {
      cam = { pos: [0, 0.35, 4.8 + ex * 1.4], target: [0, 0, 0], up: [0, 1, 0] };
    } else {
      cam = {
        pos: lerpArr(CAM_PRESETS.s5.pos, [4.35, 2.40, 5.85], ex),
        target: lerpArr(CAM_PRESETS.s5.target, [0, -0.10, 0.05], ex),
        up: [0, 1, 0],
      };
    }
  } else if (station === 1 && state.sci.s1Mode === 'wire' && camName === 'paper-front') {
    cam = { pos: [0, 4.05, 0.001], target: [0, 0, 0], up: [0, 0, -1] };
  } else if (station === 1 && state.sci.s1Mode === 'wire' && camName === 'paper-back') {
    cam = { pos: [0, -4.05, 0.001], target: [0, 0, 0], up: [0, 0, -1] };
  } else if (station === 2 && state.sci.s2Mode === 'parallel' && camName === 'top-proof') {
    cam = { pos: CAM_PRESETS.s2ParallelTop.pos, target: CAM_PRESETS.s2ParallelTop.target, up: [0, 1, 0] };
  } else if (camName === 'front') {
    if (station === 2 && state.sci.s2Mode === 'wire') {
      cam = { pos: [0, 0.12, 4.4], target: [0, 0, 0], up: [0, 1, 0] };
    } else {
      cam = { pos: [0, 0.35, 4.4], target: [0, 0, 0], up: [0, 1, 0] };
    }
  } else if (station === 2 && state.sci.s2Mode === 'charge') {
    cam = { pos: CAM_PRESETS.s2Charge.pos, target: CAM_PRESETS.s2Charge.target, up: [0, 1, 0] };
  } else {
    const base =
      station === 1
        ? (state.sci.s1Mode === 'wire' ? CAM_PRESETS.s1Wire : CAM_PRESETS.s1)
        : CAM_PRESETS.s2;
    cam = { pos: base.pos, target: base.target, up: [0, 1, 0] };
  }
  return applyPortraitFraming(cam, station, camName, ex);
}

function getTourCameraForStation(station, camName = 'iso', explodeT = 0) {
  if ((station === 0 || station === 3 || station === 4) && camName === 'iso') {
    const ex = Math.max(0, Math.min(1, Number(explodeT) || 0));
    const raw = Math.max(0, Math.min(1, ex / (2 / 3)));
    const e = raw * raw * (3 - 2 * raw);
    const lerpArr = (a, b) => a.map((v, i) => v + (b[i] - v) * e);
    const base = station === 0
      ? { pos: [3.85, 2.35, 5.55], target: [-0.25, -0.48, 0] }
      : { pos: [2.85, 2.05, 4.35], target: [0, -0.35, 0.10] };
    const exp = { pos: [10.4, 4.9, 8.6], target: [0, -0.32, 0.35] };
    return applyPortraitFraming(
      { pos: lerpArr(base.pos, exp.pos), target: lerpArr(base.target, exp.target), up: [0, 1, 0] },
      station,
      camName,
      ex
    );
  }
  return getCameraForStation(station, camName, explodeT);
}

const state = createInitialState();
applyAllowlistedDeepLinks(state);
const stateStack = new SessionStateStack();

let motorOmega = 0; // dynamic angular speed for S3 motor (rad/s visual integration)
let gapKickActive = false;
let tourEnded = false;
let tourScrubbing = false;
let tourAudio = null; // Initialized after DOM/UI helpers are ready
let tourActiveCueIdx = -1;
let tourUserOrbited = false;
let tourLastCamKey = null;
let tourLastCueKey = '';
let tourLastLerpExplode = null;
let tourMarkersKey = '';
let s0MobileExpanded = false;
let s0Dismissed = false;
let toastTimer = null;
let toastUndoFn = null;
let lastShortcutsFocused = null;
let _lastLayerPortrait = null;
let _lastSrMsg = '';
let _cachedMetricsKey = '';
let _cachedBannerKey = '';
let _cachedBadgeText = '';
let _cachedS1SubHtml = '';
let _cachedTorqueCurveKey = '';
let _cachedTorqueCurveVal = null;
let lastPortraitMode = false;
let lastQuizFocused = null;
let quizDemoActive = false;
let lastFrameMs = performance.now();
let rafId = null;

// DOM refs
const $ = (id) => document.getElementById(id);
const dom = {
  appShell: $('appShell'),
  workspace: $('workspace'),
  stage3d: $('stage3d'),
  stage2d: $('stage2d'),
  glCanvas: $('gl3d'),
  labelsOverlay: $('labelsOverlay'),
  cross2d: $('cross2d'),
  graph2d: $('graph2d'),
  stationTabs: $('stationTabs'),
  mobileStationSelect: $('mobileStationSelect'),
  brandTitle: $('brandTitle'),
  brandSub: $('brandSub'),
  btnAssumpInfo: $('btnAssumpInfo'),
  assumpPopover: $('assumpPopover'),
  assumpPopStation: $('assumpPopStation'),
  btnAssumpClose: $('btnAssumpClose'),
  assumptionText: $('assumptionText'),
  stageBadge: $('stageBadge'),
  camHud: document.querySelector('.cam-hud'),
  btnCamMenu: $('btnCamMenu'),
  camMenuLabel: $('camMenuLabel'),
  s0Overlay: $('s0Overlay'),
  btnS0Close: $('btnS0Close'),
  btnS0Reopen: $('btnS0Reopen'),
  s0Title: $('s0Title'),
  btnS0Toggle: $('btnS0Toggle'),
  s0Lead: $('s0Lead'),
  s0Chain: $('s0Chain'),
  s0RuleHint: $('s0RuleHint'),
  s0Excluded: $('s0Excluded'),
  btnS0Motor: $('btnS0Motor'),
  btnS0Gen: $('btnS0Gen'),
  mobileCaption: $('mobileCaption'),
  mobile2dSwitch: $('mobile2dSwitch'),
  btnLang: $('btnLang'),
  btnTour: $('btnTour'),
  btnQuiz: $('btnQuiz'),
  btnTeacher: $('btnTeacher'),
  btnTheatre: $('btnTheatre'),
  theatreLabel: $('theatreLabel'),
  btnDrawerToggle: $('btnDrawerToggle'),
  btnDrawerSize: $('btnDrawerSize'),
  btnDrawerClose: $('btnDrawerClose'),
  btnMobileQuiz: $('btnMobileQuiz'),
  btnMobileTeacher: $('btnMobileTeacher'),
  drawerBackdrop: $('drawerBackdrop'),
  sidePanel: $('sidePanel'),
  sideTabBar: $('sideTabBar'),
  sidePaneControls: $('sidePaneControls'),
  sidePaneStudy: $('sidePaneStudy'),
  sidePanePresets: $('sidePanePresets'),
  btnCollapseSide: $('btnCollapseSide'),
  telemetryHeading: $('telemetryHeading'),
  telemetryTag: $('telemetryTag'),
  telemetryGrid: $('telemetryGrid'),
  modeBanner: $('modeBanner'),
  stationControls: $('stationControls'),
  inspectorBlock: $('inspectorBlock'),
  partTag: $('partTag'),
  partPicker: $('partPicker'),
  partInspectorBody: $('partInspectorBody'),
  studyDrawer: $('studyDrawer'),
  studyDrawerSummary: $('studyDrawerSummary'),
  studyDrawerBody: $('studyDrawerBody'),
  presetGrid: $('presetGrid'),
  transportLeft: document.querySelector('.transport-left'),
  speedControl: document.querySelector('.speed-control'),
  btnPlay: $('btnPlay'),
  playIcon: $('playIcon'),
  playLabel: $('playLabel'),
  btnReset: $('btnReset'),
  speedSelect: $('speedSelect'),
  btnMobile2D: $('btnMobile2D'),
  btnMobileLayers: $('btnMobileLayers'),
  transportToggles: document.querySelector('.transport-toggles'),
  btnTogLabels: $('btnTogLabels'),
  btnTogVectors: $('btnTogVectors'),
  btnTogBField: $('btnTogBField'),
  btnTogHand: $('btnTogHand'),
  btnTogEco: $('btnTogEco'),
  btnShortcuts: $('btnShortcuts'),
  shortcutsBackdrop: $('shortcutsBackdrop'),
  shortcutsTitle: $('shortcutsTitle'),
  btnShortcutsClose: $('btnShortcutsClose'),
  toastBar: $('toastBar'),
  toastText: $('toastText'),
  btnToastUndo: $('btnToastUndo'),
  srStatus: $('srStatus'),
  tourBar: $('tourBar'),
  tourCueBadge: $('tourCueBadge'),
  tourHeading: $('tourHeading'),
  tourStepBadge: $('tourStepBadge'),
  tourTimeText: $('tourTimeText'),
  tourChapterDots: $('tourChapterDots'),
  tourProgress: $('tourProgress'),
  tourProgressMarkers: $('tourProgressMarkers'),
  tourTitle: $('tourTitle'),
  tourSubtitle: $('tourSubtitle'),
  tourAudioNote: $('tourAudioNote'),
  tourProgressFill: $('tourProgressFill'),
  btnTourMute: $('btnTourMute'),
  btnTourMuteIcon: $('btnTourMuteIcon'),
  btnTourMuteText: $('btnTourMuteText'),
  btnTourPrev: $('btnTourPrev'),
  btnTourPlay: $('btnTourPlay'),
  btnTourPlayIcon: $('btnTourPlayIcon'),
  btnTourPlayText: $('btnTourPlayText'),
  btnTourNext: $('btnTourNext'),
  btnTourReplay: $('btnTourReplay'),
  btnTourChapters: $('btnTourChapters'),
  btnTour2D: $('btnTour2D'),
  btnTourClose: $('btnTourClose'),
  quizBackdrop: $('quizBackdrop'),
  quizModal: $('quizModal'),
  quizHeading: $('quizHeading'),
  quizScoreText: $('quizScoreText'),
  quizList: $('quizList'),
  btnQuizTeacher: $('btnQuizTeacher'),
  btnQuizClose: $('btnQuizClose'),
  btnQuizRetryWrong: $('btnQuizRetryWrong'),
  btnQuizClearAll: $('btnQuizClearAll'),
  btnReturnQuiz: $('btnReturnQuiz'),
  returnQuizText: $('returnQuizText'),
  paperBackBanner: $('paperBackBanner'),
  btnQuizReveal3D: $('btnQuizReveal3D'),
  quizReveal3DText: $('quizReveal3DText'),
  s5PlotTabs: $('s5PlotTabs'),
};

const engine = new EmSceneEngine(dom.glCanvas, dom.labelsOverlay, {
  onPickPart: (partId) => {
    state.learn.selectedPart = partId;
    renderInspector();
    if (partId && !state.learn.tourOpen) setSideTab('study');
    updateMobileCaption(partId);
  },
  onHoverPart: (partId) => {
    if (isPortraitMobile() && partId) {
      updateMobileCaption(partId);
    }
  },
  onUserOrbitStart: () => {
    if (state.learn.tourOpen) tourUserOrbited = true;
  },
});

engine.onS1ProbeDrag = (rM, phiRad) => {
  state.sci.s1Radius = rM;
  state.sci.s1ProbePhi = phiRad;
  const sl = document.getElementById('ctrlS1Radius');
  const vl = document.getElementById('ctrlS1RadiusVal');
  if (sl && document.activeElement !== sl) sl.value = String(rM);
  if (vl) vl.textContent = `${formatSigFigs(rM * 100, 3)} cm`;
  updateTelemetry();
};

// Helper: copy shortcut & responsive/UI helpers
const t = (key) => (UI_COPY[state.prefs.lang] || UI_COPY.zh)[key] || key;
const isZh = () => state.prefs.lang === 'zh';

function isPortraitMobile() {
  return window.innerWidth <= 680 && (window.innerHeight > 460 || window.innerHeight >= window.innerWidth);
}

function isDrawerMode() {
  return window.innerWidth <= 960 && window.innerHeight > 460;
}

function announceSr(text) {
  if (!dom.srStatus || !text || text === _lastSrMsg) return;
  _lastSrMsg = text;
  dom.srStatus.textContent = text;
}

function showToast(msg, onUndo) {
  if (!dom.toastBar || !dom.toastText) return;
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  toastUndoFn = typeof onUndo === 'function' ? onUndo : null;
  dom.toastText.textContent = msg;
  if (dom.btnToastUndo) {
    dom.btnToastUndo.classList.toggle('hidden', !toastUndoFn);
    dom.btnToastUndo.textContent = t('btnUndo');
  }
  dom.toastBar.classList.remove('hidden');
  toastTimer = setTimeout(() => {
    dom.toastBar.classList.add('hidden');
    toastUndoFn = null;
    toastTimer = null;
  }, 6000);
}

function setSideTab(tab) {
  const valid = tab === 'study' || tab === 'presets' ? tab : 'controls';
  state.pres.sideTab = valid;
  if (dom.sideTabBar) {
    dom.sideTabBar.querySelectorAll('.side-tab').forEach((btn) => {
      const active = btn.getAttribute('data-sidetab') === valid;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }
  if (dom.sidePaneControls) dom.sidePaneControls.classList.toggle('hidden', valid !== 'controls');
  if (dom.sidePaneStudy) dom.sidePaneStudy.classList.toggle('hidden', valid !== 'study');
  if (dom.sidePanePresets) dom.sidePanePresets.classList.toggle('hidden', valid !== 'presets');
}

function setMobile2dTab(tab) {
  const valid = tab === 'cross' ? 'cross' : 'graph';
  state.pres.mobile2dTab = valid;
  document.body.classList.toggle('m2d-show-cross', valid === 'cross');
  if (dom.mobile2dSwitch) {
    dom.mobile2dSwitch.querySelectorAll('.m2d-tab').forEach((btn) => {
      const active = btn.getAttribute('data-m2d') === valid;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }
  resizeAll();
}

function setDrawerDetent(detent) {
  const valid = detent === 'full' ? 'full' : 'half';
  state.pres.drawerDetent = valid;
  if (dom.sidePanel) dom.sidePanel.classList.toggle('drawer-full', valid === 'full');
  document.body.classList.toggle('drawer-half', Boolean(state.pres.drawerOpen && isDrawerMode() && valid !== 'full'));
  if (dom.btnDrawerSize) {
    dom.btnDrawerSize.textContent = valid === 'full' ? t('btnDrawerHalf') : t('btnDrawerExpand');
    dom.btnDrawerSize.setAttribute('aria-pressed', valid === 'full' ? 'true' : 'false');
  }
}

function syncSideCollapseUI() {
  const collapsed = Boolean(state.pres.sideCollapsed);
  if (dom.workspace) dom.workspace.classList.toggle('side-collapsed', collapsed);
  if (dom.btnCollapseSide) {
    const lbl = collapsed ? t('sidePanelExpand') : t('sidePanelCollapse');
    dom.btnCollapseSide.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    dom.btnCollapseSide.title = lbl;
    dom.btnCollapseSide.setAttribute('aria-label', lbl);
  }
}

function syncShortcutsCopy() {
  if (!dom.shortcutsBackdrop) return;
  const zh = isZh();
  if (dom.shortcutsTitle) dom.shortcutsTitle.textContent = zh ? '鍵盤快捷鍵' : 'Keyboard Shortcuts';
  if (dom.btnShortcutsClose) dom.btnShortcutsClose.setAttribute('aria-label', zh ? '關閉快捷鍵說明' : 'Close keyboard shortcuts');
  const descs = zh
    ? [
        '切換 S0–S5 學習站',
        '暫停／播放（導覽時控音軌）',
        '暫停時微調轉子角度 ±5°',
        '循環切換鏡頭視角',
        '開關劇院全屏模式',
        '顯示此快捷鍵表',
        '關閉彈窗／導覽／劇院',
      ]
    : [
        'Switch to Stations S0–S5',
        'Pause / Play (audio during tour)',
        'Nudge coil angle ±5° when paused',
        'Cycle camera presets',
        'Toggle Theatre fullscreen mode',
        'Show this shortcuts dialog',
        'Close modal / tour / theatre',
      ];
  dom.shortcutsBackdrop.querySelectorAll('.sc-row span').forEach((el, idx) => {
    if (descs[idx]) el.textContent = descs[idx];
  });
}

function setShortcutsOpen(open) {
  if (!dom.shortcutsBackdrop) return;
  const next = Boolean(open);
  if (next) {
    syncShortcutsCopy();
    lastShortcutsFocused = document.activeElement;
    setAssumpOpen(false);
    dom.shortcutsBackdrop.classList.remove('hidden');
    if (dom.btnShortcutsClose) dom.btnShortcutsClose.focus();
  } else {
    dom.shortcutsBackdrop.classList.add('hidden');
    if (lastShortcutsFocused && typeof lastShortcutsFocused.focus === 'function') {
      lastShortcutsFocused.focus();
      lastShortcutsFocused = null;
    }
  }
}

function updateAssumpCopy() {
  if (!dom.assumpPopStation) return;
  const zh = isZh();
  const byStation = zh
    ? {
        0: 'S0 總覽：展示實務摩打半剖結構，爆炸與切面只改變視覺排列，不影響物理模型。',
        1: 'S1 電生磁：假設無限長直導線與長螺線管；軟鐵芯 μᵣ = 200 為非飽和教學示意倍數。',
        2: 'S2 磁生力：平行導線長度取 L = 0.50 m；運動電荷速度固定 v = 2.00×10⁶ m s⁻¹。',
        3: 'S3 直流摩打：實務 6 組線圈＋弧形磁極之 2.5× 磁通集中與反電動勢 kE = 0.08 僅作示意。',
        4: 'S4 發電機：實務弧形磁極之 Φ₀ 為單相近似參考，換向輸出取多相包絡。',
        5: 'S5 變壓器／電網：渦流 100 W 基準獨立於負載功率；高壓輸電網固定 P = 1 MW、R = 2 Ω。',
      }
    : {
        0: 'S0 Overview: Practical motor cutaway; explode & slice modes only change visual arrangement.',
        1: 'S1 B-Field: Ideal infinite wire/solenoid; soft-iron μᵣ = 200 is illustrative only.',
        2: 'S2 Force: Parallel wire length L = 0.50 m; moving charge speed v = 2.00×10⁶ m s⁻¹.',
        3: 'S3 DC Motor: 2.5× flux boost and back-e.m.f. kE = 0.08 on practical 6-coil model are illustrative.',
        4: 'S4 Generator: Curved-pole Φ₀ is a single-coil sinusoidal approx; DC output shows multi-phase envelope.',
        5: 'S5 Transformer/Grid: 100 W eddy baseline is independent of load power; HV grid fixes P = 1 MW, R = 2 Ω.',
      };
  dom.assumpPopStation.textContent = byStation[state.station] || byStation[0];
}

function setAssumpOpen(open) {
  const next = Boolean(open);
  if (next) updateAssumpCopy();
  if (dom.assumpPopover) dom.assumpPopover.classList.toggle('hidden', !next);
  if (dom.btnAssumpInfo) dom.btnAssumpInfo.setAttribute('aria-expanded', next ? 'true' : 'false');
}

function syncSpeedControlPlacement() {
  if (!dom.speedControl || !dom.transportToggles || !dom.transportLeft || !dom.btnReset) return;
  if (isPortraitMobile()) {
    const sep = dom.transportToggles.querySelector('.transport-sep');
    if (dom.speedControl.parentElement !== dom.transportToggles) {
      dom.transportToggles.insertBefore(dom.speedControl, sep || dom.btnTogEco || null);
    }
  } else if (dom.speedControl.parentElement !== dom.transportLeft) {
    dom.transportLeft.insertBefore(dom.speedControl, dom.btnReset.nextSibling);
  }
}

function getAvailableLayers() {
  const st = state.station;
  const s = state.sci;
  const p = state.pres;
  const labels = st === 5
    ? true
    : st === 2
      ? s.s2Mode === 'parallel'
      : st === 1
        ? false
        : st === 0
          ? (p.viewMode !== 'exterior' && p.explode >= 0.15)
          : (p.viewMode !== 'exterior');
  const vectors = st >= 1 && st <= 4;
  const hand = st === 1 || st === 3 || st === 4 || (st === 2 && (s.s2Mode === 'wire' || s.s2Mode === 'parallel'));
  return { labels, vectors, bfield: true, hand };
}

function updateLayerAvailability() {
  const avail = getAvailableLayers();
  const apply = (btn, ok) => {
    if (!btn) return;
    btn.disabled = !ok;
    btn.title = ok ? '' : t('layerNotAvail');
  };
  apply(dom.btnTogLabels, avail.labels);
  apply(dom.btnTogVectors, avail.vectors);
  apply(dom.btnTogBField, avail.bfield);
  apply(dom.btnTogHand, avail.hand);
}

function syncResponsiveChipLabels() {
  const port = isPortraitMobile();
  const quizLbl = dom.btnQuiz ? dom.btnQuiz.querySelector('.chip-lbl') : null;
  if (quizLbl) quizLbl.textContent = port ? t('btnQuizShort') : t('btnQuiz');
  const tourLbl = dom.btnTour ? dom.btnTour.querySelector('.chip-lbl') : null;
  if (tourLbl) tourLbl.textContent = t('btnTour');
  if (dom.theatreLabel) {
    dom.theatreLabel.textContent = state.pres.theatreMode
      ? t('btnExitTheatre')
      : (port ? t('btnTheatreShort') : t('btnTheatre'));
  }
}

function syncS0TitleText() {
  if (!dom.s0Title) return;
  dom.s0Title.textContent = isPortraitMobile() ? t('s0TitleShort') : t('s0Title');
}

function syncHtmlLang() {
  document.documentElement.lang = isZh() ? 'zh-HK' : 'en';
  document.title = isZh()
    ? 'HKDSE E&M 3D 實物剖析室 — 可拆解摩打與發電機'
    : 'HKDSE E&M 3D Cutaway Lab — Real Motor & Generator';
}

function updateStaticCopy() {
  syncHtmlLang();
  const zh = isZh();
  dom.brandTitle.textContent = t('brandTitle');
  dom.brandSub.textContent = t('brandSub');
  dom.btnLang.textContent = zh ? 'EN' : '中文';
  document.querySelectorAll('[data-copy]').forEach((el) => {
    const key = el.getAttribute('data-copy');
    if (key) el.textContent = t(key);
  });
  dom.telemetryHeading.textContent = zh ? '即時物理讀數 (3 sf)' : 'Live Readouts (3 sf)';
  dom.returnQuizText.textContent = zh ? '返回小測' : 'Return to Quiz';

  // Localize static aria-labels & titles
  const setAttr = (el, attr, val) => { if (el) el.setAttribute(attr, val); };
  setAttr(dom.mobileStationSelect, 'aria-label', zh ? '選擇電磁學學習站' : 'Select E&M learning station');
  setAttr(dom.stationTabs, 'aria-label', zh ? '電磁學學習站' : 'E&M learning stations');
  setAttr(dom.btnLang, 'aria-label', zh ? '切換語言' : 'Switch language');
  setAttr(dom.btnTour, 'aria-label', zh ? '語音導覽' : 'Voice-guided tour');
  setAttr(dom.btnQuiz, 'aria-label', zh ? 'POE 診斷小測' : 'POE diagnostic quiz');
  setAttr(dom.btnTeacher, 'aria-label', t('btnTeacher'));
  setAttr(dom.btnTheatre, 'aria-label', state.pres.theatreMode ? t('btnExitTheatre') : t('btnTheatre'));
  setAttr(dom.btnAssumpInfo, 'aria-label', zh ? '查看模型假設' : 'View model assumptions');
  setAttr(dom.btnAssumpClose, 'aria-label', zh ? '關閉假設說明' : 'Close model assumptions');
  setAttr(dom.btnS0Close, 'aria-label', zh ? '收起總覽卡' : 'Dismiss overview card');
  setAttr(dom.btnShortcuts, 'aria-label', zh ? '鍵盤快捷鍵說明' : 'Keyboard shortcuts');
  setAttr(dom.btnShortcuts, 'title', zh ? '鍵盤快捷鍵 (?)' : 'Keyboard shortcuts (?)');
  setAttr(dom.btnQuizClose, 'aria-label', zh ? '關閉小測' : 'Close quiz');
  setAttr(dom.btnTourClose, 'aria-label', zh ? '關閉導覽' : 'Close tour');
  setAttr(dom.btnTourPrev, 'aria-label', t('tourPrev'));
  setAttr(dom.btnTourNext, 'aria-label', t('tourNext'));
  setAttr(dom.btnTourReplay, 'aria-label', t('tourReplay'));
  setAttr(dom.btnTourPlay, 'aria-label', zh ? '暫停或播放導覽' : 'Pause or play tour');
  setAttr(dom.btnTourMute, 'aria-label', zh ? '靜音或開啟旁白' : 'Mute or unmute narration');
  setAttr(dom.btnTourChapters, 'aria-label', zh ? '開啟章節選單' : 'Open chapter menu');
  setAttr(dom.btnTour2D, 'aria-label', zh ? '切換 2D 圖表' : 'Toggle 2D plots');
  setAttr(dom.tourProgress, 'aria-label', zh ? '導覽進度' : 'Tour progress');
  setAttr(dom.tourSubtitle, 'title', zh ? '點擊展開完整字幕' : 'Tap to expand full subtitle');
  setAttr(dom.btnMobile2D, 'aria-label', zh ? '切換 2D 圖表' : 'Toggle 2D plots');
  setAttr(dom.btnMobileLayers, 'aria-label', zh ? '圖層設定' : 'Layer options');
  setAttr(dom.btnDrawerToggle, 'aria-label', t('btnControlsFull'));
  setAttr(dom.speedSelect, 'aria-label', t('speedLabel'));
  setAttr(dom.partPicker, 'aria-label', zh ? '選擇 3D 零件' : 'Select 3D part');
  setAttr(dom.camHud, 'aria-label', zh ? '鏡頭視角' : 'Camera presets');
  setAttr(dom.btnCamMenu, 'aria-label', zh ? '鏡頭視角選單' : 'Camera presets menu');

  _lastLayerPortrait = isPortraitMobile();
  syncResponsiveChipLabels();
  syncS0TitleText();
  syncShortcutsCopy();
  syncSideCollapseUI();
  updateAssumpCopy();
  if (dom.btnDrawerSize) {
    dom.btnDrawerSize.textContent = state.pres.drawerDetent === 'full' ? t('btnDrawerHalf') : t('btnDrawerExpand');
  }

  // S0 card copy & full 5-station causal map (S1→S5)
  dom.s0Lead.textContent = t('s0Lead');
  dom.s0RuleHint.textContent = t('s0RuleHint');
  dom.s0Excluded.textContent = t('s0Excluded');
  dom.s0Chain.innerHTML = '';
  const nodes = [
    { st: 1, code: 'S1', zh: '電生磁', en: 'I → B' },
    { st: 2, code: 'S2', zh: '磁生力', en: 'B+I → F' },
    { st: 3, code: 'S3', zh: '摩打', en: 'Motor' },
    { st: 4, code: 'S4', zh: '發電機', en: 'AC · DC' },
    { st: 5, code: 'S5', zh: '變壓·電網', en: 'Tx · Grid' },
  ];
  for (const n of nodes) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 's0-node';
    btn.innerHTML = `<strong>${n.code}</strong><span>${zh ? n.zh : n.en}</span>`;
    btn.addEventListener('click', () => setStation(n.st));
    dom.s0Chain.appendChild(btn);
  }

  // Labels & tour static copy
  dom.tourHeading.textContent = t('tourHeading');
  dom.tourAudioNote.textContent = t('tourAudioNote');
  if (dom.btnS0Toggle) {
    dom.btnS0Toggle.textContent = s0MobileExpanded ? t('s0Collapse') : t('s0Expand');
  }
  syncQuizHeadingText();
  syncMobile2DLabel();
  syncTourButtonIconsAndLabels();

  renderStationTabs();
  renderPresetButtons();
  renderStationControls();
  populatePartPicker();
  renderInspector();
  renderStudyDrawer();
  refreshEngineLabels();
  syncCamHudUI();
  syncS5PlotTabsUI();
  updateTransportUI();
  updateTourUI();
  syncPaperBackState();
  syncQuizRevealUI();
  if (state.learn.quizOpen) renderQuiz();
  updateTelemetry();
}

function syncQuizHeadingText() {
  if (!dom.quizHeading) return;
  const full = t('quizHeading');
  const idx = full.indexOf('（');
  const idxEn = full.indexOf(' (');
  const splitAt = idx >= 0 ? idx : idxEn;
  if (splitAt > 0) {
    dom.quizHeading.innerHTML = `${full.slice(0, splitAt)}<span class="quiz-head-meta">${full.slice(splitAt)}</span>`;
  } else {
    dom.quizHeading.textContent = full;
  }
}

function syncMobile2DLabel() {
  if (!dom.btnMobile2D) return;
  const span = dom.btnMobile2D.querySelector('[data-copy="mobile2D"]');
  const txt = state.pres.mobile2dOpen ? t('mobile2DClose') : t('mobile2D');
  if (span) span.textContent = txt;
  else dom.btnMobile2D.textContent = txt;
}

function syncS5PlotTabsUI() {
  if (!dom.s5PlotTabs) return;
  const show = state.station === 5;
  dom.s5PlotTabs.classList.toggle('hidden', !show);
  const zh = isZh();
  const labels = zh
    ? { wave: '波形', loss: '損耗', grid: '電網' }
    : { wave: 'Wave', loss: 'Loss', grid: 'Grid' };
  const curTab = state.pres.s5PlotTab || 'wave';
  dom.s5PlotTabs.querySelectorAll('.s5-plot-tab').forEach((btn) => {
    const key = btn.getAttribute('data-s5tab');
    if (key && labels[key]) btn.textContent = labels[key];
    const active = key === curTab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
}

function populatePartPicker() {
  if (!dom.partPicker) return;
  const zh = isZh();
  const wantS5 = state.station === 5;
  dom.partPicker.innerHTML = '';
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = t('partPickerPlaceholder');
  dom.partPicker.appendChild(placeholder);

  const coreOpts = [];
  const extOpts = [];
  for (const [id, entry] of Object.entries(PART_INFO)) {
    const isS5Entry = entry.station === 5;
    if (wantS5 !== isS5Entry) continue;
    const info = zh ? entry.zh : entry.en;
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = info.name;
    if (info.tag === 'ext') extOpts.push(opt);
    else coreOpts.push(opt);
  }
  if (coreOpts.length > 0) {
    const g = document.createElement('optgroup');
    g.label = t('partGroupCore');
    coreOpts.forEach((o) => g.appendChild(o));
    dom.partPicker.appendChild(g);
  }
  if (extOpts.length > 0) {
    const g = document.createElement('optgroup');
    g.label = t('partGroupExt');
    extOpts.forEach((o) => g.appendChild(o));
    dom.partPicker.appendChild(g);
  }
  const cur = state.learn.selectedPart;
  const curValid = cur && PART_INFO[cur] && ((PART_INFO[cur].station === 5) === wantS5);
  dom.partPicker.value = curValid ? cur : '';
}

function renderStudyDrawer() {
  if (!dom.studyDrawerBody) return;
  const zh = isZh();
  const data = STUDY_CONTENT[zh ? 'zh' : 'en'];
  const eq = data.eqByStation[state.station] || data.eqByStation[0];
  const steps = data.stepsByStation[state.station] || data.stepsByStation[0];
  let condText = zh ? '公式適用於目前設定。' : 'Equations valid under current settings.';
  let condWarn = false;
  if (state.station === 3) {
    if (!state.sci.circuitClosed) {
      condText = zh ? '⚠ 開關斷開：I = 0，τ = 0（暫停驅動）' : '⚠ Switch open: I = 0, τ = 0';
      condWarn = true;
    } else if (!state.sci.magnetEnabled) {
      condText = zh ? '⚠ 磁場 B = 0：無磁力與力矩' : '⚠ Field B = 0: zero force & torque';
      condWarn = true;
    } else if (state.sci.motorRingType === 'direct') {
      condText = state.sci.machineBuild === 'practical'
        ? (zh ? '⚠ 實務 6 組線圈未換向：各相力矩互抵，約 15° 已過零反向鎖死（90° 僅適用單線圈）' : '⚠ Practical 6-coil uncommutated: net torque reverses past ~15° (90° is single-coil only)')
        : (zh ? '⚠ 無換向器：過 90° 力矩反向且導線扭絞' : '⚠ No commutator: torque reverses past 90°');
      condWarn = true;
    } else if (state.sci.motorRingType === 'slip') {
      condText = state.sci.machineBuild === 'practical'
        ? (zh ? '⚠ 實務 6 組線圈雙滑環：各相力矩互抵，約 15° 已過零反向鎖死（90° 僅適用單線圈）' : '⚠ Practical 6-coil slip rings: net torque reverses past ~15° (90° is single-coil only)')
        : (zh ? '⚠ 雙滑環：過 90° 力矩反向震盪' : '⚠ Slip rings: torque reverses past 90°');
      condWarn = true;
    }
  } else if (state.station === 4 && !state.sci.genLoadConnected) {
    condText = zh ? '開路：感生電動勢 ε 存在，但 I_ind = 0、楞次阻力 = 0。' : 'Open circuit: ε present, I_ind = 0, Lenz drag = 0.';
  } else if (state.station === 5) {
    if (state.sci.txSourceType === 'dc') {
      condText = zh ? '⚠ D.C. 直流輸入：接通後 ΔΦ/Δt = 0 ⇒ 副電壓 0 V；僅開關瞬間出現短暫感生脈衝！' : '⚠ D.C. input: steady ΔΦ/Δt = 0 ⇒ Vₛ = 0 V; only switch make/break induces a brief pulse.';
      condWarn = true;
    } else if (state.sci.txLoadConnected === false) {
      condText = zh ? '副線圈開路空載：Vₛ 存在，但 Iₛ = 0、Iₚ ≈ 0（無功率輸出）。' : 'Secondary open: Vₛ remains, while Iₛ = 0 and Iₚ ≈ 0 (zero output power).';
    } else if (!state.sci.s5Laminated || state.sci.txCopperThick === false || state.sci.txFluxClosed === false || state.sci.txSoftIron === false) {
      condText = zh ? '⚠ 非理想變壓器：存在明顯損耗，求 Iₚ 必須使用 η = VₛIₛ / (VₚIₚ)。' : '⚠ Non-ideal transformer: significant losses active; compute Iₚ using η = VₛIₛ / (VₚIₚ).';
      condWarn = true;
    }
  }
  const rowsHtml = data.glossaryRows
    .map(([z, e, d]) => `<tr><td>${z}</td><td>${e}</td><td>${d}</td></tr>`)
    .join('');
  dom.studyDrawerBody.innerHTML = `
    <div class="study-eq">${eq}</div>
    <div class="study-cond${condWarn ? ' warn' : ''}">${condText}</div>
    <ol class="study-steps">${steps.map((s) => `<li>${s.replace(/^\d+\.\s*/, '')}</li>`).join('')}</ol>
    <table class="glossary-tbl">
      <thead><tr>${data.glossaryHead.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;
}

function renderStationTabs() {
  dom.stationTabs.innerHTML = '';
  if (dom.mobileStationSelect) dom.mobileStationSelect.innerHTML = '';
  for (const st of STATIONS) {
    const label = isZh() ? st.zh : st.en;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `station-tab${state.station === st.id ? ' active' : ''}`;
    b.setAttribute('aria-current', state.station === st.id ? 'page' : 'false');
    b.dataset.station = String(st.id);
    b.innerHTML = `<span class="station-code">${st.code}</span><span>${label}</span>`;
    b.addEventListener('click', () => setStation(st.id));
    dom.stationTabs.appendChild(b);

    if (dom.mobileStationSelect) {
      const opt = document.createElement('option');
      opt.value = String(st.id);
      opt.textContent = `${st.code} ${label}`;
      dom.mobileStationSelect.appendChild(opt);
    }
  }
  if (dom.mobileStationSelect) {
    dom.mobileStationSelect.value = String(state.station);
  }
}

function renderPresetButtons() {
  dom.presetGrid.innerHTML = '';
  for (const p of PRESETS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `preset-btn${state.learn.activePreset === p.id ? ' active' : ''}`;
    b.dataset.preset = p.id;
    const copy = isZh() ? p.zh : p.en;
    b.innerHTML = `<strong>${copy.title}</strong><span>${copy.sub}</span>`;
    b.addEventListener('click', () => applyPreset(p.id));
    dom.presetGrid.appendChild(b);
  }
}

function refreshEngineLabels() {
  const partMap = {};
  for (const [id, entry] of Object.entries(PART_INFO)) {
    partMap[id] = isZh() ? entry.zh : entry.en;
  }
  engine.refreshLabels(state.station, state.prefs.lang, partMap, state.sci);
}

function updateMobileCaption(partId) {
  if (window.innerWidth > 680 || !partId || !PART_INFO[partId]) {
    dom.mobileCaption.classList.add('hidden');
    return;
  }
  const info = isZh() ? PART_INFO[partId].zh : PART_INFO[partId].en;
  dom.mobileCaption.textContent = `${info.name} — ${info.short}`;
  dom.mobileCaption.classList.remove('hidden');
}

function renderInspector() {
  const show = state.station === 0 || state.station === 3 || state.station === 4 || state.station === 5;
  dom.inspectorBlock.classList.toggle('hidden', !show);
  if (!show) return;

  const wantS5 = state.station === 5;
  const pid = state.learn.selectedPart;
  const pidValid = pid && PART_INFO[pid] && ((PART_INFO[pid].station === 5) === wantS5);
  if (dom.partPicker) dom.partPicker.value = pidValid ? pid : '';
  if (!pidValid) {
    dom.partTag.classList.add('hidden');
    dom.partInspectorBody.innerHTML = `<p style="color:var(--muted)">${t('partEmpty')}</p>`;
    return;
  }
  const info = isZh() ? PART_INFO[pid].zh : PART_INFO[pid].en;
  const isExt = info.tag === 'ext';
  dom.partTag.classList.remove('hidden');
  dom.partTag.className = `badge ${isExt ? 'badge-ext' : 'badge-core'}`;
  dom.partTag.textContent = isExt ? t('badgeExt') : t('badgeCore');
  dom.partInspectorBody.innerHTML = `
    <div class="inspector-name">${info.name}</div>
    <p>${info.desc}</p>
    <div class="inspector-exam">${info.exam}</div>
  `;
}

// =========================================================================
// DYNAMIC STATION CONTROLS
// =========================================================================
function mkSegGroup(label, options, currentVal, onSelect, accentClass = 'active') {
  const wrap = document.createElement('div');
  if (label) {
    const lb = document.createElement('div');
    lb.className = 'ctrl-label';
    lb.innerHTML = `<span>${label}</span>`;
    wrap.appendChild(lb);
  }
  const row = document.createElement('div');
  row.className = 'seg-row';
  for (const opt of options) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `seg-btn${opt.value === currentVal ? ` ${accentClass}` : ''}`;
    b.textContent = opt.label;
    b.dataset.value = String(opt.value);
    b.addEventListener('click', () => onSelect(opt.value));
    row.appendChild(b);
  }
  wrap.appendChild(row);
  return wrap;
}

function mkSlider(label, { min, max, step, value, format, current }, onInput) {
  const wrap = document.createElement('div');
  const head = document.createElement('div');
  head.className = 'ctrl-label';
  const nameSpan = document.createElement('span');
  nameSpan.textContent = label;

  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  input.setAttribute('aria-label', label);

  if (!current) {
    const valSpan = document.createElement('span');
    valSpan.className = 'ctrl-val';
    valSpan.textContent = format(value);
    head.append(nameSpan, valSpan);
    input.addEventListener('input', () => {
      const v = Number(input.value);
      valSpan.textContent = format(v);
      onInput(v);
    });
    input._syncVal = (v) => {
      input.value = String(v);
      valSpan.textContent = format(v);
    };
    wrap.append(head, input);
    return wrap;
  }

  wrap.className = 'curr-slider-wrap';
  if (current.theme) wrap.dataset.theme = current.theme;
  const valGroup = document.createElement('span');
  valGroup.className = 'curr-val-group';
  const badge = document.createElement('span');
  badge.className = 'curr-badge';
  const valSpan = document.createElement('span');
  valSpan.className = 'ctrl-val curr-val';
  valGroup.append(badge, valSpan);
  head.append(nameSpan, valGroup);

  const trackBox = document.createElement('div');
  trackBox.className = 'curr-track-box';
  const track = document.createElement('div');
  track.className = 'curr-track';
  const fill = document.createElement('div');
  fill.className = 'curr-fill';
  track.appendChild(fill);
  trackBox.appendChild(track);
  if (current.bipolar) {
    const tick = document.createElement('div');
    tick.className = 'curr-zero-tick';
    trackBox.appendChild(tick);
  }
  input.className = 'curr-range';
  trackBox.appendChild(input);

  const badges = current.badgeLabels || {};
  const zeroThresh = Number.isFinite(current.zeroThreshold) ? current.zeroThreshold : 0.05;
  const span = Math.max(1e-9, max - min);
  const zeroPct = current.bipolar ? ((0 - min) / span) * 100 : 0;

  const paintCurrentState = (v) => {
    const sign = current.signOverride
      ? current.signOverride(v)
      : Math.abs(v) <= zeroThresh
        ? 'zero'
        : v > 0
          ? 'pos'
          : 'neg';
    wrap.dataset.sign = sign;
    const rawTxt = format(v);
    const displayTxt =
      current.bipolar && sign === 'pos' && !rawTxt.startsWith('+')
        ? `+${rawTxt}`
        : Math.abs(v) <= 1e-6
          ? rawTxt.replace(/^-/, '')
          : rawTxt;
    valSpan.textContent = displayTxt;
    const lbl = badges[sign] || (sign === 'pos' ? '+ FWD' : sign === 'neg' ? '− REV' : '0 OFF');
    badge.textContent = lbl;

    const pct = Math.max(0, Math.min(100, ((v - min) / span) * 100));
    if (sign === 'zero') {
      fill.style.left = `${zeroPct}%`;
      fill.style.width = '0%';
    } else if (current.bipolar) {
      if (pct >= zeroPct) {
        fill.style.left = `${zeroPct}%`;
        fill.style.width = `${pct - zeroPct}%`;
      } else {
        fill.style.left = `${pct}%`;
        fill.style.width = `${zeroPct - pct}%`;
      }
    } else {
      fill.style.left = '0%';
      fill.style.width = `${pct}%`;
    }
  };

  paintCurrentState(value);
  input.addEventListener('input', () => {
    const v = Number(input.value);
    paintCurrentState(v);
    onInput(v);
  });
  input._syncVal = (v) => {
    input.value = String(v);
    paintCurrentState(v);
  };

  wrap.append(head, trackBox);

  if (current.bipolar) {
    const scale = document.createElement('div');
    scale.className = 'curr-scale';
    const negLbl = document.createElement('span');
    negLbl.className = 'curr-scale-neg';
    negLbl.textContent = current.negScaleLabel || `${min} A`;
    const zeroBtn = document.createElement('button');
    zeroBtn.type = 'button';
    zeroBtn.className = 'curr-zero-btn';
    zeroBtn.textContent = current.zeroBtnLabel || '0 (OFF)';
    zeroBtn.addEventListener('click', () => {
      input.value = '0';
      paintCurrentState(0);
      onInput(0);
    });
    const posLbl = document.createElement('span');
    posLbl.className = 'curr-scale-pos';
    posLbl.textContent = current.posScaleLabel || `+${max} A`;
    scale.append(negLbl, zeroBtn, posLbl);
    wrap.appendChild(scale);
  }

  return wrap;
}

function mkSwitch(label, active, onToggle, warn = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `ctrl-switch${warn ? ' warn' : ''}${active ? ' active' : ''}`;
  b.setAttribute('aria-pressed', active ? 'true' : 'false');
  b.textContent = label;
  b.addEventListener('click', () => onToggle(!active));
  return b;
}

function syncS0OverlayVisibility() {
  const canShowS0 =
    state.station === 0 &&
    !state.learn.tourOpen &&
    state.pres.explode <= 0.15 &&
    state.pres.viewMode !== 'xray';
  if (dom.s0Overlay) {
    dom.s0Overlay.classList.toggle('hidden', !canShowS0 || s0Dismissed);
  }
  if (dom.btnS0Reopen) {
    dom.btnS0Reopen.classList.toggle('hidden', !(canShowS0 && s0Dismissed));
  }
}

function syncPaperBackState() {
  const isBack =
    state.station === 1 &&
    state.sci.s1Mode === 'wire' &&
    state.pres.camPreset === 'paper-back';
  state.pres.viewingBack = isBack;
  if (dom.paperBackBanner) {
    dom.paperBackBanner.textContent = t('paperBackWarn');
    dom.paperBackBanner.classList.toggle('hidden', !isBack);
  }
}

const CAM_LABEL_KEYS = {
  iso: 'camIso',
  front: 'camFront',
  'top-proof': 'camTopProof',
  'paper-front': 'camPaperFront',
  'paper-back': 'camPaperBack',
  comm: 'camComm',
  back: 'camBack',
};

function setCamMenuOpen(open) {
  if (!dom.camHud || !dom.btnCamMenu) return;
  const next = Boolean(open);
  dom.camHud.classList.toggle('cam-open', next);
  dom.btnCamMenu.setAttribute('aria-expanded', next ? 'true' : 'false');
}

function getCommCamLabelKey() {
  if (
    (state.station === 4 && state.sci.genRingType === 'slip') ||
    (state.station === 3 && state.sci.motorRingType === 'slip')
  ) {
    return 'camSlip';
  }
  if (state.station === 3 && state.sci.motorRingType === 'direct') {
    return 'camDirect';
  }
  return 'camComm';
}

function syncCamHudUI() {
  const allowed = getAllowedCamPresets();
  if (!allowed.includes(state.pres.camPreset)) {
    state.pres.camPreset = 'iso';
  }
  const commKey = getCommCamLabelKey();
  document.querySelectorAll('.cam-hud .hud-btn[data-cam]').forEach((b) => {
    const cam = b.dataset.cam;
    b.classList.toggle('hidden', !allowed.includes(cam));
    b.classList.toggle('active', cam === state.pres.camPreset);
    if (cam === 'comm') {
      b.textContent = t(commKey);
    }
  });
  if (dom.camMenuLabel) {
    const key = state.pres.camPreset === 'comm'
      ? commKey
      : (CAM_LABEL_KEYS[state.pres.camPreset] || 'camIso');
    dom.camMenuLabel.textContent = t(key);
  }
  syncPaperBackState();
}

function renderStationControls() {
  const root = dom.stationControls;
  root.innerHTML = '';
  const grp = document.createElement('div');
  grp.className = 'ctrl-group';
  const zh = isZh();
  const s = state.sci;
  const p = state.pres;

  if (state.station === 0) {
    grp.appendChild(
      mkSegGroup(
        zh ? '外殼檢視' : 'Housing View',
        [
          { value: 'exterior', label: t('viewExterior') },
          { value: 'cutaway', label: t('viewCutaway') },
          { value: 'xray', label: t('viewXray') },
        ],
        p.viewMode,
        (v) => {
          state.pres.viewMode = v;
          syncS0OverlayVisibility();
          updateLayerAvailability();
          renderStationControls();
        }
      )
    );
    const s0ExpWrap = mkSlider(
      t('explodeLabel'),
      { min: 0, max: 1, step: 0.01, value: p.explode, format: (v) => `${Math.round(v * 100)}%` },
      (v) => {
        state.pres.explode = v;
        syncS0OverlayVisibility();
        updateLayerAvailability();
        const cam = getCameraForStation(0, state.pres.camPreset, v);
        engine.flyTo(cam.pos, cam.target, 220, cam.up || [0, 1, 0]);
      }
    );
    const s0ExpInp = s0ExpWrap.querySelector('input');
    if (s0ExpInp) s0ExpInp.id = 'ctrlExplodeSlider';
    grp.appendChild(s0ExpWrap);
  } else if (state.station === 1) {
    grp.appendChild(
      mkSegGroup(
        zh ? 'S1 導線形態' : 'S1 Conductor Mode',
        [
          { value: 'wire', label: zh ? '長直導線' : 'Straight Wire' },
          { value: 'coil', label: zh ? '圓形線圈' : 'Circular Coil' },
          { value: 'solenoid', label: zh ? '螺線管' : 'Solenoid' },
        ],
        s.s1Mode,
        (v) => {
          const prevCam = state.pres.camPreset;
          s.s1Mode = v;
          syncCamHudUI();
          if (
            prevCam === 'iso' ||
            (v !== 'wire' && (prevCam === 'paper-front' || prevCam === 'paper-back'))
          ) {
            const cam = getCameraForStation(1, state.pres.camPreset, 0);
            engine.flyTo(cam.pos, cam.target, 500, cam.up || [0, 1, 0]);
          }
          renderStationControls();
          updateLayerAvailability();
          updateTelemetry();
        }
      )
    );
    const s1CurWrap = mkSlider(
        zh ? '電流 I (負值反方向)' : 'Current I (negative flips)',
        {
          min: -8,
          max: 8,
          step: 0.2,
          value: s.s1Current,
          format: (v) => `${formatSigFigs(v, 3)} A`,
          current: s.s1Mode === 'wire'
            ? {
                bipolar: true,
                badgeLabels: zh
                  ? { pos: '⊙ 出紙面 (+)', neg: '⊗ 入紙面 (−)', zero: '◯ 0 斷電' }
                  : { pos: '⊙ Out (+)', neg: '⊗ In (−)', zero: '◯ 0 OFF' },
                negScaleLabel: zh ? '−8 A (⊗ 入)' : '−8 A (⊗ In)',
                posScaleLabel: zh ? '+8 A (⊙ 出)' : '+8 A (⊙ Out)',
                zeroBtnLabel: zh ? '0 (斷電)' : '0 (OFF)',
              }
            : {
                bipolar: true,
                badgeLabels: zh
                  ? { pos: '+ 正向', neg: '− 反向', zero: '0 斷電' }
                  : { pos: '+ FWD', neg: '− REV', zero: '0 OFF' },
                zeroBtnLabel: zh ? '0 (斷電)' : '0 (OFF)',
              },
        },
        (v) => { s.s1Current = v; updateTelemetry(); }
      );
    const s1CurInp = s1CurWrap.querySelector('input');
    if (s1CurInp) s1CurInp.id = 'ctrlS1CurrentSlider';
    grp.appendChild(s1CurWrap);
    if (s.s1Mode === 'wire') {
      const quickRow = document.createElement('div');
      quickRow.className = 'quick-row';
      const mkQuickBtn = (label, onClick) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'seg-btn';
        b.textContent = label;
        b.addEventListener('click', onClick);
        return b;
      };
      quickRow.append(
        mkQuickBtn(t('btnReverseI'), () => {
          s.s1Current = Math.abs(s.s1Current) < 1e-6 ? 4.0 : -s.s1Current;
          renderStationControls();
          updateTelemetry();
        }),
        mkQuickBtn(t('btnI2'), () => {
          const next = Math.abs(s.s1Current) < 1e-6 ? 2.0 : s.s1Current * 2;
          s.s1Current = Math.max(-8, Math.min(8, Number(next.toFixed(2))));
          renderStationControls();
          updateTelemetry();
        }),
        mkQuickBtn(t('btnR2'), () => {
          s.s1Radius = Math.max(0.01, Math.min(0.12, Number((s.s1Radius * 2).toFixed(4))));
          renderStationControls();
          updateTelemetry();
        })
      );
      grp.appendChild(quickRow);

      const rWrap = mkSlider(
        zh ? '量度距離 r' : 'Distance r',
        { min: 0.01, max: 0.12, step: 0.005, value: s.s1Radius, format: (v) => `${formatSigFigs(v * 100, 3)} cm` },
        (v) => { s.s1Radius = v; updateTelemetry(); }
      );
      const rInp = rWrap.querySelector('input');
      const rVal = rWrap.querySelector('.ctrl-val');
      if (rInp) rInp.id = 'ctrlS1Radius';
      if (rVal) rVal.id = 'ctrlS1RadiusVal';
      grp.appendChild(rWrap);

      const tg = document.createElement('div');
      tg.className = 'toggle-grid';
      tg.appendChild(
        mkSwitch(
          t('btnFollowB'),
          Boolean(p.s1HandFollowB),
          (v) => { p.s1HandFollowB = v; renderStationControls(); }
        )
      );
      grp.appendChild(tg);

      const subCard = document.createElement('div');
      subCard.id = 's1FormulaSub';
      subCard.className = 'formula-sub-card';
      grp.appendChild(subCard);
    } else if (s.s1Mode === 'solenoid') {
      grp.appendChild(
        mkSlider(
          zh ? '總匝數 N' : 'Total Turns N',
          { min: 40, max: 400, step: 20, value: s.s1Turns, format: (v) => `${v}` },
          (v) => { s.s1Turns = v; updateTelemetry(); }
        )
      );
      grp.appendChild(
        mkSlider(
          t('solLengthLabel'),
          { min: 0.08, max: 0.4, step: 0.01, value: Math.max(0.08, Math.min(0.4, Number(s.s1SolLength) || 0.2)), format: (v) => `${formatSigFigs(v * 100, 3)} cm` },
          (v) => { s.s1SolLength = v; updateTelemetry(); }
        )
      );
      const tg = document.createElement('div');
      tg.className = 'toggle-grid';
      tg.appendChild(
        mkSwitch(
          zh ? (s.s1SoftIron ? '軟鐵芯：已插入' : '軟鐵芯：已拔出') : (s.s1SoftIron ? 'Iron Core: IN' : 'Iron Core: OUT'),
          s.s1SoftIron,
          (v) => { s.s1SoftIron = v; renderStationControls(); updateTelemetry(); }
        )
      );
      const revBtn = document.createElement('button');
      revBtn.type = 'button';
      revBtn.className = 'ctrl-switch';
      revBtn.textContent = t('btnReverseI');
      revBtn.addEventListener('click', () => {
        s.s1Current = Math.abs(s.s1Current) < 1e-6 ? 4.0 : -s.s1Current;
        renderStationControls();
        updateTelemetry();
      });
      tg.appendChild(revBtn);
      grp.appendChild(tg);

      const subCard = document.createElement('div');
      subCard.id = 's1FormulaSub';
      subCard.className = 'formula-sub-card';
      grp.appendChild(subCard);
    }
  } else if (state.station === 2) {
    grp.appendChild(
      mkSegGroup(
        zh ? 'S2 實驗模式' : 'S2 Force Mode',
        [
          { value: 'wire', label: zh ? '單導線 F=BIl' : 'Wire BIl' },
          { value: 'parallel', label: zh ? '平行導線' : 'Parallel Wires' },
          { value: 'charge', label: zh ? '運動電荷' : 'Charge BQv' },
        ],
        s.s2Mode,
        (v) => {
          const prevMode = s.s2Mode;
          s.s2Mode = v;
          if (v === 'parallel' && s.s2Current < 0) s.s2Current = Math.abs(s.s2Current);
          syncCamHudUI();
          renderStationControls();
          refreshEngineLabels();
          updateLayerAvailability();
          updateTelemetry();
          if (prevMode === 'charge' || v === 'charge') {
            const cam = getCameraForStation(2, state.pres.camPreset, 0);
            engine.flyTo(cam.pos, cam.target, 520, cam.up || [0, 1, 0]);
          }
        }
      )
    );
    if (s.s2Mode === 'wire') {
      const bWrap = mkSlider(
        zh ? '磁場 B (負值反轉磁極)' : 'Field B (negative swaps poles)',
        {
          min: -0.8,
          max: 0.8,
          step: 0.05,
          value: Number(s.s2FieldB ?? s.fieldB),
          format: (v) => `${formatSigFigs(v, 3)} T`,
          current: {
            theme: 'field',
            bipolar: true,
            zeroThreshold: 0.01,
            badgeLabels: zh
              ? { pos: '+ N→S (→)', neg: '− S←N (←)', zero: '0 無磁場' }
              : { pos: '+ N→S (→)', neg: '− S←N (←)', zero: '0 NO B' },
            negScaleLabel: '−0.8 T (←)',
            posScaleLabel: '+0.8 T (→)',
            zeroBtnLabel: zh ? '0 (無磁場)' : '0 (OFF)',
          },
        },
        (v) => { s.s2FieldB = v; updateTelemetry(); }
      );
      const bInp = bWrap.querySelector('input');
      if (bInp) bInp.id = 'ctrlS2FieldBSlider';
      grp.appendChild(bWrap);
    } else if (s.s2Mode === 'charge') {
      grp.appendChild(
        mkSlider(
          zh ? '磁場 B' : 'Field B',
          { min: 0.05, max: 0.8, step: 0.05, value: s.fieldB, format: (v) => `${formatSigFigs(v, 3)} T` },
          (v) => { s.fieldB = v; updateTelemetry(); }
        )
      );
    }
    if (s.s2Mode === 'parallel') {
      if (s.s2Current < 0) s.s2Current = Math.abs(s.s2Current);
      grp.appendChild(
        mkSlider(
          zh ? '導線 1 電流 I₁' : 'Wire 1 Current I₁',
          {
            min: 0,
            max: 8,
            step: 0.2,
            value: s.s2Current,
            format: (v) => `${formatSigFigs(v, 3)} A`,
            current: {
              bipolar: false,
              badgeLabels: zh
                ? { pos: '+ 通電', zero: '0 無電流' }
                : { pos: '+ ON', zero: '0 OFF' },
            },
          },
          (v) => { s.s2Current = v; updateTelemetry(); }
        )
      );
      grp.appendChild(
        mkSlider(
          zh ? '導線 2 電流 I₂' : 'Wire 2 Current I₂',
          {
            min: 0,
            max: 8,
            step: 0.2,
            value: s.s2Current2,
            format: (v) => `${formatSigFigs(v, 3)} A`,
            current: {
              bipolar: false,
              signOverride: (v) => (Math.abs(v) <= 0.05 ? 'zero' : s.s2SameDir ? 'pos' : 'neg'),
              badgeLabels: zh
                ? { pos: '+ 同向', neg: '− 反向', zero: '0 無電流' }
                : { pos: '+ SAME', neg: '− OPP', zero: '0 OFF' },
            },
          },
          (v) => { s.s2Current2 = v; updateTelemetry(); }
        )
      );
    } else if (s.s2Mode === 'wire') {
      grp.appendChild(
        mkSlider(
          zh ? '電流 I' : 'Current I',
          {
            min: -8,
            max: 8,
            step: 0.2,
            value: s.s2Current,
            format: (v) => `${formatSigFigs(v, 3)} A`,
            current: {
              bipolar: true,
              badgeLabels: zh
                ? { pos: '⊙ 出紙面 (+)', neg: '⊗ 入紙面 (−)', zero: '◯ 0 斷電' }
                : { pos: '⊙ Out (+)', neg: '⊗ In (−)', zero: '◯ 0 OFF' },
              negScaleLabel: zh ? '−8 A (⊗ 入)' : '−8 A (⊗ In)',
              posScaleLabel: zh ? '+8 A (⊙ 出)' : '+8 A (⊙ Out)',
              zeroBtnLabel: zh ? '0 (斷電)' : '0 (OFF)',
            },
          },
          (v) => { s.s2Current = v; updateTelemetry(); }
        )
      );
    }
    if (s.s2Mode === 'parallel') {
      grp.appendChild(
        mkSlider(
          zh ? '導線間距 d' : 'Wire Separation d',
          { min: 0.015, max: 0.1, step: 0.005, value: s.s2Sep, format: (v) => `${formatSigFigs(v * 100, 3)} cm` },
          (v) => { s.s2Sep = v; updateTelemetry(); }
        )
      );
      grp.appendChild(
        mkSegGroup(
          zh ? '電流方向關係' : 'Current Direction',
          [
            { value: true, label: zh ? '同向 (相吸)' : 'Same (Attract)' },
            { value: false, label: zh ? '反向 (相斥)' : 'Opposite (Repel)' },
          ],
          s.s2SameDir,
          (v) => { s.s2SameDir = v; renderStationControls(); refreshEngineLabels(); updateTelemetry(); },
          'active-cyan'
        )
      );
      const pView = s.s2ParallelView === 'net' ? 'net' : 'causal';
      grp.appendChild(
        mkSegGroup(
          zh ? '分析視角' : 'Analysis View',
          [
            { value: 'causal', label: zh ? '分步因果 (B→F)' : 'Causal (B→F)' },
            { value: 'net', label: zh ? '合成磁場 (密疏)' : 'Net Field' },
          ],
          pView,
          (v) => {
            s.s2ParallelView = v;
            renderStationControls();
            refreshEngineLabels();
            updateTelemetry();
          },
          'active-cyan'
        )
      );
      if (pView !== 'net') {
        const pStep = Number(s.s2ParallelStep) || 3;
        grp.appendChild(
          mkSegGroup(
            zh ? '分步推導' : 'Causal Steps',
            [
              { value: 1, label: zh ? '① 右手求 B' : '① R-Hand B' },
              { value: 2, label: zh ? '② 左手求 F' : '② L-Hand F' },
              { value: 3, label: zh ? '③ 雙線合力' : '③ Both F' },
            ],
            pStep,
            (v) => {
              s.s2ParallelStep = Number(v);
              renderStationControls();
              refreshEngineLabels();
              updateTelemetry();
            }
          )
        );
        const pTgt = Number(s.s2ParallelTarget) === 1 ? 1 : 2;
        grp.appendChild(
          mkSegGroup(
            zh ? '受力分析對象' : 'Target Wire',
            [
              { value: 2, label: zh ? '導線 2 (B₁→F₂)' : 'Wire 2 (B₁→F₂)' },
              { value: 1, label: zh ? '導線 1 (B₂→F₁)' : 'Wire 1 (B₂→F₁)' },
            ],
            pTgt,
            (v) => {
              s.s2ParallelTarget = Number(v);
              renderStationControls();
              refreshEngineLabels();
              updateTelemetry();
            }
          )
        );
      }
    } else if (s.s2Mode === 'wire' || s.s2Mode === 'charge') {
      const s2AngWrap = mkSlider(
        zh ? '夾角 θ (相對 B)' : 'Angle θ to B',
        { min: 0, max: 180, step: 5, value: s.s2AngleDeg, format: (v) => `${v}°` },
        (v) => {
          s.s2AngleDeg = v;
          grp.querySelectorAll('.kf-btn[data-s2-angle]').forEach((kb) => {
            kb.classList.toggle('active', Math.abs(Math.round(v) - Number(kb.dataset.s2Angle)) <= 2);
          });
          updateTelemetry();
        }
      );
      const s2AngInp = s2AngWrap.querySelector('input');
      const s2AngVal = s2AngWrap.querySelector('.ctrl-val');
      if (s2AngInp) s2AngInp.id = 'ctrlS2AngleSlider';
      grp.appendChild(s2AngWrap);

      const s2Presets = s.s2Mode === 'wire'
        ? [
            { deg: 0, label: zh ? '0° 平行' : '0° Parallel' },
            { deg: 30, label: zh ? '30° 半力' : '30° Half F' },
            { deg: 90, label: zh ? '90° 最大' : '90° Max' },
            { deg: 180, label: zh ? '180° 反平行' : '180° Anti-∥' },
          ]
        : [
            { deg: 0, label: zh ? '0° 直線' : '0° Line' },
            { deg: 30, label: zh ? '30° 螺旋' : '30° Helix' },
            { deg: 90, label: zh ? '90° 圓周' : '90° Circle' },
            { deg: 150, label: zh ? '150° 反螺旋' : '150° Rev-Helix' },
          ];
      const angRow = document.createElement('div');
      angRow.className = 'kf-row';
      s2Presets.forEach((ap) => {
        const kb = document.createElement('button');
        kb.type = 'button';
        kb.className = `kf-btn${Math.abs(Math.round(s.s2AngleDeg) - ap.deg) <= 2 ? ' active' : ''}`;
        kb.dataset.s2Angle = String(ap.deg);
        kb.textContent = ap.label;
        kb.addEventListener('click', () => {
          s.s2AngleDeg = ap.deg;
          if (s2AngInp) s2AngInp.value = String(ap.deg);
          if (s2AngVal) s2AngVal.textContent = `${ap.deg}°`;
          angRow.querySelectorAll('.kf-btn[data-s2-angle]').forEach((b) => {
            b.classList.toggle('active', Number(b.dataset.s2Angle) === ap.deg);
          });
          updateTelemetry();
        });
        angRow.appendChild(kb);
      });
      grp.appendChild(angRow);

      if (s.s2Mode === 'wire') {
        const tg = document.createElement('div');
        tg.className = 'toggle-grid';
        tg.appendChild(
          mkSwitch(
            t('catapultToggle'),
            Boolean(s.s2ShowCatapult),
            (v) => { s.s2ShowCatapult = v; renderStationControls(); updateTelemetry(); }
          )
        );
        grp.appendChild(tg);
      }
    }
  } else if (state.station === 3 || state.station === 4) {
    const isGen = state.station === 4;
    // View mode
    grp.appendChild(
      mkSegGroup(
        zh ? '外殼剖視模式' : 'Cutaway Mode',
        [
          { value: 'exterior', label: t('viewExterior') },
          { value: 'cutaway', label: t('viewCutaway') },
          { value: 'xray', label: t('viewXray') },
        ],
        p.viewMode,
        (v) => { p.viewMode = v; updateLayerAvailability(); renderStationControls(); }
      )
    );
    // Explode slider
    const mExpWrap = mkSlider(
      t('explodeLabel'),
      { min: 0, max: 1, step: 0.01, value: p.explode, format: (v) => `${Math.round(v * 100)}%` },
      (v) => {
        p.explode = v;
        const cam = getMachineCamForExplode(p.camPreset, v);
        engine.flyTo(cam.pos, cam.target, 220, cam.up || [0, 1, 0]);
      }
    );
    const mExpInp = mExpWrap.querySelector('input');
    if (mExpInp) mExpInp.id = 'ctrlExplodeSlider';
    grp.appendChild(mExpWrap);
    // Simple vs Practical Real Machine
    grp.appendChild(
      mkSegGroup(
        zh ? '摩打/發電機結構' : 'Machine Build',
        [
          { value: 'simple', label: t('buildSimple') },
          { value: 'practical', label: t('buildPractical') },
        ],
        s.machineBuild,
        (v) => {
          s.machineBuild = v;
          s.softIronCore = v === 'practical';
          renderStationControls();
          renderStudyDrawer();
          updateTelemetry();
        },
        'active-cyan'
      )
    );
    // 1-Turn vs 4-Turn bundled simple coil
    if (s.machineBuild !== 'practical') {
      grp.appendChild(
        mkSegGroup(
          zh ? '線圈匝數（簡易版）' : 'Simple Coil Turns',
          [
            { value: 1, label: t('turns1') },
            { value: 4, label: t('turns4') },
          ],
          s.simpleTurns === 4 ? 4 : 1,
          (v) => {
            s.simpleTurns = v === 4 ? 4 : 1;
            renderStationControls();
            updateTelemetry();
          },
          'active-cyan'
        )
      );
    }
    // Ring type (S3 includes No Commutator direct twisting leads in 3 equal columns!)
    const ringOpts = isGen
      ? [
          { value: 'commutator', label: t('ringComm') },
          { value: 'slip', label: t('ringSlip') },
        ]
      : [
          { value: 'direct', label: t('ringDirect') },
          { value: 'commutator', label: t('ringComm') },
          { value: 'slip', label: t('ringSlip') },
        ];
    const ringGrp = mkSegGroup(
      zh ? '換向部件' : 'Ring Assembly',
      ringOpts,
      isGen ? s.genRingType : s.motorRingType,
      (v) => {
        if (isGen) s.genRingType = v;
        else s.motorRingType = v;
        syncCamHudUI();
        renderStationControls();
        renderStudyDrawer();
        updateTelemetry();
      }
    );
    if (!isGen) {
      const rRow = ringGrp.querySelector('.seg-row');
      if (rRow) rRow.classList.add('seg-row-3');
    }
    grp.appendChild(ringGrp);

    // Angle scrub slider + 4 exam keyframe shortcuts
    const curDegRounded = Math.round(((normalizeAngleRad(s.thetaRad) * 180) / Math.PI)) % 360;
    const angleWrap = mkSlider(
      zh ? '轉子角度 θ' : 'Coil Angle θ',
      {
        min: 0,
        max: 360,
        step: 1,
        value: curDegRounded,
        format: (v) => `${v}°`,
      },
      (v) => {
        s.thetaRad = (v * Math.PI) / 180;
        state.pres.paused = true;
        motorOmega = 0;
        gapKickActive = false;
        updateTransportUI();
        updateTelemetry();
      }
    );
    const angInp = angleWrap.querySelector('input');
    const angVal = angleWrap.querySelector('.ctrl-val');
    if (angInp) angInp.id = 'ctrlAngleSlider';
    if (angVal) angVal.id = 'ctrlAngleVal';
    grp.appendChild(angleWrap);
    const kfDefs = isGen
      ? [
          { deg: 0, lbl: zh ? '0° |ε|最大' : '0° |ε| Max' },
          { deg: 45, lbl: '45°' },
          { deg: 90, lbl: zh ? '90° Φ最大' : '90° Φ Max' },
          { deg: 180, lbl: zh ? '180° 反向' : '180° Flip' },
        ]
      : (s.machineBuild === 'practical'
          ? [
              { deg: 0, lbl: zh ? '0° 多槽驅動' : '0° Multi' },
              { deg: 45, lbl: '45°' },
              { deg: 90, lbl: zh ? '90° 無死點' : '90° Live' },
              { deg: 105, lbl: zh ? '105° 接力' : '105° Relay' },
            ]
          : [
              { deg: 0, lbl: zh ? '0° τ最大' : '0° τ Max' },
              { deg: 45, lbl: '45°' },
              { deg: 90, lbl: zh ? '90° 縫隙' : '90° Gap' },
              { deg: 105, lbl: zh ? '105° 換向' : '105° Swap' },
            ]);
    const kfRow = document.createElement('div');
    kfRow.className = 'kf-row';
    for (const kf of kfDefs) {
      const kb = document.createElement('button');
      kb.type = 'button';
      kb.className = `kf-btn${Math.abs(curDegRounded - kf.deg) <= 2 ? ' active' : ''}`;
      kb.textContent = kf.lbl;
      kb.dataset.kfDeg = String(kf.deg);
      kb.addEventListener('click', () => {
        s.thetaRad = (kf.deg * Math.PI) / 180;
        state.pres.paused = true;
        motorOmega = 0;
        gapKickActive = false;
        renderStationControls();
        updateTransportUI();
        updateTelemetry();
      });
      kfRow.appendChild(kb);
    }
    grp.appendChild(kfRow);

    if (!isGen) {
      // 4-way Fleming Left-Hand comparison mode (bidirectional sync with bottom Hand toggle)
      grp.appendChild(
        mkSegGroup(
          zh ? '弗林明左手示範' : 'Fleming Left-Hand',
          [
            { value: 'none', label: t('handNone') },
            { value: 'left', label: t('handLeft') },
            { value: 'right', label: t('handRight') },
            { value: 'both', label: t('handBoth') },
          ],
          p.showHand ? (p.handMode || 'left') : 'none',
          (v) => {
            p.handMode = v;
            p.showHand = v !== 'none';
            renderStationControls();
            updateTransportUI();
          },
          'active-cyan'
        )
      );
    }

    grp.appendChild(
      mkSlider(
        zh ? '磁場強度 B' : 'Field Strength B',
        { min: 0.05, max: 0.6, step: 0.05, value: s.fieldB, format: (v) => `${formatSigFigs(v, 3)} T` },
        (v) => { s.fieldB = v; updateTelemetry(); }
      )
    );

    if (!isGen) {
      const iLabel = s.backEmfEnabled
        ? (zh ? '電源設定 I₀ = V/R（堵轉）' : 'Supply I₀ = V/R (Stall)')
        : (zh ? '電流 I' : 'Current I');
      const iWrap = mkSlider(
        iLabel,
        {
          min: 0.2,
          max: 6,
          step: 0.2,
          value: s.motorCurrent,
          format: (v) => s.backEmfEnabled
            ? `${formatSigFigs(v, 3)} A (V=${formatSigFigs(v * 4, 3)} V)`
            : `${formatSigFigs(v, 3)} A`,
          current: {
            bipolar: false,
            signOverride: () => (!s.circuitClosed ? 'zero' : s.batteryReversed ? 'neg' : 'pos'),
            badgeLabels: zh
              ? { pos: '+ 正接', neg: '⇄ 反接', zero: '開關斷開' }
              : { pos: '+ NORM', neg: '⇄ REV', zero: 'OPEN' },
          },
        },
        (v) => { s.motorCurrent = v; updateTelemetry(); }
      );
      if (s.backEmfEnabled) {
        const liveNote = document.createElement('div');
        liveNote.id = 'ctrlMotorCurrentLive';
        liveNote.style.cssText = 'font-size:10.5px;color:var(--cyan);margin-top:3px;font-variant-numeric:tabular-nums;';
        iWrap.appendChild(liveNote);
      }
      grp.appendChild(iWrap);
      const tg = document.createElement('div');
      tg.className = 'toggle-grid';
      tg.append(
        mkSwitch(s.circuitClosed ? t('switchClosed') : t('switchOpen'), s.circuitClosed, (v) => { s.circuitClosed = v; if (!v) motorOmega = 0; renderStationControls(); renderStudyDrawer(); updateTelemetry(); }, !s.circuitClosed),
        mkSwitch(s.magnetEnabled ? t('magnetOn') : t('magnetOff'), s.magnetEnabled, (v) => { s.magnetEnabled = v; if (!v) motorOmega = 0; renderStationControls(); renderStudyDrawer(); updateTelemetry(); }, !s.magnetEnabled),
        mkSwitch(t('batRev'), s.batteryReversed, (v) => { s.batteryReversed = v; renderStationControls(); updateTelemetry(); }),
        mkSwitch(t('poleSwap'), s.polesSwapped, (v) => { s.polesSwapped = v; renderStationControls(); updateTelemetry(); })
      );
      grp.appendChild(tg);

      const adv = document.createElement('details');
      adv.id = 's3AdvancedDetails';
      adv.className = 'ctrl-advanced';
      if (s.backEmfEnabled) adv.open = true;
      const advSum = document.createElement('summary');
      advSum.className = 'ctrl-adv-summary';
      advSum.textContent = zh ? '進階結構與延伸註解' : 'Advanced & Extension';
      const advGrid = document.createElement('div');
      advGrid.className = 'toggle-grid';
      advGrid.append(
        mkSwitch(t('ironCore'), s.softIronCore, (v) => { s.softIronCore = v; renderStationControls(); updateTelemetry(); }),
        mkSwitch(t('backEmf'), s.backEmfEnabled, (v) => { s.backEmfEnabled = v; renderStationControls(); updateTelemetry(); }),
        mkSwitch(t('flowAnim'), p.animateCurrent !== false, (v) => { p.animateCurrent = v; renderStationControls(); })
      );
      adv.append(advSum, advGrid);
      grp.appendChild(adv);
    } else {
      grp.appendChild(
        mkSlider(
          zh ? '轉速 ω (頻率 f = ω/2π)' : 'Angular Speed ω',
          { min: 1.5, max: 18, step: 0.5, value: s.genOmega, format: (v) => `${formatSigFigs(v / (Math.PI * 2), 3)} Hz` },
          (v) => { s.genOmega = v; updateTelemetry(); }
        )
      );
      const tg = document.createElement('div');
      tg.className = 'toggle-grid';
      tg.append(
        mkSwitch(s.genLoadConnected ? t('loadOn') : t('loadOff'), s.genLoadConnected, (v) => { s.genLoadConnected = v; renderStationControls(); renderStudyDrawer(); updateTelemetry(); }),
        mkSwitch(t('poleSwap'), s.polesSwapped, (v) => { s.polesSwapped = v; renderStationControls(); updateTelemetry(); }),
        mkSwitch(t('ironCore'), s.softIronCore, (v) => { s.softIronCore = v; renderStationControls(); updateTelemetry(); }),
        mkSwitch(t('flowAnim'), p.animateCurrent !== false, (v) => { p.animateCurrent = v; renderStationControls(); })
      );
      grp.appendChild(tg);
    }
  } else if (state.station === 5) {
    const s5Tab = p.s5PlotTab || 'wave';
    const s5ExpWrap = mkSlider(
      t('explodeLabel'),
      { min: 0, max: 1, step: 0.01, value: p.explode, format: (v) => `${Math.round(v * 100)}%` },
      (v) => {
        p.explode = v;
        const cam = getCameraForStation(5, p.camPreset, v);
        engine.flyTo(cam.pos, cam.target, 220, cam.up || [0, 1, 0]);
      }
    );
    const s5ExpInp = s5ExpWrap.querySelector('input');
    if (s5ExpInp) s5ExpInp.id = 'ctrlExplodeSlider';
    grp.appendChild(s5ExpWrap);

    const scenRow = document.createElement('div');
    scenRow.className = 's5-scenario-row';
    const scenarios = [
      {
        label: zh ? '手機降壓\n220→11 V' : 'Charger\n220→11 V',
        run: () => {
          s.txSourceType = 'ac'; s.txDcTransient = 0; s.txVp = 220; s.txNp = 1000; s.txNs = 50;
          s.txLoadConnected = true; s.s5Laminated = true; s.txCopperThick = true; s.txFluxClosed = true; s.txSoftIron = true;
          p.s5PlotTab = 'wave'; p.explode = 0.25;
        },
      },
      {
        label: zh ? 'D.C. 陷阱\nVₛ = 0 V' : 'D.C. Trap\nVₛ = 0 V',
        run: () => {
          s.txSourceType = 'dc'; s.txDcTransient = 0; s.txVp = 12; s.txNp = 200; s.txNs = 100;
          s.txLoadConnected = true; p.s5PlotTab = 'wave'; p.explode = 0.25;
        },
      },
      {
        label: zh ? '高壓輸電\n10→100 kV' : 'HV Grid\n10→100 kV',
        run: () => {
          s.txSourceType = 'ac'; s.txDcTransient = 0; s.s5Laminated = true; s.s5VoltageKv = 100;
          s.txVp = 22; s.txNp = 100; s.txNs = 1000;
          s.txLoadConnected = true; p.s5PlotTab = 'grid'; p.explode = 0.25;
        },
      },
    ];
    scenarios.forEach((sc) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 's5-scenario-btn';
      b.textContent = sc.label;
      b.style.whiteSpace = 'pre-line';
      b.addEventListener('click', () => {
        sc.run();
        const cam = getCameraForStation(5, p.camPreset, p.explode);
        engine.flyTo(cam.pos, cam.target, 320, cam.up || [0, 1, 0]);
        syncS5PlotTabsUI();
        renderStationControls();
        renderStudyDrawer();
        updateTelemetry();
      });
      scenRow.appendChild(b);
    });
    grp.appendChild(scenRow);

    const s5ModeGrp = mkSegGroup(
      zh ? 'S5 專題模式（同步 2D 圖表）' : 'S5 Mode (Synced with 2D Plot)',
      [
        { value: 'wave', label: zh ? '變壓器原理' : 'Transformer' },
        { value: 'loss', label: zh ? '渦流與損耗' : 'Losses' },
        { value: 'grid', label: zh ? '高壓輸電網' : 'HV Grid' },
      ],
      s5Tab,
      (v) => {
        p.s5PlotTab = v;
        syncS5PlotTabsUI();
        renderStationControls();
        updateTelemetry();
      },
      'active-cyan'
    );
    const s5ModeRow = s5ModeGrp.querySelector('.seg-row');
    if (s5ModeRow) s5ModeRow.classList.add('seg-row-3');
    grp.appendChild(s5ModeGrp);

    const loadOn = s.txLoadConnected !== false;
    if (s5Tab === 'wave') {
      grp.appendChild(
        mkSegGroup(
          zh ? '輸入電源類型' : 'Input Source Type',
          [
            { value: 'ac', label: 'A.C. 50 Hz' },
            { value: 'dc', label: zh ? 'D.C. 直流' : 'D.C. Steady' },
          ],
          s.txSourceType || 'ac',
          (v) => {
            s.txSourceType = v;
            s.txDcTransient = 0;
            renderStationControls();
            renderStudyDrawer();
            updateTelemetry();
          },
          'active'
        )
      );
      if ((s.txSourceType || 'ac') === 'dc') {
        const pulseBtn = document.createElement('button');
        pulseBtn.type = 'button';
        pulseBtn.id = 'btnS5DcPulse';
        pulseBtn.className = 's5-pulse-btn';
        pulseBtn.textContent = zh ? '⚡ 開關通斷瞬態（體驗短暫感生）' : '⚡ Switch Make/Break Pulse';
        pulseBtn.addEventListener('click', () => {
          s.txDcTransient = 1.0;
          updateTelemetry();
        });
        grp.appendChild(pulseBtn);
      }

      const s5VpWrap = mkSlider(
        zh ? '輸入電壓 Vₚ' : 'Input Voltage Vₚ',
        { min: 12, max: 240, step: 4, value: s.txVp, format: (v) => `${v} V` },
        (v) => { s.txVp = v; updateTelemetry(); }
      );
      const s5VpInp = s5VpWrap.querySelector('input');
      if (s5VpInp) s5VpInp.id = 'ctrlS5VpSlider';
      grp.appendChild(s5VpWrap);

      grp.appendChild(
        mkSlider(
          zh ? '原線圈匝數 Nₚ' : 'Primary Turns Nₚ',
          { min: 100, max: 2000, step: 100, value: s.txNp, format: (v) => `${v}` },
          (v) => { s.txNp = v; updateTelemetry(); }
        )
      );
      grp.appendChild(
        mkSlider(
          zh ? '副線圈匝數 Nₛ' : 'Secondary Turns Nₛ',
          { min: 20, max: 2000, step: 20, value: s.txNs, format: (v) => `${v}` },
          (v) => { s.txNs = v; updateTelemetry(); }
        )
      );
      const loadRow = document.createElement('div');
      loadRow.className = 'toggle-grid';
      loadRow.appendChild(
        mkSwitch(
          loadOn ? (zh ? '接燈泡負載' : 'Bulb Load ON') : (zh ? '開路空載' : 'Open Secondary'),
          loadOn,
          (v) => { s.txLoadConnected = v; renderStationControls(); renderStudyDrawer(); updateTelemetry(); }
        )
      );
      grp.appendChild(loadRow);
    } else if (s5Tab === 'loss') {
      grp.appendChild(
        mkSegGroup(
          zh ? '變壓器鐵芯結構' : 'Core Structure',
          [
            { value: true, label: t('lamCore') },
            { value: false, label: t('solidCore') },
          ],
          s.s5Laminated,
          (v) => { s.s5Laminated = v; renderStationControls(); renderStudyDrawer(); updateTelemetry(); },
          'active-cyan'
        )
      );
      const s5Toggles = document.createElement('div');
      s5Toggles.className = 'toggle-grid';
      const cuThick = s.txCopperThick !== false;
      const fxClosed = s.txFluxClosed !== false;
      const softFe = s.txSoftIron !== false;
      s5Toggles.append(
        mkSwitch(
          loadOn ? (zh ? '接燈泡負載' : 'Bulb Load ON') : (zh ? '開路空載' : 'Open Secondary'),
          loadOn,
          (v) => { s.txLoadConnected = v; renderStationControls(); renderStudyDrawer(); updateTelemetry(); }
        ),
        mkSwitch(
          cuThick ? (zh ? '粗低阻銅線' : 'Thick Copper') : (zh ? '細高阻銅線' : 'Thin Copper'),
          cuThick,
          (v) => { s.txCopperThick = v; renderStationControls(); renderStudyDrawer(); updateTelemetry(); },
          !cuThick
        ),
        mkSwitch(
          fxClosed ? (zh ? '閉合鐵芯' : 'Closed Core') : (zh ? '漏磁氣隙' : 'Air-Gap Leak'),
          fxClosed,
          (v) => { s.txFluxClosed = v; renderStationControls(); renderStudyDrawer(); updateTelemetry(); },
          !fxClosed
        ),
        mkSwitch(
          softFe ? (zh ? '軟鐵低磁滯' : 'Soft Iron') : (zh ? '硬鋼高磁滯' : 'Hard Steel'),
          softFe,
          (v) => { s.txSoftIron = v; renderStationControls(); renderStudyDrawer(); updateTelemetry(); },
          !softFe
        )
      );
      grp.appendChild(s5Toggles);
    } else {
      const s5VoltWrap = mkSlider(
        zh ? '高壓輸電電壓 V (P = 1 MW, R = 2 Ω)' : 'Grid Voltage V (1 MW, R = 2 Ω)',
        { min: 10, max: 400, step: 10, value: s.s5VoltageKv, format: (v) => `${v} kV` },
        (v) => { s.s5VoltageKv = v; updateTelemetry(); }
      );
      const s5VoltInp = s5VoltWrap.querySelector('input');
      if (s5VoltInp) s5VoltInp.id = 'ctrlS5VoltageSlider';
      grp.appendChild(s5VoltWrap);

      const gridNote = document.createElement('div');
      gridNote.className = 'formula-sub-card';
      gridNote.textContent = zh
        ? '固定輸出功率 P = 1 MW、電纜電阻 R = 2 Ω：升壓 n 倍 ⇒ 電流 I ÷ n ⇒ 電纜損耗 P_loss = I²R ÷ n²。'
        : 'Fixed power P = 1 MW & cable R = 2 Ω: stepping V up n× cuts I by n× and cable loss I²R by n²×.';
      grp.appendChild(gridNote);
    }
  }

  root.appendChild(grp);
}

// =========================================================================
// LIVE TELEMETRY (Strictly from emPhysics.js SSOT at 3 sf)
// =========================================================================
function setMetrics(cells, badgeText = '', bannerText = '', bannerClass = '') {
  const sig = cells.map((c) => c.k).join('|');
  if (sig !== _cachedMetricsKey || dom.telemetryGrid.childElementCount !== cells.length) {
    _cachedMetricsKey = sig;
    dom.telemetryGrid.innerHTML = '';
    for (const c of cells) {
      const cell = document.createElement('div');
      cell.className = 'metric-cell';
      const lbl = document.createElement('div');
      lbl.className = 'metric-label';
      lbl.textContent = c.k;
      const val = document.createElement('div');
      val.className = `metric-val ${c.cls || ''}`;
      val.textContent = c.v;
      cell.append(lbl, val);
      dom.telemetryGrid.appendChild(cell);
    }
  } else {
    const kids = dom.telemetryGrid.children;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      const valEl = kids[i].children[1];
      const nextCls = `metric-val ${c.cls || ''}`;
      if (valEl.className !== nextCls) valEl.className = nextCls;
      if (valEl.textContent !== c.v) valEl.textContent = c.v;
    }
  }
  if (badgeText !== _cachedBadgeText) {
    _cachedBadgeText = badgeText;
    dom.stageBadge.textContent = badgeText;
  }
  const bKey = `${bannerClass}::${bannerText}`;
  if (bKey !== _cachedBannerKey) {
    _cachedBannerKey = bKey;
    dom.modeBanner.className = bannerText ? `mode-banner ${bannerClass}` : 'mode-banner hidden';
    if (bannerText) {
      dom.modeBanner.textContent = bannerText;
    }
  }
}

function getCachedMotorTorqueCurve(params) {
  const key = [
    params.B, params.I, params.N, params.poleType, params.ringType,
    params.coilCount, params.softIronCore ? 1 : 0, params.batteryReversed ? 1 : 0,
    params.polesSwapped ? 1 : 0, params.magnetEnabled ? 1 : 0, params.circuitClosed ? 1 : 0,
  ].join('|');
  if (key !== _cachedTorqueCurveKey || !_cachedTorqueCurveVal) {
    _cachedTorqueCurveKey = key;
    _cachedTorqueCurveVal = sampleMotorTorqueCurve(params, 72);
  }
  return _cachedTorqueCurveVal;
}

function setS1SubHtml(html) {
  const subEl = document.getElementById('s1FormulaSub');
  if (!subEl) return;
  if (html !== _cachedS1SubHtml || !subEl.innerHTML) {
    _cachedS1SubHtml = html;
    subEl.innerHTML = html;
  }
}

function getPhysicsSnapshot() {
  const s = state.sci;
  const isPractical = s.machineBuild === 'practical';
  if (state.station === 1) {
    if (s.s1Mode === 'wire') return computeStraightWireB({ I: s.s1Current, r: s.s1Radius });
    if (s.s1Mode === 'coil') return computeCircularCoilCenterB({ I: s.s1Current, R: 0.06, N: 10 });
    const solLen = Math.max(0.08, Math.min(0.4, Number(s.s1SolLength) || 0.2));
    return computeSolenoidB({ I: s.s1Current, N: s.s1Turns, length: solLen, softIronCore: s.s1SoftIron });
  }
  if (state.station === 2) {
    if (s.s2Mode === 'wire') return computeWireForce({ B: Number(s.s2FieldB ?? s.fieldB), I: s.s2Current, L: 0.2, angleDeg: s.s2AngleDeg });
    if (s.s2Mode === 'parallel') return computeParallelWires({ I1: s.s2Current, I2: s.s2Current2, d: s.s2Sep, sameDirection: s.s2SameDir });
    return computeChargeForce({ B: s.fieldB, angleDeg: s.s2AngleDeg });
  }
  if (state.station === 4) {
    return computeGeneratorState({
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
  }
  if (state.station === 5) {
    const sourceType = s.txSourceType === 'dc' ? 'dc' : 'ac';
    return {
      eddy: computeEddyComparison({ B: 0.5, f: 50, laminated: s.s5Laminated, sourceType }),
      tx: computeTransformer({
        Vp: s.txVp,
        Np: s.txNp,
        Ns: s.txNs,
        coreType: s.s5Laminated ? 'laminated' : 'solid',
        loadConnected: s.txLoadConnected !== false,
        sourceType,
        transientPulse: Number(s.txDcTransient) || 0,
        copperThick: s.txCopperThick !== false,
        fluxClosed: s.txFluxClosed !== false,
        softIron: s.txSoftIron !== false,
      }),
      grid: computeGridTransmission({ P_gen: 1e6, V_trans: s.s5VoltageKv * 1000, R_cable: 2 }),
    };
  }
  return computeMotorState({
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
    backEmfEnabled: s.backEmfEnabled,
    omegaRadS: Math.abs(motorOmega),
  });
}

function updateTelemetry() {
  const zh = isZh();
  const s = state.sci;
  const mask = state.pres.quizHideMask || {};
  const snap = getPhysicsSnapshot();

  dom.telemetryTag.className = `badge ${state.station === 3 && s.backEmfEnabled ? 'badge-ext' : 'badge-core'}`;
  dom.telemetryTag.textContent = state.station === 3 && s.backEmfEnabled ? t('badgeExt') : t('badgeCore');

  if (state.station === 1) {
    if (s.s1Mode === 'wire') {
      const bStr = mask.B ? '???' : formatAutoPrefix(snap.B, 'T');
      const obsDir = state.pres.viewingBack
        ? snap.direction === 'ccw'
          ? 'cw'
          : snap.direction === 'cw'
            ? 'ccw'
            : 'none'
        : snap.direction;
      const dirStr = mask.B
        ? '???'
        : obsDir === 'ccw'
          ? (state.pres.viewingBack ? (zh ? '紙背 CCW (⊙)' : 'Back CCW (⊙)') : 'CCW (⊙)')
          : obsDir === 'cw'
            ? (state.pres.viewingBack ? (zh ? '紙背 CW (⊗)' : 'Back CW (⊗)') : 'CW (⊗)')
            : '0';
      setMetrics(
        [
          { k: 'B(r)', v: bStr, cls: 'is-cyan' },
          { k: zh ? '方向' : 'Direction', v: dirStr, cls: 'is-gold' },
          { k: 'I', v: `${formatSigFigs(s.s1Current, 3)} A` },
          { k: 'r', v: `${formatSigFigs(s.s1Radius * 100, 3)} cm` },
        ],
        `S1 · B = ${bStr}`
      );
      const absI = formatSigFigs(Math.abs(s.s1Current), 3);
      const rM = formatSigFigs(s.s1Radius, 3);
      setS1SubHtml(
        `<div><strong>B = μ₀I / (2πr)</strong></div>` +
        `<div>= (4π×10⁻⁷ × ${absI}) / (2π × ${rM} m)</div>` +
        `<div>= <span style="color:var(--cyan)">${bStr}</span></div>`
      );
    } else if (s.s1Mode === 'coil') {
      const bStr = mask.B ? '???' : formatAutoPrefix(snap.B, 'T');
      const poleStr = mask.B ? '???' : snap.polarity === 'north_front' ? 'N' : snap.polarity === 'south_front' ? 'S' : '—';
      setMetrics(
        [
          { k: zh ? '圓心 B' : 'Center B', v: bStr, cls: 'is-cyan' },
          { k: zh ? '前端磁極' : 'Front Pole', v: poleStr, cls: 'is-gold' },
          { k: 'I', v: `${formatSigFigs(s.s1Current, 3)} A` },
          { k: 'N', v: '10' },
        ],
        `S1 · B = ${bStr}`
      );
    } else {
      const solLen = Math.max(0.08, Math.min(0.4, Number(s.s1SolLength) || 0.2));
      const bCen = mask.B ? '???' : formatAutoPrefix(snap.B_center, 'T');
      const bEnd = mask.B ? '???' : formatAutoPrefix(snap.B_end, 'T');
      const poleStr = mask.B ? '???' : snap.polarity === 'north_right' ? 'N' : snap.polarity === 'north_left' ? 'S' : '—';
      setMetrics(
        [
          { k: zh ? '管內中心 B' : 'Center B', v: bCen, cls: 'is-cyan' },
          { k: zh ? '管口 B/2' : 'End B/2', v: bEnd },
          { k: zh ? '相對磁導 μᵣ' : 'Core μᵣ', v: `${snap.muR}×`, cls: 'is-gold' },
          { k: zh ? '磁極 (右端)' : 'Right Pole', v: poleStr },
        ],
        `S1 · B = ${bCen} · ${s.s1SoftIron ? 'μᵣ=200' : 'Air'}`,
        s.s1SoftIron ? (zh ? 'μᵣ = 200 為非飽和軟鐵芯教學示意倍數。' : 'μᵣ = 200 is illustrative only.') : ''
      );
      const nTurnM = formatSigFigs(s.s1Turns / solLen, 3);
      const absI = formatSigFigs(Math.abs(s.s1Current), 3);
      const lM = formatSigFigs(solLen, 3);
      const muPref = s.s1SoftIron ? 'μᵣ' : '';
      const muFactor = s.s1SoftIron ? `${snap.muR} × ` : '';
      setS1SubHtml(
        `<div><strong>n = N / ℓ</strong> = ${s.s1Turns} / ${lM} m = ${nTurnM} m⁻¹</div>` +
        `<div><strong>B = ${muPref}μ₀NI / ℓ</strong> = ${muFactor}4π×10⁻⁷ × ${nTurnM} × ${absI}</div>` +
        `<div>= <span style="color:var(--cyan)">${bCen}</span>${mask.B ? '' : ` · B/2 = ${bEnd}`}</div>`
      );
    }
    return;
  }

  if (state.station === 2) {
    if (s.s2Mode === 'wire') {
      const bVal = Number(s.s2FieldB ?? s.fieldB);
      const hasB = Math.abs(bVal) >= 0.01;
      const hasI = Math.abs(s.s2Current) > 0.05;
      const fStr = mask.F ? '???' : formatAutoPrefix(snap.F, 'N');
      const nInfo = computeCatapultNull({ B_ext: bVal, I: s.s2Current, angleDeg: s.s2AngleDeg });
      let banner = '';
      let bCls = '';
      if (!hasB) {
        banner = zh ? '無外部磁場（B = 0）：沒有磁力作用（F = 0）。' : 'No external field (B = 0): F = 0 N.';
        bCls = 'status-off';
      } else if (!hasI) {
        banner = zh ? '導線斷電（I = 0）：沒有磁力作用（F = 0）。' : 'Current off (I = 0): F = 0 N.';
        bCls = 'status-off';
      } else if (snap.isParallel) {
        banner = zh ? '導線平行磁場線：sin 0° = 0 ⇒ 零磁力。' : 'Parallel to B: sin 0° = 0 ⇒ F = 0 N.';
        bCls = 'status-off';
      } else if (s.s2ShowCatapult && nInfo.hasNull && !mask.B && !mask.F) {
        const r0 = formatAutoPrefix(nInfo.rNullSI, 'm');
        banner = zh
          ? `彈弓場：r₀ = ${r0}（${nInfo.denseSide === 'below' ? '下密上疏 ⇒ 受力向上' : '上密下疏 ⇒ 受力向下'}）`
          : `Catapult: r₀ = ${r0} (${nInfo.denseSide === 'below' ? 'dense below → force up' : 'dense above → force down'})`;
        bCls = 'status-ok';
      }
      const bDisplay = !hasB
        ? (zh ? '0.00 T (無磁場)' : '0.00 T (OFF)')
        : bVal > 0
          ? `+${formatSigFigs(bVal, 3)} T (→)`
          : `${formatSigFigs(bVal, 3)} T (←)`;
      const iDisplay = mask.I
        ? '???'
        : !hasI
          ? '0.00 A'
          : s.s2Current > 0
            ? `+${formatSigFigs(s.s2Current, 3)} A ⊙`
            : `${formatSigFigs(s.s2Current, 3)} A ⊗`;
      setMetrics(
        [
          { k: 'F = BIl sin θ', v: fStr, cls: 'is-violet' },
          { k: 'B', v: mask.B ? '???' : bDisplay, cls: 'is-cyan' },
          { k: 'I', v: iDisplay, cls: 'is-gold' },
          { k: 'θ (sin θ)', v: `${s.s2AngleDeg}° (${formatSigFigs(snap.sinTheta, 2)})` },
        ],
        `S2 · F = ${fStr}`,
        banner,
        bCls
      );
    } else if (s.s2Mode === 'parallel') {
      const viewMode = s.s2ParallelView === 'net' ? 'net' : 'causal';
      const step = viewMode === 'net' ? 3 : (Number(s.s2ParallelStep) || 3);
      const targetWire = Number(s.s2ParallelTarget) === 1 ? 1 : 2;
      const srcWire = targetWire === 1 ? 2 : 1;
      const bSub = srcWire === 1 ? '₁' : '₂';
      const iSub = targetWire === 1 ? '₁' : '₂';
      const s1 = Math.abs(s.s2Current) < 1e-6 ? 0 : s.s2Current > 0 ? 1 : -1;
      const s2 = Math.abs(s.s2Current2) < 1e-6 ? 0 : s.s2SameDir ? s1 : -s1;
      const sSrc = srcWire === 1 ? s1 : s2;
      const sTgt = targetWire === 1 ? s1 : s2;
      const bZSign = -sSrc * Math.sign(targetWire === 2 ? 1 : -1);
      const bDirZh = bZSign < 0 ? '入紙面 ⊗（俯視向上 ↑）' : '出紙面 ⊙（俯視向下 ↓）';
      const bDirEn = bZSign < 0 ? 'into plane ⊗ (top-down ↑)' : 'out of plane ⊙ (top-down ↓)';
      const fWordZh = targetWire === 2
        ? (snap.interaction === 'attract' ? '向左拉 ←' : '向右推 →')
        : (snap.interaction === 'attract' ? '向右拉 →' : '向左推 ←');
      const fWordEn = targetWire === 2
        ? (snap.interaction === 'attract' ? 'pulls LEFT ←' : 'pushes RIGHT →')
        : (snap.interaction === 'attract' ? 'pulls RIGHT →' : 'pushes LEFT ←');
      const fStr = mask.F ? '???' : formatAutoPrefix(snap.F, 'N');
      const fpmStr = mask.F ? '???' : `${formatAutoPrefix(snap.forcePerMeter, 'N')} m⁻¹`;
      const bVal = targetWire === 2 ? snap.B1at2 : snap.B2at1;
      const bKey = targetWire === 2 ? 'B₁ at 2' : 'B₂ at 1';
      const label = mask.F
        ? '???'
        : snap.interaction === 'attract'
          ? (zh ? '互相吸引' : 'Attract')
          : snap.interaction === 'repel'
            ? (zh ? '互相排斥' : 'Repel')
            : 'F = 0';

      let banner = '';
      let bCls = '';
      if (viewMode === 'net') {
        if (snap.interaction === 'attract') {
          banner = zh
            ? '合成磁場（密疏法）：兩線之間磁場互相抵消（疏）、外側較密 → 向內擠壓相吸。'
            : 'Net field view: field cancels between wires (weak) and bunches outside → inward attraction.';
          bCls = 'status-ok';
        } else if (snap.interaction === 'repel') {
          banner = zh
            ? '合成磁場（密疏法）：兩線之間磁場互相疊加（密）、外側較疏 → 向外推開相斥。'
            : 'Net field view: field reinforces between wires (dense) vs weaker outside → outward repulsion.';
          bCls = '';
        }
      } else if (sSrc === 0) {
        banner = zh
          ? `導線 ${srcWire} 無電流（I${bSub} = 0），未能產生磁場 B${bSub}。`
          : `Wire ${srcWire} carries I${bSub} = 0, so B${bSub} = 0.`;
      } else if (step === 1) {
        banner = zh
          ? `① 右手握拳定則：I${bSub} 沿導線 ${srcWire} → 穿過導線 ${targetWire} 的磁場 B${bSub} 方向為${bDirZh}。`
          : `① Right-Hand Grip: I${bSub} on Wire ${srcWire} makes B${bSub} at Wire ${targetWire} point ${bDirEn}.`;
        bCls = 'status-swap';
      } else if (step === 2 && snap.interaction !== 'zero') {
        banner = zh
          ? `② 弗林明左手定則（俯視）：食指 B${bSub}（${bZSign < 0 ? '↑ / −Z' : '↓ / +Z'}）＋中指 I${iSub}（${sTgt > 0 ? '⊙ / +Y' : '⊗ / −Y'}）⇒ 拇指 F${iSub} ${fWordZh}。`
          : `② Fleming Left-Hand (top-down): B${bSub} (${bZSign < 0 ? '↑ / −Z' : '↓ / +Z'}) + I${iSub} (${sTgt > 0 ? '⊙ / +Y' : '⊗ / −Y'}) ⇒ thumb F${iSub} ${fWordEn}.`;
        bCls = '';
      } else if (snap.unequalCurrents && !mask.F) {
        banner = zh
          ? '牛頓第三定律必考陷阱：即使 I₁ ≠ I₂（B₁ ≠ B₂），兩線受力大小必然相等 F₁ = F₂（因 F ∝ I₁I₂）！'
          : "Newton's 3rd Law trap: even when I₁ ≠ I₂ (B₁ ≠ B₂), both wires feel equal force F₁ = F₂ (F ∝ I₁I₂)!";
        bCls = '';
      } else if (snap.interaction === 'attract') {
        banner = zh
          ? `③ 同向相吸（F₁ = F₂）：導線 1 的 B₁ 令導線 2 向左拉，對稱地導線 2 的 B₂ 令導線 1 向右拉。`
          : '③ Same-direction attraction (F₁ = F₂): B₁ pulls Wire 2 left, and B₂ pulls Wire 1 right.';
        bCls = 'status-ok';
      } else if (snap.interaction === 'repel') {
        banner = zh
          ? `③ 反向相斥（F₁ = F₂）：B${bSub} 方向未變，只因 I${iSub} 反轉，受力即刻反轉向外排斥。`
          : `③ Opposite-direction repulsion (F₁ = F₂): B${bSub} stays fixed while flipped I${iSub} reverses the force outward.`;
        bCls = '';
      }

      setMetrics(
        [
          { k: 'F (L=0.5 m)', v: fStr, cls: 'is-violet' },
          { k: 'F / L', v: fpmStr },
          { k: bKey, v: mask.B ? '???' : formatAutoPrefix(bVal, 'T'), cls: 'is-cyan' },
          { k: zh ? '作用' : 'Action', v: label, cls: 'is-gold' },
        ],
        `S2 · ${label} · ${fStr}`,
        banner,
        bCls
      );
    } else {
      const fStr = mask.F ? '???' : formatAutoPrefix(snap.F, 'N');
      setMetrics(
        [
          { k: 'F = BQv sin θ', v: fStr, cls: 'is-violet' },
          { k: zh ? '軌道半徑 r' : 'Orbit r', v: Number.isFinite(snap.radius) ? formatAutoPrefix(snap.radius, 'm') : '∞', cls: 'is-green' },
          { k: 'v', v: '2.00 × 10^6 m s⁻¹' },
          { k: 'θ', v: `${s.s2AngleDeg}°` },
        ],
        `S2 · e⁻ · F = ${fStr}`
      );
    }
    return;
  }

  const syncAngleSliderUI = (degVal) => {
    const sl = document.getElementById('ctrlAngleSlider');
    const lb = document.getElementById('ctrlAngleVal');
    const rounded = ((Math.round(degVal) % 360) + 360) % 360;
    if (sl && document.activeElement !== sl) {
      sl.value = String(rounded);
    }
    if (lb && document.activeElement !== sl) {
      lb.textContent = `${rounded}°`;
    }
    document.querySelectorAll('.kf-btn[data-kf-deg]').forEach((kb) => {
      const target = Number(kb.dataset.kfDeg);
      kb.classList.toggle('active', Math.abs(rounded - target) <= 2);
    });
  };

  if (state.station === 4) {
    const deg = Math.round(snap.thetaDeg);
    syncAngleSliderUI(deg);
    const isPractical = s.machineBuild === 'practical';
    const isMultiComm = isPractical && s.genRingType === 'commutator';
    const epsStr = mask.I ? '???' : `${formatSigFigs(snap.emfOut, 3)} V`;
    const rmsText = mask.I ? '???' : snap.emfRms !== null ? `${formatSigFigs(snap.emfRms, 3)} V` : zh ? 'N/A（非正弦）' : 'N/A (non-sine)';
    const fluxLabel = snap.fluxIsApprox
      ? (zh ? 'Φ₀ 參考 (近似)' : 'Φ₀ Ref (approx)')
      : 'Φ = BA sin θ';
    const epsLabel = isMultiComm
      ? (zh ? '輸出 ε_out (多相包絡)' : 'Output ε_out (env.)')
      : (zh ? '輸出 ε_out' : 'Output ε_out');
    const approxNote = isMultiComm
      ? (zh ? '（實務弧形磁極＋6 組換向：Φ₀ 為單相近似參考，ε_out 取多相平滑包絡）' : ' (Practical curved poles + 6-coil: Φ₀ is single-coil approx; ε_out is multi-phase envelope.)')
      : isPractical
        ? (zh ? '（實務弧形磁極：Φ₀ 為單相正弦近似參考，徑向磁場拉平 ε 波形）' : ' (Practical curved poles: Φ₀ is sinusoidal approx; radial B flattens ε.)')
        : '';
    setMetrics(
      [
        { k: 'θ', v: `${deg}°`, cls: 'is-gold' },
        { k: fluxLabel, v: formatAutoPrefix(snap.flux, 'Wb'), cls: 'is-cyan' },
        { k: epsLabel, v: epsStr, cls: 'is-gold' },
        { k: 'V_rms', v: rmsText, cls: snap.emfRms !== null && !mask.I ? 'is-green' : '' },
        { k: 'f', v: `${formatSigFigs(snap.freqHz, 3)} Hz` },
        { k: zh ? '楞次阻力矩' : 'Lenz τ', v: `${formatSigFigs(snap.lenzTorque * 1e3, 3)} mN m`, cls: 'is-violet' },
      ],
      `S4 · ${s.genRingType === 'slip' ? 'A.C.' : 'D.C.'} · θ=${deg}° · ε=${epsStr}`,
      (s.genLoadConnected
        ? (zh ? '負載燈泡已接通：產生感生電流及反向楞次阻力矩。' : 'Bulb load connected: Lenz braking torque opposes rotation.')
        : (zh ? '開路空轉：ε 存在但 I_ind = 0、阻力矩 = 0。' : 'Open circuit: ε exists, I_ind = 0, zero Lenz drag.')) + approxNote,
      s.genLoadConnected ? 'status-ok' : 'status-off'
    );
    return;
  }

  if (state.station === 5) {
    const { eddy, tx, grid } = snap;
    const s5Tab = state.pres.s5PlotTab || 'wave';
    const isGridTab = s5Tab === 'grid';
    const kindLabel = tx.kind === 'step_up'
      ? (zh ? '升壓變壓器' : 'Step-Up')
      : tx.kind === 'step_down'
        ? (zh ? '降壓變壓器' : 'Step-Down')
        : (zh ? '1:1 隔離' : '1:1 Isolating');
    let banner = '';
    let bannerCls = 'status-ok';
    const noPowerTransfer = tx.dcSteadyZero || s.txLoadConnected === false;
    const effStr = noPowerTransfer ? 'N/A' : `${formatSigFigs(tx.efficiency * 100, 3)}%`;
    let stageBadgeText = `S5 · ${tx.sourceType === 'dc' ? 'D.C.' : 'A.C.'} · Vₛ=${formatSigFigs(tx.Vs, 3)} V · η=${effStr}`;
    if (isGridTab) {
      stageBadgeText = zh
        ? `S5 · 高壓輸電 · ${s.s5VoltageKv} kV · I=${formatSigFigs(grid.I_line, 3)} A · 損耗 ${formatSigFigs(grid.lossPct, 3)}%`
        : `S5 · HV Grid · ${s.s5VoltageKv} kV · I=${formatSigFigs(grid.I_line, 3)} A · Loss ${formatSigFigs(grid.lossPct, 3)}%`;
      banner = zh
        ? `高壓輸電網（P = 1 MW, R = 2 Ω）：V = ${s.s5VoltageKv} kV ⇒ I = ${formatSigFigs(grid.I_line, 3)} A，電纜損耗 P_loss = ${formatSigFigs(grid.P_loss, 3)} W（${formatSigFigs(grid.lossPct, 3)}%，基準 10 kV 為 2.00%）。`
        : `HV A.C. Grid (P = 1 MW, R = 2 Ω): V = ${s.s5VoltageKv} kV ⇒ I = ${formatSigFigs(grid.I_line, 3)} A, cable loss P_loss = ${formatSigFigs(grid.P_loss, 3)} W (${formatSigFigs(grid.lossPct, 3)}% vs 2.00% at 10 kV).`;
      bannerCls = grid.lossPct < 1 ? 'status-ok' : 'status-warn';
    } else if (tx.dcSteadyZero) {
      banner = zh
        ? '⚠ D.C. 直流輸入：恆定磁通 ΔΦ/Δt = 0，副線圈 Vₛ = 0.00 V（可按「開關通斷瞬態」；理想模型略去原線圈直流銅阻發熱）。'
        : '⚠ Steady D.C.: constant flux (ΔΦ/Δt = 0), Vₛ = 0.00 V. Press Switch Pulse (ideal model ignores primary D.C. copper heat).';
      bannerCls = 'status-err';
    } else if (tx.sourceType === 'dc') {
      banner = zh
        ? `⚡ 開關瞬態脈衝：磁通突變產生短暫 Vₛ ≈ ${formatSigFigs(tx.Vs, 3)} V，隨即歸零。`
        : `⚡ Switch transient: changing flux induces brief Vₛ ≈ ${formatSigFigs(tx.Vs, 3)} V before decaying to 0.`;
      bannerCls = 'status-warn';
    } else if (s.txLoadConnected === false) {
      banner = zh
        ? `${kindLabel}（開路空載）：Vₛ = ${formatSigFigs(tx.Vs, 3)} V 存在，但 Iₛ = 0、Iₚ ≈ 0。`
        : `${kindLabel} (Open Secondary): Vₛ = ${formatSigFigs(tx.Vs, 3)} V present; Iₛ = 0, Iₚ ≈ 0.`;
      bannerCls = 'status-off';
    } else {
      banner = zh
        ? `${kindLabel} (Nₛ/Nₚ = ${formatSigFigs(tx.turnsRatio, 3)}×)：P_in ${formatSigFigs(tx.P_in, 3)} W → P_out ${formatSigFigs(tx.P_out, 3)} W（效率 ${effStr}）。`
        : `${kindLabel} (Nₛ/Nₚ = ${formatSigFigs(tx.turnsRatio, 3)}×): P_in ${formatSigFigs(tx.P_in, 3)} W → P_out ${formatSigFigs(tx.P_out, 3)} W (η = ${effStr}).`;
      bannerCls = tx.efficiency >= 0.9 ? 'status-ok' : 'status-warn';
    }
    const eddyRefVal = tx.dcSteadyZero
      ? '0.00 W'
      : s.s5Laminated
        ? `${formatSigFigs(eddy.P_active, 3)} W (÷400)`
        : `${formatSigFigs(eddy.P_active, 3)} W (${zh ? '基準' : 'base'})`;

    let cells;
    if (s5Tab === 'loss') {
      cells = [
        { k: zh ? '效率 η / 損耗' : 'Eff. η / Loss', v: `${effStr} · ${formatAutoPrefix(tx.P_loss, 'W')}`, cls: noPowerTransfer ? '' : (tx.efficiency >= 0.9 ? 'is-green' : 'is-red') },
        { k: zh ? '渦流基準（獨立示意）' : 'Eddy Ref (100 W scale)', v: eddyRefVal, cls: tx.dcSteadyZero || s.s5Laminated ? 'is-green' : 'is-red' },
        { k: 'P_in → P_out', v: `${formatSigFigs(tx.P_in, 3)} → ${formatSigFigs(tx.P_out, 3)} W`, cls: 'is-gold' },
        { k: zh ? '輸出 Vₛ / Iₛ' : 'Output Vₛ / Iₛ', v: `${formatAutoPrefix(tx.Vs, 'V')} · ${formatAutoPrefix(tx.Is, 'A')}`, cls: tx.dcSteadyZero ? 'is-red' : 'is-cyan' },
      ];
    } else if (s5Tab === 'grid') {
      cells = [
        { k: zh ? '輸電電壓 V' : 'Grid Voltage V', v: `${s.s5VoltageKv} kV`, cls: 'is-gold' },
        { k: zh ? '輸電電流 I' : 'Grid Line I', v: `${formatSigFigs(grid.I_line, 3)} A`, cls: 'is-cyan' },
        { k: zh ? '電纜損耗 P_loss' : 'Cable P_loss', v: formatAutoPrefix(grid.P_loss, 'W'), cls: grid.lossPct < 1 ? 'is-green' : 'is-red' },
        { k: zh ? '電纜損耗 %' : 'Cable Loss %', v: `${formatSigFigs(grid.lossPct, 3)}%`, cls: grid.lossPct < 1 ? 'is-green' : 'is-red' },
      ];
    } else {
      cells = [
        { k: zh ? '輸入 Vₚ / Iₚ' : 'Input Vₚ / Iₚ', v: `${formatAutoPrefix(tx.Vp, 'V')} · ${formatAutoPrefix(tx.Ip, 'A')}`, cls: 'is-gold' },
        { k: zh ? '輸出 Vₛ / Iₛ' : 'Output Vₛ / Iₛ', v: `${formatAutoPrefix(tx.Vs, 'V')} · ${formatAutoPrefix(tx.Is, 'A')}`, cls: tx.dcSteadyZero ? 'is-red' : 'is-cyan' },
        { k: zh ? '匝數比 Nₛ/Nₚ' : 'Turns Nₛ/Nₚ', v: `${formatSigFigs(tx.turnsRatio, 3)}×` },
        { k: zh ? '效率 η / 損耗' : 'Eff. η / Loss', v: `${effStr} · ${formatAutoPrefix(tx.P_loss, 'W')}`, cls: noPowerTransfer ? '' : (tx.efficiency >= 0.9 ? 'is-green' : 'is-red') },
      ];
    }
    setMetrics(cells, stageBadgeText, banner, bannerCls);
    return;
  }

  // S0 / S3 Motor — full semantic causal status banner
  const deg = Math.round(snap.thetaDeg);
  if (state.station === 3) {
    syncAngleSliderUI(deg);
    const liveEl = document.getElementById('ctrlMotorCurrentLive');
    if (liveEl) {
      liveEl.textContent = zh
        ? `實際電樞電流 I_eff = ${formatSigFigs(snap.I_eff, 3)} A（反電動勢 ε_b = ${formatSigFigs(snap.backEmf, 3)} V）`
        : `Actual I_eff = ${formatSigFigs(snap.I_eff, 3)} A (Back e.m.f. ε_b = ${formatSigFigs(snap.backEmf, 3)} V)`;
    }
  }
  const expectedCW = Boolean(s.batteryReversed) === Boolean(s.polesSwapped);
  const isMulti = snap.coilCount > 1;
  let bannerText = '';
  let bannerCls = '';
  if (state.station !== 0) {
    if (mask.F) {
      bannerText = '???';
      bannerCls = 'status-off';
    } else {
      switch (snap.modeNote) {
        case 'switch_open':
          bannerText = t('statusSwitchOpen'); bannerCls = 'status-off'; break;
        case 'no_field':
          bannerText = t('statusNoB'); bannerCls = 'status-off'; break;
        case 'direct_twisted':
          bannerText = t(isMulti ? 'statusMultiDirectTwisted' : 'statusDirectTwisted'); bannerCls = 'status-err'; break;
        case 'direct_brake':
          bannerText = t(isMulti ? 'statusMultiDirectBrake' : 'statusDirectBrake'); bannerCls = 'status-err'; break;
        case 'direct_oscillating':
          bannerText = t(isMulti ? 'statusMultiDirectOsc' : 'statusDirectOsc'); bannerCls = 'status-err'; break;
        case 'torque_reversed':
          bannerText = t(isMulti ? 'statusMultiSlipRev' : 'statusSlipRev'); bannerCls = 'status-err'; break;
        case 'oscillating':
          bannerText = t(isMulti ? 'statusMultiSlipOsc' : 'statusSlipOsc'); bannerCls = 'status-err'; break;
        case 'in_gap':
          bannerText = gapKickActive ? t('statusGapKick') : t('statusGap'); bannerCls = 'status-gap'; break;
        case 'dead_spot':
          bannerText = t('statusDeadSpot'); bannerCls = 'status-gap'; break;
        case 'commutated':
          bannerText = t('statusCommutated'); bannerCls = 'status-swap'; break;
        default:
          bannerText = state.pres.paused
            ? (expectedCW ? t('statusPauseCW') : t('statusPauseCCW'))
            : (expectedCW ? t('statusRunCW') : t('statusRunCCW'));
          bannerCls = 'status-ok';
      }
    }
  }
  const tauStr = mask.F ? '???' : `${formatSigFigs(snap.torque_mNm, 3)} mN m`;
  const torqueCurve = !s.backEmfEnabled
    ? getCachedMotorTorqueCurve({
        B: s.fieldB,
        I: s.motorCurrent,
        N: s.machineBuild === 'practical' ? 60 : (s.simpleTurns || 4),
        poleType: s.machineBuild === 'practical' ? 'curved' : 'flat',
        ringType: s.motorRingType,
        coilCount: s.machineBuild === 'practical' ? 6 : 1,
        softIronCore: s.softIronCore,
        batteryReversed: s.batteryReversed,
        polesSwapped: s.polesSwapped,
        magnetEnabled: s.magnetEnabled,
        circuitClosed: s.circuitClosed,
      })
    : null;
  const rippleCellVal = s.backEmfEnabled
    ? `${formatSigFigs(snap.backEmf, 3)} V`
    : torqueCurve.reversesSign
    ? zh
      ? 'N/A（反向力矩）'
      : 'N/A (Reversing)'
    : !torqueCurve.hasTorque || torqueCurve.ripplePct === null
    ? 'N/A'
    : `${formatSigFigs(torqueCurve.ripplePct, 3)}%`;
  const cells = [
    { k: 'θ', v: `${deg}°`, cls: 'is-gold' },
    { k: 'τ', v: tauStr, cls: 'is-violet' },
    { k: zh ? 'A 邊電流 iA' : 'Side A iA', v: mask.I ? '???' : snap.iA > 0 ? '⊙ (+Z)' : snap.iA < 0 ? '⊗ (−Z)' : '0', cls: 'is-gold' },
    { k: 'I_eff', v: `${formatSigFigs(snap.I_eff, 3)} A` },
    { k: 'B_eff', v: `${formatSigFigs(snap.B_eff, 3)} T`, cls: 'is-cyan' },
    {
      k: s.backEmfEnabled ? (zh ? '反電動勢 ε_b' : 'Back e.m.f.') : (zh ? '力矩紋波' : 'Ripple'),
      v: rippleCellVal,
    },
  ];
  setMetrics(
    cells,
    `${state.station === 0 ? 'S0' : 'S3'} · θ=${deg}° · τ=${tauStr}`,
    bannerText,
    bannerCls
  );
}

// =========================================================================
// NAVIGATION, VIEW, TOUR & QUIZ
// =========================================================================
function isQuestionAnswered(q) {
  if (q.kind === 'numeric') return Boolean(state.learn.quizResults && state.learn.quizResults[q.id]);
  return state.learn.quizAnswers[q.id] !== undefined;
}

function isQuestionCorrect(q) {
  if (q.kind === 'numeric') {
    const r = state.learn.quizResults && state.learn.quizResults[q.id];
    return Boolean(r && r.ok);
  }
  return state.learn.quizAnswers[q.id] === q.ans;
}

function syncQuizRevealUI() {
  if (!dom.btnQuizReveal3D) return;
  if (dom.quizReveal3DText) dom.quizReveal3DText.textContent = t('quizReveal3D');
  const show = quizDemoActive && state.pres.quizHideMask !== null;
  dom.btnQuizReveal3D.classList.toggle('hidden', !show);
}

function clearQuizMask() {
  state.pres.quizHideMask = null;
  syncQuizRevealUI();
}

function setStation(id) {
  const next = Math.max(0, Math.min(5, Math.round(Number(id) || 0)));
  state.station = next;
  state.learn.activePreset = null;
  s0Dismissed = false;
  clearQuizMask();
  if (next === 3 || next === 4) {
    state.pres.camPreset = 'iso';
  }
  syncCamHudUI();
  syncS5PlotTabsUI();
  const cam = getCameraForStation(next, state.pres.camPreset, state.pres.explode);
  engine.flyTo(cam.pos, cam.target, 680, cam.up || [0, 1, 0]);
  syncS0OverlayVisibility();
  renderStationTabs();
  renderPresetButtons();
  renderStationControls();
  populatePartPicker();
  renderInspector();
  renderStudyDrawer();
  refreshEngineLabels();
  updateAssumpCopy();
  updateTransportUI();
  updateTelemetry();
  const stMeta = STATIONS.find((x) => x.id === next);
  if (stMeta) announceSr(`${stMeta.code} ${isZh() ? stMeta.zh : stMeta.en}`);
}

function setCamPreset(name) {
  const allowed = getAllowedCamPresets();
  if (!allowed.includes(name)) return;
  state.pres.camPreset = name;
  setCamMenuOpen(false);
  syncCamHudUI();
  const cam = getCameraForStation(state.station, name, state.pres.explode);
  engine.flyTo(cam.pos, cam.target, 680, cam.up || [0, 1, 0]);
}

function applyPreset(presetId) {
  const p = PRESETS.find((x) => x.id === presetId);
  if (!p) return;
  clearQuizMask();
  p.apply(state);
  state.learn.activePreset = p.id;
  if (state.station === 3) motorOmega = 0;
  setStation(state.station);
  state.learn.activePreset = p.id;
  renderPresetButtons();
  renderStationControls();
  syncS0OverlayVisibility();
  updateTransportUI();
  updateTelemetry();
}

function toggleMobile2D(force) {
  const next = typeof force === 'boolean' ? force : !state.pres.mobile2dOpen;
  state.pres.mobile2dOpen = next;
  document.body.classList.toggle('mobile-2d-open', next);
  if (dom.btnMobile2D) {
    dom.btnMobile2D.classList.toggle('active', next);
    dom.btnMobile2D.setAttribute('aria-pressed', next ? 'true' : 'false');
    syncMobile2DLabel();
  }
  if (dom.btnTour2D) {
    dom.btnTour2D.classList.toggle('active', next);
    dom.btnTour2D.setAttribute('aria-pressed', next ? 'true' : 'false');
  }
  resizeAll();
}

function setMobileLayersOpen(open) {
  const next = Boolean(open);
  document.body.classList.toggle('mobile-layers-open', next);
  if (dom.btnMobileLayers) {
    dom.btnMobileLayers.classList.toggle('active', next);
    dom.btnMobileLayers.setAttribute('aria-expanded', next ? 'true' : 'false');
  }
}

function toggleTheatre(force) {
  const next = typeof force === 'boolean' ? force : !state.pres.theatreMode;
  state.pres.theatreMode = next;
  document.body.classList.toggle('theatre-mode', next);
  dom.btnTheatre.setAttribute('aria-pressed', next ? 'true' : 'false');
  syncResponsiveChipLabels();
  if (next) {
    setDrawerOpen(false);
    setMobileLayersOpen(false);
    setCamMenuOpen(false);
    setAssumpOpen(false);
  }
  resizeAll();
}

function setDrawerOpen(open) {
  const drawerMode = isDrawerMode();
  const next = Boolean(open && drawerMode);
  state.pres.drawerOpen = next;
  dom.sidePanel.classList.toggle('drawer-open', next);
  dom.sidePanel.inert = drawerMode && !next;
  document.body.classList.toggle('drawer-half', Boolean(next && drawerMode && state.pres.drawerDetent !== 'full'));
  dom.drawerBackdrop.classList.toggle('hidden', !next);
  dom.btnDrawerToggle.setAttribute('aria-expanded', next ? 'true' : 'false');
  if (next) {
    setMobileLayersOpen(false);
    setCamMenuOpen(false);
    setAssumpOpen(false);
  }
}

function updateTransportUI() {
  const paused = state.pres.paused;
  const playTxt = paused ? t('btnPlay') : t('btnPause');
  dom.btnPlay.setAttribute('aria-pressed', paused ? 'true' : 'false');
  dom.btnPlay.setAttribute('aria-label', playTxt);
  dom.playLabel.textContent = playTxt;
  dom.playIcon.innerHTML = paused
    ? '<polygon points="6 4 20 12 6 20 6 4"></polygon>'
    : '<rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>';
  dom.btnReset.setAttribute('aria-label', t('btnResetStation'));
  dom.btnReset.title = t('btnResetStation');
  dom.speedSelect.value = String(state.pres.speed);
  const syncTog = (btn, on) => {
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  };
  syncTog(dom.btnTogLabels, state.pres.showLabels);
  syncTog(dom.btnTogVectors, state.pres.showVectors);
  syncTog(dom.btnTogBField, state.pres.showBField);
  syncTog(dom.btnTogHand, state.pres.showHand);
  if (dom.btnTogEco) {
    syncTog(dom.btnTogEco, Boolean(state.pres.ecoMode));
    dom.btnTogEco.title = t('btnEcoTip');
  }
  updateLayerAvailability();
  if (dom.btnMobile2D) {
    syncTog(dom.btnMobile2D, Boolean(state.pres.mobile2dOpen));
    syncMobile2DLabel();
  }
  if (dom.btnTour2D) syncTog(dom.btnTour2D, Boolean(state.pres.mobile2dOpen));
  dom.btnTeacher.setAttribute('aria-pressed', state.learn.teacherMode ? 'true' : 'false');
  dom.btnQuizTeacher.setAttribute('aria-pressed', state.learn.teacherMode ? 'true' : 'false');
  if (dom.btnMobileTeacher) {
    dom.btnMobileTeacher.classList.toggle('active', state.learn.teacherMode);
    dom.btnMobileTeacher.setAttribute('aria-pressed', state.learn.teacherMode ? 'true' : 'false');
  }
}

// TOUR
function syncLayoutClasses() {
  document.body.classList.toggle('theatre-mode', state.pres.theatreMode);
  document.body.classList.toggle('mobile-2d-open', Boolean(state.pres.mobile2dOpen));
  document.body.classList.toggle('tour-active', Boolean(state.learn.tourOpen));
  document.body.classList.toggle('eco-mode', Boolean(state.pres.ecoMode));
  dom.btnTheatre.setAttribute('aria-pressed', state.pres.theatreMode ? 'true' : 'false');
  syncResponsiveChipLabels();
  if (dom.btnMobile2D) {
    dom.btnMobile2D.classList.toggle('active', Boolean(state.pres.mobile2dOpen));
    dom.btnMobile2D.setAttribute('aria-pressed', state.pres.mobile2dOpen ? 'true' : 'false');
  }
  if (dom.btnTour2D) {
    dom.btnTour2D.classList.toggle('active', Boolean(state.pres.mobile2dOpen));
    dom.btnTour2D.setAttribute('aria-pressed', state.pres.mobile2dOpen ? 'true' : 'false');
  }
  syncSideCollapseUI();
  setSideTab(state.pres.sideTab || 'controls');
  setMobile2dTab(state.pres.mobile2dTab || 'graph');
  setDrawerDetent(state.pres.drawerDetent || 'half');
  setDrawerOpen(state.pres.drawerOpen);
  resizeAll();
}

function snapCamForStation(next) {
  syncCamHudUI();
  const target = getCameraForStation(next, state.pres.camPreset, state.pres.explode);
  const up = target.up || [0, 1, 0];
  engine.camera.up.set(up[0], up[1], up[2]);
  engine.camera.position.set(target.pos[0], target.pos[1], target.pos[2]);
  engine.controls.target.set(target.target[0], target.target[1], target.target[2]);
  engine.controls.update();
  engine.camAnim = null;
}

function formatTourTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function getTourTrack(step, lang = isZh() ? 'zh' : 'en') {
  const ch = TOUR_CHAPTERS[step] || TOUR_CHAPTERS[0];
  return {
    src: lang === 'en' ? ch.audioEn : ch.audioZh,
    durationSec: lang === 'en' ? ch.durationSecEn : ch.durationSec,
  };
}

function syncTourButtonIconsAndLabels() {
  if (dom.btnTourMute) {
    const muted = tourAudio ? tourAudio.muted : false;
    dom.btnTourMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
    if (dom.btnTourMuteText) dom.btnTourMuteText.textContent = muted ? t('tourUnmute') : t('tourMute');
    if (dom.btnTourMuteIcon) {
      dom.btnTourMuteIcon.innerHTML = muted
        ? '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line>'
        : '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>';
    }
  }
  const playing = tourAudio ? tourAudio.isPlaying() : false;
  if (dom.btnTourPlayText) {
    dom.btnTourPlayText.textContent = tourEnded
      ? t('tourReplayAll')
      : playing
        ? (isZh() ? '暫停' : 'Pause')
        : (isZh() ? '繼續' : 'Play');
  }
  if (dom.btnTourPlayIcon) {
    dom.btnTourPlayIcon.innerHTML = (tourEnded || !playing)
      ? '<polygon points="6 4 20 12 6 20 6 4"></polygon>'
      : '<rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>';
  }
}

function setTourDotsOpen(open) {
  const next = Boolean(open);
  dom.tourBar.classList.toggle('dots-open', next);
  if (dom.btnTourChapters) {
    dom.btnTourChapters.setAttribute('aria-expanded', next ? 'true' : 'false');
    dom.btnTourChapters.classList.toggle('active', next);
  }
}

function renderTourChapterDots() {
  if (!dom.tourChapterDots) return;
  if (dom.tourChapterDots.childElementCount !== TOUR_CHAPTERS.length) {
    dom.tourChapterDots.innerHTML = '';
    TOUR_CHAPTERS.forEach((ch, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tour-dot';
      btn.setAttribute('role', 'tab');
      btn.dataset.tourStep = String(idx);
      btn.textContent = String(idx + 1);
      btn.title = isZh() ? ch.zh.title : ch.en.title;
      btn.addEventListener('click', () => {
        applyTourChapter(idx, { autoPlay: true });
        if (window.innerWidth <= 680) setTourDotsOpen(false);
      });
      dom.tourChapterDots.appendChild(btn);
    });
  }
  const cur = state.learn.tourStep;
  dom.tourChapterDots.querySelectorAll('.tour-dot').forEach((btn, idx) => {
    const ch = TOUR_CHAPTERS[idx];
    btn.classList.toggle('active', idx === cur);
    btn.classList.toggle('done', idx < cur);
    btn.setAttribute('aria-selected', idx === cur ? 'true' : 'false');
    btn.title = isZh() ? ch.zh.title : ch.en.title;
  });
}

function renderTourProgressMarkers(chapterId, lang, durationSec) {
  if (!dom.tourProgressMarkers) return;
  const key = `${chapterId}:${lang}:${Math.round((Number(durationSec) || 0) * 10)}`;
  if (tourMarkersKey === key) return;
  tourMarkersKey = key;
  dom.tourProgressMarkers.innerHTML = '';
  const ev = evaluateTourCue(chapterId, lang, 0, durationSec);
  for (const m of ev.markers) {
    const dot = document.createElement('span');
    dot.className = 'tour-cue-mark';
    dot.style.left = `${(m.frac * 100).toFixed(2)}%`;
    dot.dataset.tsec = String(m.tSec);
    dot.title = m.label || '';
    dom.tourProgressMarkers.appendChild(dot);
  }
}

function syncTourChoreography(curSec, { force = false } = {}) {
  if (!state.learn.tourOpen) return;
  const ch = TOUR_CHAPTERS[state.learn.tourStep];
  if (!ch || !ch.id) return;
  const lang = isZh() ? 'zh' : 'en';
  const dur = (tourAudio ? tourAudio.getDuration() : 0) || getTourTrack(state.learn.tourStep, lang).durationSec || 18;
  const ev = evaluateTourCue(ch.id, lang, curSec, dur);
  const cueKey = `${ch.id}:${lang}`;
  const cueChanged = force || ev.cueIdx !== tourActiveCueIdx || cueKey !== tourLastCueKey;

  const def = TOUR_CHOREOGRAPHY[ch.id];
  if (cueChanged) {
    tourActiveCueIdx = ev.cueIdx;
    tourLastCueKey = cueKey;
    const prevPaused = state.pres.paused;
    const prevExplode = state.pres.explode;
    let effectiveCam = null;
    let effectiveCamOverride = null;
    let effectiveCamCueIdx = -1;

    if (def && def.cues && def.cues.length > 0) {
      // Idempotently replay Beat 0..cueIdx so scrub forward/back always yields exact state
      for (let i = 0; i <= ev.cueIdx; i++) {
        const c = def.cues[i];
        if (i < ev.cueIdx && typeof c.lerp === 'function') {
          c.apply(state);
          c.lerp(state, 1);
        } else {
          c.apply(state);
        }
        if (c.cam) {
          effectiveCam = c.cam;
          effectiveCamOverride = c.camOverride || null;
          effectiveCamCueIdx = i;
        }
      }
      if (typeof ev.cue.lerp === 'function') {
        ev.cue.lerp(state, ev.u);
      }
      if (ch.id === 'ch07' && ev.cueIdx === 3 && prevPaused && Math.abs(motorOmega) < 1.5) {
        motorOmega = 3.2;
      }
    } else if (typeof ch.apply === 'function') {
      ch.apply(state);
      effectiveCam = state.pres.camPreset;
    }

    const camKey = effectiveCamOverride ? `${effectiveCam}:${effectiveCamCueIdx}` : effectiveCam;
    if (effectiveCam && !tourUserOrbited && (force || camKey !== tourLastCamKey)) {
      state.pres.camPreset = effectiveCam;
      tourLastCamKey = camKey;
      syncCamHudUI();
      const camTarget = effectiveCamOverride
        ? applyPortraitFraming(
            { pos: effectiveCamOverride.pos, target: effectiveCamOverride.target, up: [0, 1, 0] },
            state.station,
            effectiveCam,
            state.pres.explode
          )
        : getTourCameraForStation(state.station, state.pres.camPreset, state.pres.explode);
      engine.flyTo(camTarget.pos, camTarget.target, force ? 420 : 680, camTarget.up || [0, 1, 0]);
    } else if (state.pres.explode !== prevExplode && !tourUserOrbited && !engine.camAnim) {
      const camTarget = getTourCameraForStation(state.station, state.pres.camPreset, state.pres.explode);
      engine.camera.position.set(camTarget.pos[0], camTarget.pos[1], camTarget.pos[2]);
      engine.controls.target.set(camTarget.target[0], camTarget.target[1], camTarget.target[2]);
    }

    engine.setTourSpotlight(ev.cue ? (ev.cue.spotlight || null) : null);

    if (dom.tourSubtitle) {
      if (ev.cue) {
        dom.tourSubtitle.textContent = lang === 'en' ? ev.cue.subEn : ev.cue.subZh;
      } else {
        dom.tourSubtitle.textContent = lang === 'en' ? ch.en.subtitle : ch.zh.subtitle;
      }
    }
    if (dom.tourCueBadge) {
      const badge = ev.cue ? (lang === 'en' ? ev.cue.badgeEn : ev.cue.badgeZh) : null;
      if (badge) {
        dom.tourCueBadge.textContent = badge;
        dom.tourCueBadge.classList.remove('hidden');
      } else {
        dom.tourCueBadge.classList.add('hidden');
      }
    }
    document.body.classList.toggle('tour-highlight-2d', Boolean(ev.cue && ev.cue.highlight2D));
    tourLastLerpExplode = state.pres.explode;

    syncS0OverlayVisibility();
    syncPaperBackState();
    syncS5PlotTabsUI();
    syncCamHudUI();
    renderStationTabs();
    renderStationControls();
    populatePartPicker();
    renderInspector();
    renderStudyDrawer();
    refreshEngineLabels();
    updateTransportUI();
    updateTelemetry();
    return;
  }

  // Continuous smoothstep lerp between discrete beats (sync live slider values without rebuilding DOM)
  if (ev.cue && typeof ev.cue.lerp === 'function') {
    const prevExp = state.pres.explode;
    ev.cue.lerp(state, ev.u);
    syncLiveControlSliders();
    if (Math.abs(state.pres.explode - prevExp) > 0.0005 && !tourUserOrbited) {
      if (Math.abs(state.pres.explode - (tourLastLerpExplode ?? -1)) > 0.004) {
        tourLastLerpExplode = state.pres.explode;
        const camT = getTourCameraForStation(state.station, state.pres.camPreset, state.pres.explode);
        if (engine.camAnim) {
          engine.camAnim.toPos.set(camT.pos[0], camT.pos[1], camT.pos[2]);
          engine.camAnim.toTarget.set(camT.target[0], camT.target[1], camT.target[2]);
        } else {
          engine.camera.position.x += (camT.pos[0] - engine.camera.position.x) * 0.28;
          engine.camera.position.y += (camT.pos[1] - engine.camera.position.y) * 0.28;
          engine.camera.position.z += (camT.pos[2] - engine.camera.position.z) * 0.28;
          engine.controls.target.x += (camT.target[0] - engine.controls.target.x) * 0.28;
          engine.controls.target.y += (camT.target[1] - engine.controls.target.y) * 0.28;
          engine.controls.target.z += (camT.target[2] - engine.controls.target.z) * 0.28;
        }
      }
    }
  }
}

function syncLiveControlSliders() {
  const s = state.sci;
  const p = state.pres;
  const syncById = (id, val) => {
    const el = document.getElementById(id);
    if (el && typeof el._syncVal === 'function') el._syncVal(val);
  };
  if (state.station === 1) {
    syncById('ctrlS1CurrentSlider', s.s1Current);
    syncById('ctrlS1Radius', s.s1Radius);
  } else if (state.station === 2) {
    syncById('ctrlS2AngleSlider', s.s2AngleDeg);
    syncById('ctrlS2FieldBSlider', Number(s.s2FieldB ?? s.fieldB));
  } else if (state.station === 5) {
    syncById('ctrlS5VpSlider', s.txVp);
    syncById('ctrlS5VoltageSlider', s.s5VoltageKv);
  }
  syncById('ctrlExplodeSlider', p.explode);
}

function syncTourProgressUI() {
  if (!state.learn.tourOpen || !tourAudio) return;
  const cur = tourAudio.getCurrentTime();
  const dur = tourAudio.getDuration() || getTourTrack(state.learn.tourStep).durationSec || 1;
  const frac = Math.max(0, Math.min(1, cur / Math.max(0.1, dur)));
  dom.tourProgressFill.style.width = `${(frac * 100).toFixed(1)}%`;
  if (dom.tourProgress) dom.tourProgress.setAttribute('aria-valuenow', String(Math.round(frac * 100)));
  if (dom.tourTimeText) dom.tourTimeText.textContent = `${formatTourTime(cur)} / ${formatTourTime(dur)}`;
  if (dom.tourProgressMarkers) {
    dom.tourProgressMarkers.querySelectorAll('.tour-cue-mark').forEach((el) => {
      const tSec = Number(el.dataset.tsec) || 0;
      el.classList.toggle('passed', cur + 0.02 >= tSec);
    });
  }
}

function initTourAudio() {
  if (tourAudio) return tourAudio;
  tourAudio = new TourAudioMaster({
    onStateChange: () => updateTourUI(),
    onTimeUpdate: () => {
      syncTourProgressUI();
      if (state.learn.tourOpen && tourAudio) {
        syncTourChoreography(tourAudio.getCurrentTime());
      }
    },
    onEnded: (meta) => {
      if (!state.learn.tourOpen || !meta || meta.chapterIdx !== state.learn.tourStep) return;
      if (state.learn.tourStep < TOUR_CHAPTERS.length - 1) {
        applyTourChapter(state.learn.tourStep + 1, { autoPlay: true });
      } else {
        tourEnded = true;
        updateTourUI();
      }
    },
  });
  return tourAudio;
}

function reloadTourAudioForLang(startSec = 0) {
  if (!state.learn.tourOpen) return;
  const audio = initTourAudio();
  const lang = isZh() ? 'zh' : 'en';
  const tr = getTourTrack(state.learn.tourStep, lang);
  const wasPlaying = audio.isPlaying() || audio.isLoading();
  tourEnded = false;
  audio.loadAndPlay({
    chapterIdx: state.learn.tourStep,
    lang,
    src: tr.src,
    durationHint: tr.durationSec,
    autoPlay: wasPlaying,
    startSec,
  });
  if (state.learn.tourStep + 1 < TOUR_CHAPTERS.length) {
    audio.prefetch(getTourTrack(state.learn.tourStep + 1, lang).src);
  }
  const ch = TOUR_CHAPTERS[state.learn.tourStep];
  renderTourProgressMarkers(ch.id, lang, tr.durationSec);
  syncTourChoreography(startSec, { force: true });
  updateTourUI();
}

function openTour() {
  if (state.learn.quizOpen || quizDemoActive) closeQuiz(false);
  setDrawerOpen(false);
  setMobileLayersOpen(false);
  setCamMenuOpen(false);
  setAssumpOpen(false);
  setTourDotsOpen(false);
  if (!state.learn.tourOpen) stateStack.push('tour', state);
  initTourAudio();
  state.learn.tourOpen = true;
  state.learn.tourStep = 0;
  tourEnded = false;
  tourUserOrbited = false;
  tourActiveCueIdx = -1;
  tourLastCamKey = null;
  tourLastCueKey = '';
  tourMarkersKey = '';
  if (isPortraitMobile()) {
    state.pres.mobile2dOpen = false;
    document.body.classList.remove('mobile-2d-open');
    if (dom.btnMobile2D) {
      dom.btnMobile2D.classList.remove('active');
      dom.btnMobile2D.setAttribute('aria-pressed', 'false');
      syncMobile2DLabel();
    }
    if (dom.btnTour2D) {
      dom.btnTour2D.classList.remove('active');
      dom.btnTour2D.setAttribute('aria-pressed', 'false');
    }
  }
  document.body.classList.add('tour-active');
  dom.tourBar.classList.remove('hidden');
  resizeAll();
  applyTourChapter(0, { autoPlay: true });
  syncS0OverlayVisibility();
}

function applyTourChapter(idx, { startSec = 0, autoPlay = true } = {}) {
  const n = TOUR_CHAPTERS.length;
  const step = Math.max(0, Math.min(n - 1, Math.round(Number(idx) || 0)));
  state.learn.tourStep = step;
  tourEnded = false;
  tourUserOrbited = false;
  tourActiveCueIdx = -1;
  tourLastCamKey = null;
  tourLastCueKey = '';
  tourLastLerpExplode = null;
  const ch = TOUR_CHAPTERS[step];
  const lang = isZh() ? 'zh' : 'en';
  const tr = getTourTrack(step, lang);

  const audio = initTourAudio();
  audio.loadAndPlay({
    chapterIdx: step,
    lang,
    src: tr.src,
    durationHint: tr.durationSec,
    autoPlay,
    startSec,
  });
  if (step + 1 < n) {
    audio.prefetch(getTourTrack(step + 1, lang).src);
  }

  renderTourProgressMarkers(ch.id, lang, tr.durationSec);
  syncTourChoreography(startSec, { force: true });
  updateTourUI();
}

function updateTourUI() {
  if (!state.learn.tourOpen) {
    dom.tourBar.classList.add('hidden');
    if (dom.tourCueBadge) dom.tourCueBadge.classList.add('hidden');
    document.body.classList.remove('tour-highlight-2d');
    return;
  }
  dom.tourBar.classList.remove('hidden');
  const ch = TOUR_CHAPTERS[state.learn.tourStep];
  const lang = isZh() ? 'zh' : 'en';
  const copy = lang === 'en' ? ch.en : ch.zh;
  dom.tourTitle.textContent = copy.title;
  const cur = tourAudio ? tourAudio.getCurrentTime() : 0;
  const dur = (tourAudio ? tourAudio.getDuration() : 0) || getTourTrack(state.learn.tourStep, lang).durationSec || 18;
  const ev = evaluateTourCue(ch.id, lang, cur, dur);
  dom.tourSubtitle.textContent = ev.cue ? (lang === 'en' ? ev.cue.subEn : ev.cue.subZh) : copy.subtitle;
  if (dom.tourStepBadge) {
    dom.tourStepBadge.textContent = `${state.learn.tourStep + 1}/${TOUR_CHAPTERS.length}`;
  }
  const loading = tourAudio ? tourAudio.isLoading() : false;
  const blocked = tourAudio ? Boolean(tourAudio.fallbackActive) : false;
  dom.btnTourPrev.disabled = state.learn.tourStep <= 0;
  dom.btnTourNext.disabled = state.learn.tourStep >= TOUR_CHAPTERS.length - 1;
  syncTourButtonIconsAndLabels();
  dom.tourAudioNote.textContent = tourEnded
    ? t('tourEnded')
    : blocked
      ? t('tourAutoplayBlocked')
      : loading
        ? t('tourLoading')
        : t('tourAudioNote');
  renderTourChapterDots();
  renderTourProgressMarkers(ch.id, lang, dur);
  syncTourProgressUI();
}

function closeTour() {
  if (!state.learn.tourOpen) return;
  state.learn.tourOpen = false;
  tourEnded = false;
  tourActiveCueIdx = -1;
  tourUserOrbited = false;
  tourLastCamKey = null;
  tourLastCueKey = '';
  tourLastLerpExplode = null;
  tourMarkersKey = '';
  if (tourAudio) tourAudio.stop();
  engine.setTourSpotlight(null);
  if (dom.tourCueBadge) dom.tourCueBadge.classList.add('hidden');
  if (dom.tourProgressMarkers) dom.tourProgressMarkers.innerHTML = '';
  if (dom.tourSubtitle) dom.tourSubtitle.classList.remove('sub-expanded');
  document.body.classList.remove('tour-highlight-2d');
  setTourDotsOpen(false);
  document.body.classList.remove('tour-active');
  dom.tourBar.classList.add('hidden');
  stateStack.pop('tour', state);
  syncS0OverlayVisibility();
  syncLayoutClasses();
  snapCamForStation(state.station);
  renderStationTabs();
  renderStationControls();
  renderInspector();
  renderStudyDrawer();
  refreshEngineLabels();
  updateTransportUI();
  updateTelemetry();
}

// QUIZ
function openQuiz() {
  if (state.learn.tourOpen) closeTour();
  setDrawerOpen(false);
  setMobileLayersOpen(false);
  setCamMenuOpen(false);
  setAssumpOpen(false);
  setShortcutsOpen(false);
  if (!state.learn.quizOpen) {
    lastQuizFocused = document.activeElement;
    stateStack.push('quiz', state);
  }
  state.learn.quizFilter = state.station >= 1 ? 'station' : 'all';
  state.learn.quizOpen = true;
  quizDemoActive = false;
  clearQuizMask();
  dom.btnReturnQuiz.classList.add('hidden');
  dom.quizBackdrop.classList.remove('hidden');
  renderQuiz();
  dom.btnQuizClose.focus();
}

function closeQuiz(restore = true) {
  if (!state.learn.quizOpen && !quizDemoActive) return;
  state.learn.quizOpen = false;
  quizDemoActive = false;
  clearQuizMask();
  dom.btnReturnQuiz.classList.add('hidden');
  dom.quizBackdrop.classList.add('hidden');
  if (restore) {
    stateStack.pop('quiz', state);
    syncS0OverlayVisibility();
    syncLayoutClasses();
    snapCamForStation(state.station);
    renderStationTabs();
    renderStationControls();
    renderInspector();
    renderStudyDrawer();
    refreshEngineLabels();
    updateTransportUI();
    updateTelemetry();
    if (lastQuizFocused && typeof lastQuizFocused.focus === 'function') {
      lastQuizFocused.focus();
    }
  }
}

function renderQuiz() {
  syncQuizHeadingText();
  const zh = isZh();
  if (!state.learn.teacherRevealed) state.learn.teacherRevealed = {};

  // Capture focus so re-rendering quiz keeps keyboard users anchored
  let restoreFocus = null;
  const activeEl = document.activeElement;
  if (activeEl && dom.quizList && dom.quizList.contains(activeEl)) {
    const qCard = activeEl.closest('[data-qid]');
    const qCtrl = activeEl.getAttribute('data-qctrl');
    if (qCard && qCtrl) {
      restoreFocus = { qid: qCard.dataset.qid, ctrl: qCtrl };
    }
  }

  let correct = 0;
  let answered = 0;
  const perStation = {};
  for (const q of QUIZ_QUESTIONS) {
    const st = q.station || 1;
    if (!perStation[st]) perStation[st] = { total: 0, ok: 0 };
    perStation[st].total++;
    if (isQuestionAnswered(q)) {
      answered++;
      if (isQuestionCorrect(q)) {
        correct++;
        perStation[st].ok++;
      }
    }
  }
  dom.quizScoreText.textContent = state.learn.teacherMode
    ? zh
      ? `已答 ${answered}/${QUIZ_QUESTIONS.length}（教師模式：答案預設隱藏）`
      : `Answered ${answered}/${QUIZ_QUESTIONS.length} (Teacher Mode: answers hidden)`
    : zh
      ? `已答 ${answered}/${QUIZ_QUESTIONS.length} · 答對 ${correct}`
      : `Answered ${answered}/${QUIZ_QUESTIONS.length} · Correct ${correct}`;

  document.querySelectorAll('[data-qfilter]').forEach((b) => {
    const active = b.dataset.qfilter === state.learn.quizFilter;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  const filtered = QUIZ_QUESTIONS.filter((q) => {
    const done = isQuestionAnswered(q);
    if (state.learn.quizFilter === 'station') return q.station === state.station;
    if (state.learn.quizFilter === 'wrong') return done && !isQuestionCorrect(q);
    if (state.learn.quizFilter === 'unanswered') return !done;
    return true;
  });

  dom.quizList.innerHTML = '';

  if (answered === QUIZ_QUESTIONS.length && !state.learn.teacherMode) {
    const sum = document.createElement('div');
    sum.className = 'quiz-summary-card';
    const title = document.createElement('div');
    title.className = 'quiz-summary-title';
    title.textContent = `${t('quizSummaryTitle')} (${correct}/${QUIZ_QUESTIONS.length})`;
    const grid = document.createElement('div');
    grid.className = 'quiz-summary-grid';
    [1, 2, 3, 4, 5].forEach((stId) => {
      const info = perStation[stId] || { total: 0, ok: 0 };
      const cell = document.createElement('div');
      cell.className = 'quiz-summary-cell';
      const pct = info.total > 0 ? Math.round((info.ok / info.total) * 100) : 0;
      cell.innerHTML = `<strong>S${stId}</strong><span>${info.ok}/${info.total} (${pct}%)</span>`;
      grid.appendChild(cell);
    });
    sum.append(title, grid);
    dom.quizList.appendChild(sum);
  }

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'q-empty';
    empty.style.cssText = 'color:var(--muted);text-align:center;padding:18px 8px;display:flex;flex-direction:column;align-items:center;gap:10px;';
    const p = document.createElement('p');
    p.textContent = zh ? '此篩選暫無題目。' : 'No questions match this filter.';
    const showAllBtn = document.createElement('button');
    showAllBtn.type = 'button';
    showAllBtn.className = 'btn-sm';
    showAllBtn.textContent = t('quizShowAll');
    showAllBtn.addEventListener('click', () => {
      state.learn.quizFilter = 'all';
      renderQuiz();
    });
    empty.append(p, showAllBtn);
    dom.quizList.appendChild(empty);
    return;
  }

  for (const q of filtered) {
    const copy = zh ? q.zh : q.en;
    const isNumeric = q.kind === 'numeric';
    const done = isQuestionAnswered(q);
    const ok = isQuestionCorrect(q);
    const revealedInTeacher = Boolean(state.learn.teacherMode && state.learn.teacherRevealed[q.id]);
    const showOutcome = (!state.learn.teacherMode && done) || revealedInTeacher;
    const hints = Array.isArray(copy.hints) ? copy.hints : [];
    const shownHints = Math.min(hints.length, Number((state.learn.quizHints && state.learn.quizHints[q.id]) || 0));

    const card = document.createElement('div');
    card.className = 'q-item';
    card.dataset.qid = q.id;
    const titleEl = document.createElement('div');
    titleEl.className = 'q-title';
    titleEl.textContent = `${q.id.toUpperCase()}. ${copy.q}`;
    if (q.hide && (!done || state.learn.teacherMode) && !revealedInTeacher) {
      const sp = document.createElement('span');
      sp.className = 'q-badge-spoiler';
      sp.textContent = t('quizSpoilerActive');
      titleEl.appendChild(document.createTextNode(' '));
      titleEl.appendChild(sp);
    }
    card.appendChild(titleEl);

    if (isNumeric) {
      const draft = (state.learn.quizNumericDrafts && state.learn.quizNumericDrafts[q.id]) || {};
      const row = document.createElement('div');
      row.className = 'q-num-row';
      const inp = document.createElement('input');
      inp.type = 'number';
      inp.step = 'any';
      inp.className = 'q-num-input';
      inp.dataset.qctrl = 'num-input';
      inp.placeholder = t('quizNumericPlaceholder');
      inp.value = draft.value !== undefined && draft.value !== null ? String(draft.value) : '';
      inp.setAttribute('aria-label', `${q.id.toUpperCase()} numeric answer`);

      const sel = document.createElement('select');
      sel.className = 'q-unit-select';
      sel.dataset.qctrl = 'num-unit';
      sel.setAttribute('aria-label', `${q.id.toUpperCase()} unit`);
      const units = Array.isArray(q.units) ? q.units : ['T', 'mT', 'μT'];
      for (const u of units) {
        const opt = document.createElement('option');
        opt.value = u;
        opt.textContent = u;
        sel.appendChild(opt);
      }
      sel.value = draft.unit || q.defaultUnit || units[0];

      const submitBtn = document.createElement('button');
      submitBtn.type = 'button';
      submitBtn.className = 'btn-sm';
      submitBtn.dataset.qctrl = 'num-submit';
      submitBtn.textContent = t('quizSubmitBtn');

      const submitNumeric = () => {
        if (!state.learn.quizNumericDrafts) state.learn.quizNumericDrafts = {};
        if (!state.learn.quizResults) state.learn.quizResults = {};
        state.learn.quizNumericDrafts[q.id] = { value: inp.value, unit: sel.value };
        state.learn.quizResults[q.id] = checkNumericAnswer(q.expectedSI, inp.value, sel.value, q.quantity || 'B', 0.015);
        saveQuizProgress(state.learn);
        renderQuiz();
      };
      submitBtn.addEventListener('click', submitNumeric);
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitNumeric();
        }
      });
      inp.addEventListener('input', () => {
        if (!state.learn.quizNumericDrafts) state.learn.quizNumericDrafts = {};
        state.learn.quizNumericDrafts[q.id] = { value: inp.value, unit: sel.value };
      });
      sel.addEventListener('change', () => {
        if (!state.learn.quizNumericDrafts) state.learn.quizNumericDrafts = {};
        state.learn.quizNumericDrafts[q.id] = { value: inp.value, unit: sel.value };
      });

      row.append(inp, sel, submitBtn);
      card.appendChild(row);
    } else {
      const pick = state.learn.quizAnswers[q.id];
      const opts = document.createElement('div');
      opts.className = 'q-opts';
      copy.opts.forEach((label, idx) => {
        const ob = document.createElement('button');
        ob.type = 'button';
        ob.className = 'q-opt';
        ob.dataset.qctrl = `opt-${idx}`;
        if (showOutcome) {
          if (pick !== undefined) {
            if (idx === pick) ob.classList.add(pick === q.ans ? 'selected-ok' : 'selected-err');
            else if (idx === q.ans && pick !== q.ans) ob.classList.add('reveal-ok');
          } else if (revealedInTeacher && idx === q.ans) {
            ob.classList.add('reveal-ok');
          }
        } else if (state.learn.teacherMode && pick === idx) {
          ob.classList.add('selected-teacher');
        }
        ob.textContent = `${String.fromCharCode(65 + idx)}. ${label}`;
        ob.addEventListener('click', () => {
          state.learn.quizAnswers[q.id] = idx;
          saveQuizProgress(state.learn);
          renderQuiz();
        });
        opts.appendChild(ob);
      });
      card.appendChild(opts);
    }

    if (shownHints > 0) {
      const hb = document.createElement('div');
      hb.className = 'q-hint-box';
      hb.innerHTML = hints
        .slice(0, shownHints)
        .map((h, i) => `<div><strong>${zh ? '提示' : 'Hint'} ${i + 1}:</strong> ${h}</div>`)
        .join('');
      card.appendChild(hb);
    }

    const foot = document.createElement('div');
    foot.className = 'q-foot';
    const footLeft = document.createElement('div');
    footLeft.className = 'q-foot-left';

    if (hints.length > 0) {
      const hintBtn = document.createElement('button');
      hintBtn.type = 'button';
      hintBtn.className = 'btn-sm';
      hintBtn.dataset.qctrl = 'hint';
      hintBtn.textContent = `${t('quizHintBtn')} (${shownHints}/${hints.length})`;
      hintBtn.disabled = shownHints >= hints.length;
      hintBtn.addEventListener('click', () => {
        if (!state.learn.quizHints) state.learn.quizHints = {};
        state.learn.quizHints[q.id] = Math.min(hints.length, shownHints + 1);
        saveQuizProgress(state.learn);
        renderQuiz();
      });
      footLeft.appendChild(hintBtn);
    }

    const demoBtn = document.createElement('button');
    demoBtn.type = 'button';
    demoBtn.className = 'btn-sm';
    demoBtn.dataset.qctrl = 'demo';
    demoBtn.textContent = t('quizDemo3D');
    demoBtn.addEventListener('click', () => {
      q.demo(state);
      quizDemoActive = true;
      state.learn.quizOpen = false;
      state.pres.quizHideMask = (!isQuestionAnswered(q) || (state.learn.teacherMode && !revealedInTeacher)) && q.hide ? { ...q.hide } : null;
      dom.quizBackdrop.classList.add('hidden');
      dom.btnReturnQuiz.classList.remove('hidden');
      syncQuizRevealUI();
      syncS0OverlayVisibility();
      syncCamHudUI();
      syncS5PlotTabsUI();
      snapCamForStation(state.station);
      renderStationTabs();
      renderStationControls();
      populatePartPicker();
      renderInspector();
      renderStudyDrawer();
      refreshEngineLabels();
      updateTransportUI();
      updateTelemetry();
    });
    footLeft.appendChild(demoBtn);

    if (state.learn.teacherMode) {
      const revBtn = document.createElement('button');
      revBtn.type = 'button';
      revBtn.className = 'btn-sm';
      revBtn.dataset.qctrl = 'teacher-reveal';
      revBtn.setAttribute('aria-pressed', revealedInTeacher ? 'true' : 'false');
      revBtn.textContent = revealedInTeacher ? t('quizHideAns') : t('quizShowHint');
      revBtn.addEventListener('click', () => {
        state.learn.teacherRevealed[q.id] = !revealedInTeacher;
        renderQuiz();
      });
      footLeft.appendChild(revBtn);
    }

    foot.appendChild(footLeft);
    card.appendChild(foot);

    if (state.learn.teacherMode && !revealedInTeacher) {
      const note = document.createElement('div');
      note.className = 'q-exp';
      note.textContent = t('quizTeacherHidden');
      card.appendChild(note);
    } else if (revealedInTeacher) {
      const exp = document.createElement('div');
      exp.className = 'q-exp q-ok';
      const ansPrefix = isNumeric
        ? (zh ? '參考解釋：' : 'Solution: ')
        : `${zh ? '答案' : 'Answer'}: ${String.fromCharCode(65 + q.ans)} — `;
      exp.textContent = `${ansPrefix}${copy.exp}`;
      card.appendChild(exp);
    } else if (done) {
      const exp = document.createElement('div');
      if (isNumeric) {
        const res = state.learn.quizResults[q.id];
        exp.className = `q-exp ${res.ok ? 'q-ok' : 'q-err'}`;
        const lead = res.ok
          ? t('quizCorrect')
          : res.reason === 'nan'
            ? t('quizNanErr')
            : res.reason === 'unit'
              ? t('quizUnitErr')
              : t('quizTolErr');
        exp.textContent = `${lead} ${copy.exp}`;
      } else {
        exp.className = `q-exp ${ok ? 'q-ok' : 'q-err'}`;
        exp.textContent = `${ok ? t('quizCorrect') : t('quizWrong')} ${copy.exp}`;
      }
      card.appendChild(exp);
    }
    dom.quizList.appendChild(card);
  }

  if (restoreFocus) {
    const target = dom.quizList.querySelector(
      `[data-qid="${restoreFocus.qid}"] [data-qctrl="${restoreFocus.ctrl}"]`
    );
    if (target && !target.disabled && typeof target.focus === 'function') {
      target.focus();
    }
  }
}

// =========================================================================
// EVENTS & RESIZE
// =========================================================================
let _lastViewportW = window.innerWidth;
let _lastViewportH = window.innerHeight;

function syncViewportMode() {
  _lastViewportW = window.innerWidth;
  _lastViewportH = window.innerHeight;
  const portMobile = isPortraitMobile();
  if (!portMobile) {
    dom.mobileCaption.classList.add('hidden');
    setCamMenuOpen(false);
    setMobileLayersOpen(false);
  }
  if (!isDrawerMode() && state.pres.drawerOpen) {
    setDrawerOpen(false);
  } else {
    setDrawerOpen(state.pres.drawerOpen);
  }
  syncSpeedControlPlacement();
  if (_lastLayerPortrait !== portMobile) {
    _lastLayerPortrait = portMobile;
    syncResponsiveChipLabels();
    syncS0TitleText();
  }
}

function resizeAll() {
  if (window.innerWidth !== _lastViewportW || window.innerHeight !== _lastViewportH) {
    syncViewportMode();
  }
  const rect = dom.stage3d.getBoundingClientRect();
  engine.resize(rect.width, rect.height);
  if (isStage2dVisible()) {
    const mobilePort = isPortraitMobile();
    if (!mobilePort || state.pres.mobile2dTab === 'cross') {
      const cWrap = dom.cross2d.parentElement;
      if (cWrap) {
        const cr = cWrap.getBoundingClientRect();
        syncCanvas2DSize(dom.cross2d, cr.width, cr.height);
      }
      renderCrossSection2D(dom.cross2d, state);
    }
    if (!mobilePort || state.pres.mobile2dTab !== 'cross') {
      const gWrap = dom.graph2d.parentElement;
      if (gWrap) {
        const gr = gWrap.getBoundingClientRect();
        syncCanvas2DSize(dom.graph2d, gr.width, gr.height);
      }
      renderGraph2D(dom.graph2d, state);
    }
  }
}

const ro = new ResizeObserver(() => resizeAll());
ro.observe(document.documentElement);
ro.observe(dom.stage3d);
if (dom.cross2d.parentElement) ro.observe(dom.cross2d.parentElement);
if (dom.graph2d.parentElement) ro.observe(dom.graph2d.parentElement);

const mqDrawer = window.matchMedia('(max-width: 960px) and (min-height: 461px)');
if (mqDrawer.addEventListener) {
  mqDrawer.addEventListener('change', () => {
    syncViewportMode();
    resizeAll();
  });
}

window.addEventListener('resize', () => {
  syncViewportMode();
  resizeAll();
  const nextPortrait = isPortraitStage();
  if (nextPortrait !== lastPortraitMode) {
    lastPortraitMode = nextPortrait;
    snapCamForStation(state.station);
  }
});

if (dom.mobileStationSelect) {
  dom.mobileStationSelect.addEventListener('change', () => {
    setStation(Number(dom.mobileStationSelect.value));
  });
}
if (dom.btnCamMenu) {
  dom.btnCamMenu.addEventListener('click', () => {
    const open = dom.camHud ? !dom.camHud.classList.contains('cam-open') : false;
    setCamMenuOpen(open);
  });
}
dom.glCanvas.addEventListener('pointerdown', () => {
  setCamMenuOpen(false);
  setMobileLayersOpen(false);
  setAssumpOpen(false);
});
if (dom.btnAssumpInfo) {
  dom.btnAssumpInfo.addEventListener('click', (e) => {
    e.stopPropagation();
    setAssumpOpen(dom.assumpPopover ? dom.assumpPopover.classList.contains('hidden') : false);
  });
}
if (dom.btnAssumpClose) {
  dom.btnAssumpClose.addEventListener('click', () => setAssumpOpen(false));
}
if (dom.btnS0Close) {
  dom.btnS0Close.addEventListener('click', () => {
    s0Dismissed = true;
    syncS0OverlayVisibility();
  });
}
if (dom.btnS0Reopen) {
  dom.btnS0Reopen.addEventListener('click', () => {
    s0Dismissed = false;
    syncS0OverlayVisibility();
  });
}
if (dom.btnS0Toggle) {
  dom.btnS0Toggle.addEventListener('click', () => {
    s0MobileExpanded = !s0MobileExpanded;
    dom.s0Overlay.classList.toggle('s0-expanded', s0MobileExpanded);
    dom.btnS0Toggle.setAttribute('aria-expanded', s0MobileExpanded ? 'true' : 'false');
    dom.btnS0Toggle.textContent = s0MobileExpanded ? t('s0Collapse') : t('s0Expand');
  });
}
if (dom.mobile2dSwitch) {
  const m2dTabs = Array.from(dom.mobile2dSwitch.querySelectorAll('.m2d-tab'));
  m2dTabs.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-m2d');
      if (tab === 'cross' || tab === 'graph') setMobile2dTab(tab);
    });
    btn.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : -1) + m2dTabs.length) % m2dTabs.length;
      m2dTabs[nextIdx].focus();
      m2dTabs[nextIdx].click();
    });
  });
}
if (dom.sideTabBar) {
  const sideTabs = Array.from(dom.sideTabBar.querySelectorAll('.side-tab'));
  sideTabs.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-sidetab');
      if (tab === 'controls' || tab === 'study' || tab === 'presets') setSideTab(tab);
    });
    btn.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : -1) + sideTabs.length) % sideTabs.length;
      sideTabs[nextIdx].focus();
      sideTabs[nextIdx].click();
    });
  });
}
if (dom.btnDrawerSize) {
  dom.btnDrawerSize.addEventListener('click', () => {
    setDrawerDetent(state.pres.drawerDetent === 'full' ? 'half' : 'full');
  });
}
if (dom.tourSubtitle) {
  dom.tourSubtitle.addEventListener('click', () => {
    dom.tourSubtitle.classList.toggle('sub-expanded');
  });
}
if (dom.tourChapterDots) {
  dom.tourChapterDots.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const dots = Array.from(dom.tourChapterDots.querySelectorAll('.tour-dot'));
    const cur = dots.indexOf(document.activeElement);
    if (cur < 0) return;
    e.preventDefault();
    const nextIdx = (cur + (e.key === 'ArrowRight' ? 1 : -1) + dots.length) % dots.length;
    dots[nextIdx].focus();
    dots[nextIdx].click();
  });
}
if (dom.btnTourChapters) {
  dom.btnTourChapters.addEventListener('click', () => {
    setTourDotsOpen(!dom.tourBar.classList.contains('dots-open'));
  });
}
if (dom.btnTour2D) {
  dom.btnTour2D.addEventListener('click', () => toggleMobile2D());
}
if (dom.btnMobile2D) {
  dom.btnMobile2D.addEventListener('click', () => {
    setMobileLayersOpen(false);
    toggleMobile2D();
  });
}
if (dom.btnMobileLayers) {
  dom.btnMobileLayers.addEventListener('click', () => {
    setMobileLayersOpen(!document.body.classList.contains('mobile-layers-open'));
  });
}
if (dom.btnMobileQuiz) {
  dom.btnMobileQuiz.addEventListener('click', () => {
    setDrawerOpen(false);
    openQuiz();
  });
}
if (dom.btnMobileTeacher) {
  dom.btnMobileTeacher.addEventListener('click', () => {
    state.learn.teacherMode = !state.learn.teacherMode;
    updateTransportUI();
    if (state.learn.quizOpen) renderQuiz();
  });
}

dom.btnLang.addEventListener('click', () => {
  state.prefs.lang = isZh() ? 'en' : 'zh';
  saveLang(state.prefs.lang);
  updateStaticCopy();
  reloadTourAudioForLang(0);
});

dom.btnTour.addEventListener('click', () => (state.learn.tourOpen ? closeTour() : openTour()));
dom.btnTourClose.addEventListener('click', closeTour);
dom.btnTourPrev.addEventListener('click', () => applyTourChapter(state.learn.tourStep - 1, { autoPlay: true }));
dom.btnTourNext.addEventListener('click', () => applyTourChapter(state.learn.tourStep + 1, { autoPlay: true }));
dom.btnTourReplay.addEventListener('click', () => applyTourChapter(state.learn.tourStep, { startSec: 0, autoPlay: true }));
dom.btnTourPlay.addEventListener('click', () => {
  if (tourEnded) {
    applyTourChapter(0, { startSec: 0, autoPlay: true });
    return;
  }
  const audio = initTourAudio();
  audio.togglePlay().then(() => updateTourUI());
});
if (dom.btnTourMute) {
  dom.btnTourMute.addEventListener('click', () => {
    const audio = initTourAudio();
    audio.setMuted(!audio.muted);
    updateTourUI();
  });
}
if (dom.tourProgress) {
  const fracFromEvent = (ev) => {
    const r = dom.tourProgress.getBoundingClientRect();
    if (r.width <= 0) return 0;
    return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
  };
  dom.tourProgress.addEventListener('pointerdown', (ev) => {
    if (!state.learn.tourOpen || !tourAudio) return;
    tourScrubbing = true;
    try { dom.tourProgress.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
    const f = fracFromEvent(ev);
    tourAudio.seekToFraction(f);
    syncTourProgressUI();
    syncTourChoreography(tourAudio.getCurrentTime(), { force: true });
  });
  dom.tourProgress.addEventListener('pointermove', (ev) => {
    if (!tourScrubbing || !state.learn.tourOpen || !tourAudio) return;
    const f = fracFromEvent(ev);
    tourAudio.seekToFraction(f);
    syncTourProgressUI();
    syncTourChoreography(tourAudio.getCurrentTime(), { force: true });
  });
  const endScrub = (ev) => {
    if (!tourScrubbing) return;
    tourScrubbing = false;
    try { dom.tourProgress.releasePointerCapture(ev.pointerId); } catch { /* ignore */ }
    syncTourProgressUI();
    if (tourAudio) syncTourChoreography(tourAudio.getCurrentTime(), { force: true });
  };
  dom.tourProgress.addEventListener('pointerup', endScrub);
  dom.tourProgress.addEventListener('pointercancel', endScrub);
  dom.tourProgress.addEventListener('keydown', (ev) => {
    if (!state.learn.tourOpen || !tourAudio) return;
    const dur = Math.max(1, tourAudio.getDuration());
    const cur = tourAudio.getCurrentTime();
    if (ev.key === 'ArrowRight') {
      ev.preventDefault();
      tourAudio.seekToFraction((cur + 2) / dur);
      syncTourProgressUI();
      syncTourChoreography(tourAudio.getCurrentTime(), { force: true });
    } else if (ev.key === 'ArrowLeft') {
      ev.preventDefault();
      tourAudio.seekToFraction((cur - 2) / dur);
      syncTourProgressUI();
      syncTourChoreography(tourAudio.getCurrentTime(), { force: true });
    }
  });
}

dom.btnQuiz.addEventListener('click', () => (state.learn.quizOpen ? closeQuiz(true) : openQuiz()));
dom.btnQuizClose.addEventListener('click', () => closeQuiz(true));
if (dom.quizBackdrop) {
  dom.quizBackdrop.addEventListener('click', (e) => {
    if (e.target === dom.quizBackdrop) closeQuiz(true);
  });
}
if (dom.btnQuizReveal3D) {
  dom.btnQuizReveal3D.addEventListener('click', () => {
    clearQuizMask();
    updateTelemetry();
  });
}
dom.btnReturnQuiz.addEventListener('click', () => {
  quizDemoActive = false;
  state.learn.quizOpen = true;
  clearQuizMask();
  dom.btnReturnQuiz.classList.add('hidden');
  dom.quizBackdrop.classList.remove('hidden');
  renderQuiz();
});
dom.btnQuizTeacher.addEventListener('click', () => {
  state.learn.teacherMode = !state.learn.teacherMode;
  updateTransportUI();
  renderQuiz();
});
dom.btnQuizRetryWrong.addEventListener('click', () => {
  for (const q of QUIZ_QUESTIONS) {
    if (q.kind === 'numeric') {
      const r = state.learn.quizResults && state.learn.quizResults[q.id];
      if (r && !r.ok) {
        delete state.learn.quizResults[q.id];
        if (state.learn.quizNumericDrafts) delete state.learn.quizNumericDrafts[q.id];
      }
    } else {
      const pick = state.learn.quizAnswers[q.id];
      if (pick !== undefined && pick !== q.ans) delete state.learn.quizAnswers[q.id];
    }
  }
  saveQuizProgress(state.learn);
  state.learn.quizFilter = 'unanswered';
  renderQuiz();
});
if (dom.btnQuizClearAll) {
  dom.btnQuizClearAll.addEventListener('click', () => {
    clearQuizProgress(state.learn);
    state.learn.quizFilter = state.station >= 1 ? 'station' : 'all';
    renderQuiz();
  });
}
document.querySelectorAll('[data-qfilter]').forEach((b) => {
  b.addEventListener('click', () => {
    state.learn.quizFilter = b.dataset.qfilter;
    renderQuiz();
  });
});

if (dom.btnShortcuts) {
  dom.btnShortcuts.addEventListener('click', () => setShortcutsOpen(true));
}
if (dom.btnShortcutsClose) {
  dom.btnShortcutsClose.addEventListener('click', () => setShortcutsOpen(false));
}
if (dom.shortcutsBackdrop) {
  dom.shortcutsBackdrop.addEventListener('click', (e) => {
    if (e.target === dom.shortcutsBackdrop) setShortcutsOpen(false);
  });
}
if (dom.btnToastUndo) {
  dom.btnToastUndo.addEventListener('click', () => {
    const fn = toastUndoFn;
    toastUndoFn = null;
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    if (dom.toastBar) dom.toastBar.classList.add('hidden');
    if (typeof fn === 'function') fn();
  });
}

dom.btnTeacher.addEventListener('click', () => {
  state.learn.teacherMode = !state.learn.teacherMode;
  updateTransportUI();
  if (state.learn.quizOpen) renderQuiz();
});

dom.btnTheatre.addEventListener('click', () => toggleTheatre());
dom.btnDrawerToggle.addEventListener('click', () => setDrawerOpen(!state.pres.drawerOpen));
dom.btnDrawerClose.addEventListener('click', () => setDrawerOpen(false));
dom.drawerBackdrop.addEventListener('click', () => setDrawerOpen(false));

dom.btnCollapseSide.addEventListener('click', () => {
  state.pres.sideCollapsed = !state.pres.sideCollapsed;
  syncSideCollapseUI();
  resizeAll();
});

dom.btnS0Motor.addEventListener('click', () => setStation(3));
dom.btnS0Gen.addEventListener('click', () => setStation(4));

document.querySelectorAll('.cam-hud .hud-btn[data-cam]').forEach((b) => {
  b.addEventListener('click', () => setCamPreset(b.dataset.cam));
});

function applyGapInertiaNudgeIfNeeded() {
  if (state.station !== 3) return;
  const isPractical = state.sci.machineBuild === 'practical';
  const ms = computeMotorState({
    thetaRad: state.sci.thetaRad,
    B: state.sci.fieldB,
    I: state.sci.motorCurrent,
    N: isPractical ? 60 : (state.sci.simpleTurns || 4),
    poleType: isPractical ? 'curved' : 'flat',
    ringType: state.sci.motorRingType,
    coilCount: isPractical ? 6 : 1,
    batteryReversed: state.sci.batteryReversed,
    polesSwapped: state.sci.polesSwapped,
    magnetEnabled: state.sci.magnetEnabled,
    circuitClosed: state.sci.circuitClosed,
    softIronCore: state.sci.softIronCore,
  });
  if (state.sci.magnetEnabled && state.sci.circuitClosed && (ms.allInGap || ms.deadSpot) && Math.abs(motorOmega) < 0.25) {
    const expectedDir = state.sci.batteryReversed !== state.sci.polesSwapped ? -1 : 1;
    motorOmega = 1.6 * expectedDir;
    gapKickActive = true;
  }
}

function togglePlay() {
  state.pres.paused = !state.pres.paused;
  if (!state.pres.paused) applyGapInertiaNudgeIfNeeded();
  updateTransportUI();
  updateTelemetry();
  announceSr(state.pres.paused ? t('btnPause') : t('btnPlay'));
}

dom.btnPlay.addEventListener('click', togglePlay);

if (dom.partPicker) {
  dom.partPicker.addEventListener('change', (e) => {
    const pid = e.target.value || null;
    state.learn.selectedPart = pid;
    engine.labels.setFocus(pid);
    renderInspector();
    updateMobileCaption(pid);
  });
}

function resetCurrentStation() {
  const keepStation = state.station;
  stateStack.push('reset', state);
  resetStationSci(state, keepStation);
  state.pres.explode = 0;
  state.pres.viewMode = 'cutaway';
  state.pres.speed = 0.25;
  state.pres.paused = false;
  state.pres.camPreset = 'iso';
  state.pres.ecoMode = false;
  state.pres.drawerOpen = false;
  state.learn.activePreset = null;
  state.learn.selectedPart = null;
  s0Dismissed = false;
  clearQuizMask();
  motorOmega = 0;
  gapKickActive = false;
  document.body.classList.remove('eco-mode');
  engine.setEcoMode(false);
  syncLayoutClasses();
  syncS0OverlayVisibility();
  syncCamHudUI();
  syncS5PlotTabsUI();
  snapCamForStation(keepStation);
  renderStationControls();
  renderInspector();
  renderStudyDrawer();
  renderPresetButtons();
  updateTransportUI();
  updateTelemetry();
  announceSr(t('resetDoneToast'));
  showToast(t('resetDoneToast'), () => {
    if (!stateStack.pop('reset', state)) return;
    motorOmega = 0;
    gapKickActive = false;
    document.body.classList.toggle('eco-mode', Boolean(state.pres.ecoMode));
    engine.setEcoMode(Boolean(state.pres.ecoMode));
    syncLayoutClasses();
    syncS0OverlayVisibility();
    syncCamHudUI();
    syncS5PlotTabsUI();
    snapCamForStation(state.station);
    renderStationTabs();
    renderStationControls();
    populatePartPicker();
    renderInspector();
    renderStudyDrawer();
    renderPresetButtons();
    updateTransportUI();
    updateTelemetry();
  });
}

dom.btnReset.addEventListener('click', resetCurrentStation);

dom.speedSelect.addEventListener('change', () => {
  state.pres.speed = Number(dom.speedSelect.value) || 0.25;
});

dom.btnTogLabels.addEventListener('click', () => {
  state.pres.showLabels = !state.pres.showLabels;
  updateTransportUI();
});
dom.btnTogVectors.addEventListener('click', () => {
  state.pres.showVectors = !state.pres.showVectors;
  updateTransportUI();
});
dom.btnTogBField.addEventListener('click', () => {
  state.pres.showBField = !state.pres.showBField;
  updateTransportUI();
});
dom.btnTogHand.addEventListener('click', () => {
  state.pres.showHand = !state.pres.showHand;
  if (state.station === 3) {
    if (state.pres.showHand && state.pres.handMode === 'none') {
      state.pres.handMode = 'left';
    }
    renderStationControls();
  }
  updateTransportUI();
});
if (dom.btnTogEco) {
  dom.btnTogEco.addEventListener('click', () => {
    state.pres.ecoMode = !state.pres.ecoMode;
    document.body.classList.toggle('eco-mode', state.pres.ecoMode);
    engine.setEcoMode(state.pres.ecoMode);
    resizeAll();
    updateTransportUI();
  });
}

// Keyboard shortcuts + Modal Focus Trap
document.addEventListener('keydown', (e) => {
  const tag = e.target && e.target.tagName ? e.target.tagName : '';
  const role = e.target && e.target.getAttribute ? e.target.getAttribute('role') : '';
  const isTextInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  const shortcutsOpen = Boolean(dom.shortcutsBackdrop && !dom.shortcutsBackdrop.classList.contains('hidden'));
  const assumpOpen = Boolean(dom.assumpPopover && !dom.assumpPopover.classList.contains('hidden'));

  if (e.key === 'Escape') {
    if (shortcutsOpen) { e.preventDefault(); setShortcutsOpen(false); return; }
    if (assumpOpen) { e.preventDefault(); setAssumpOpen(false); return; }
    if (state.learn.quizOpen) { e.preventDefault(); closeQuiz(true); return; }
    if (document.body.classList.contains('mobile-layers-open')) { e.preventDefault(); setMobileLayersOpen(false); return; }
    if (dom.camHud && dom.camHud.classList.contains('cam-open')) { e.preventDefault(); setCamMenuOpen(false); return; }
    if (dom.tourBar && dom.tourBar.classList.contains('dots-open')) { e.preventDefault(); setTourDotsOpen(false); return; }
    if (state.learn.tourOpen) { e.preventDefault(); closeTour(); return; }
    if (state.pres.drawerOpen) { e.preventDefault(); setDrawerOpen(false); return; }
    if (state.pres.theatreMode) { e.preventDefault(); toggleTheatre(false); return; }
  }

  if (e.key === 'Tab' && (state.learn.quizOpen || shortcutsOpen)) {
    const modal = state.learn.quizOpen ? dom.quizModal : dom.shortcutsBackdrop.querySelector('.shortcuts-modal');
    if (modal) {
      const focusables = modal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (focusables.length > 0) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
  }

  if (e.code === 'Space' && !state.learn.quizOpen && !shortcutsOpen) {
    if (tag !== 'BUTTON' && tag !== 'SUMMARY' && role !== 'slider' && !isTextInput) {
      e.preventDefault();
      if (state.learn.tourOpen && tourAudio) {
        tourAudio.togglePlay().then(() => updateTourUI());
      } else {
        togglePlay();
      }
      return;
    }
  }

  const isTypingField = tag === 'TEXTAREA' || (tag === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes(e.target.type));
  if (!state.learn.quizOpen && !isTypingField && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.key === '?' || e.key === '？' || (e.shiftKey && (e.key === '/' || e.code === 'Slash'))) {
      e.preventDefault();
      setShortcutsOpen(!shortcutsOpen);
      return;
    }
  }
  if (state.learn.quizOpen || isTextInput || e.ctrlKey || e.metaKey || e.altKey) return;
  if (shortcutsOpen) return;

  if (/^[0-5]$/.test(e.key)) {
    e.preventDefault();
    setStation(Number(e.key));
    return;
  }
  if (e.key === 'v' || e.key === 'V') {
    e.preventDefault();
    const allowed = getAllowedCamPresets();
    const idx = allowed.indexOf(state.pres.camPreset);
    setCamPreset(allowed[(idx + 1) % allowed.length]);
    return;
  }
  if (e.key === 't' || e.key === 'T') {
    e.preventDefault();
    toggleTheatre();
    return;
  }
  if (
    (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
    state.pres.paused &&
    (state.station === 3 || state.station === 4) &&
    role !== 'tab' &&
    role !== 'slider'
  ) {
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 5 : -5;
    state.sci.thetaRad = normalizeAngleRad(state.sci.thetaRad + (delta * Math.PI) / 180);
    motorOmega = 0;
    gapKickActive = false;
    updateTelemetry();
  }
});

// =========================================================================
// MAIN ANIMATION LOOP (Monotonic + visibilitychange pause)
// =========================================================================
let telemetryTick = 0;

if (dom.s5PlotTabs) {
  const s5Tabs = Array.from(dom.s5PlotTabs.querySelectorAll('.s5-plot-tab'));
  s5Tabs.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-s5tab');
      if (tab === 'wave' || tab === 'loss' || tab === 'grid') {
        state.pres.s5PlotTab = tab;
        syncS5PlotTabsUI();
        if (state.station === 5) renderStationControls();
        updateTelemetry();
      }
    });
    btn.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : -1) + s5Tabs.length) % s5Tabs.length;
      const nextBtn = s5Tabs[nextIdx];
      nextBtn.focus();
      nextBtn.click();
    });
  });
}

function isStage2dVisible() {
  return Boolean(!state.pres.theatreMode && dom.stage2d && dom.stage2d.offsetParent !== null);
}

function tick(nowMs) {
  const dt = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;
  let stateMoved = false;

  // Smoothly decay S5 D.C. switch make/break transient pulse back to 0 V steady state
  if (state.sci.txDcTransient > 0) {
    state.sci.txDcTransient = Math.max(0, state.sci.txDcTransient - dt * 1.25);
    stateMoved = true;
    if (state.station === 5) updateTelemetry();
  }

  // Always advance 2D/3D conventional-current animation phase even while paused
  if (state.pres.animateCurrent !== false) {
    const flowSpd = state.pres.paused
      ? Math.min(0.65, state.pres.speed || 0.25)
      : (state.pres.speed || 0.25);
    state.pres._flowPhase = ((state.pres._flowPhase || 0) + dt * flowSpd * 0.85) % 1;
  }

  if (!state.pres.paused) {
    const spd = state.pres.speed || 0.25;
    if (state.station === 0) {
      state.sci.thetaRad = normalizeAngleRad(state.sci.thetaRad + 0.7 * dt * spd);
      stateMoved = true;
    } else if (state.station === 3) {
      const isPractical = state.sci.machineBuild === 'practical';
      const ms = computeMotorState({
        thetaRad: state.sci.thetaRad,
        B: state.sci.fieldB,
        I: state.sci.motorCurrent,
        N: isPractical ? 60 : (state.sci.simpleTurns || 4),
        poleType: isPractical ? 'curved' : 'flat',
        ringType: state.sci.motorRingType,
        coilCount: isPractical ? 6 : 1,
        batteryReversed: state.sci.batteryReversed,
        polesSwapped: state.sci.polesSwapped,
        magnetEnabled: state.sci.magnetEnabled,
        circuitClosed: state.sci.circuitClosed,
        softIronCore: state.sci.softIronCore,
        backEmfEnabled: state.sci.backEmfEnabled,
        omegaRadS: Math.abs(motorOmega),
      });
      if (!ms.allInGap && !ms.deadSpot) gapKickActive = false;
      if (!state.sci.circuitClosed || !state.sci.magnetEnabled) {
        motorOmega *= Math.exp(-5.0 * dt);
      } else {
        const tauNorm = ms.torque / Math.max(ms.peakRefTorque, 1e-4);
        const turnSpeedFactor = isPractical ? 1.1 : (state.sci.simpleTurns === 4 ? 1.05 : 0.72);
        motorOmega += (tauNorm * 14.0 * turnSpeedFactor - 4.0 * motorOmega) * dt * spd;
      }
      state.sci.thetaRad = normalizeAngleRad(state.sci.thetaRad + motorOmega * dt * spd);
      stateMoved = true;
    } else if (state.station === 4) {
      state.sci.thetaRad = normalizeAngleRad(state.sci.thetaRad + state.sci.genOmega * dt * spd);
      stateMoved = true;
    }
  }

  // Audio-Master tour progress & choreography sync
  if (state.learn.tourOpen && !tourScrubbing) {
    syncTourProgressUI();
    if (tourAudio) syncTourChoreography(tourAudio.getCurrentTime());
  }

  engine.sync(state, dt);
  if (isStage2dVisible()) {
    const mobilePort = isPortraitMobile();
    if (!mobilePort || state.pres.mobile2dTab === 'cross') {
      renderCrossSection2D(dom.cross2d, state);
    }
    if (!mobilePort || state.pres.mobile2dTab !== 'cross') {
      renderGraph2D(dom.graph2d, state);
    }
  }

  telemetryTick += dt;
  if (telemetryTick >= 0.08 && stateMoved) {
    telemetryTick = 0;
    updateTelemetry();
  }

  rafId = requestAnimationFrame(tick);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
  } else {
    lastFrameMs = performance.now();
    if (rafId === null) rafId = requestAnimationFrame(tick);
  }
});

// =========================================================================
// INIT & QA HOOKS
// =========================================================================
if (state.pres.ecoMode) {
  engine.setEcoMode(true);
  document.body.classList.add('eco-mode');
}
syncSpeedControlPlacement();
setSideTab(state.pres.sideTab || 'controls');
setMobile2dTab(state.pres.mobile2dTab || 'graph');
setDrawerDetent(state.pres.drawerDetent || 'half');
setAssumpOpen(false);
updateStaticCopy();
syncS0OverlayVisibility();
syncCamHudUI();
syncSideCollapseUI();
if (state.pres.theatreMode) toggleTheatre(true);
if (state.learn.tourOpen) openTour();
if (state.learn.quizOpen) openQuiz();
setDrawerOpen(state.pres.drawerOpen);
resizeAll();
lastPortraitMode = isPortraitStage();
snapCamForStation(state.station);
engine.sync(state, 0.016);

window.__app = { renderer: engine.renderer };
window.__sim = {
  getState: () => JSON.parse(JSON.stringify(state)),
  setStation,
  setLang: (lang) => { state.prefs.lang = lang === 'en' ? 'en' : 'zh'; saveLang(state.prefs.lang); updateStaticCopy(); reloadTourAudioForLang(0); },
  setSideTab,
  setMobile2dTab,
  setDrawerDetent,
  setDrawerOpen,
  resetStation: () => resetCurrentStation(),
  openShortcuts: () => setShortcutsOpen(true),
  closeShortcuts: () => setShortcutsOpen(false),
  setExplode: (v) => { state.pres.explode = Math.max(0, Math.min(1, Number(v) || 0)); syncS0OverlayVisibility(); renderStationControls(); updateLayerAvailability(); snapCamForStation(state.station); },
  setViewMode: (vm) => { if (['exterior', 'cutaway', 'xray'].includes(vm)) { state.pres.viewMode = vm; syncS0OverlayVisibility(); renderStationControls(); updateLayerAvailability(); } },
  setBuild: (b) => { if (['simple', 'practical'].includes(b)) { state.sci.machineBuild = b; state.sci.softIronCore = b === 'practical'; renderStationControls(); renderStudyDrawer(); updateTelemetry(); } },
  setSimpleTurns: (n) => { state.sci.simpleTurns = Number(n) === 4 ? 4 : 1; renderStationControls(); updateTelemetry(); },
  setHandMode: (m) => { if (['none', 'left', 'right', 'both'].includes(m)) { state.pres.handMode = m; state.pres.showHand = m !== 'none'; renderStationControls(); updateTransportUI(); } },
  setAnimateCurrent: (v) => { state.pres.animateCurrent = Boolean(v); renderStationControls(); },
  setEcoMode: (v) => { state.pres.ecoMode = Boolean(v); document.body.classList.toggle('eco-mode', state.pres.ecoMode); engine.setEcoMode(state.pres.ecoMode); resizeAll(); updateTransportUI(); },
  setS1Mode: (m) => { if (['wire', 'coil', 'solenoid'].includes(m)) { state.sci.s1Mode = m; syncCamHudUI(); renderStationControls(); updateLayerAvailability(); updateTelemetry(); } },
  setS1Probe: (rM, phiRad) => {
    if (Number.isFinite(Number(rM))) state.sci.s1Radius = Math.max(0.01, Math.min(0.12, Number(rM)));
    if (Number.isFinite(Number(phiRad))) state.sci.s1ProbePhi = Number(phiRad);
    renderStationControls();
    updateTelemetry();
  },
  setS1HandFollowB: (v) => { state.pres.s1HandFollowB = Boolean(v); renderStationControls(); },
  setS1SolLength: (lenM) => {
    if (Number.isFinite(Number(lenM))) state.sci.s1SolLength = Math.max(0.08, Math.min(0.4, Number(lenM)));
    renderStationControls();
    updateTelemetry();
  },
  setS1Current: (valA) => {
    if (Number.isFinite(Number(valA))) state.sci.s1Current = Math.max(-8, Math.min(8, Number(valA)));
    renderStationControls();
    updateTelemetry();
  },
  setS1Turns: (turns) => {
    if (Number.isFinite(Number(turns))) state.sci.s1Turns = Math.max(40, Math.min(400, Math.round(Number(turns))));
    renderStationControls();
    updateTelemetry();
  },
  setS1SoftIron: (on) => {
    state.sci.s1SoftIron = Boolean(on);
    renderStationControls();
    updateTelemetry();
  },
  setS2Mode: (m) => {
    if (['wire', 'parallel', 'charge'].includes(m)) {
      const prevMode = state.sci.s2Mode;
      state.sci.s2Mode = m;
      if (m === 'parallel' && state.sci.s2Current < 0) state.sci.s2Current = Math.abs(state.sci.s2Current);
      syncCamHudUI();
      renderStationControls();
      refreshEngineLabels();
      updateLayerAvailability();
      updateTelemetry();
      if (prevMode === 'charge' || m === 'charge') {
        snapCamForStation(2);
      }
    }
  },
  setS2ShowCatapult: (v) => { state.sci.s2ShowCatapult = Boolean(v); renderStationControls(); updateTelemetry(); },
  setS2Angle: (deg) => { state.sci.s2AngleDeg = Math.max(0, Math.min(180, Number(deg) || 0)); renderStationControls(); updateTelemetry(); },
  setS2FieldB: (bVal) => { state.sci.s2FieldB = Math.max(-0.8, Math.min(0.8, Number(bVal) || 0)); renderStationControls(); updateTelemetry(); },
  setS2Current: (iVal) => { state.sci.s2Current = Math.max(-8, Math.min(8, Number(iVal) || 0)); renderStationControls(); refreshEngineLabels(); updateTelemetry(); },
  setS2Current2: (iVal) => { state.sci.s2Current2 = Math.max(0, Math.min(8, Number(iVal) || 0)); renderStationControls(); refreshEngineLabels(); updateTelemetry(); },
  setS2SameDir: (same) => { state.sci.s2SameDir = Boolean(same); renderStationControls(); refreshEngineLabels(); updateTelemetry(); },
  setS2ParallelView: (v) => {
    if (v === 'causal' || v === 'net') {
      state.sci.s2ParallelView = v;
      renderStationControls();
      refreshEngineLabels();
      updateTelemetry();
    }
  },
  setS2ParallelStep: (st) => {
    const n = Number(st);
    if (n === 1 || n === 2 || n === 3) {
      state.sci.s2ParallelStep = n;
      renderStationControls();
      refreshEngineLabels();
      updateTelemetry();
    }
  },
  setS2ParallelTarget: (tgt) => {
    const n = Number(tgt);
    if (n === 1 || n === 2) {
      state.sci.s2ParallelTarget = n;
      renderStationControls();
      refreshEngineLabels();
      updateTelemetry();
    }
  },
  setCamPreset: (name) => setCamPreset(name),
  jumpToAngle: (deg) => { state.sci.thetaRad = normalizeAngleRad((Number(deg) * Math.PI) / 180); state.pres.paused = true; motorOmega = 0; gapKickActive = false; renderStationControls(); updateTransportUI(); updateTelemetry(); },
  setRingType: (r) => {
    if (['commutator', 'slip', 'direct'].includes(r)) {
      if (state.station === 4) {
        if (r !== 'direct') state.sci.genRingType = r;
      } else {
        state.sci.motorRingType = r;
      }
      renderStationControls();
      renderStudyDrawer();
      updateTelemetry();
    }
  },
  setAngleDeg: (deg) => { state.sci.thetaRad = normalizeAngleRad((Number(deg) * Math.PI) / 180); updateTelemetry(); },
  setPaused: (v) => { state.pres.paused = Boolean(v); if (!state.pres.paused) applyGapInertiaNudgeIfNeeded(); updateTransportUI(); },
  setSpeed: (v) => {
    const n = Number(v);
    if ([0.25, 0.5, 1, 1.5, 2].includes(n)) {
      state.pres.speed = n;
      updateTransportUI();
    }
  },
  setS5SourceType: (t) => {
    if (t === 'ac' || t === 'dc') {
      state.sci.txSourceType = t;
      state.sci.txDcTransient = 0;
      renderStationControls();
      renderStudyDrawer();
      updateTelemetry();
    }
  },
  triggerS5DcPulse: () => {
    state.sci.txSourceType = 'dc';
    state.sci.txDcTransient = 1.0;
    renderStationControls();
    renderStudyDrawer();
    updateTelemetry();
  },
  setS5LoadConnected: (v) => {
    state.sci.txLoadConnected = Boolean(v);
    renderStationControls();
    renderStudyDrawer();
    updateTelemetry();
  },
  setS5PlotTab: (tab) => {
    if (tab === 'wave' || tab === 'loss' || tab === 'grid') {
      state.pres.s5PlotTab = tab;
      syncS5PlotTabsUI();
      if (state.station === 5) renderStationControls();
      updateTelemetry();
    }
  },
  setS5LossFlags: ({ laminated, copperThick, fluxClosed, softIron } = {}) => {
    if (typeof laminated === 'boolean') state.sci.s5Laminated = laminated;
    if (typeof copperThick === 'boolean') state.sci.txCopperThick = copperThick;
    if (typeof fluxClosed === 'boolean') state.sci.txFluxClosed = fluxClosed;
    if (typeof softIron === 'boolean') state.sci.txSoftIron = softIron;
    renderStationControls();
    renderStudyDrawer();
    updateTelemetry();
  },
  setS5Vp: (v) => {
    if (Number.isFinite(Number(v))) {
      state.sci.txVp = Math.max(12, Math.min(240, Number(v)));
      renderStationControls();
      updateTelemetry();
    }
  },
  applyPreset,
  toggleTheatre,
  openTour,
  closeTour,
  setTourStep: (i, opts) => applyTourChapter(i, { autoPlay: true, ...(opts || {}) }),
  getTourState: () => {
    const snap = tourAudio ? tourAudio.getSnapshot() : {
      audioState: AUDIO_STATES.IDLE,
      muted: false,
      currentTime: 0,
      duration: 0,
      blobCachedCount: 0,
      src: null,
      lang: null,
      chapterIdx: -1,
      fallbackActive: false,
    };
    return {
      open: Boolean(state.learn.tourOpen),
      step: state.learn.tourStep,
      total: TOUR_CHAPTERS.length,
      lang: isZh() ? 'zh' : 'en',
      ended: tourEnded,
      ...snap,
    };
  },
  getTourCueState: () => {
    const ch = TOUR_CHAPTERS[state.learn.tourStep] || {};
    const cur = tourAudio ? tourAudio.getCurrentTime() : 0;
    const dur = (tourAudio ? tourAudio.getDuration() : 0) || getTourTrack(state.learn.tourStep).durationSec || 0;
    return {
      cueIdx: tourActiveCueIdx,
      chapterId: ch.id || null,
      lang: isZh() ? 'zh' : 'en',
      currentTime: Number(cur.toFixed(2)),
      duration: Number(dur.toFixed(2)),
      spotlight: engine.getMetrics().tourSpotlight || null,
      cueBadgeText: dom.tourCueBadge ? (dom.tourCueBadge.textContent || '') : '',
      cueBadgeHidden: dom.tourCueBadge ? dom.tourCueBadge.classList.contains('hidden') : true,
      highlight2D: document.body.classList.contains('tour-highlight-2d'),
      markerCount: dom.tourProgressMarkers ? dom.tourProgressMarkers.children.length : 0,
      userOrbited: tourUserOrbited,
    };
  },
  seekTourSec: (sec) => {
    if (!state.learn.tourOpen) return;
    const audio = initTourAudio();
    const dur = Math.max(0.1, audio.getDuration() || getTourTrack(state.learn.tourStep).durationSec || 18);
    const tSec = Math.max(0, Math.min(dur, Number(sec) || 0));
    audio.seekToFraction(tSec / dur);
    syncTourChoreography(tSec, { force: true });
    syncTourProgressUI();
  },
  openQuiz,
  closeQuiz: () => closeQuiz(true),
  answerQuiz: (id, idx) => { state.learn.quizAnswers[id] = idx; saveQuizProgress(state.learn); if (state.learn.quizOpen) renderQuiz(); },
  answerQuizNumeric: (id, value, unit) => {
    const q = QUIZ_QUESTIONS.find((x) => x.id === id && x.kind === 'numeric');
    if (!q) return null;
    if (!state.learn.quizNumericDrafts) state.learn.quizNumericDrafts = {};
    if (!state.learn.quizResults) state.learn.quizResults = {};
    const u = unit || q.defaultUnit || (q.units && q.units[0]) || 'T';
    state.learn.quizNumericDrafts[id] = { value: String(value), unit: u };
    const res = checkNumericAnswer(q.expectedSI, value, u, q.quantity || 'B', 0.015);
    state.learn.quizResults[id] = res;
    saveQuizProgress(state.learn);
    if (state.learn.quizOpen) renderQuiz();
    return res;
  },
  revealQuizHint: (id, count) => {
    if (!state.learn.quizHints) state.learn.quizHints = {};
    const next = Number.isFinite(Number(count)) ? Number(count) : ((state.learn.quizHints[id] || 0) + 1);
    state.learn.quizHints[id] = Math.max(0, next);
    saveQuizProgress(state.learn);
    if (state.learn.quizOpen) renderQuiz();
  },
  revealQuiz3D: () => { clearQuizMask(); updateTelemetry(); },
  toggleTeacherMode: (v) => { state.learn.teacherMode = typeof v === 'boolean' ? v : !state.learn.teacherMode; updateTransportUI(); if (state.learn.quizOpen) renderQuiz(); },
  pickPart: (id) => {
    state.learn.selectedPart = id;
    engine.labels.setFocus(id);
    renderInspector();
    if (id && !state.learn.tourOpen) setSideTab('study');
    updateMobileCaption(id);
  },
  setCamPreset,
  auditExplodeOverlaps: () => engine.auditExplodeOverlaps(),
  auditForceArrows: () => engine.auditForceArrows(),
  getSceneMetrics: () => engine.getMetrics(),
  getPhysicsSnapshot,
  toggleMobile2D,
  getUiMetrics: () => {
    const c = dom.glCanvas.getBoundingClientRect();
    const s3 = dom.stage3d.getBoundingClientRect();
    const tb = document.querySelector('.topbar')?.getBoundingClientRect();
    const tr = document.getElementById('transportBar');
    const trStyle = tr ? getComputedStyle(tr) : null;
    const tourVisible = dom.tourBar && !dom.tourBar.classList.contains('hidden');
    const tourR = tourVisible ? dom.tourBar.getBoundingClientRect() : null;
    return {
      canvasW: Math.round(c.width),
      canvasH: Math.round(c.height),
      viewportW: window.innerWidth,
      viewportH: window.innerHeight,
      canvasHeightRatio: c.height / Math.max(1, window.innerHeight),
      htmlLang: document.documentElement.lang,
      scrollWidth: document.documentElement.scrollWidth,
      topbarH: tb ? Math.round(tb.height) : 0,
      stage3dRect: {
        top: Math.round(s3.top),
        bottom: Math.round(s3.bottom),
        width: Math.round(s3.width),
        height: Math.round(s3.height),
      },
      tourBarRect: tourR
        ? {
            top: Math.round(tourR.top),
            bottom: Math.round(tourR.bottom),
            width: Math.round(tourR.width),
            height: Math.round(tourR.height),
          }
        : null,
      transportHidden: trStyle ? trStyle.display === 'none' : true,
      mobile2dOpen: Boolean(state.pres.mobile2dOpen),
      drawerOpen: Boolean(state.pres.drawerOpen),
      drawerDetent: state.pres.drawerDetent,
      sideTab: state.pres.sideTab,
      mobile2dTab: state.pres.mobile2dTab,
    };
  },
};

lastFrameMs = performance.now();
rafId = requestAnimationFrame(tick);
window.__ready = true;
