// Exploded views, WeakMap reversible X-Ray, cutaway section clipping,
// anti-overlap SVG leader labels, and drag-safe part picking for Three.js.
// Adapted from open-3d-skills exploded-view (MIT) with Uni+ WeakMap restoration contract.
import * as THREE from 'three';

const smooth = (t) => t * t * (3 - 2 * t);
const _v = new THREE.Vector3();
const _b = new THREE.Box3();

export class Exploder {
  constructor(root, { parts = null, axis = null, spread = 1, center = null } = {}) {
    this.root = root;
    this.parts = parts || [...root.children].filter((c) => c.userData && c.userData.partId);
    root.updateMatrixWorld(true);
    const all = new THREE.Box3().setFromObject(root);
    const c = center ? new THREE.Vector3(...center) : all.getCenter(new THREE.Vector3());
    const size = all.getSize(new THREE.Vector3()).length() || 1;
    const stages = new Set();
    this.items = this.parts.map((p) => {
      if (!p.userData._homePos) {
        p.userData._homePos = p.position.clone();
      }
      const home = p.userData._homePos.clone();
      let off;
      if (Array.isArray(p.userData.explode)) {
        off = new THREE.Vector3(...p.userData.explode);
      } else {
        const pc = _b.setFromObject(p).getCenter(_v).clone();
        const d = pc.sub(c);
        if (axis) d.copy(axis).multiplyScalar(d.dot(axis));
        off =
          d.lengthSq() < 1e-8
            ? new THREE.Vector3(0, size * 0.25, 0)
            : d.multiplyScalar(spread * 1.2);
        if (p.parent) {
          off.applyQuaternion(p.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
        }
      }
      const stage = p.userData.stage ?? 0;
      stages.add(stage);
      return { p, home, off, stage };
    });
    this.stages = [...stages].sort((a, b) => a - b);
    this.t = 0;
  }

  set(t) {
    this.t = THREE.MathUtils.clamp(t, 0, 1);
    const n = this.stages.length;
    const w = n > 1 ? 2 / (n + 1) : 1;
    for (const it of this.items) {
      const i = this.stages.indexOf(it.stage);
      const start = n > 1 ? (i * w) / 2 : 0;
      const k = smooth(THREE.MathUtils.clamp((this.t - start) / w, 0, 1));
      it.p.position.copy(it.home).addScaledVector(it.off, k);
    }
  }

  reset() {
    this.set(0);
  }
}

/**
 * WeakMap-backed X-Ray / Ghost override for shell meshes.
 * Preserves and restores { transparent, opacity, depthWrite, colorHex, emissiveHex }.
 */
export class Xray {
  constructor(root) {
    this.saved = new WeakMap();
    this.mats = [];
    this.seen = new Set();
    this.register(root);
    this.on = false;
    this._lastOpacity = null;
  }

  register(root) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      let isShell = false;
      for (let p = o; p; p = p.parent) {
        if (p.userData && p.userData.shell) {
          isShell = true;
          break;
        }
      }
      if (!isShell) return;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of list) {
        if (!m || this.seen.has(m)) continue;
        this.seen.add(m);
        this.saved.set(m, {
          transparent: Boolean(m.transparent),
          opacity: typeof m.opacity === 'number' ? m.opacity : 1,
          depthWrite: Boolean(m.depthWrite),
          colorHex: m.color ? m.color.getHex() : null,
          emissiveHex: m.emissive ? m.emissive.getHex() : null,
        });
        this.mats.push(m);
      }
    });
  }

  set(on, opacity = 0.14) {
    const nextOn = Boolean(on);
    if (nextOn === this.on && (!nextOn || this._lastOpacity === opacity)) return;
    this.on = nextOn;
    this._lastOpacity = opacity;
    for (const m of this.mats) {
      const orig = this.saved.get(m);
      if (!orig) continue;
      const prevTrans = m.transparent;
      if (this.on) {
        m.transparent = true;
        m.opacity = opacity;
        m.depthWrite = false;
      } else {
        m.transparent = orig.transparent;
        m.opacity = orig.opacity;
        m.depthWrite = orig.depthWrite;
        if (m.color && orig.colorHex !== null) m.color.setHex(orig.colorHex);
        if (m.emissive && orig.emissiveHex !== null) m.emissive.setHex(orig.emissiveHex);
      }
      if (m.transparent !== prevTrans) m.needsUpdate = true;
    }
  }

  restoreAll() {
    this.set(false);
  }
}

