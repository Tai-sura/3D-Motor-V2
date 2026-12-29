// Audio-Master Visual Choreography Timeline for the 12-chapter guided tour.
// Cue timestamps (tZh / tEn) are aligned to PyAV-measured natural pause boundaries
// across all 24 existing MiniMax MP3 narration tracks (zero re-recording).

export function smoothstep(x) {
  const t = Math.max(0, Math.min(1, Number(x) || 0));
  return t * t * (3 - 2 * t);
}

export const TOUR_CHOREOGRAPHY = Object.freeze({
  ch00: {
    station: 0,
    cues: [
      {
        tZh: 0.0,
        tEn: 0.0,
        subZh: '歡迎來到 3D 電磁實物剖析室：由一條導線打通 HKDSE E&M 主線。',
        subEn: 'Welcome to the 3D E&M Cutaway Lab: tracing the full HKDSE chain from one wire.',
        badgeZh: null,
        badgeEn: null,
        spotlight: null,
        highlight2D: false,
        cam: 'iso',
        camOverride: { pos: [3.85, 2.35, 5.55], target: [-0.25, -0.48, 0] },
        apply: (s) => {
          s.station = 0;
          s.sci.machineBuild = 'practical';
          s.sci.softIronCore = true;
          s.pres.viewMode = 'exterior';
          s.pres.explode = 0;
          s.pres.paused = false;
          s.pres.showLabels = false;
          s.pres.showVectors = true;
          s.pres.showBField = true;
          s.pres.viewingBack = false;
        },
      },
      {
        tZh: 2.88,
        tEn: 4.08,
        lerpDur: 3.4,
        subZh: '以可拆解工業級摩打作核心，半剖分階展開內部磁路、繞組與換向結構。',
        subEn: 'Starting with a cutaway industrial motor, opening up the core, coils, and commutator.',
        badgeZh: '🔧 半剖＋分階拆解：透視內部結構',
        badgeEn: '🔧 Cutaway & Staged Explode: Inspect Internals',
        spotlight: null,
        highlight2D: false,
        cam: 'iso',
        apply: (s) => {
          s.pres.viewMode = 'cutaway';
          s.pres.showLabels = true;
        },
        lerp: (s, u) => {
          s.pres.explode = 0.90 * u;
        },
      },
      {
        tZh: 8.5,
        tEn: 10.46,
        subZh: '順序掌握：電生磁 (I→B) → 磁生力 (F) → 磁生電 (ε) → 高壓輸電網。',
        subEn: 'Causal chain: Electromagnetism (I→B) → Force (F) → Induction (ε) → HV Grid.',
        badgeZh: '⚡ 電生磁 → 磁生力 → 磁生電 → 高壓輸電',
        badgeEn: '⚡ I→B · B+I→F · Induction · HV Grid',
        spotlight: 'armatureCoils',
        highlight2D: false,
        cam: 'iso',
        camOverride: { pos: [9.2, 4.35, 7.6], target: [0, -0.32, 0.55] },
        apply: (s) => {
          s.pres.viewMode = 'cutaway';
          s.pres.showLabels = true;
          s.pres.explode = 0.90;
        },
      },
    ],
  },
  ch01: {
    station: 1,
    cues: [
      {
        tZh: 0.0,
        tEn: 0.0,
        subZh: '長直導線：右手拇指指電流 I，四指彎曲即環繞磁場線 B 方向。',
        subEn: 'Straight wire: right thumb along current I; curled fingers show circular B-field loops.',
        badgeZh: null,
        badgeEn: null,
        spotlight: null,
        highlight2D: false,
        cam: 'iso',
        apply: (s) => {
          s.station = 1;
          s.sci.s1Mode = 'wire';
          s.sci.s1Current = 3.0;
          s.sci.s1Radius = 0.08;
          s.pres.viewingBack = false;
          s.pres.showHand = true;
          s.pres.showBField = true;
          s.pres.showVectors = true;
          s.pres.paused = false;
        },
      },
      {
        tZh: 6.76,
        tEn: 9.6,
        lerpDur: 3.2,
        subZh: 'B = μ₀I/(2πr)：距離 r 越近、電流 I 越大，磁場線越密集且 B 越強。',
        subEn: 'B = μ₀I/(2πr): smaller distance r and larger current I intensify B.',
        badgeZh: '📈 r 越近、I 越大 → B = μ₀I/(2πr) 越強',
        badgeEn: '📈 Smaller r & Higher I → Stronger B',
        spotlight: null,
        highlight2D: false,
        cam: 'iso',
        apply: () => {},
        lerp: (s, u) => {
          s.sci.s1Radius = Number((0.08 - 0.05 * u).toFixed(4));
          s.sci.s1Current = Number((3.0 + 4.0 * u).toFixed(2));
        },
      },
      {
        tZh: 12.04,
        tEn: 14.66,
        subZh: '從「紙背 (−Y)」觀察時順／逆時針相反，但物理電流方向從未改變！',
        subEn: 'From behind the paper (−Y), CW/CCW flips visually while physical I is unchanged.',
        badgeZh: '👁 紙背 (−Y) 視角：轉視角 ≠ 反轉電流',
        badgeEn: '👁 Paper-Back (−Y): Moving Camera ≠ Reversing I',
        spotlight: null,
        highlight2D: false,
        cam: 'paper-back',
        apply: (s) => {
          s.sci.s1Radius = 0.03;
          s.sci.s1Current = 7.0;
        },
      },
    ],
  },
  ch02: {
    station: 1,
    cues: [
      {
        tZh: 0.0,
        tEn: 0.0,
        subZh: '空心長螺線管內部磁場均勻平行，B = μ₀NI/ℓ（管口約為中心一半）。',
        subEn: 'Air-core solenoid creates uniform internal B = μ₀NI/ℓ (half strength at ends).',
        badgeZh: null,
        badgeEn: null,
        spotlight: null,
        highlight2D: false,
        cam: 'iso',
        camOverride: { pos: [2.85, 2.25, 4.25], target: [0.05, -0.34, 0] },
        apply: (s) => {
          s.station = 1;
          s.sci.s1Mode = 'solenoid';
          s.sci.s1SoftIron = false;
          s.sci.s1Current = 4.0;
          s.sci.s1Turns = 200;
          s.sci.s1SolLength = 0.2;
          s.pres.showHand = true;
          s.pres.showBField = true;
          s.pres.showVectors = true;
          s.pres.viewingBack = false;
        },
      },
      {
        tZh: 5.38,
        tEn: 7.64,
        subZh: '右手四指順線圈電流方向握住，拇指所指端即為北極 N。',
        subEn: 'Curl right fingers along the coil current; thumb points straight to the North pole.',
        badgeZh: '👍 右手四指順電流 → 拇指指北極 N',
        badgeEn: '👍 Curl Right Fingers with I → Thumb Points N',
        spotlight: null,
        highlight2D: false,
        apply: (s) => {
          s.sci.s1SoftIron = false;
        },
      },
      {
        tZh: 10.74,
        tEn: 12.48,
        subZh: '插入軟鐵芯：磁力線大幅集中，中心磁通密度 B 即時顯著增強。',
        subEn: 'Soft-iron core inserted: magnetic flux concentrates and central B jumps sharply.',
        badgeZh: '🧲 插入軟鐵芯：磁通集中、中心 B 顯著增強',
        badgeEn: '🧲 Soft-Iron Core Inserted: Flux Concentrates & B Jumps',
        spotlight: 's1IronCore',
        highlight2D: false,
        apply: (s) => {
          s.sci.s1SoftIron = true;
        },
      },
    ],
  },
  ch03: {
    station: 2,
    cues: [
      {
        tZh: 0.0,
        tEn: 0.0,
        subZh: 'F = BIl sin θ；⊙ 代表電流出紙面，彈弓場下方密集、受力向上。',
        subEn: 'F = BIl sin θ; dot (⊙) marks current out of page — dense below, force upward.',
        badgeZh: '⊙ 電流出紙面：下密上疏，受力向上',
        badgeEn: '⊙ Current Out: Dense Below, Upward Force',
        spotlight: null,
        highlight2D: false,
        cam: 'front',
        camOverride: { pos: [0, 0.24, 4.85], target: [0, -0.06, 0] },
        apply: (s) => {
          s.station = 2;
          s.sci.s2Mode = 'wire';
          s.sci.s2FieldB = 0.5;
          s.sci.s2Current = 4.0;
          s.sci.s2AngleDeg = 90;
          s.sci.s2ShowCatapult = true;
          s.pres.showHand = true;
          s.pres.showVectors = true;
          s.pres.showBField = true;
          s.pres.viewingBack = false;
        },
      },
      {
        tZh: 6.34,
        tEn: 6.76,
        subZh: '⊗ 代表電流入紙面：環繞磁場反向，彈弓場翻轉令受力向下。',
        subEn: 'Cross (⊗) marks current into page: catapult field and force flip downward.',
        badgeZh: '⊗ 電流入紙面：彈弓場上下翻轉，受力向下',
        badgeEn: '⊗ Current Into Page: Catapult & Force Flip Down',
        spotlight: null,
        highlight2D: false,
        apply: (s) => {
          s.sci.s2Current = -4.0;
        },
      },
      {
        tZh: 8.68,
        tEn: 9.82,
        subZh: '磁力將導線由磁力線疊加密集側，推向 B = 0 稀疏抵消中性點。',
        subEn: 'Magnetic force pushes the wire from crowded flux lines toward the sparse null point.',
        badgeZh: '🏹 彈弓場：密集側推向 B = 0 稀疏中性點',
        badgeEn: '🏹 Catapult Field: Dense Pushes Toward B = 0 Null',
        spotlight: null,
        highlight2D: false,
        apply: (s) => {
          s.sci.s2Current = 4.0;
          s.sci.s2FieldB = 0.5;
        },
      },
      {
        tZh: 12.66,
        tEn: 14.74,
        subZh: '反轉雙向磁場滑桿（N↔S 對調）：磁力方向與中性點位置即時翻轉。',
        subEn: 'Reversing bipolar B (N↔S swap) flips the null point and force direction instantly.',
        badgeZh: '🔄 反轉雙向 B（N↔S 對調）→ 磁力即時翻轉',
        badgeEn: '🔄 Reverse Bipolar B (N↔S Swap) → Force Flips',
        spotlight: null,
        highlight2D: false,
        apply: (s) => {
          s.sci.s2FieldB = -0.5;
          s.sci.s2Current = 4.0;
        },
      },
    ],
  },
  ch04: {
    station: 2,
    cues: [
      {
        tZh: 0.0,
        tEn: 0.0,
        subZh: '① 先用右手握拳定則：只看導線 1 在導線 2 位置產生的磁場 B₁（⊗ 入紙面／俯視 ↑）。',
        subEn: '① Right-Hand Grip: isolate field B₁ from Wire 1 at Wire 2 (⊗ / top-down ↑).',
        badgeZh: '① 右手握拳定則：找導線 1 於導線 2 的磁場 B₁ (⊗ / ↑)',
        badgeEn: '① R-Hand Grip: Find B₁ from Wire 1 at Wire 2 (↑)',
        spotlight: null,
        highlight2D: true,
        cam: 'top-proof',
        camOverride: { pos: [1.52, 4.15, 2.95], target: [0.0, -0.26, -0.08] },
        apply: (s) => {
          s.station = 2;
          s.sci.s2Mode = 'parallel';
          s.sci.s2Current = 4.0;
          s.sci.s2Current2 = 4.0;
          s.sci.s2SameDir = true;
          s.sci.s2Sep = 0.04;
          s.sci.s2ParallelView = 'causal';
          s.sci.s2ParallelStep = 1;
          s.sci.s2ParallelTarget = 2;
          s.pres.showBField = true;
          s.pres.showVectors = true;
          s.pres.showHand = true;
          s.pres.viewingBack = false;
        },
      },
      {
        tZh: 7.05,
        tEn: 6.4,
        subZh: '② 切到弗林明左手定則：B₁(↑) 配上 I₂(⊙) ⇒ 導線 2 受力 F₂ 向左拉！',
        subEn: '② Fleming Left-Hand: B₁(↑) + I₂(⊙) ⇒ Wire 2 feels F₂ pulling LEFT!',
        badgeZh: '② 弗林明左手定則：B₁(↑) + I₂(⊙) ⇒ F₂ 向左拉',
        badgeEn: '② L-Hand Rule: B₁(↑) + I₂(⊙) ⇒ F₂ Pulls LEFT',
        spotlight: null,
        highlight2D: true,
        apply: (s) => {
          s.sci.s2ParallelView = 'causal';
          s.sci.s2ParallelStep = 2;
          s.sci.s2ParallelTarget = 2;
          s.sci.s2SameDir = true;
        },
      },
      {
        tZh: 11.40,
        tEn: 10.8,
        subZh: '③ 同向通電：兩線同時受力指向對方 → 互相吸引（F₁ = F₂）。',
        subEn: '③ Same-direction currents pull inward toward each other (F₁ = F₂).',
        badgeZh: '🧲 同向通電：兩線互相吸引 (F₁ = F₂)',
        badgeEn: '🧲 Same-Direction I: Mutual Attraction (F₁ = F₂)',
        spotlight: null,
        highlight2D: false,
        apply: (s) => {
          s.sci.s2ParallelView = 'causal';
          s.sci.s2ParallelStep = 3;
          s.sci.s2ParallelTarget = 2;
          s.sci.s2SameDir = true;
        },
      },
      {
        tZh: 15.50,
        tEn: 13.8,
        subZh: '反向通電：B₁ 方向不變、只係 I₂ 反轉 → F₂ 即刻反轉向外相斥！',
        subEn: 'Opposite currents: B₁ stays fixed while I₂ flips → wires repel!',
        badgeZh: '⚡ 反向通電：B₁ 不變、I₂ 反轉 → 互相排斥',
        badgeEn: '⚡ Opposite I: B₁ Fixed, I₂ Flips → Repel',
        spotlight: null,
        highlight2D: true,
        apply: (s) => {
          s.sci.s2ParallelView = 'causal';
          s.sci.s2ParallelStep = 3;
          s.sci.s2ParallelTarget = 2;
          s.sci.s2SameDir = false;
        },
      },
    ],
  },
  ch05: {
    station: 2,
    cues: [
      {
        tZh: 0.0,
        tEn: 0.0,
        subZh: 'F = BQv sin θ；θ = 90° 垂直射入時，磁力充當向心力做圓周運動。',
        subEn: 'F = BQv sin θ; perpendicular entry (90°) bends velocity into a circular orbit.',
        badgeZh: '⭕ θ = 90° 垂直射入：純平面圓周運動',
        badgeEn: '⭕ θ = 90° Perpendicular: Circular Orbit',
        spotlight: null,
        highlight2D: false,
        cam: 'iso',
        camOverride: { pos: [2.85, 3.35, 3.95], target: [0, -0.36, 0] },
        apply: (s) => {
          s.station = 2;
          s.sci.s2Mode = 'charge';
          s.sci.fieldB = 0.25;
          s.sci.s2AngleDeg = 90;
          s.pres.paused = false;
          s.pres.showBField = true;
          s.pres.showVectors = true;
          s.pres.viewingBack = false;
        },
      },
      {
        tZh: 6.0,
        tEn: 10.3,
        lerpDur: 3.4,
        subZh: '夾角平滑調至 30° 傾斜射入：速度拆解為垂直分量 v⊥ 與平行分量 v∥。',
        subEn: 'Tilting angle to 30° splits velocity into perpendicular v⊥ and parallel v∥.',
        badgeZh: '🌀 夾角 90° → 30° 傾斜射入：展開 3D 螺旋',
        badgeEn: '🌀 Tilting 90° → 30° Oblique: 3D Helix Forms',
        spotlight: null,
        highlight2D: false,
        apply: () => {},
        lerp: (s, u) => {
          s.sci.s2AngleDeg = Number((90 - 60 * u).toFixed(1));
        },
      },
      {
        tZh: 12.4,
        tEn: 15.5,
        subZh: 'v⊥ 負責圓周打圈，v∥ 保持勻速漂移，合成優雅的 3D 立體螺旋軌跡。',
        subEn: 'v⊥ drives circular motion while v∥ drifts steadily, forming a 3D helix.',
        badgeZh: '📐 v⊥ 打圈 ＋ v∥ 勻速前進 ＝ 立體螺旋線',
        badgeEn: '📐 Circular v⊥ + Drift v∥ = 3D Helical Path',
        spotlight: null,
        highlight2D: false,
        apply: (s) => {
          s.sci.s2AngleDeg = 30;
        },
      },
    ],
  },
  ch06: {
    station: 3,
    cues: [
      {
        tZh: 0.0,
        tEn: 0.0,
        subZh: '簡易直流摩打（先以 1 匝線圈示範）：A／B 兩邊電流方向相反。',
        subEn: 'Simple DC motor (1-turn baseline): opposite currents flow in sides A and B.',
        badgeZh: null,
        badgeEn: null,
        spotlight: null,
        highlight2D: false,
        cam: 'iso',
        camOverride: { pos: [2.70, 1.95, 4.15], target: [0, -0.38, 0.12] },
        apply: (s) => {
          s.station = 3;
          s.sci.machineBuild = 'simple';
          s.sci.softIronCore = false;
          s.sci.simpleTurns = 1;
          s.sci.motorRingType = 'commutator';
          s.sci.thetaRad = 0;
          s.sci.circuitClosed = true;
          s.sci.magnetEnabled = true;
          s.pres.viewMode = 'cutaway';
          s.pres.explode = 0;
          s.pres.paused = false;
          s.pres.handMode = 'both';
          s.pres.showHand = true;
          s.pres.showVectors = true;
          s.pres.showBField = true;
          s.pres.viewingBack = false;
        },
      },
      {
        tZh: 5.72,
        tEn: 6.06,
        subZh: '雙弗林明左手示範：一上一下等大反向力形成順時針力偶。',
        subEn: 'Dual Fleming Left-Hand markers show equal opposite forces forming a CW couple.',
        badgeZh: '👐 雙弗林明左手：上下反向力形成順時針力偶',
        badgeEn: '👐 Dual Fleming Left: Up/Down Force Couple',
        spotlight: 'armatureCoils',
        highlight2D: false,
        apply: (s) => {
          s.sci.simpleTurns = 1;
          s.pres.handMode = 'both';
        },
      },
      {
        tZh: 11.24,
        tEn: 13.6,
        subZh: '線圈由 1 匝增至 4 匝線束：淨力矩精確放大至單匝的 4×！',
        subEn: 'Increasing from 1 turn to 4 multiplies net torque by exactly 4×.',
        badgeZh: '⚡ 1 匝 → 4 匝線束：力矩精確放大至 4×',
        badgeEn: '⚡ 1 Turn → 4-Turn Bundle: Exact 4× Torque',
        spotlight: 'armatureCoils',
        highlight2D: false,
        cam: 'iso',
        camOverride: { pos: [2.45, 1.72, 3.75], target: [0, -0.44, 0.08] },
        apply: (s) => {
          s.sci.simpleTurns = 4;
        },
      },
    ],
  },
  ch07: {
    station: 3,
    cues: [
      {
        tZh: 0.0,
        tEn: 0.0,
        subZh: '停在 90° 垂直死點，觀察分瓣換向器與碳刷接觸位置。',
        subEn: 'Pause at the 90° vertical dead spot to examine the split-ring commutator.',
        badgeZh: null,
        badgeEn: null,
        spotlight: null,
        highlight2D: false,
        cam: 'iso',
        camOverride: { pos: [2.70, 1.95, 4.15], target: [0, -0.38, 0.12] },
        apply: (s) => {
          s.station = 3;
          s.sci.machineBuild = 'simple';
          s.sci.softIronCore = false;
          s.sci.simpleTurns = 4;
          s.sci.motorRingType = 'commutator';
          s.sci.thetaRad = Math.PI / 2;
          s.sci.circuitClosed = true;
          s.sci.magnetEnabled = true;
          s.pres.viewMode = 'cutaway';
          s.pres.explode = 0;
          s.pres.paused = true;
          s.pres.handMode = 'left';
          s.pres.showHand = true;
          s.pres.showVectors = true;
          s.pres.viewingBack = false;
        },
      },
      {
        tZh: 3.16,
        tEn: 3.7,
        subZh: '特寫換向器：碳刷跨過絕緣縫隙，電流暫時變零防電源短路。',
        subEn: 'Commutator close-up: brushes bridge the insulating gap, cutting I to zero.',
        badgeZh: '⏸ 90° 絕緣縫隙開路：I = 0，暫無磁力',
        badgeEn: '⏸ 90° Insulating Gap: I = 0, Zero Torque',
        spotlight: 'commutatorRig',
        highlight2D: false,
        cam: 'comm',
        camOverride: { pos: [1.75, 1.00, 2.72], target: [0, -0.28, 0.60] },
        apply: (s) => {
          s.sci.thetaRad = Math.PI / 2;
          s.pres.paused = true;
        },
      },
      {
        tZh: 7.9,
        tEn: 9.94,
        lerpDur: 3.2,
        subZh: '線圈靠慣性衝過 90° → 紅／藍半環對調碳刷，自動反轉線圈電流！',
        subEn: 'Inertia carries the coil past 90° → split rings swap contacts and reverse I.',
        badgeZh: '💨 慣性越過死點 → 紅藍半環自動換向反轉電流',
        badgeEn: '💨 Inertia Crosses Gap → Split Rings Swap Current',
        spotlight: 'commutatorRig',
        highlight2D: false,
        apply: (s) => {
          s.pres.paused = true;
        },
        lerp: (s, u) => {
          s.sci.thetaRad = Math.PI / 2 + (22 * Math.PI / 180) * u;
        },
      },
      {
        tZh: 14.72,
        tEn: 14.9,
        subZh: '力矩方向保持同向順時針，摩打得以連續平順旋轉。',
        subEn: 'Torque stays in the same CW direction for continuous motor rotation.',
        badgeZh: '🔄 力矩保持同向 → 摩打連續旋轉！',
        badgeEn: '🔄 Torque Stays CW → Continuous Rotation!',
        spotlight: null,
        highlight2D: false,
        cam: 'iso',
        camOverride: { pos: [2.70, 1.95, 4.15], target: [0, -0.38, 0.12] },
        apply: (s) => {
          s.sci.thetaRad = (112 * Math.PI) / 180;
          s.pres.paused = false;
        },
      },
    ],
  },
  ch08: {
    station: 3,
    cues: [
      {
        tZh: 0.0,
        tEn: 0.0,
        lerpDur: 4.0,
        subZh: '實務工業級直流摩打：由完整半剖平滑展開至 100% 分階爆炸圖。',
        subEn: 'Industrial DC motor: smoothly exploding from cutaway to full 100% disassembly.',
        badgeZh: '💥 實務工業摩打 0% → 100% 動態爆炸拆解',
        badgeEn: '💥 Industrial Motor: 0% → 100% Exploded View',
        spotlight: null,
        highlight2D: false,
        cam: 'iso',
        apply: (s) => {
          s.station = 3;
          s.sci.machineBuild = 'practical';
          s.sci.softIronCore = true;
          s.sci.motorRingType = 'commutator';
          s.pres.viewMode = 'cutaway';
          s.pres.showLabels = true;
          s.pres.paused = false;
          s.pres.showVectors = true;
          s.pres.showBField = true;
          s.pres.viewingBack = false;
        },
        lerp: (s, u) => {
          s.pres.explode = u;
        },
      },
      {
        tZh: 4.98,
        tEn: 5.94,
        subZh: '弧形定子磁極：在氣隙營造徑向磁場，令轉子常維持接近最大力臂。',
        subEn: 'Curved pole shoes shape a radial magnetic field across the air gap.',
        badgeZh: '🧲 弧形定子磁極：營造徑向均勻磁場',
        badgeEn: '🧲 Curved Pole Shoes: Radial Magnetic Field',
        spotlight: 'statorPoles',
        highlight2D: false,
        cam: 'iso',
        camOverride: { pos: [6.8, 3.25, 5.8], target: [0.0, -0.35, -0.10] },
        apply: (s) => {
          s.pres.explode = 1.0;
        },
      },
      {
        tZh: 7.82,
        tEn: 9.78,
        subZh: '疊層矽鋼電樞鐵芯：既高度集中磁通，又大幅壓低渦電流熱損耗。',
        subEn: 'Laminated silicon-steel core boosts magnetic flux while curbing eddy losses.',
        badgeZh: '🧱 疊層矽鋼鐵芯：集中磁通＋壓低渦流',
        badgeEn: '🧱 Laminated Core: Boosts Flux, Cuts Eddy Loss',
        spotlight: 'rotorCore',
        highlight2D: false,
        cam: 'iso',
        camOverride: { pos: [4.6, 2.35, 4.35], target: [0.0, -0.30, 0.0] },
        apply: (s) => {
          s.pres.explode = 1.0;
        },
      },
      {
        tZh: 11.78,
        tEn: 15.0,
        subZh: '6 槽多組漆包銅線繞組：轉動期間多組線圈接力出力，消除死點。',
        subEn: 'Six multi-slot enamel-copper windings keep torque active with zero dead spots.',
        badgeZh: '⚙️ 6 槽多組繞組＋12 片換向器：零死點',
        badgeEn: '⚙️ 6 Multi-Slot Coils + 12-Segment Commutator',
        spotlight: 'armatureCoils',
        highlight2D: false,
        cam: 'iso',
        camOverride: { pos: [3.95, 2.05, 6.25], target: [0.0, -0.28, 2.45] },
        apply: (s) => {
          s.pres.explode = 1.0;
        },
      },
      {
        tZh: 15.22,
        tEn: 19.32,
        subZh: '12 片換向器配合徑向磁極，顯著壓平力矩紋波，轉動平順有力。',
        subEn: 'A 12-segment commutator flattens torque ripple for smooth, strong rotation.',
        badgeZh: '✨ 12 片換向器壓平力矩紋波、轉動平順有力',
        badgeEn: '✨ 12 Segments Flatten Torque Ripple Smoothly',
        spotlight: 'commutatorRig',
        highlight2D: false,
        cam: 'iso',
        camOverride: { pos: [3.25, 1.55, 6.15], target: [0.0, -0.25, 3.45] },
        apply: (s) => {
          s.pres.explode = 1.0;
        },
      },
    ],
  },
  ch09: {
    station: 4,
    cues: [
      {
        tZh: 0.0,
        tEn: 0.0,
        subZh: '同體反轉作 A.C. 發電機：改用弗林明右手定則判斷感生電流方向。',
        subEn: 'AC generator mode: apply Fleming Right-Hand Rule to find induced current.',
        badgeZh: null,
        badgeEn: null,
        spotlight: null,
        highlight2D: false,
        cam: 'iso',
        camOverride: { pos: [3.15, 1.95, 4.95], target: [0.22, -0.68, 0.35] },
        apply: (s) => {
          s.station = 4;
          s.sci.machineBuild = 'simple';
          s.sci.softIronCore = false;
          s.sci.genRingType = 'slip';
          s.sci.genLoadConnected = true;
          s.pres.explode = 0;
          s.pres.viewMode = 'cutaway';
          s.pres.paused = false;
          s.pres.showHand = true;
          s.pres.showVectors = true;
          s.pres.showBField = true;
          s.pres.viewingBack = false;
        },
      },
      {
        tZh: 8.68,
        tEn: 8.28,
        subZh: '必考陷阱：線圈水平瞬間 Φ = 0，但切割最快 → |ε| 達頂峰！',
        subEn: 'Classic exam trap: horizontal coil has Φ = 0, yet fastest cutting gives peak |ε|!',
        badgeZh: '⚠️ 必考陷阱：水平瞬間 Φ = 0，但 |ε| 達頂峰！',
        badgeEn: '⚠️ Exam Trap: Horizontal Φ = 0, Yet |ε| Peaks!',
        spotlight: null,
        highlight2D: true,
        cam: 'front',
        camOverride: { pos: [0.12, 0.22, 5.55], target: [0.12, -0.52, 0] },
        apply: (s) => {
          s.sci.thetaRad = 0;
          s.pres.paused = true;
        },
      },
      {
        tZh: 16.12,
        tEn: 18.44,
        subZh: 'Φ 與 ε 相差 90° 相位（ε = −N dΦ/dt），雙滑環持續輸出正弦 A.C.。',
        subEn: '90° phase quadrature (ε = −N dΦ/dt): slip rings deliver sinusoidal AC.',
        badgeZh: '〰️ Φ 與 ε 相差 90°：雙滑環輸出正弦 A.C.',
        badgeEn: '〰️ 90° Phase Quadrature: Slip Rings Output AC',
        spotlight: null,
        highlight2D: true,
        cam: 'iso',
        camOverride: { pos: [3.15, 1.95, 4.95], target: [0.22, -0.68, 0.35] },
        apply: (s) => {
          s.pres.paused = false;
        },
      },
    ],
  },
  ch10: {
    station: 4,
    cues: [
      {
        tZh: 0.0,
        tEn: 0.0,
        subZh: '先從雙滑環（A.C.）開路空轉開始：燈泡未接通，沒有楞次阻力矩。',
        subEn: 'Start with slip rings (AC) open-circuit: dark bulb, zero Lenz braking torque.',
        badgeZh: '〰️ 雙滑環＋開路空轉（燈泡熄滅、無楞次阻力）',
        badgeEn: '〰️ Slip Rings + Open Circuit (Dark Bulb, Zero Lenz)',
        spotlight: null,
        highlight2D: false,
        cam: 'iso',
        camOverride: { pos: [2.95, 1.72, 4.80], target: [0.22, -0.78, 0.45] },
        apply: (s) => {
          s.station = 4;
          s.sci.machineBuild = 'simple';
          s.sci.softIronCore = false;
          s.sci.genRingType = 'slip';
          s.sci.genLoadConnected = false;
          s.pres.paused = false;
          s.pres.showVectors = true;
          s.pres.showBField = true;
          s.pres.explode = 0;
          s.pres.viewMode = 'cutaway';
          s.pres.viewingBack = false;
        },
      },
      {
        tZh: 3.18,
        tEn: 2.96,
        subZh: '換裝分瓣換向器作機械整流，輸出波形翻正為單向脈動直流電 D.C.。',
        subEn: 'Swap to a split-ring commutator to rectify AC into pulsating DC.',
        badgeZh: '🔁 換裝分瓣換向器 → 整流為單向脈動 D.C.',
        badgeEn: '🔁 Split-Ring Commutator → Pulsating DC',
        spotlight: 'commutatorRig',
        highlight2D: true,
        cam: 'comm',
        camOverride: { pos: [1.85, 1.05, 2.85], target: [0.0, -0.24, 0.62] },
        apply: (s) => {
          s.sci.genRingType = 'commutator';
          s.sci.genLoadConnected = false;
        },
      },
      {
        tZh: 6.98,
        tEn: 6.44,
        subZh: '燈泡接通亮起：紫色楞次阻力箭頭即現，電能必源自外界機械做功。',
        subEn: 'Bulb switches on: violet Lenz opposing arrows prove energy conservation.',
        badgeZh: '💡 燈泡亮起 → 紫色楞次阻力矩即刻出現！',
        badgeEn: '💡 Bulb ON → Violet Lenz Braking Arrows Appear!',
        spotlight: 's4Bulb',
        highlight2D: false,
        cam: 'iso',
        camOverride: { pos: [2.95, 1.72, 4.80], target: [0.22, -0.78, 0.45] },
        apply: (s) => {
          s.sci.genRingType = 'commutator';
          s.sci.genLoadConnected = true;
        },
      },
    ],
  },
  ch11: {
    station: 5,
    cues: [
      {
        tZh: 0.0,
        tEn: 0.0,
        subZh: '對比實心軟鐵芯：交變磁通誘發大渦流嚴重發熱（示意 100 W）。',
        subEn: 'Solid iron core baseline: large eddy-current loops cause severe heating (100 W).',
        badgeZh: '🔥 實心鐵芯：大渦流嚴重發熱（100 W）',
        badgeEn: '🔥 Solid Iron Core: Heavy Eddy Loss (100 W)',
        spotlight: null,
        highlight2D: true,
        cam: 'iso',
        camOverride: { pos: [3.65, 2.25, 5.95], target: [0.0, -0.82, 0.22] },
        apply: (s) => {
          s.station = 5;
          s.sci.s5Laminated = false;
          s.sci.s5VoltageKv = 10;
          s.sci.txSourceType = 'ac';
          s.sci.txLoadConnected = true;
          s.sci.txCopperThick = true;
          s.sci.txFluxClosed = true;
          s.sci.txSoftIron = true;
          s.sci.txDcTransient = 0;
          s.pres.s5PlotTab = 'loss';
          s.pres.explode = 0;
          s.pres.paused = false;
          s.pres.viewingBack = false;
        },
      },
      {
        tZh: 3.16,
        tEn: 4.48,
        subZh: '改用絕緣疊層矽鋼鐵芯：切斷大渦流迴路，損耗驟降 100 W → 0.250 W。',
        subEn: 'Switch to insulated laminations: eddy loss drops sharply (100 W → 0.250 W).',
        badgeZh: '🧱 切換疊層矽鋼片：渦流損耗 100 W → 0.250 W',
        badgeEn: '🧱 Laminated Core: Eddy Loss 100 W → 0.250 W',
        spotlight: 's5Core',
        highlight2D: true,
        apply: (s) => {
          s.sci.s5Laminated = true;
          s.pres.s5PlotTab = 'loss';
        },
      },
      {
        tZh: 11.62,
        tEn: 12.46,
        lerpDur: 3.0,
        subZh: '同功率升壓 10 → 100 kV（×10）：電流 ÷10，電纜 I²R 損耗跌至 1/100！',
        subEn: 'Constant power, V 10 → 100 kV (×10): current ÷10 cuts I²R cable loss by 100×!',
        badgeZh: '⚡ 升壓 10→100 kV：I²R 損耗 ÷100！',
        badgeEn: '⚡ 10→100 kV (×10): Cable I²R ÷100!',
        spotlight: null,
        highlight2D: true,
        apply: (s) => {
          s.sci.s5Laminated = true;
          s.pres.s5PlotTab = 'grid';
        },
        lerp: (s, u) => {
          s.sci.s5VoltageKv = u >= 0.94 ? 100 : Math.round((10 + 90 * u) / 10) * 10;
        },
      },
    ],
  },
});

