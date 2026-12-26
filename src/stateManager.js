// Separated state architecture (sci / learn / pres / prefs), SessionStateStack,
// and allowlist-only internal URL deep link parser (NO JSON.parse, NO public Share UI).

export function createInitialState() {
  const savedQuiz = readSavedQuiz();
  return {
    station: 0, // 0: Overview, 1: Wire/B, 2: Force/Parallel, 3: Motor, 4: Generator, 5: Eddy/Tx/Grid
    sci: {
      // S1
      s1Mode: 'solenoid', // 'wire' | 'coil' | 'solenoid'
      s1Current: 4.0,
      s1Radius: 0.05,
      s1Turns: 200,
      s1SoftIron: true,
      s1ProbePhi: 0,
      s1SolLength: 0.20,
      // S2
      s2Mode: 'parallel', // 'wire' | 'parallel' | 'charge'
      s2Current: 5.0,
      s2Current2: 5.0,
      s2Sep: 0.04,
      s2SameDir: true,
      s2AngleDeg: 90,
      s2ShowCatapult: true,
      s2FieldB: 0.25,
      s2ParallelView: 'causal', // 'causal' | 'net'
      s2ParallelStep: 3, // 1: source B only | 2: target F | 3: both equal forces
      s2ParallelTarget: 2, // 2: B1 -> F2 | 1: B2 -> F1
      // Shared S3/S4 machine
      fieldB: 0.25,
      thetaRad: 0.42, // ~24 deg attractive hero angle
      machineBuild: 'practical', // 'simple' | 'practical'
      softIronCore: true,
      polesSwapped: false,
      // S3 Motor
      motorCurrent: 2.0,
      motorTurns: 10,
      simpleTurns: 4, // 1 | 4 bundled coil turns when machineBuild === 'simple'
      motorRingType: 'commutator', // 'commutator' | 'slip' | 'direct'
      batteryReversed: false,
      magnetEnabled: true,
      circuitClosed: true,
      backEmfEnabled: false,
      // S4 Generator
      genRingType: 'slip', // 'slip' (AC) | 'commutator' (DC)
      genOmega: Math.PI * 2, // 1 Hz default
      genLoadConnected: true,
      // S5 Eddy / Transformer / Grid
      s5Laminated: true,
      txVp: 220,
      txNp: 1000,
      txNs: 50,
      s5VoltageKv: 100,
      txSourceType: 'ac', // 'ac' | 'dc'
      txLoadConnected: true,
      txCopperThick: true,
      txFluxClosed: true,
      txSoftIron: true,
      txDcTransient: 0,
    },
    learn: {
      activePreset: null,
      selectedPart: null,
      tourOpen: false,
      tourStep: 0,
      quizOpen: false,
      quizIndex: 0,
      quizAnswers: savedQuiz.quizAnswers,
      quizHints: savedQuiz.quizHints,
      quizNumericDrafts: savedQuiz.quizNumericDrafts,
      quizResults: savedQuiz.quizResults,
      quizFilter: 'all', // 'all' | 'station' | 'wrong' | 'unanswered'
      teacherMode: false,
      teacherRevealed: {},
    },
    pres: {
      paused: false,
      speed: 0.25,
      viewMode: 'cutaway', // 'exterior' | 'cutaway' | 'xray'
      explode: 0.0,
      showLabels: true,
      showBField: true,
      showVectors: true,
      showHand: true,
      handMode: 'left', // 'none' | 'left' | 'right' | 'both'
      s1HandFollowB: false,
      viewingBack: false,
      quizHideMask: null,
      animateCurrent: !(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches),
      ecoMode: false,
      _flowPhase: 0,
      theatreMode: false,
      mobile2dOpen: false,
      mobile2dTab: 'graph', // 'cross' | 'graph'
      drawerOpen: false,
      drawerDetent: 'half', // 'half' | 'full'
      sideTab: 'controls', // 'controls' | 'study' | 'presets'
      sideCollapsed: false,
      camPreset: 'iso',
      s5PlotTab: 'wave', // 'wave' | 'loss' | 'grid'
    },
    prefs: {
      lang: readSavedLang(),
    },
  };
}

const QUIZ_STORAGE_KEY = 'motor-v2-quiz-v1';