/**
 * Local clipping-plane section cut restricted to `shell: true` outer casings.
 * Leaves interior rotor, stator poles, coils, commutator and brushes 100% solid.
 */
export class Section {
  constructor(root, normal = [0, 0, -1]) {
    this.plane = new THREE.Plane(new THREE.Vector3(...normal).normalize(), 1e6);
    this.savedSide = new WeakMap();
    this.mats = new Set();
    this.register(root);
    this.active = false;
  }

  register(root) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      let isShell = false;
      for (let p = o; p; p = p.parent) {
        if (p.userData && p.userData.shell) {
          isShell = true;
          break;
        }
      }
      if (!isShell) return;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of list) {
        if (!m || this.mats.has(m)) continue;
        this.savedSide.set(m, m.side);
        m.clippingPlanes = [this.plane];
        m.clipShadows = true;
        m.side = THREE.DoubleSide;
        this.mats.add(m);
      }
    });
  }

  set(offset) {
    const off = offset == null || !Number.isFinite(offset);
    this.active = !off;
    this.plane.constant = off ? 1e6 : offset;
    for (const m of this.mats) {
      const targetSide = off ? this.savedSide.get(m) ?? THREE.FrontSide : THREE.DoubleSide;
      if (m.side !== targetSide) {
        m.side = targetSide;
        m.needsUpdate = true;
      }
    }
  }
}

/**
 * Pinned 2-column anti-overlap HTML + SVG leader labels.
 * Hidden automatically on narrow mobile viewports (< 768px) to protect canvas clarity.
 */