export function evaluateTourCue(chapterId, lang, curSec, durationSec = 18) {
  const def = TOUR_CHOREOGRAPHY[chapterId];
  const dur = Math.max(0.5, Number(durationSec) || 18);
  const t = Math.max(0, Math.min(dur, Number(curSec) || 0));
  if (!def || !def.cues || def.cues.length === 0) {
    return { cueIdx: 0, cueCount: 0, cue: null, startSec: 0, endSec: dur, frac: t / dur, u: 0, markers: [] };
  }
  const tKey = lang === 'en' ? 'tEn' : 'tZh';
  const cues = def.cues;
  let cueIdx = 0;
  for (let i = 0; i < cues.length; i++) {
    if (t + 0.02 >= cues[i][tKey]) cueIdx = i;
  }
  const cue = cues[cueIdx];
  const startSec = cues[cueIdx][tKey];
  const endSec = cueIdx + 1 < cues.length ? cues[cueIdx + 1][tKey] : dur;
  const span = Math.max(0.1, cue.lerpDur || (endSec - startSec));
  const u = smoothstep((t - startSec) / span);
  const markers = [];
  for (let i = 1; i < cues.length; i++) {
    const rawFrac = cues[i][tKey] / dur;
    markers.push({
      idx: i,
      tSec: cues[i][tKey],
      frac: Math.max(0.02, Math.min(0.96, rawFrac)),
      label: lang === 'en' ? (cues[i].badgeEn || cues[i].subEn) : (cues[i].badgeZh || cues[i].subZh),
    });
  }
  return {
    cueIdx,
    cueCount: cues.length,
    cue,
    startSec,
    endSec,
    frac: t / dur,
    u,
    markers,
  };
}