function readSavedQuiz() {
  const empty = { quizAnswers: {}, quizHints: {}, quizNumericDrafts: {}, quizResults: {} };
  try {
    const raw = localStorage.getItem(QUIZ_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return empty;
    return {
      quizAnswers: parsed.quizAnswers && typeof parsed.quizAnswers === 'object' ? parsed.quizAnswers : {},
      quizHints: parsed.quizHints && typeof parsed.quizHints === 'object' ? parsed.quizHints : {},
      quizNumericDrafts: parsed.quizNumericDrafts && typeof parsed.quizNumericDrafts === 'object' ? parsed.quizNumericDrafts : {},
      quizResults: parsed.quizResults && typeof parsed.quizResults === 'object' ? parsed.quizResults : {},
    };
  } catch {
    return empty;
  }
}

export function saveQuizProgress(learn) {
  try {
    localStorage.setItem(
      QUIZ_STORAGE_KEY,
      JSON.stringify({
        quizAnswers: learn.quizAnswers || {},
        quizHints: learn.quizHints || {},
        quizNumericDrafts: learn.quizNumericDrafts || {},
        quizResults: learn.quizResults || {},
      })
    );
  } catch {
    // ignore storage restriction
  }
}

export function clearQuizProgress(learn) {
  learn.quizAnswers = {};
  learn.quizHints = {};
  learn.quizNumericDrafts = {};
  learn.quizResults = {};
  learn.teacherRevealed = {};
  try {
    localStorage.removeItem(QUIZ_STORAGE_KEY);
  } catch {
    // ignore storage restriction
  }
}

export function resetStationSci(state, stationId) {
  const fresh = createInitialState().sci;
  if (stationId === 1) {
    Object.assign(state.sci, {
      s1Mode: fresh.s1Mode,
      s1Current: fresh.s1Current,
      s1Radius: fresh.s1Radius,
      s1Turns: fresh.s1Turns,
      s1SoftIron: fresh.s1SoftIron,
      s1ProbePhi: fresh.s1ProbePhi,
      s1SolLength: fresh.s1SolLength,
    });
  } else if (stationId === 2) {
    Object.assign(state.sci, {
      s2Mode: fresh.s2Mode,
      s2Current: fresh.s2Current,
      s2Current2: fresh.s2Current2,
      s2Sep: fresh.s2Sep,
      s2SameDir: fresh.s2SameDir,
      s2AngleDeg: fresh.s2AngleDeg,
      s2ShowCatapult: fresh.s2ShowCatapult,
      s2FieldB: fresh.s2FieldB,
      s2ParallelView: fresh.s2ParallelView,
      s2ParallelStep: fresh.s2ParallelStep,
      s2ParallelTarget: fresh.s2ParallelTarget,
    });
  } else if (stationId === 3) {
    Object.assign(state.sci, {
      fieldB: fresh.fieldB,
      thetaRad: fresh.thetaRad,
      machineBuild: fresh.machineBuild,
      softIronCore: fresh.softIronCore,
      polesSwapped: fresh.polesSwapped,
      motorCurrent: fresh.motorCurrent,
      motorTurns: fresh.motorTurns,
      simpleTurns: fresh.simpleTurns,
      motorRingType: fresh.motorRingType,
      batteryReversed: fresh.batteryReversed,
      magnetEnabled: fresh.magnetEnabled,
      circuitClosed: fresh.circuitClosed,
      backEmfEnabled: fresh.backEmfEnabled,
    });
  } else if (stationId === 4) {
    Object.assign(state.sci, {
      fieldB: fresh.fieldB,
      thetaRad: fresh.thetaRad,
      machineBuild: fresh.machineBuild,
      softIronCore: fresh.softIronCore,
      polesSwapped: fresh.polesSwapped,
      simpleTurns: fresh.simpleTurns,
      genRingType: fresh.genRingType,
      genOmega: fresh.genOmega,
      genLoadConnected: fresh.genLoadConnected,
    });
  } else if (stationId === 5) {
    Object.assign(state.sci, {
      s5Laminated: fresh.s5Laminated,
      txVp: fresh.txVp,
      txNp: fresh.txNp,
      txNs: fresh.txNs,
      s5VoltageKv: fresh.s5VoltageKv,
      txSourceType: fresh.txSourceType,
      txLoadConnected: fresh.txLoadConnected,
      txCopperThick: fresh.txCopperThick,
      txFluxClosed: fresh.txFluxClosed,
      txSoftIron: fresh.txSoftIron,
      txDcTransient: 0,
    });
    state.pres.s5PlotTab = 'wave';
  } else {
    Object.assign(state.sci, {
      thetaRad: fresh.thetaRad,
      machineBuild: fresh.machineBuild,
      softIronCore: fresh.softIronCore,
      polesSwapped: fresh.polesSwapped,
    });
  }
}

function readSavedLang() {
  try {
    const v = localStorage.getItem('motor-v2-lang');
    return v === 'en' ? 'en' : 'zh';
  } catch {
    return 'zh';
  }
}

export function saveLang(lang) {
  try {
    localStorage.setItem('motor-v2-lang', lang === 'en' ? 'en' : 'zh');
  } catch {
    // ignore storage restriction
  }
}

export function cloneSnapshot(state) {
  return {
    station: state.station,
    sci: { ...state.sci },
    pres: { ...state.pres },
    learn: {
      activePreset: state.learn.activePreset,
      selectedPart: state.learn.selectedPart,
    },
  };
}

export function restoreSnapshot(state, snap) {
  if (!snap) return;
  state.station = snap.station;
  Object.assign(state.sci, snap.sci);
  Object.assign(state.pres, snap.pres);
  state.learn.activePreset = snap.learn.activePreset;
  state.learn.selectedPart = snap.learn.selectedPart;
}

export class SessionStateStack {
  constructor() {
    this.stack = [];
  }
  push(tag, state) {
    this.stack.push({ tag, snap: cloneSnapshot(state) });
  }
  pop(tag, state) {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      if (this.stack[i].tag === tag) {
        const [{ snap }] = this.stack.splice(i, 1);
        restoreSnapshot(state, snap);
        return true;
      }
    }
    return false;
  }
  clear() {
    this.stack.length = 0;
  }
}