export class Labels {
  constructor(container, camera, canvas, { margin = 14, gap = 6, onPick = null } = {}) {
    this.container = container;
    this.camera = camera;
    this.canvas = canvas;
    this.margin = margin;
    this.gap = gap;
    this.onPick = onPick;
    this.items = [];
    this.enabled = true;
    this.selectedId = null;
    this.vpW = 0;
    this.vpH = 0;

    container.style.pointerEvents = 'none';
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('class', 'labels-svg');
    Object.assign(this.svg.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      overflow: 'visible',
      pointerEvents: 'none',
    });
    container.appendChild(this.svg);
  }

  setViewportSize(w, h) {
    this.vpW = Math.max(0, Math.floor(w));
    this.vpH = Math.max(0, Math.floor(h));
  }

  clear() {
    for (const it of this.items) {
      it.el.remove();
      it.line.remove();
    }
    this.items = [];
  }

  add(object, text, { id = '', anchor = [0, 0, 0], note = '', isExt = false, interactive = true } = {}) {
    const canPick = Boolean(interactive && id && typeof this.onPick === 'function' && !id.startsWith('s2p-'));
    const el = document.createElement(canPick ? 'button' : 'div');
    if (canPick) {
      el.type = 'button';
      el.setAttribute('aria-label', `${text}${note ? ` — ${note}` : ''}`);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onPick(id);
      });
    }
    el.className = isExt ? 'part-label is-ext' : 'part-label';
    if (canPick) el.classList.add('is-clickable');
    const b = document.createElement('b');
    b.textContent = text;
    el.appendChild(b);
    if (note) {
      const span = document.createElement('span');
      span.textContent = note;
      el.appendChild(span);
    }
    Object.assign(el.style, {
      position: 'absolute',
      left: '0',
      top: '0',
      whiteSpace: 'nowrap',
      visibility: 'hidden',
    });

    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('class', 'leader-line');
    this.container.appendChild(el);
    this.svg.appendChild(line);

    const w = el.offsetWidth || 104;
    const h = el.offsetHeight || 28;
    el.style.visibility = '';
    el.style.display = 'none';
    line.style.display = 'none';

    const item = {
      id,
      object,
      el,
      line,
      anchor: new THREE.Vector3(...anchor),
      hidden: false,
      focus: false,
      sx: 0,
      sy: 0,
      w,
      h,
      ly: 0,
      _vis: false,
      _x: -999,
      _y: -999,
      _align: '',
      _d: '',
      _focus: false,
    };
    this.items.push(item);
    return item;
  }

  measureAll() {
    const prevStates = this.items.map((it) => it.el.style.display);
    for (const it of this.items) {
      it.el.style.visibility = 'hidden';
      it.el.style.display = '';
    }
    for (const it of this.items) {
      it.w = it.el.offsetWidth || it.w || 104;
      it.h = it.el.offsetHeight || it.h || 28;
    }
    this.items.forEach((it, i) => {
      it.el.style.display = prevStates[i];
      it.el.style.visibility = '';
      it._d = '';
    });
  }

  setItemVisible(id, visible) {
    const hide = !visible;
    for (const it of this.items) {
      if (it.id !== id) continue;
      it.hidden = hide;
      if (hide && it._vis) {
        it._vis = false;
        it.el.style.display = 'none';
        it.line.style.display = 'none';
      }
    }
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    if (!this.enabled) {
      for (const it of this.items) {
        if (it._vis) {
          it._vis = false;
          it.el.style.display = 'none';
          it.line.style.display = 'none';
        }
      }
    }
  }

  setFocus(partId) {
    this.selectedId = partId;
    for (const it of this.items) {
      it.focus = Boolean(partId && it.id === partId);
    }
  }

  update() {
    const rw = this.vpW || this.canvas.clientWidth || 0;
    const rh = this.vpH || this.canvas.clientHeight || 0;
    const isNarrow = rw < 680 || !this.enabled;
    if (isNarrow || rw < 10 || rh < 10) {
      for (const it of this.items) {
        if (it._vis) {
          it._vis = false;
          it.el.style.display = 'none';
          it.line.style.display = 'none';
        }
      }
      return;
    }

    const mid = rw / 2;
    const shown = [];
    // Pass 1: pure projection reads (zero DOM writes interleaved!)
    for (const it of this.items) {
      let ancestorVisible = true;
      for (let p = it.object; p; p = p.parent) {
        if (!p.visible) {
          ancestorVisible = false;
          break;
        }
      }
      if (it.hidden || !ancestorVisible) {
        it._nextVis = false;
        continue;
      }
      _v.copy(it.anchor);
      it.object.localToWorld(_v);
      _v.project(this.camera);
      const visible = _v.z < 1 && _v.z > -1 && Math.abs(_v.x) < 1.02 && Math.abs(_v.y) < 1.02;
      it._nextVis = visible;
      if (!visible) continue;
      it.sx = (_v.x * 0.5 + 0.5) * rw;
      it.sy = (-_v.y * 0.5 + 0.5) * rh;
      shown.push(it);
    }

    // Reserve top & bottom safe margins so labels never collide with stage HUD chips
    const topSafe = 54;
    const botSafe = 48;
    const writes = [];
    for (const left of [true, false]) {
      const col = shown.filter((it) => (it.sx < mid) === left).sort((a, b) => a.sy - b.sy);
      let y = topSafe;
      for (const it of col) {
        it.ly = Math.max(it.sy - it.h / 2, y);
        y = it.ly + it.h + this.gap;
      }
      const over = y - this.gap - (rh - botSafe);
      if (over > 0) {
        for (const it of col) it.ly = Math.max(topSafe, it.ly - over);
      }
      for (const it of col) {
        const x = left ? this.margin : rw - this.margin - it.w;
        const align = left ? 'left' : 'right';
        const ex = left ? x + it.w + 4 : x - 4;
        const ey = it.ly + it.h / 2;
        const bend = left ? ex + 14 : ex - 14;
        const d = `M${ex.toFixed(1)},${ey.toFixed(1)} L${bend.toFixed(1)},${ey.toFixed(1)} L${it.sx.toFixed(1)},${it.sy.toFixed(1)}`;
        writes.push({ it, x, y: it.ly, align, d });
      }
    }

    // Pass 2: batched dirty-checked DOM/SVG writes
    for (const it of this.items) {
      if (!it._nextVis && it._vis) {
        it._vis = false;
        it.el.style.display = 'none';
        it.line.style.display = 'none';
      }
    }
    for (const { it, x, y, align, d } of writes) {
      if (!it._vis) {
        it._vis = true;
        it.el.style.display = '';
        it.line.style.display = '';
      }
      if (Math.abs(x - it._x) >= 0.25 || Math.abs(y - it._y) >= 0.25) {
        it._x = x;
        it._y = y;
        it.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      }
      if (it._align !== align) {
        it._align = align;
        it.el.style.textAlign = align;
      }
      if (it._d !== d) {
        it._d = d;
        it.line.setAttribute('d', d);
      }
      if (it._focus !== it.focus) {
        it._focus = it.focus;
        it.el.classList.toggle('focus', it.focus);
        it.line.classList.toggle('focus', it.focus);
      }
    }
  }
}