const VALID_RING = new Set(['commutator', 'slip', 'direct']);
const VALID_BUILD = new Set(['simple', 'practical']);
const VALID_VIEW = new Set(['exterior', 'cutaway', 'xray']);
const VALID_HAND = new Set(['none', 'left', 'right', 'both']);
const VALID_S1_MODE = new Set(['wire', 'coil', 'solenoid']);
const VALID_S2_MODE = new Set(['wire', 'parallel', 'charge']);
const VALID_CAM = new Set(['iso', 'front', 'top-proof', 'comm', 'back', 'paper-front', 'paper-back']);
const VALID_SPEED = new Set([0.25, 0.5, 1, 1.5, 2]);

/**
 * Explicit allowlist URL deep-link parser (internal QA / teacher use only).
 * Never executes JSON.parse or raw Object.assign.
 */
export function applyAllowlistedDeepLinks(state, search = window.location.search) {
  const q = new URLSearchParams(search);
  const num = (k, lo, hi) => {
    if (!q.has(k)) return null;
    const v = Number(q.get(k));
    if (!Number.isFinite(v)) return null;
    return Math.min(hi, Math.max(lo, v));
  };

  if (q.has('lang')) {
    const l = q.get('lang');
    if (l === 'en' || l === 'zh' || l === 'zh-HK') {
      state.prefs.lang = l === 'en' ? 'en' : 'zh';
    }
  }
  const s = num('s', 0, 5);
  if (s !== null) state.station = Math.round(s);
  const st = num('station', 0, 5);
  if (st !== null) state.station = Math.round(st);

  if (q.has('s1mode')) {
    const m = q.get('s1mode');
    if (VALID_S1_MODE.has(m)) state.sci.s1Mode = m;
  }
  if (q.has('s2mode')) {
    const m = q.get('s2mode');
    if (VALID_S2_MODE.has(m)) state.sci.s2Mode = m;
  }
  const s2b = num('s2b', -0.8, 0.8);
  if (s2b !== null) state.sci.s2FieldB = s2b;
  if (q.get('catapult') === '1') state.sci.s2ShowCatapult = true;
  if (q.get('catapult') === '0') state.sci.s2ShowCatapult = false;
  if (q.has('cam')) {
    const c = q.get('cam');
    if (VALID_CAM.has(c)) {
      state.pres.camPreset = c;
      state.pres.viewingBack = c === 'paper-back';
    }
  }

  if (q.has('ring')) {
    const r = q.get('ring');
    if (VALID_RING.has(r)) {
      if (state.station === 4) {
        if (r !== 'direct') state.sci.genRingType = r;
      } else {
        state.sci.motorRingType = r;
      }
    }
  }
  if (q.has('build')) {
    const b = q.get('build');
    if (VALID_BUILD.has(b)) {
      state.sci.machineBuild = b;
      state.sci.softIronCore = b === 'practical';
    }
  }
  if (q.has('turns')) {
    const tv = Number(q.get('turns'));
    if (tv === 1 || tv === 4) state.sci.simpleTurns = tv;
  }
  if (q.has('hand')) {
    const h = q.get('hand');
    if (VALID_HAND.has(h)) state.pres.handMode = h;
  }
  if (q.get('eco') === '1') state.pres.ecoMode = true;
  if (q.get('eco') === '0') state.pres.ecoMode = false;
  if (q.has('view')) {
    const vm = q.get('view');
    if (VALID_VIEW.has(vm)) state.pres.viewMode = vm;
  }
  if (q.get('cut') === '1') state.pres.viewMode = 'cutaway';
  if (q.get('cut') === '0') state.pres.viewMode = 'exterior';
  if (q.get('xray') === '1') state.pres.viewMode = 'xray';
  const ex = num('explode', 0, 1);
  if (ex !== null) state.pres.explode = ex;
  if (q.get('paused') === '1') state.pres.paused = true;
  if (q.has('speed')) {
    const sp = Number(q.get('speed'));
    if (VALID_SPEED.has(sp)) state.pres.speed = sp;
  }
  if (q.get('theatre') === '1') state.pres.theatreMode = true;
  if (q.get('teacher') === '1') state.learn.teacherMode = true;
  if (q.get('tour') === '1') state.learn.tourOpen = true;
  if (q.get('quiz') === '1') state.learn.quizOpen = true;
  const deg = num('angle', 0, 360);
  if (deg !== null) state.sci.thetaRad = (deg * Math.PI) / 180;
}