/**
 * Drag-guarded raycast picker with WeakMap emissive highlight preservation.
 */
export class Picker {
  constructor(canvas, camera, { onPick = null, onHover = null, color = '#f59e0b' } = {}) {
    this.canvas = canvas;
    this.camera = camera;
    this.parts = [];
    this.onPick = onPick;
    this.onHover = onHover;
    this.ray = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.glow = new THREE.Color(color);
    this.savedEmissive = new WeakMap();
    this.hot = null;
    this.downPos = null;

    this._onMove = (e) => {
      if (e.pointerType === 'touch' || this.downPos !== null) return;
      const p = this._pick(e);
      if (p !== this.hot) {
        this._highlight(this.hot, false);
        this.hot = p;
        this._highlight(p, true);
        canvas.style.cursor = p ? 'pointer' : '';
        if (this.onHover) this.onHover(p);
      }
    };
    this._onDown = (e) => {
      this.downPos = { x: e.clientX, y: e.clientY };
    };
    this._onUp = (e) => {
      if (!this.downPos) return;
      const dist = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
      this.downPos = null;
      if (dist > 6) return; // ignore orbit drags
      const p = this._pick(e);
      if (this.onPick) this.onPick(p);
    };
    this._onCancel = () => {
      this.downPos = null;
    };

    canvas.addEventListener('pointermove', this._onMove);
    canvas.addEventListener('pointerdown', this._onDown);
    canvas.addEventListener('pointerup', this._onUp);
    canvas.addEventListener('pointercancel', this._onCancel);
  }

  setParts(parts) {
    this._highlight(this.hot, false);
    this.hot = null;
    this.parts = parts || [];
  }

  _pick(e) {
    if (!this.parts.length) return null;
    const r = this.canvas.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    this.pointer.set(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1
    );
    this.ray.setFromCamera(this.pointer, this.camera);
    const hits = this.ray.intersectObjects(this.parts, true);
    for (const h of hits) {
      let vis = true;
      for (let q = h.object; q; q = q.parent) {
        if (!q.visible) {
          vis = false;
          break;
        }
      }
      if (!vis) continue;
      const mat = Array.isArray(h.object.material) ? h.object.material[0] : h.object.material;
      if (mat && mat.transparent && mat.opacity < 0.25) continue;
      let o = h.object;
      while (o && !this.parts.includes(o)) o = o.parent;
      if (o) return o;
    }
    return null;
  }

  _highlight(part, on) {
    if (!part) return;
    part.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m || !m.emissive) continue;
        if (on) {
          if (!this.savedEmissive.has(m)) {
            this.savedEmissive.set(m, {
              hex: m.emissive.getHex(),
              intensity: m.emissiveIntensity ?? 1,
            });
          }
          m.emissive.copy(this.glow);
          m.emissiveIntensity = 0.26;
        } else {
          const orig = this.savedEmissive.get(m);
          if (orig) {
            m.emissive.setHex(orig.hex);
            m.emissiveIntensity = orig.intensity;
          }
        }
      }
    });
  }

  dispose() {
    this.canvas.removeEventListener('pointermove', this._onMove);
    this.canvas.removeEventListener('pointerdown', this._onDown);
    this.canvas.removeEventListener('pointerup', this._onUp);
    this.canvas.removeEventListener('pointercancel', this._onCancel);
  }
}
