// Bilingual HK Traditional Chinese (zh-HK) & English (en) curriculum data,
// 12-part motor inspector cards, P1-P8 teaching presets, 18 POE quiz questions,
// and Scheme A v2 12-chapter MiniMax voice-guided tour scripts.

import { TOUR_AUDIO_TRACKS } from './tourManifest.js?v=20261229b';

export const STATIONS = [
  { id: 0, code: 'S0', zh: '總覽因果', en: 'Overview', tag: 'core' },
  { id: 1, code: 'S1', zh: '電生磁', en: 'B-Field', tag: 'core' },
  { id: 2, code: 'S2', zh: '磁生力', en: 'Force', tag: 'core' },
  { id: 3, code: 'S3', zh: '3D 直流摩打', en: 'DC Motor', tag: 'core' },
  { id: 4, code: 'S4', zh: '3D 發電機', en: 'Generator', tag: 'core' },
  { id: 5, code: 'S5', zh: '渦流·變壓器', en: 'Eddy/Grid', tag: 'core' },
];

export const UI_COPY = {
  zh: {
    brandTitle: 'HKDSE E&M 3D 實物剖析室',
    brandSub: '電線 · 磁場 · 可拆解摩打與交流／直流發電機',
    badgeCore: 'DSE 必修',
    badgeExt: '實務工程／延伸註解',
    badgeAssump: '模型假設',
    assumptionBar: '理想無限長直導線/長螺線管 · μᵣ=200 (S1)、2.5× 磁通集中 (S3/S4)、kE=0.08 及渦流 100 W / −0.18 效率差僅作教學示意 · 場線箭頭只示方向 · 預設 3 sf',
    assumpBtn: '假設',
    assumpTitle: '當前模型假設與近似條件',
    btnPlay: '播放',
    btnPause: '暫停',
    btnReset: '重設',
    btnResetStation: '重設本站',
    resetDoneToast: '已重設本站參數',
    btnUndo: '復原',
    btnTour: '導覽',
    btnQuiz: 'POE 小測',
    btnQuizShort: '小測',
    btnTeacher: '教師模式',
    btnTheatre: '劇院模式',
    btnTheatreShort: '劇院',
    btnExitTheatre: '退出劇院',
    btnControls: '調控',
    btnControlsFull: '控制面板',
    btnClose: '關閉',
    btnDrawerExpand: '展開 ▴',
    btnDrawerHalf: '半屏 ▾',
    btnLabels: '引線標籤',
    btnVectors: '向量箭頭',
    btnBField: '磁場線',
    btnHand: '定則手勢',
    layerNotAvail: '本模式不適用',
    viewExterior: '完整外殼',
    viewCutaway: '半剖切面',
    viewXray: 'X-Ray 透視',
    explodeLabel: '分階爆炸拆解',
    buildSimple: '簡易教學版',
    buildPractical: '實務工業版',
    speedLabel: '速度',
    sideTabControls: '調控',
    sideTabStudy: '零件・公式',
    sideTabPresets: '必考預設',
    sidePanelCollapse: '收合側欄',
    sidePanelExpand: '展開側欄',
    partInspectorTitle: '零件結構與考評點',
    partEmpty: '點擊 3D 零件或引線標牌，即可檢視結構功能、材料與 DSE 1M/1A 給分點。',
    partGroupCore: 'DSE 必修核心',
    partGroupExt: '實務工程結構',
    presetsHeading: 'P1–P8 必考預設情境',
    s0BrandSub: 'HKDSE 物理官方互動 3D 教材系列',
    s0Title: '電線與電磁相互關係：E&M 全景因果鏈',
    s0TitleShort: 'E&M 全景因果鏈',
    s0Lead: '由一條載流直導線出發，打通「電生磁 → 磁生力（摩打）→ 磁生電（發電機）→ 變壓與高壓輸電」整條 HKDSE 必修主線。',
    s0RuleHint: '三定則分工：右手握拳（電→磁） · 弗林明左手（磁+電→力） · 弗林明右手（磁+動→感生電）',
    s0Excluded: '不屬 HKDSE 2016+ 必修核心範圍（延伸／非必修）：霍爾電壓公式 V_H、I=nAvQ、動圈檢流計內部構造、安培定律推導、非正弦 r.m.s.。',
    s0StartBtn: '直入 3D 直流摩打剖解',
    s0GenBtn: '直入 A.C. / D.C. 發電機',
    s0ReopenCard: '總覽卡',
    camIso: '立體',
    camFront: '正前視',
    camTopProof: '高斜俯視',
    camPaperFront: '紙面正面',
    camPaperBack: '紙背',
    camComm: '換向器',
    camSlip: '滑環',
    camDirect: '直連端',
    camBack: '風扇端',
    paperBackWarn: '現正從「紙背 (−Y)」觀看：磁場物理方向沒有改變，但順／逆時針相對觀察者相反（轉視角 ≠ 反電流）。',
    btnReverseI: '反轉電流',
    btnI2: 'I ×2',
    btnR2: 'r ×2',
    btnFollowB: '手沿磁場旋轉',
    solLengthLabel: '線圈長度 ℓ',
    catapultToggle: '合成磁場（彈弓場）',
    tourHeading: '廣東話語音導覽（12 章）',
    tourNext: '下一章',
    tourPrev: '上一章',
    tourReplay: '重播',
    tourReplayAll: '↺ 由頭重播',
    tourMute: '靜音',
    tourUnmute: '開聲',
    tourLoading: '載入音軌中…',
    tourAutoplayBlocked: '🔇 瀏覽器暫停自動播音，請按「播放」啟用語音。',
    tourEnded: '導覽已完成（點擊「由頭重播」再次收聽）。',
    tourAudioNote: '🎙 廣東話女聲原音導覽 · 點擊進度條或章節選單自由跳轉',
    mobile2D: '2D圖 ▴',
    mobile2DClose: '2D圖 ▾',
    mobile2dCross: '1:1 剖面圖',
    mobile2dGraph: '即時曲線圖',
    mobileLayers: '圖層',
    tourChapters: '章節',
    s0Expand: '展開因果鏈',
    s0Collapse: '收起',
    quizHeading: 'POE 診斷小測（20 題 · 預測→觀察→解釋）',
    quizShowHint: '揭示本題答案',
    quizHideAns: '隱藏本題答案',
    quizHintBtn: '分步提示',
    quizSubmitBtn: '提交答案',
    quizReveal3D: '揭示 3D 答案',
    quizSpoilerActive: '先預測再示範',
    quizNumericPlaceholder: '輸入數值',
    quizTolErr: '數值超出 1.5% 容差，請核對公式與單位換算。',
    quizUnitErr: '請選擇有效單位。',
    quizNanErr: '請輸入有效數字。',
    quizCorrect: '答對！',
    quizWrong: '未對，再檢查思路：',
    quizDemo3D: '聯動 3D 現場示範',
    quizRetryWrong: '重做錯題',
    quizClearAll: '清除紀錄',
    quizShowAll: '顯示全部題目',
    quizFilterAll: '全部',
    quizFilterStation: '本站',
    quizFilterWrong: '錯題',
    quizFilterUnans: '未答',
    quizTeacherHidden: '教師模式已開啟：可點擊選項作課堂討論，按「揭示本題答案」單題公佈。',
    quizSummaryTitle: '🎉 已完成全部 20 題 — 各站掌握度',
    switchClosed: '閉合開關',
    switchOpen: '斷開開關',
    magnetOn: '磁場開',
    magnetOff: '磁場 B=0',
    batRev: '電池反極',
    poleSwap: '對調 N↔S',
    ironCore: '疊層軟鐵芯',
    backEmf: '反電動勢註解',
    ringComm: '換向器 (D.C.)',
    ringSlip: '雙滑環 (A.C.)',
    ringDirect: '無換向器',
    turns1: '1 匝線圈',
    turns4: '4 匝線束 (4×τ)',
    handNone: '關',
    handLeft: 'A邊左手',
    handRight: 'B邊左手',
    handBoth: '雙手對比',
    flowAnim: '電流流動動畫',
    btnEco: '低耗電畫質',
    btnEcoTip: '關閉陰影並降低畫質以節省電量',
    partPickerPlaceholder: '選擇零件檢視考評點…',
    studyDrawerTitle: '重點公式 · 三步因果鏈 · 雙語詞彙表',
    loadOn: '接燈泡負載',
    loadOff: '開路空轉',
    lamCore: '疊層鐵芯',
    solidCore: '實心鐵芯',
    statusSwitchOpen: '開關已斷開：I = 0，零磁力與零力矩。',
    statusNoB: '外部磁場 B = 0：零磁力與零力矩。',
    statusGap: '90° 絕緣縫隙開路（I = 0）：暫無磁力，靠慣性衝過！',
    statusGapKick: '90° 絕緣縫隙：已模擬輕推慣性越過死點！',
    statusDeadSpot: '90° 垂直死點：力臂為零，力矩為零。',
    statusDirectBrake: '無換向器反向煞車！過 90° 後電流未反轉，力矩把線圈拉回垂直位。',
    statusDirectTwisted: '無換向器警告：直連導線已嚴重扭絞並產生反向煞車力矩！',
    statusDirectOsc: '無換向器模式：線圈將在 90° 位置來回震盪並停下。',
    statusSlipRev: '陷阱示範！裝了雙滑環，過 90° 後力矩反向拉回垂直位。',
    statusSlipOsc: '雙滑環模式：即將在 90° 位置來回震盪停止。',
    statusMultiDirectTwisted: '實務 6 組線圈無換向器：導線嚴重扭絞且淨力矩已反向煞車！',
    statusMultiDirectBrake: '實務 6 組線圈無換向器：各相力矩互抵，過約 15° 淨力矩已反向拉回平衡位（90° 規則僅適用單線圈）。',
    statusMultiDirectOsc: '實務 6 組線圈無換向器：各相力矩於約 15° 過零，線圈將在 15° 附近來回震盪鎖死（90° 僅適用單線圈）。',
    statusMultiSlipRev: '實務 6 組線圈雙滑環：各相未換向互抵，過約 15° 淨力矩已反向拉回平衡位（90° 僅適用單線圈）。',
    statusMultiSlipOsc: '實務 6 組線圈雙滑環：淨力矩於約 15° 過零，將在 15° 附近來回震盪鎖死（90° 僅適用單線圈）。',
    statusCommutated: '已過 90° 換向！紅／藍半環對調碳刷接觸，電流反轉維持同向力矩。',
    statusRunCW: '順時針（CW）持續驅動中。',
    statusRunCCW: '逆時針（CCW）持續驅動中。',
    statusPauseCW: '已暫停（電流流動仍可觀察）：淨力矩傾向順時針 CW。',
    statusPauseCCW: '已暫停（電流流動仍可觀察）：淨力矩傾向逆時針 CCW。',
  },
  en: {
    brandTitle: 'HKDSE E&M 3D Cutaway Lab',
    brandSub: 'Wires · Fields · Analyzable Motor & AC/DC Generator',
    badgeCore: 'DSE Core',
    badgeExt: 'Engineering & Ext.',
    badgeAssump: 'Model Assumption',
    assumptionBar: 'Ideal infinite wire/solenoid · μᵣ=200 (S1), 2.5× flux boost (S3/S4), kE=0.08 & 100 W / −0.18 eddy base illustrative (no-load loss ignored) · Field lines show direction only · 3 sf',
    assumpBtn: 'Assump.',
    assumpTitle: 'Model Assumptions & Approximations',
    btnPlay: 'Play',
    btnPause: 'Pause',
    btnReset: 'Reset',
    btnResetStation: 'Reset Station',
    resetDoneToast: 'Station reset to defaults',
    btnUndo: 'Undo',
    btnTour: 'Tour',
    btnQuiz: 'POE Quiz',
    btnQuizShort: 'Quiz',
    btnTeacher: 'Teacher',
    btnTheatre: 'Theatre',
    btnTheatreShort: 'Full',
    btnExitTheatre: 'Exit Theatre',
    btnControls: 'Ctrl',
    btnControlsFull: 'Controls',
    btnClose: 'Close',
    btnDrawerExpand: 'Expand ▴',
    btnDrawerHalf: 'Half ▾',
    btnLabels: 'Labels',
    btnVectors: 'Vectors',
    btnBField: 'B-Field',
    btnHand: 'Hand Rule',
    layerNotAvail: 'Not used in this mode',
    viewExterior: 'Exterior',
    viewCutaway: 'Cutaway',
    viewXray: 'X-Ray',
    explodeLabel: 'Exploded View',
    buildSimple: 'Simple Textbook',
    buildPractical: 'Real Industrial',
    speedLabel: 'Speed',
    sideTabControls: 'Controls',
    sideTabStudy: 'Parts · Eq.',
    sideTabPresets: 'Presets',
    sidePanelCollapse: 'Collapse Panel',
    sidePanelExpand: 'Expand Panel',
    partInspectorTitle: 'Part Inspector & Exam Points',
    partEmpty: 'Click any 3D part or leader label to inspect function, material, and DSE 1M/1A marking points.',
    partGroupCore: 'DSE Core Parts',
    partGroupExt: 'Engineering Parts',
    presetsHeading: 'P1–P8 Teaching Presets',
    s0BrandSub: 'Official HKDSE Physics Interactive 3D Series',
    s0Title: 'Wires & Electromagnetism: E&M Causal Map',
    s0TitleShort: 'E&M Causal Map',
    s0Lead: 'Trace the unified HKDSE Physics chain from one current-carrying wire to motors, AC/DC generators, transformers, and the grid.',
    s0RuleHint: 'Three Rules: Right-Hand Grip (I→B) · Fleming Left (B+I→F) · Fleming Right (B+v→I_ind)',
    s0Excluded: 'Excluded from 2016+ Core: Hall voltage formula V_H, I=nAvQ, moving-coil galvanometer internals, Ampère derivation, non-sinusoidal r.m.s.',
    s0StartBtn: 'Inspect 3D DC Motor',
    s0GenBtn: 'Inspect AC / DC Generator',
    s0ReopenCard: 'Overview',
    camIso: '3D Iso',
    camFront: 'Front View',
    camTopProof: 'Top-Down 3D',
    camPaperFront: 'Paper Front',
    camPaperBack: 'Paper Back',
    camComm: 'Commutator',
    camSlip: 'Slip Rings',
    camDirect: 'Direct Leads',
    camBack: 'Fan End',
    paperBackWarn: 'Viewing from the BACK of the paper (−Y): physical B is unchanged, while CW/CCW flips relative to observer (moving camera ≠ reversing current).',
    btnReverseI: 'Reverse I',
    btnI2: 'I ×2',
    btnR2: 'r ×2',
    btnFollowB: 'Follow B Spin',
    solLengthLabel: 'Coil Length ℓ',
    catapultToggle: 'Catapult Field',
    tourHeading: 'Audio Guided Tour (12 Chapters)',
    tourNext: 'Next',
    tourPrev: 'Prev',
    tourReplay: 'Replay',
    tourReplayAll: '↺ Restart Tour',
    tourMute: 'Mute',
    tourUnmute: 'Unmute',
    tourLoading: 'Loading audio…',
    tourAutoplayBlocked: '🔇 Audio autoplay paused by browser — press Play to hear narration.',
    tourEnded: 'Tour complete (click "Restart Tour" to listen again).',
    tourAudioNote: '🎙 English Male Voice Tour · Click progress bar or chapter menu to jump',
    mobile2D: '2D ▴',
    mobile2DClose: '2D ▾',
    mobile2dCross: '1:1 Section',
    mobile2dGraph: 'Live Graph',
    mobileLayers: 'View',
    tourChapters: 'Ch.',
    s0Expand: 'Show Map',
    s0Collapse: 'Hide',
    quizHeading: 'POE Diagnostic Quiz (20 Qs · Predict-Observe-Explain)',
    quizShowHint: 'Reveal Answer',
    quizHideAns: 'Hide Answer',
    quizHintBtn: 'Step Hint',
    quizSubmitBtn: 'Submit',
    quizReveal3D: 'Reveal 3D Answer',
    quizSpoilerActive: 'Predict First',
    quizNumericPlaceholder: 'Enter value',
    quizTolErr: 'Value outside 1.5% tolerance. Check formula & unit conversion.',
    quizUnitErr: 'Choose a valid unit.',
    quizNanErr: 'Enter a valid number.',
    quizCorrect: 'Correct!',
    quizWrong: 'Not quite — check:',
    quizDemo3D: 'Demonstrate in 3D',
    quizRetryWrong: 'Retry Wrong',
    quizClearAll: 'Clear Saved',
    quizShowAll: 'Show All Questions',
    quizFilterAll: 'All',
    quizFilterStation: 'This Station',
    quizFilterWrong: 'Wrong',
    quizFilterUnans: 'Unanswered',
    quizTeacherHidden: 'Teacher Mode active: tap any option to discuss, or use "Reveal Answer" per question.',
    quizSummaryTitle: '🎉 All 20 Completed — Station Mastery',
    switchClosed: 'Switch Closed',
    switchOpen: 'Switch Open',
    magnetOn: 'Field ON',
    magnetOff: 'Field B=0',
    batRev: 'Reverse ±',
    poleSwap: 'Swap N↔S',
    ironCore: 'Laminated Core',
    backEmf: 'Back e.m.f. Ext.',
    ringComm: 'Comm. (DC)',
    ringSlip: 'Slip (AC)',
    ringDirect: 'Direct',
    turns1: '1-Turn Loop',
    turns4: '4-Turn (4×τ)',
    handNone: 'Off',
    handLeft: 'Side A',
    handRight: 'Side B',
    handBoth: 'Both',
    flowAnim: 'Current Flow',
    btnEco: 'Low-Power',
    btnEcoTip: 'Disable shadows and lower pixel ratio to save battery',
    partPickerPlaceholder: 'Jump to a part…',
    studyDrawerTitle: 'Key Equations · 3-Step Chain · Glossary',
    loadOn: 'Bulb Load ON',
    loadOff: 'Open Circuit',
    lamCore: 'Laminated Core',
    solidCore: 'Solid Core',
    statusSwitchOpen: 'Switch open: I = 0, zero magnetic force and torque.',
    statusNoB: 'Field B = 0: zero force and zero torque.',
    statusGap: '90° insulating gap (I = 0): inertia carries the coil through!',
    statusGapKick: '90° gap: simulated inertia nudge carried coil past dead spot!',
    statusDeadSpot: '90° vertical dead spot: zero lever arm, zero torque.',
    statusDirectBrake: 'No commutator braking! Past 90°, unreversed current pulls coil back.',
    statusDirectTwisted: 'No commutator warning: direct leads are twisting while braking torque reverses!',
    statusDirectOsc: 'No commutator mode: coil oscillates and stalls near 90°.',
    statusSlipRev: 'Slip-ring trap! Torque reversed past 90°, stalling the coil.',
    statusSlipOsc: 'Slip-ring mode: oscillates toward 90°.',
    statusMultiDirectTwisted: 'Practical 6-coil direct leads: wires twisting while net torque brakes in reverse!',
    statusMultiDirectBrake: 'Practical 6-coil direct leads: opposing phases reverse net torque past ~15° (90° applies to single coil).',
    statusMultiDirectOsc: 'Practical 6-coil direct leads: net torque crosses zero near 15° and stalls oscillating around 15° (90° is single-coil only).',
    statusMultiSlipRev: 'Practical 6-coil slip rings: uncommutated phases reverse net torque past ~15° (90° is single-coil only).',
    statusMultiSlipOsc: 'Practical 6-coil slip rings: net torque crosses zero near 15° and oscillates to a stall near 15°.',
    statusCommutated: 'Commutated past 90°! Red/Blue halves swapped brushes to keep torque same way.',
    statusRunCW: 'Continuously driving clockwise (CW).',
    statusRunCCW: 'Continuously driving counter-clockwise (CCW).',
    statusPauseCW: 'Paused (current flow stays animated): net torque drives CW.',
    statusPauseCCW: 'Paused (current flow stays animated): net torque drives CCW.',
  },
};

export const PART_INFO = {
  housing: {
    zh: { name: '鑄鐵散熱機殼', short: '外殼與散熱鰭片', tag: 'ext', desc: '保護內部線圈與固定磁極，26 片徑向散熱鰭片增加表面積散發 I²R 銅損與鐵損熱量。', exam: '【實務工程】屬保護與散熱結構，不是電磁感應必須部件；半剖與 X-Ray 模式可透視內部。' },
    en: { name: 'Finned Frame', short: 'Cast-iron housing', tag: 'ext', desc: 'Encloses and mounts stator poles; 26 radial cooling fins dissipate I²R copper and core losses.', exam: '[Engineering] Protective thermal shell; toggle Cutaway or X-Ray to inspect internals.' },
  },
  frontShield: {
    zh: { name: '前端蓋', short: '螺栓固定端鈴', tag: 'ext', desc: '承托前滾珠軸承，保持轉軸與定子磁極同心，維持均勻氣隙。', exam: '【實務工程】均勻小氣隙有助減少磁阻，提升磁通密度 B。' },
    en: { name: 'Front End Shield', short: 'Bearing housing', tag: 'ext', desc: 'Supports front ball bearing to maintain concentric air gap between rotor and stator poles.', exam: '[Engineering] Tight concentric air gap preserves strong flux density B.' },
  },
  rearShield: {
    zh: { name: '後端蓋', short: '後軸承端鈴', tag: 'ext', desc: '固定後滾珠軸承，與機殼共同組成剛性支撐架。', exam: '【實務工程】降低高速轉動時的振動與摩擦。' },
    en: { name: 'Rear End Shield', short: 'Rear bearing cap', tag: 'ext', desc: 'Seats rear bearing and keeps shaft aligned under load torque.', exam: '[Engineering] Minimizes mechanical misalignment and wear.' },
  },
  fanCover: {
    zh: { name: '風扇護罩', short: '導流防護罩', tag: 'ext', desc: '導引後風扇冷卻氣流沿散熱鰭片前進，同時防止接觸旋轉扇葉。', exam: '【實務工程】輔助熱對流散熱。' },
    en: { name: 'Fan Cover', short: 'Cooling shroud', tag: 'ext', desc: 'Channels airflow across the cooling fins while shielding the impeller.', exam: '[Engineering] Improves forced-convection heat dissipation.' },
  },
  coolingFan: {
    zh: { name: '散熱風扇', short: '10 葉同軸扇輪', tag: 'ext', desc: '隨轉軸同步旋轉，抽取冷空氣吹過機殼散熱鰭片。', exam: '【實務工程】防止漆包銅線過熱令絕緣層老化短路。' },
    en: { name: 'Cooling Fan', short: '10-blade impeller', tag: 'ext', desc: 'Rotates with the shaft to draw cooling air over housing fins.', exam: '[Engineering] Prevents enamel insulation degradation from I²R heat.' },
  },
  frontBearing: {
    zh: { name: '前滾珠軸承', short: '鋼珠減摩', tag: 'ext', desc: '把滑動摩擦變為滾動摩擦，減少機械能量損耗。', exam: '【實務工程】提升摩打與發電機整體機械效率。' },
    en: { name: 'Front Ball Bearing', short: 'Low-friction race', tag: 'ext', desc: 'Replaces sliding friction with rolling balls around the shaft.', exam: '[Engineering] Reduces mechanical loss and improves efficiency.' },
  },
  rearBearing: {
    zh: { name: '後滾珠軸承', short: '鋼珠減摩', tag: 'ext', desc: '承擔後端轉軸徑向力，保持轉子高速平穩旋轉。', exam: '【實務工程】與前軸承配合消除偏擺。' },
    en: { name: 'Rear Ball Bearing', short: 'Rear race', tag: 'ext', desc: 'Supports radial load at the rear shaft end.', exam: '[Engineering] Keeps rotor centered at high RPM.' },
  },
  statorPoles: {
    zh: { name: '定子磁極（N / S）', short: '平直 vs 弧形磁極', tag: 'core', desc: '產生外部磁場 B。簡易版為平直磁極（均勻場，DSE 必修）；實務版為內凹弧形磁極靴（徑向磁場，實務工程延伸）。', exam: '【1M / 延伸】弧形磁極產生徑向磁場，令線圈面在大部分轉角下與磁場線維持平行（力臂保持最大），輸出更強更平穩。' },
    en: { name: 'Stator Poles (N / S)', short: 'Flat vs curved shoes', tag: 'core', desc: 'Supplies magnetic field B. Flat poles (uniform B, DSE Core); curved pole shoes (radial B-field, Engineering Ext.).', exam: '[1M / Ext.] Radial B-field keeps perpendicular force arm over a wider arc for stronger, smoother torque / e.m.f.' },
  },
  rotorCore: {
    zh: { name: '疊層矽鋼電樞鐵芯', short: '集中磁通＋降渦流', tag: 'core', desc: '由絕緣矽鋼片疊合而成（開槽承載線圈），附於鋼製轉軸。', exam: '【1M】軟鐵芯集中磁力線增大 B；【1M】疊層（Lamination）隔絕大迴路以大幅減低渦電流（Eddy current）熱損耗。' },
    en: { name: 'Laminated Rotor Core', short: 'Flux focus + low eddy', tag: 'core', desc: 'Slotted stack of insulated silicon-steel sheets mounted on the steel shaft.', exam: '[1M] Soft iron concentrates B-flux; [1M] laminations break up eddy-current loops to slash I²R heating.' },
  },
  armatureCoils: {
    zh: { name: '漆包銅線電樞繞組', short: '單線圈 vs 多槽繞組', tag: 'core', desc: '通電時受力產生力矩 τ=NBIA cos θ（θ 為線圈面與磁場夾角）；發電時切割磁通感生電動勢 ε=−NΔΦ/Δt。', exam: '【1M】增加匝數 N 或採用多組均勻分布線圈，可增大平均力矩並消除 90° 死點震動。' },
    en: { name: 'Armature Windings', short: '1-coil vs multi-slot', tag: 'core', desc: 'Carries current for motor torque τ=NBIA cos θ (θ = angle between coil plane and B), or cuts flux for generator e.m.f. ε=−NΔΦ/Δt.', exam: '[1M] Higher N boosts magnitude; multiple offset coils remove dead spots and flatten ripple.' },
  },
  commutatorRig: {
    zh: { name: '換向器 ／ 雙滑環', short: 'D.C. vs A.C. 關鍵分別', tag: 'core', desc: '分瓣換向器（雲母絕緣縫）每半圈對調線圈與外電路連接（摩打反轉線圈電流；發電機將交流整流為直流）；雙黃銅滑環則保持線圈兩端固定連接至外電路。', exam: '【高危迷思】發電機嘅交流係由「線圈旋轉」產生！滑環只負責輸出 A.C.；換向器先係機械換向／整流開關（輸出 D.C. / 維持同向力矩）。' },
    en: { name: 'Commutator / Slip Rings', short: 'DC vs AC switch', tag: 'core', desc: 'Split-ring commutator reverses coil connections every half-turn; dual slip rings keep permanent contact with external terminals.', exam: '[Core Misconception] Rotation induces alternating e.m.f. inside the coil! Slip rings pass AC through; split-ring commutators mechanically reverse/rectify to DC.' },
  },
  brushAssembly: {
    zh: { name: '彈簧石墨碳刷架', short: '固定滑動電接觸', tag: 'core', desc: '固定唔轉動，以彈簧輕壓石墨碳刷貼合換向器或滑環，將外電路與旋轉線圈接通。', exam: '【1M】石墨具備良好導電性及自潤滑特性，減少磨損與火花；碳刷必須固定不動。' },
    en: { name: 'Carbon Brush Rig', short: 'Spring-loaded contact', tag: 'core', desc: 'Stationary brass holders use springs to press conductive graphite blocks against the spinning ring.', exam: '[1M] Graphite conducts electricity with low-friction self-lubrication; brushes remain stationary.' },
  },
  externalCoupling: {
    zh: { name: '外部電源 ／ 負載燈泡', short: '能量轉換介面', tag: 'core', desc: 'S3 摩打接直流電源（電能 → 機械能）；S4 發電機接手搖曲柄與負載燈泡（機械能 → 電能）。', exam: '【1M】S4 接上負載後產生感生電流，受楞次阻力矩阻礙轉動，證明能量守恆。' },
    en: { name: 'Power Supply / Load Bulb', short: 'Energy interface', tag: 'core', desc: 'DC pack drives S3 Motor (electrical → kinetic); hand crank & bulb load S4 Generator (kinetic → electrical).', exam: '[1M] Connecting a load draws induced current, creating opposing Lenz braking torque (conservation of energy).' },
  },
  txCore: {
    station: 5,
    zh: { name: '疊層軟鐵芯（閉合磁路）', short: '集中磁通＋切斷渦流', tag: 'core', desc: '由多片絕緣矽鋼片疊合而成（閉合矩形磁路）。軟鐵易磁化及退磁，減低磁滯損耗；薄片絕緣層切斷大面積渦流迴路，大幅壓低渦流發熱。', exam: '【1M】閉合軟鐵芯集中磁力線減少漏磁；【1M】疊層絕緣片切斷大渦流迴路減低 I²R 損耗。' },
    en: { name: 'Laminated Soft-Iron Core', short: 'Flux guide + low eddy', tag: 'core', desc: 'Closed rectangular stack of insulated silicon-steel sheets. Soft iron minimizes hysteresis; insulation slices break big eddy loops.', exam: '[1M] Closed soft-iron loop cuts flux leakage; [1M] laminations break eddy paths to reduce I²R heat.' },
  },
  txPrimary: {
    station: 5,
    zh: { name: '原線圈 Nₚ（輸入端）', short: '接 A.C. 產生交變磁通', tag: 'core', desc: '連接輸入電源 Vₚ。當通入交變電流（A.C.）時，在鐵芯內產生持續變化嘅磁通量 Φ(t)。線圈匝數與電壓比 Vₛ/Vₚ = Nₛ/Nₚ 掛鉤。', exam: '【1M】必須接交流電才能持續改變磁通 ΔΦ/Δt ≠ 0；【工程】電流較大一側應選用較粗銅線減低銅損 I²R。' },
    en: { name: 'Primary Coil Nₚ (Input)', short: 'Drives alternating flux', tag: 'core', desc: 'Fed by input voltage Vₚ. Alternating current generates changing magnetic flux Φ(t) inside the core.', exam: '[1M] Requires A.C. so ΔΦ/Δt ≠ 0 continuously; [Eng.] higher-current winding uses thicker wire to reduce I²R loss.' },
  },
  txSecondary: {
    station: 5,
    zh: { name: '副線圈 Nₛ（輸出端）', short: '互感輸出 Vₛ = Vₚ·Nₛ/Nₚ', tag: 'core', desc: '繞在鐵芯另一側，接收耦合磁通 Φ(t) 並按法拉第定律感生輸出電動勢 Vₛ。Nₛ > Nₚ 為升壓；Nₛ < Nₚ 為降壓。', exam: '【1M】同頻輸出且 Vₛ/Vₚ = Nₛ/Nₚ（忽略漏磁）；【高危迷思】接恆定直流電時副電壓 0 V！' },
    en: { name: 'Secondary Coil Nₛ (Output)', short: 'Induced Vₛ = Vₚ·Nₛ/Nₚ', tag: 'core', desc: 'Links the alternating core flux Φ(t) to induce output e.m.f. Vₛ at the same frequency. Nₛ > Nₚ steps up.', exam: '[1M] Same frequency, Vₛ/Vₚ = Nₛ/Nₚ (no leakage); [Trap] steady D.C. input yields Vₛ = 0 V!' },
  },
  txSource: {
    station: 5,
    zh: { name: 'A.C. / D.C. 供電箱', short: '輸入電源與瞬態開關', tag: 'core', desc: '可切換 50 Hz 交流電（A.C.）或直流電（D.C.）。觀察直流電接通後副電壓 0 V，但開關瞬間因磁通突變會閃出短脈衝。', exam: '【1M】直流電接通後 ΔΦ/Δt = 0，副電壓 0 V；只有接通／斷開瞬間有短暫脈衝。' },
    en: { name: 'A.C. / D.C. Bench Supply', short: 'Input & transient switch', tag: 'core', desc: 'Switch between 50 Hz A.C. and D.C. Steady D.C. gives zero output, while switching briefly induces a pulse.', exam: '[1M] Steady D.C. has ΔΦ/Δt = 0; only switch make/break events produce a momentary spike.' },
  },
  txLoad: {
    station: 5,
    zh: { name: '副線圈負載燈泡', short: '開路 vs 負載功耗', tag: 'core', desc: '接通後形成閉合副電路，產生 Iₛ 並點亮燈泡（同時原線圈 Iₚ 自動上升供應功率）。開路時 Vₛ 仍在但 Iₛ = Iₚ ≈ 0。', exam: '【1M】副線圈開路時無功率輸出；非理想變壓器計算 Iₚ 必先用 η = (VₛIₛ)/(VₚIₚ)。' },
    en: { name: 'Secondary Load Bulb', short: 'Open vs loaded power', tag: 'core', desc: 'Completes the secondary circuit so Iₛ lights the bulb and draws matching power from Iₚ. Open circuit preserves Vₛ with Iₛ = 0.', exam: '[1M] Open secondary draws zero output power; for non-ideal transformers use η = (VₛIₛ)/(VₚIₚ).' },
  },
};

export const PRESETS = [
  {
    id: 'P1',
    station: 1,
    zh: { title: 'P1 螺線管軟鐵芯', sub: '比較空氣芯 vs 鐵芯 B' },
    en: { title: 'P1 Solenoid Core', sub: 'Air vs soft-iron core' },
    apply: (s) => {
      s.station = 1;
      s.sci.s1Mode = 'solenoid';
      s.sci.s1Current = 4;
      s.sci.s1SoftIron = true;
      s.pres.camPreset = 'iso';
    },
  },
  {
    id: 'P2',
    station: 2,
    zh: { title: 'P2 平行導線相吸', sub: '同向吸·反向斥' },
    en: { title: 'P2 Parallel Wires', sub: 'Same-dir attract' },
    apply: (s) => {
      s.station = 2;
      s.sci.s2Mode = 'parallel';
      s.sci.s2Current = 6;
      s.sci.s2Current2 = 6;
      s.sci.s2SameDir = true;
      s.sci.s2Sep = 0.04;
      s.sci.s2ParallelView = 'causal';
      s.sci.s2ParallelStep = 3;
      s.sci.s2ParallelTarget = 2;
      s.pres.camPreset = 'top-proof';
    },
  },
  {
    id: 'P3',
    station: 3,
    zh: { title: 'P3 錯裝滑環陷阱', sub: '簡易摩打 90° 震盪' },
    en: { title: 'P3 Slip-Ring Trap', sub: 'Motor reverses past 90°' },
    apply: (s) => {
      s.station = 3;
      s.sci.machineBuild = 'simple';
      s.sci.motorRingType = 'slip';
      s.sci.softIronCore = false;
      s.sci.magnetEnabled = true;
      s.sci.circuitClosed = true;
      s.sci.thetaRad = (130 * Math.PI) / 180;
      s.pres.paused = false;
      s.pres.viewMode = 'cutaway';
      s.pres.explode = 0;
      s.pres.showVectors = true;
    },
  },
  {
    id: 'P4',
    station: 3,
    zh: { title: 'P4 工業級直流摩打', sub: '弧形磁極+多槽+爆炸' },
    en: { title: 'P4 Real DC Motor', sub: 'Radial B + 6-coil + explode' },
    apply: (s) => {
      s.station = 3;
      s.sci.machineBuild = 'practical';
      s.sci.motorRingType = 'commutator';
      s.sci.softIronCore = true;
      s.sci.magnetEnabled = true;
      s.sci.circuitClosed = true;
      s.pres.paused = false;
      s.pres.viewMode = 'cutaway';
      s.pres.explode = 1.0;
      s.pres.showLabels = true;
    },
  },
  {
    id: 'P5',
    station: 4,
    zh: { title: 'P5 A.C. 90° 相位差', sub: 'Φ=0 時 |ε| 最大' },
    en: { title: 'P5 AC 90° Shift', sub: 'Φ=0 → |ε| max' },
    apply: (s) => {
      s.station = 4;
      s.sci.machineBuild = 'simple';
      s.sci.genRingType = 'slip';
      s.sci.softIronCore = false;
      s.sci.genOmega = Math.PI * 2;
      s.sci.thetaRad = 0;
      s.sci.genLoadConnected = true;
      s.pres.paused = false;
      s.pres.viewMode = 'cutaway';
      s.pres.explode = 0;
    },
  },
  {
    id: 'P6',
    station: 4,
    zh: { title: 'P6 D.C. 發電機 ×2速', sub: '振幅與頻率同時加倍' },
    en: { title: 'P6 DC Gen 2× Speed', sub: 'Double peak & freq' },
    apply: (s) => {
      s.station = 4;
      s.sci.machineBuild = 'simple';
      s.sci.genRingType = 'commutator';
      s.sci.softIronCore = false;
      s.sci.genOmega = Math.PI * 4;
      s.sci.genLoadConnected = true;
      s.pres.paused = false;
      s.pres.viewMode = 'cutaway';
      s.pres.explode = 0;
    },
  },
  {
    id: 'P7',
    station: 4,
    zh: { title: 'P7 楞次負載阻力矩', sub: '接燈泡立刻變難轉' },
    en: { title: 'P7 Lenz Braking', sub: 'Load resists motion' },
    apply: (s) => {
      s.station = 4;
      s.sci.machineBuild = 'practical';
      s.sci.genRingType = 'slip';
      s.sci.genOmega = Math.PI * 2;
      s.sci.softIronCore = true;
      s.sci.polesSwapped = false;
      s.sci.genLoadConnected = true;
      s.pres.paused = false;
      s.pres.showVectors = true;
      s.pres.viewMode = 'cutaway';
      s.pres.explode = 0.08;
    },
  },
  {
    id: 'P8',
    station: 5,
    zh: { title: 'P8 疊層減渦流 & 輸電', sub: '同功率 V×10 → 損耗÷100' },
    en: { title: 'P8 Eddy & HV Grid', sub: 'Const P: V×10 → loss÷100' },
    apply: (s) => {
      s.station = 5;
      s.sci.s5Laminated = true;
      s.sci.s5VoltageKv = 100;
      s.sci.txVp = 22;
      s.sci.txNp = 100;
      s.sci.txNs = 1000;
      s.sci.txSourceType = 'ac';
      s.sci.txLoadConnected = true;
      s.sci.txCopperThick = true;
      s.sci.txFluxClosed = true;
      s.sci.txSoftIron = true;
      s.sci.txDcTransient = 0;
      s.pres.s5PlotTab = 'grid';
      s.pres.explode = 0.25;
    },
  },
];

function withTourAudio(id, chapter) {
  const tr = TOUR_AUDIO_TRACKS[id] || {};
  return {
    id,
    ...chapter,
    audioZh: tr.zh ? tr.zh.src : null,
    audioEn: tr.en ? tr.en.src : null,
    durationSec: tr.zh ? tr.zh.durationSec : 12,
    durationSecEn: tr.en ? tr.en.durationSec : 12,
  };
}

export const TOUR_CHAPTERS = [
  withTourAudio('ch00', {
    station: 0,
    zh: {
      title: '1. 一條電線如何驅動整個世界？',
      subtitle: 'HKDSE E&M 主線：電生磁 → 磁生力（摩打）→ 磁生電（發電機）→ 變壓與高壓輸電。',
      narration: '歡迎來到 3D 電磁實物剖析室。今日我哋用一部可以拆開嘅摩打。一次過打通成條電磁學因果鏈。由一條通電導線出發。順序睇清電生磁、磁生力、磁生電。同埋高壓輸電網。',
      ttsInput: '歡迎來到 3D 電磁實物剖析室。今日我哋用一部可以拆開嘅摩打。一次過打通成條電磁學因果鏈。由一條通電導線出發。順序睇清電生磁、磁生力、磁生電。同埋高壓輸電網。',
    },
    en: {
      title: '1. From One Wire to Electric Machines',
      subtitle: 'HKDSE E&M causal chain: current creates B, B pushes I, changing Φ induces ε, and step-up grids cut loss.',
      narration: 'Welcome to the 3D Electromagnetic Cutaway Laboratory. Today, we trace the entire HKDSE physics chain from a single current-carrying wire: electromagnetism, magnetic force, electromagnetic induction, and high-voltage power transmission.',
      ttsInput: 'Welcome to the 3D Electromagnetic Cutaway Laboratory. Today, we trace the entire HKDSE physics chain from a single current-carrying wire: electromagnetism, magnetic force, electromagnetic induction, and high-voltage power transmission.',
    },
    apply: (s) => { s.station = 0; s.pres.explode = 0; s.pres.viewMode = 'cutaway'; s.pres.camPreset = 'iso'; },
  }),
  withTourAudio('ch01', {
    station: 1,
    zh: {
      title: '2. 電生磁：長直導線與右手握拳',
      subtitle: 'B = μ₀I/(2πr)；轉至「紙背」視角只改變觀察方向，物理電流方向不變。',
      narration: '先睇第一站長直導線。伸出右手握住導線。拇指指向電流方向。四隻手指彎曲就係磁場線方向。距離越近、電流越大。磁場強度 B 就越強。記住轉去紙背睇，並唔等於反轉電流。',
      ttsInput: '先睇第一站長直導線。伸出右手握住導線。拇指指向電流方向。四隻手指彎曲就係磁場線方向。距離越近、電流越大。磁場強度 B 就越強。記住轉去紙背睇，並唔等於反轉電流。',
    },
    en: {
      title: '2. Straight Wire & Right-Hand Grip',
      subtitle: 'B = μ₀I/(2πr); viewing from the paper back changes perspective, never physical current direction.',
      narration: 'First, consider a long straight wire. Point your right thumb along the current, and your curled fingers show the circular magnetic field loops. Field strength B increases with current and decreases with distance r. Remember, viewing from the back of the paper never reverses the physical current.',
      ttsInput: 'First, consider a long straight wire. Point your right thumb along the current, and your curled fingers show the circular magnetic field loops. Field strength B increases with current and decreases with distance r. Remember, viewing from the back of the paper never reverses the physical current.',
    },
    apply: (s) => { s.station = 1; s.sci.s1Mode = 'wire'; s.sci.s1Current = 4; s.pres.camPreset = 'iso'; s.pres.viewingBack = false; },
  }),
  withTourAudio('ch02', {
    station: 1,
    zh: {
      title: '3. 螺線管與軟鐵芯集中磁通',
      subtitle: 'B = μ₀NI/ℓ（管口 ≈ B/2）；插入軟鐵芯大幅增強並集中內部磁場。',
      narration: '將導線捲成螺線管。管入面磁場線變得均勻平行。用右手四指順住線圈電流。拇指所指嗰邊就係北極。插入軟鐵芯之後。磁力線大幅集中，中心磁場即時顯著增強。',
      ttsInput: '將導線捲成螺線管。管入面磁場線變得均勻平行。用右手四指順住線圈電流。拇指所指嗰邊就係北極。插入軟鐵芯之後。磁力線大幅集中，中心磁場即時顯著增強。',
    },
    en: {
      title: '3. Solenoid & Soft-Iron Core',
      subtitle: 'B = μ₀NI/ℓ (end ≈ B/2); a soft-iron core concentrates flux lines and amplifies central B.',
      narration: 'Coiling the wire into a long solenoid creates a uniform magnetic field inside, with half that strength at each end. Curl your right fingers along the coil current so your thumb points to the North pole. Sliding in a soft-iron core concentrates the flux and strongly amplifies the field.',
      ttsInput: 'Coiling the wire into a long solenoid creates a uniform magnetic field inside, with half that strength at each end. Curl your right fingers along the coil current so your thumb points to the North pole. Sliding in a soft-iron core concentrates the flux and strongly amplifies the field.',
    },
    apply: (s) => { s.station = 1; s.sci.s1Mode = 'solenoid'; s.sci.s1SoftIron = true; s.sci.s1Current = 4; s.pres.camPreset = 'iso'; },
  }),
  withTourAudio('ch03', {
    station: 2,
    zh: {
      title: '4. 磁生力：單導線、雙向 B 與彈弓場',
      subtitle: 'F = BIl sin θ；⊙ 出紙面／⊗ 入紙面，反轉磁場或電流會即時翻轉磁力與中性點。',
      narration: '第二站睇磁生力同彈弓場。銅線前端圓點代表電流出紙面。叉號代表電流入紙面。磁力線疊加密集嗰邊推向稀疏抵消嗰邊。拖動雙向磁場滑桿反轉南北極。或者反轉電流。磁力方向同中性點都會即時翻轉。',
      ttsInput: '第二站睇磁生力同彈弓場。銅線前端圓點代表電流出紙面。叉號代表電流入紙面。磁力線疊加密集嗰邊推向稀疏抵消嗰邊。拖動雙向磁場滑桿反轉南北極。或者反轉電流。磁力方向同中性點都會即時翻轉。',
    },
    en: {
      title: '4. Single Wire, Bipolar B & Catapult Field',
      subtitle: 'F = BIl sin θ; ⊙ out / ⊗ in. Reversing B or I flips the catapult null point and force direction.',
      narration: 'In Station Two, a wire sits between horseshoe poles. A dot marks current out of the page, while a cross marks current into the page. In the catapult field, crowded flux lines push the wire toward the sparse null point. Reversing either the magnetic field or the current immediately flips the force, matching Fleming\'s Left-Hand Rule.',
      ttsInput: 'In Station Two, a wire sits between horseshoe poles. A dot marks current out of the page, while a cross marks current into the page. In the catapult field, crowded flux lines push the wire toward the sparse null point. Reversing either the magnetic field or the current immediately flips the force, matching Fleming\'s Left-Hand Rule.',
    },
    apply: (s) => { s.station = 2; s.sci.s2Mode = 'wire'; s.sci.s2FieldB = 0.5; s.sci.s2Current = 4; s.sci.s2AngleDeg = 90; s.sci.s2ShowCatapult = true; s.pres.camPreset = 'front'; },
  }),
  withTourAudio('ch04', {
    station: 2,
    zh: {
      title: '5. 平行導線：為何同向相吸、反向相斥？',
      subtitle: '先用右手握拳定則找導線 1 的 B₁，再用弗林明左手定則求導線 2 受力方向。',
      narration: '平行導線唔好死背口訣。先用右手握拳定則搵出左邊導線產生嘅磁場。再用弗林明左手定則判斷右邊導線受力方向。你即刻可以證明。兩條導線同向通電就會相吸。反向通電就會相斥。',
      ttsInput: '平行導線唔好死背口訣。先用右手握拳定則搵出左邊導線產生嘅磁場。再用弗林明左手定則判斷右邊導線受力方向。你即刻可以證明。兩條導線同向通電就會相吸。反向通電就會相斥。',
    },
    en: {
      title: '5. Parallel Wires: Attraction vs Repulsion',
      subtitle: 'Find B₁ from Wire 1 via Right-Hand Grip, then apply Fleming Left-Hand Rule to Wire 2.',
      narration: 'Never rote-memorize parallel wires. First, use the Right-Hand Grip Rule to find the magnetic field produced by Wire One at Wire Two. Then apply Fleming\'s Left-Hand Rule to Wire Two. You immediately prove that same-direction currents attract, while opposite currents repel.',
      ttsInput: 'Never rote-memorize parallel wires. First, use the Right-Hand Grip Rule to find the magnetic field produced by Wire One at Wire Two. Then apply Fleming\'s Left-Hand Rule to Wire Two. You immediately prove that same-direction currents attract, while opposite currents repel.',
    },
    apply: (s) => { s.station = 2; s.sci.s2Mode = 'parallel'; s.sci.s2Current = 4; s.sci.s2Current2 = 4; s.sci.s2SameDir = true; s.pres.camPreset = 'iso'; },
  }),
  withTourAudio('ch05', {
    station: 2,
    zh: {
      title: '6. 運動電荷與 30° 立體螺旋軌跡',
      subtitle: 'F = BQv sin θ；斜射時 v⊥ 負責圓周運動，v∥ 保持勻速，合成螺旋線。',
      narration: '單粒帶電粒子飛入磁場一樣受磁力。垂直射入會做圓周運動。當夾角調到三十度傾斜射入。速度可以拆成垂直同平行兩個分量。垂直分量負責打圈。平行分量保持勻速前進。合埋就形成立體螺旋軌跡。',
      ttsInput: '單粒帶電粒子飛入磁場一樣受磁力。垂直射入會做圓周運動。當夾角調到三十度傾斜射入。速度可以拆成垂直同平行兩個分量。垂直分量負責打圈。平行分量保持勻速前進。合埋就形成立體螺旋軌跡。',
    },
    en: {
      title: '6. Moving Charge & 3D Helical Path',
      subtitle: 'F = BQv sin θ; oblique entry decomposes velocity into circular v⊥ and steady drift v∥.',
      narration: 'A moving charge experiences magnetic force F equals B Q v sine theta. Entering at ninety degrees produces a circular orbit. At an oblique angle of thirty degrees, the perpendicular velocity curves into a circle while the parallel component drifts steadily along the field, tracing a 3D helix.',
      ttsInput: 'A moving charge experiences magnetic force F equals B Q v sine theta. Entering at ninety degrees produces a circular orbit. At an oblique angle of thirty degrees, the perpendicular velocity curves into a circle while the parallel component drifts steadily along the field, tracing a 3D helix.',
    },
    apply: (s) => { s.station = 2; s.sci.s2Mode = 'charge'; s.sci.fieldB = 0.25; s.sci.s2AngleDeg = 30; s.pres.camPreset = 'iso'; },
  }),
  withTourAudio('ch06', {
    station: 3,
    zh: {
      title: '7. 簡易直流摩打與雙手力偶',
      subtitle: 'A／B 兩邊電流反向形成順時針力偶；4 匝線圈令力矩精確增至單匝的 4×。',
      narration: '進入第三站簡易直流摩打。線圈左邊同右邊電流方向相反。兩隻弗林明左手一上一下推郁線圈。形成順時針力偶。呢個示範用咗四匝線圈。力矩精確變成單匝嘅四倍。',
      ttsInput: '進入第三站簡易直流摩打。線圈左邊同右邊電流方向相反。兩隻弗林明左手一上一下推郁線圈。形成順時針力偶。呢個示範用咗四匝線圈。力矩精確變成單匝嘅四倍。',
    },
    en: {
      title: '7. Simple DC Motor & Dual-Hand Couple',
      subtitle: 'Opposite currents on sides A and B create a clockwise couple; 4 turns multiply torque by 4×.',
      narration: 'Welcome to the simple DC motor. Opposite currents flow along sides A and B of the coil. Dual Fleming\'s Left-Hand markers show an upward force on one side and a downward force on the other, forming a turning couple. Increasing from one turn to four multiplies torque by four.',
      ttsInput: 'Welcome to the simple DC motor. Opposite currents flow along sides A and B of the coil. Dual Fleming\'s Left-Hand markers show an upward force on one side and a downward force on the other, forming a turning couple. Increasing from one turn to four multiplies torque by four.',
    },
    apply: (s) => { s.station = 3; s.sci.machineBuild = 'simple'; s.sci.softIronCore = false; s.sci.simpleTurns = 4; s.sci.motorRingType = 'commutator'; s.sci.thetaRad = 0; s.pres.viewMode = 'cutaway'; s.pres.explode = 0; s.pres.handMode = 'both'; s.pres.showHand = true; s.pres.camPreset = 'iso'; },
  }),
  withTourAudio('ch07', {
    station: 3,
    zh: {
      title: '8. 90° 絕緣縫隙、慣性衝關與換向',
      subtitle: '過垂直死點時分瓣換向器暫開路並反轉線圈電流，確保力矩保持同向連續旋轉。',
      narration: '停喺九十度垂直位置睇真啲。碳刷啱啱跨過換向器絕緣縫隙。電流暫時變零。線圈靠慣性衝過呢個死點。過咗之後，換向器自動反轉線圈入面嘅電流。力矩保持同向。摩打先至可以連續轉落去。',
      ttsInput: '停喺九十度垂直位置睇真啲。碳刷啱啱跨過換向器絕緣縫隙。電流暫時變零。線圈靠慣性衝過呢個死點。過咗之後，換向器自動反轉線圈入面嘅電流。力矩保持同向。摩打先至可以連續轉落去。',
    },
    en: {
      title: '8. 90° Gap, Inertia & Commutation',
      subtitle: 'Brushes cross the insulating gap at 90°; inertia carries the coil past so current reverses smoothly.',
      narration: 'Pause at the ninety-degree vertical dead spot. The brushes bridge the insulating gap of the split-ring commutator, briefly cutting the current to zero. Inertia carries the coil across the gap. The commutator then reverses coil current, keeping torque in the same direction for continuous rotation.',
      ttsInput: 'Pause at the ninety-degree vertical dead spot. The brushes bridge the insulating gap of the split-ring commutator, briefly cutting the current to zero. Inertia carries the coil across the gap. The commutator then reverses coil current, keeping torque in the same direction for continuous rotation.',
    },
    apply: (s) => { s.station = 3; s.sci.machineBuild = 'simple'; s.sci.softIronCore = false; s.sci.simpleTurns = 4; s.sci.motorRingType = 'commutator'; s.sci.thetaRad = Math.PI / 2; s.pres.viewMode = 'cutaway'; s.pres.explode = 0; s.pres.paused = true; s.pres.handMode = 'left'; s.pres.showHand = true; s.pres.camPreset = 'iso'; },
  }),
  withTourAudio('ch08', {
    station: 3,
    zh: {
      title: '9. 實務工業級摩打 100% 爆炸拆解',
      subtitle: '弧形磁極＋疊層矽鋼鐵芯＋6 槽繞組＋12 片換向器，消滅死點並壓平力矩紋波。',
      narration: '依家完全拆開實務工業級摩打。睇清楚入面嘅設計。弧形磁極製造徑向磁場。疊層矽鋼鐵芯集中磁通又減少渦流。再配合多槽繞組同十二片換向器。徹底消滅死點，令轉動又順又大力。',
      ttsInput: '依家完全拆開實務工業級摩打。睇清楚入面嘅設計。弧形磁極製造徑向磁場。疊層矽鋼鐵芯集中磁通又減少渦流。再配合多槽繞組同十二片換向器。徹底消滅死點，令轉動又順又大力。',
    },
    en: {
      title: '9. Industrial Motor 100% Exploded View',
      subtitle: 'Curved radial poles, laminated silicon-steel core, 6 coils, and 12 segments eliminate dead spots.',
      narration: 'Now let us explode the practical industrial motor to inspect every component. Curved pole shoes shape a radial magnetic field. A laminated silicon-steel core concentrates flux while cutting eddy losses. Combined with six multi-slot windings and a twelve-segment commutator, dead spots vanish and torque ripple drops dramatically.',
      ttsInput: 'Now let us explode the practical industrial motor to inspect every component. Curved pole shoes shape a radial magnetic field. A laminated silicon-steel core concentrates flux while cutting eddy losses. Combined with six multi-slot windings and a twelve-segment commutator, dead spots vanish and torque ripple drops dramatically.',
    },
    apply: (s) => { s.station = 3; s.sci.machineBuild = 'practical'; s.sci.softIronCore = true; s.sci.motorRingType = 'commutator'; s.pres.viewMode = 'cutaway'; s.pres.explode = 1.0; s.pres.showLabels = true; s.pres.camPreset = 'iso'; },
  }),
  withTourAudio('ch09', {
    station: 4,
    zh: {
      title: '10. A.C. 發電機與 90° 相位差陷阱',
      subtitle: '水平位置 Φ = 0 但切割磁力線最快，感生電動勢 |ε| 達到頂峰（ε = −N dΦ/dt）。',
      narration: '第四站同體反轉，由外力帶動變成交流發電機。今次改用弗林明右手定則搵感生電流。留意下面雙軌示波器嘅必考陷阱。線圈水平嗰刻，磁通量係零。但切割磁力線最快。感生電動勢反而達到最高點。',
      ttsInput: '第四站同體反轉，由外力帶動變成交流發電機。今次改用弗林明右手定則搵感生電流。留意下面雙軌示波器嘅必考陷阱。線圈水平嗰刻，磁通量係零。但切割磁力線最快。感生電動勢反而達到最高點。',
    },
    en: {
      title: '10. AC Generator & 90° Phase Quadrature',
      subtitle: 'At the horizontal plane Φ = 0, flux cuts fastest so |ε| peaks; at vertical Φ peaks and ε = 0.',
      narration: 'Station Four reverses energy flow into an AC generator. Use Fleming\'s Right-Hand Rule to find the induced current. Watch the dual oscilloscope for a classic exam trap: when the coil lies horizontal, magnetic flux phi is zero, yet the rate of cutting field lines is fastest, so induced e.m.f. reaches its peak.',
      ttsInput: 'Station Four reverses energy flow into an AC generator. Use Fleming\'s Right-Hand Rule to find the induced current. Watch the dual oscilloscope for a classic exam trap: when the coil lies horizontal, magnetic flux phi is zero, yet the rate of cutting field lines is fastest, so induced e.m.f. reaches its peak.',
    },
    apply: (s) => { s.station = 4; s.sci.machineBuild = 'simple'; s.sci.softIronCore = false; s.sci.genRingType = 'slip'; s.sci.thetaRad = 0; s.pres.explode = 0; s.pres.viewMode = 'cutaway'; s.pres.camPreset = 'iso'; },
  }),
  withTourAudio('ch10', {
    station: 4,
    zh: {
      title: '11. D.C. 發電機與楞次負載阻力矩',
      subtitle: '分瓣換向器作機械整流；接通燈泡後，紫色楞次阻力矩印證能量守恆。',
      narration: '將雙滑環換返做分瓣換向器。交流電就會整流成單向脈動直流電。睇住下面盞燈泡亮起嗰一刻。紫色嘅楞次阻力箭嘴即刻出現，阻礙線圈轉動。證明發電機輸出嘅電能。一定來自外界機械做功。',
      ttsInput: '將雙滑環換返做分瓣換向器。交流電就會整流成單向脈動直流電。睇住下面盞燈泡亮起嗰一刻。紫色嘅楞次阻力箭嘴即刻出現，阻礙線圈轉動。證明發電機輸出嘅電能。一定來自外界機械做功。',
    },
    en: {
      title: '11. DC Generator & Lenz Braking Torque',
      subtitle: 'Split-ring commutator rectifies output to DC; bulb load triggers violet Lenz opposing torque.',
      narration: 'Swap the slip rings for a split-ring commutator, and the output rectifies into pulsating direct current. When the bulb load switches on, violet Lenz braking arrows appear to oppose the rotation. This demonstrates conservation of energy: electrical power delivered to the load always requires mechanical work.',
      ttsInput: 'Swap the slip rings for a split-ring commutator, and the output rectifies into pulsating direct current. When the bulb load switches on, violet Lenz braking arrows appear to oppose the rotation. This demonstrates conservation of energy: electrical power delivered to the load always requires mechanical work.',
    },
    apply: (s) => { s.station = 4; s.sci.machineBuild = 'simple'; s.sci.softIronCore = false; s.sci.genRingType = 'commutator'; s.sci.genLoadConnected = true; s.pres.showVectors = true; s.pres.explode = 0; s.pres.camPreset = 'iso'; },
  }),
  withTourAudio('ch11', {
    station: 5,
    zh: {
      title: '12. 疊層鐵芯減渦流與高壓輸電網',
      subtitle: '疊層矽鋼切斷大渦流迴路；同功率下電壓 ×10，電纜損耗 P = I²R 即時 ÷100。',
      narration: '最後一站睇變壓器同高壓輸電網。鐵芯切做絕緣薄片疊埋。可以大幅壓低渦流發熱損耗。輸電距離咁遠，點解一定要升壓呢。因為功率不變之下，電壓升十倍。電纜電流就縮十倍。電流平方乘電阻嘅發熱損耗。即時跌到百分之一。',
      ttsInput: '最後一站睇變壓器同高壓輸電網。鐵芯切做絕緣薄片疊埋。可以大幅壓低渦流發熱損耗。輸電距離咁遠，點解一定要升壓呢。因為功率不變之下，電壓升十倍。電纜電流就縮十倍。電流平方乘電阻嘅發熱損耗。即時跌到百分之一。',
    },
    en: {
      title: '12. Laminations & High-Voltage Grid',
      subtitle: 'Insulated laminations curb eddy loss; stepping V ×10 at constant P cuts I²R cable loss by 100×.',
      narration: 'Finally, explore transformers and the national power grid. Thin insulated laminations break up large eddy-current loops and curb heat loss. Why step up transmission voltage? At constant power, raising voltage ten times reduces line current to one tenth, slashing I squared R cable heating loss to just one hundredth.',
      ttsInput: 'Finally, explore transformers and the national power grid. Thin insulated laminations break up large eddy-current loops and curb heat loss. Why step up transmission voltage? At constant power, raising voltage ten times reduces line current to one tenth, slashing I squared R cable heating loss to just one hundredth.',
    },
    apply: (s) => { s.station = 5; s.sci.s5Laminated = true; s.sci.s5VoltageKv = 100; s.pres.explode = 0; s.pres.camPreset = 'iso'; },
  }),
];

export const QUIZ_QUESTIONS = [
  {
    id: 'q1',
    station: 1,
    hide: { B: true },
    zh: {
      q: '長直導線電流 I 加倍、量度距離 r 同時減半，新磁場 B 為原來幾多倍？',
      opts: ['1 倍', '2 倍', '4 倍', '0.5 倍'],
      hints: ['先寫出直導線公式：B = μ₀I / (2πr)。', '分別代入 I → 2I 及 r → r/2，計算新舊比值 2 / 0.5。'],
      exp: '【1M】B = μ₀I/(2πr)。【1A】I ×2 且 r ÷2 ⇒ B × (2 / 0.5) = 4 倍。',
    },
    en: {
      q: 'If wire current I doubles and distance r halves, how does B change?',
      opts: ['1×', '2×', '4×', '0.5×'],
      hints: ['Recall the straight-wire formula: B = μ₀I / (2πr).', 'Substitute I → 2I and r → r/2, then compute 2 / 0.5.'],
      exp: '[1M] B = μ₀I/(2πr). [1A] 2 / 0.5 = 4× original B.',
    },
    ans: 2,
    demo: (s) => { s.station = 1; s.sci.s1Mode = 'wire'; s.sci.s1Current = 8; s.sci.s1Radius = 0.025; s.pres.camPreset = 'iso'; s.pres.viewingBack = false; },
  },
  {
    id: 'q2',
    station: 1,
    hide: { B: true },
    zh: {
      q: '於長螺線管內插入軟鐵芯，中心磁場強度有何變化？',
      opts: ['大幅增強', '減弱', '不變', '方向反轉'],
      hints: ['軟鐵屬鐵磁性材料，外加磁場下會被磁化。', '磁化方向與原螺線管磁場同向，集中磁通量。'],
      exp: '【1M】軟鐵芯會被強磁化，集中磁力線。【1A】中心 B 大幅增強，方向不變。',
    },
    en: {
      q: 'Inserting a soft-iron core inside a solenoid does what to B at its center?',
      opts: ['Strongly increases', 'Decreases', 'Unchanged', 'Reverses direction'],
      hints: ['Soft iron is ferromagnetic and magnetizes inside the solenoid.', 'Its magnetization aligns with the coil field to concentrate flux.'],
      exp: '[1M] Soft iron magnetizes and concentrates flux. [1A] B increases strongly without reversing.',
    },
    ans: 0,
    demo: (s) => { s.station = 1; s.sci.s1Mode = 'solenoid'; s.sci.s1SoftIron = true; s.pres.camPreset = 'iso'; s.pres.viewingBack = false; },
  },
  {
    id: 'q3',
    station: 2,
    hide: { F: true },
    zh: {
      q: '兩條平行長直導線通以相同方向電流，它們之間的磁力是？',
      opts: ['互相吸引', '互相排斥', '零力', '繞軸旋轉'],
      hints: ['先用右手握拳定則找出導線 1 在導線 2 位置產生的 B₁ 方向。', '再用弗林明左手定則（或彈弓場疏密）判斷導線 2 受力指向哪一邊。'],
      exp: '【1M】先以右手握拳定則找出導線 1 在導線 2 處之磁場 B₁，再用弗林明左手定則判力。【1A】同向電流互相吸引。',
    },
    en: {
      q: 'Two parallel straight wires carrying current in the same direction:',
      opts: ['Attract each other', 'Repel each other', 'Experience zero force', 'Rotate coaxially'],
      hints: ['Use Right-Hand Grip Rule to find B₁ produced by Wire 1 at Wire 2.', 'Apply Fleming Left-Hand Rule on Wire 2 to get force direction.'],
      exp: '[1M] Find B₁ at Wire 2 via Right-Hand Grip, then apply Fleming Left-Hand Rule. [1A] Same-direction currents attract.',
    },
    ans: 0,
    demo: (s) => { s.station = 2; s.sci.s2Mode = 'parallel'; s.sci.s2SameDir = true; s.pres.camPreset = 'iso'; },
  },
  {
    id: 'q4',
    station: 2,
    hide: { F: true, hand: true },
    zh: {
      q: '載流直導線與均勻磁場 B 平行放置（θ = 0°），所受磁力 F 為？',
      opts: ['最大 BIl', 'BIl/2', '0 N', '視乎電流方向'],
      hints: ['檢視磁力大小公式 F = BIl sin θ。', 'θ = 0° 時 sin 0° 等於幾多？'],
      exp: '【1M】F = BIl sin θ。【1A】sin 0° = 0 ⇒ F = 0 N。',
    },
    en: {
      q: 'A straight current-carrying wire placed parallel to uniform B (θ = 0°) feels:',
      opts: ['Max BIl', 'BIl/2', '0 N', 'Depends on sign of I'],
      hints: ['Check F = BIl sin θ.', 'What is sin 0°?'],
      exp: '[1M] F = BIl sin θ. [1A] sin 0° = 0 ⇒ 0 N.',
    },
    ans: 2,
    demo: (s) => { s.station = 2; s.sci.s2Mode = 'wire'; s.sci.s2FieldB = 0.25; s.sci.s2AngleDeg = 0; s.pres.camPreset = 'iso'; },
  },
  {
    id: 'q5',
    station: 3,
    hide: { F: true },
    zh: {
      q: '簡易直流摩打若錯將「分瓣換向器」換成「雙滑環」，線圈會點樣？',
      opts: ['轉得更快', '持續反轉方向', '於 90° 位置來回震盪停止', '完全唔受力'],
      hints: ['雙滑環固定連接同一線圈邊，過了垂直位 90° 後線圈電流方向有沒有改變？', '比較 0°–90° 與 90°–180° 兩邊的力矩方向。'],
      exp: '【1M】過了垂直位後線圈內電流冇反轉，力矩倒轉。【1A】在阻尼作用下於垂直平衡位來回震盪後停止。',
    },
    en: {
      q: 'Replacing a DC motor’s split-ring commutator with slip rings causes the coil to:',
      opts: ['Spin faster', 'Spin steadily backwards', 'Oscillate and stop near 90°', 'Feel zero force'],
      hints: ['Slip rings keep each brush wired to the same coil side — does coil current flip past 90°?', 'Compare torque signs before and after the vertical position.'],
      exp: '[1M] Coil current fails to reverse every half-turn so torque flips past 90°. [1A] Under damping, oscillates and stalls vertically.',
    },
    ans: 2,
    demo: (s) => { s.station = 3; s.sci.machineBuild = 'simple'; s.sci.softIronCore = false; s.sci.motorRingType = 'slip'; s.sci.thetaRad = (125 * Math.PI) / 180; s.pres.explode = 0; s.pres.camPreset = 'iso'; },
  },
  {
    id: 'q6',
    station: 3,
    hide: { F: true, hand: true },
    zh: {
      q: '在簡易直流摩打中，同時對調電池正負極及磁鐵 N/S 極，轉向會？',
      opts: ['保持不變', '立即反轉', '停頓', '減速一半'],
      hints: ['單獨對調電池會令轉向反向一次；單獨對調 N/S 又會反向一次。', '兩次反向相乘（−1 × −1）結果係？'],
      exp: '【1M】由 F ∝ I × B，電流與磁場各反轉一次（負負得正）。【1A】淨轉向保持不變。',
    },
    en: {
      q: 'Reversing BOTH battery polarity and magnet N/S poles in a DC motor makes rotation:',
      opts: ['Unchanged', 'Reversed', 'Stopped', 'Halved in speed'],
      hints: ['Flipping I alone reverses torque; flipping B alone reverses torque again.', 'Combine (−1) × (−1).'],
      exp: '[1M] Force flips twice (F ∝ I × B). [1A] Rotation direction remains unchanged.',
    },
    ans: 0,
    demo: (s) => { s.station = 3; s.sci.motorRingType = 'commutator'; s.sci.magnetEnabled = true; s.sci.circuitClosed = true; s.sci.batteryReversed = true; s.sci.polesSwapped = true; s.pres.explode = 0; s.pres.camPreset = 'iso'; },
  },
  {
    id: 'q7',
    station: 3,
    zh: {
      q: '【實務工程】真實摩打採用弧形磁極靴，主要物理目的係？',
      opts: ['減低重量', '產生徑向磁場保持力矩較平穩', '消除所有電阻', '取代碳刷'],
      hints: ['比較平直磁極（cos θ 變化大）與弧形磁極之間的磁力線方向。', '線圈在更廣角度內都接近垂直切割／平行磁力線。'],
      exp: '【1M】弧形磁極提供徑向磁場。【1A】線圈面與磁場維持平行（力臂保持最大），輸出較強且穩定的力矩。',
    },
    en: {
      q: '[Engineering] Curved pole shoes are used in real motors mainly to:',
      opts: ['Reduce mass', 'Create a radial B-field for steady torque', 'Remove wire resistance', 'Replace brushes'],
      hints: ['Compare field geometry between flat poles and curved poles.', 'How does the coil plane align with radial field lines over rotation?'],
      exp: '[1M] Radial magnetic field keeps perpendicular force arm over a wider angle. [1A] Stronger, smoother torque.',
    },
    ans: 1,
    demo: (s) => { s.station = 3; s.sci.machineBuild = 'practical'; s.sci.softIronCore = true; s.pres.viewMode = 'cutaway'; s.pres.explode = 0; s.pres.camPreset = 'iso'; },
  },
  {
    id: 'q8',
    station: 3,
    zh: {
      q: '裝有分瓣換向器的簡易單線圈摩打轉至垂直死點（θ = 90°）時，碳刷正位於？',
      opts: ['完全短路', '換向器絕緣縫（開路）', '磁極中心', '電源內部'],
      hints: ['留意兩個銅半環之間留有狹窄絕緣空隙。', '在 90° 瞬間，線圈會暫時斷電並靠甚麼越過死點？'],
      exp: '【1M】線圈面垂直磁場時力矩為零，同時碳刷經過絕緣縫。【1A】靠慣性越過 90° 完成換向。',
    },
    en: {
      q: 'At the vertical dead spot (θ = 90°) in a simple split-ring DC motor, the brushes sit at:',
      opts: ['Short circuit', 'Insulating gap (open circuit)', 'Pole center', 'Inside battery'],
      hints: ['Observe the narrow gap separating the two split copper half-rings.', 'At 90°, the circuit briefly opens while inertia carries the coil past.'],
      exp: '[1M] Torque is zero and brushes cross the mica/air insulating gap. [1A] Inertia carries it past 90°.',
    },
    ans: 1,
    demo: (s) => { s.station = 3; s.sci.machineBuild = 'simple'; s.sci.softIronCore = false; s.sci.motorRingType = 'commutator'; s.sci.thetaRad = Math.PI / 2; s.pres.paused = true; s.pres.explode = 0; s.pres.camPreset = 'iso'; },
  },
  {
    id: 'q9',
    station: 4,
    zh: {
      q: 'A.C. 發電機線圈轉至「水平位置（平行磁場 B）」瞬間，下列何者正確？',
      opts: ['Φ 最大、|ε| 最大', 'Φ = 0、|ε| = 0', 'Φ = 0、|ε| 最大', 'Φ 最大、|ε| = 0'],
      hints: ['磁通量 Φ = BA sin θ（θ 為線圈面與 B 夾角）；水平時 θ = 0°。', '但感生電動勢取決於磁通變化率 ΔΦ/Δt，水平瞬間線圈邊正垂直切割磁力線！'],
      exp: '【1M】由法拉第定律 ε = −N ΔΦ/Δt。【1A】水平時 Φ = 0，但線圈邊垂直切割磁力線，故變化率及 |ε| 最大。',
    },
    en: {
      q: 'When an AC generator coil is horizontal (parallel to B):',
      opts: ['Φ max, |ε| max', 'Φ = 0, |ε| = 0', 'Φ = 0, |ε| max', 'Φ max, |ε| = 0'],
      hints: ['Flux Φ = BA sin θ is zero at θ = 0° (horizontal coil).', 'By Faraday law, |ε| depends on dΦ/dt — cutting is steepest when coil is horizontal.'],
      exp: '[1M] Faraday law ε = −N ΔΦ/Δt. [1A] Φ = 0 yet cutting rate is steepest so |ε| peaks.',
    },
    ans: 2,
    demo: (s) => { s.station = 4; s.sci.machineBuild = 'simple'; s.sci.softIronCore = false; s.sci.genRingType = 'slip'; s.sci.thetaRad = 0; s.pres.paused = true; s.pres.explode = 0; s.pres.camPreset = 'iso'; },
  },
  {
    id: 'q10',
    station: 4,
    zh: {
      q: '將簡易發電機轉速 ω 加倍，輸出波形會如何改變？',
      opts: ['只將頻率加倍', '只將峰值電壓加倍', '頻率加倍且峰值電壓加倍', '均方根值不變'],
      hints: ['寫出 f = ω / (2π) 與 ε₀ = NBAω。', '哪幾個量與 ω 成正比？'],
      exp: '【1M】f = ω/(2π) 且 ε₀ = NBAω。【1A】兩者皆正比於 ω，同時 ×2。',
    },
    en: {
      q: 'Doubling a generator’s angular speed ω changes its output by:',
      opts: ['2× frequency only', '2× peak e.m.f. only', '2× frequency AND 2× peak e.m.f.', 'No change to r.m.s.'],
      hints: ['Write down f = ω/(2π) and ε₀ = NBAω.', 'Both quantities scale directly with ω.'],
      exp: '[1M] f = ω/(2π) and ε₀ = NBAω. [1A] Both double together.',
    },
    ans: 2,
    demo: (s) => { s.station = 4; s.sci.genOmega = Math.PI * 4; s.pres.paused = false; s.pres.explode = 0; s.pres.camPreset = 'iso'; },
  },
  {
    id: 'q11',
    station: 4,
    hide: { hand: true },
    zh: {
      q: '判斷「發電機感生電流方向」與「摩打受力方向」分別用邊隻手？',
      opts: ['兩者左手', '發電機右手 · 摩打左手', '發電機左手 · 摩打右手', '兩者右手握拳'],
      hints: ['記憶口訣：「摩打用左手（左力）」、「發電用右手（右電）」。', '右手握拳定則是用來判斷電流生磁（I → B）。'],
      exp: '【1M】摩打用左手（輸入電出機械力）。【1A】發電機用弗林明右手（輸入運動出感生電流）。',
    },
    en: {
      q: 'Which Fleming rules apply to generator induced current vs motor force?',
      opts: ['Both left', 'Gen: Right · Motor: Left', 'Gen: Left · Motor: Right', 'Both Right Grip'],
      hints: ['Motor = input electricity, output Force (Fleming Left).', 'Generator = input motion, output induced current (Fleming Right).'],
      exp: '[1M] Motor uses Left-Hand Rule. [1A] Generator uses Right-Hand Rule.',
    },
    ans: 1,
    demo: (s) => { s.station = 4; s.pres.showHand = true; s.pres.showVectors = true; s.pres.explode = 0; s.pres.camPreset = 'iso'; },
  },
  {
    id: 'q12',
    station: 4,
    zh: {
      q: '正弦交流電峰值 V₀ = 10.0 V，其均方根電壓 V_rms 為？（3 sf）',
      opts: ['5.00 V', '7.07 V', '14.1 V', '6.37 V'],
      hints: ['正弦交流電專用公式：V_rms = V₀ / √2。', '計算 10.0 / 1.4142。'],
      exp: '【1M】正弦波專用 V_rms = V₀ / √2。【1A】10.0 / √2 = 7.07 V。',
    },
    en: {
      q: 'A sinusoidal AC source has peak V₀ = 10.0 V. What is V_rms (3 sf)?',
      opts: ['5.00 V', '7.07 V', '14.1 V', '6.37 V'],
      hints: ['For a sinusoidal waveform: V_rms = V₀ / √2.', 'Evaluate 10.0 / 1.4142.'],
      exp: '[1M] Sinusoidal V_rms = V₀ / √2. [1A] 10.0 / √2 = 7.07 V.',
    },
    ans: 1,
    demo: (s) => { s.station = 4; s.sci.genRingType = 'slip'; s.sci.machineBuild = 'simple'; s.sci.softIronCore = false; s.pres.explode = 0; s.pres.camPreset = 'iso'; },
  },
  {
    id: 'q13',
    station: 4,
    hide: { F: true },
    zh: {
      q: '發電機原本開路空轉，突然接通低電阻燈泡後，搖動曲柄為何即時變吃力？',
      opts: ['碳刷變熱膨脹', '感生電流產生楞次阻力矩抗拒轉動', '磁鐵磁力增強', '地心吸力增加'],
      hints: ['閉合迴路後才有感生電流 I；載流線圈置於磁場中會受到磁力嗎？', '能量守恆角度：燈泡的電功率從哪裡來？'],
      exp: '【1M】由楞次定律，感生電流方向必阻礙造成它的相對運動。【1A】需輸入額外機械功轉化為電能。',
    },
    en: {
      q: 'Why does cranking a generator suddenly feel harder when a bulb is switched on?',
      opts: ['Brush thermal expansion', 'Induced current creates opposing Lenz torque', 'Magnet gets stronger', 'More gravity'],
      hints: ['Closing the load allows induced current to flow in B.', 'By energy conservation, extra mechanical work must supply electrical power.'],
      exp: '[1M] Lenz’s law: induced current opposes the motion creating it. [1A] Mechanical work supplies electrical energy.',
    },
    ans: 1,
    demo: (s) => { s.station = 4; s.sci.genLoadConnected = true; s.pres.showVectors = true; s.pres.explode = 0; s.pres.camPreset = 'iso'; },
  },
  {
    id: 'q14',
    station: 5,
    zh: {
      q: '變壓器與真實電機採用「疊層矽鋼鐵芯」，主要減少哪種損耗？在輸送功率不變下，輸電電壓升 10 倍，電纜 I²R 損耗變為？',
      opts: ['銅損 · 1/10', '渦電流損耗 · 1/100', '摩擦損耗 · 1/10', '漏磁損耗 · 1/100'],
      hints: ['絕緣塗層將鐵芯分成薄片，切斷大面積感生環流路徑。', '由 P = VI，P 固定時 V×10 ⇒ I÷10，再代入 P_loss = I²R。'],
      exp: '【1M】疊層絕緣片切斷大渦流迴路減渦電流損耗。【1A】同功率下 V×10 ⇒ I÷10 ⇒ P_loss=I²R ÷100。',
    },
    en: {
      q: 'Laminated cores mainly cut which loss? At constant transmitted power, stepping transmission V ×10 cuts cable I²R loss to:',
      opts: ['Copper · 1/10', 'Eddy current · 1/100', 'Friction · 1/10', 'Flux leakage · 1/100'],
      hints: ['Insulated thin sheets break large induced current loops inside the core.', 'At fixed P = VI, V×10 ⇒ I÷10; substitute into I²R.'],
      exp: '[1M] Laminations break eddy loops. [1A] Constant P: V×10 ⇒ I÷10 ⇒ P_loss = I²R drops to 1/100.',
    },
    ans: 1,
    demo: (s) => { s.station = 5; s.sci.s5Laminated = true; s.sci.s5VoltageKv = 100; s.pres.camPreset = 'iso'; },
  },
  {
    id: 'q15',
    station: 1,
    kind: 'choice',
    zh: {
      q: '【常見迷思】直導線電流完全沒有改變。把觀察視角由「紙面正面」轉到「紙背 (−Y)」後，磁場線看起來由逆時針變成順時針。這代表？',
      opts: ['電流已經自動反轉', '磁場物理方向沒有改變，只是順／逆時針相對觀察者相反', '右手握拳定則在紙背失效', '應改用左手判斷'],
      hints: ['想想看：把透明膠片上的順時針箭頭反轉到背面看，它會變成哪個方向？', '轉動攝影機有改變電池接法或導線電流嗎？'],
      exp: '【1M】移動觀察者不會改變任何物理方向（轉視角 ≠ 反電流）。【1A】「順時針／逆時針」只是相對指定觀察面的描述。',
    },
    en: {
      q: '[Misconception] Current in a straight wire is unchanged. Moving the camera from the front to the back of the paper (−Y) makes the field look clockwise instead of anti-clockwise. This means:',
      opts: ['The current reversed automatically', 'Physical B is unchanged; CW/CCW flips relative to observer', 'Right-Hand Grip Rule fails behind the paper', 'You must switch to the left hand'],
      hints: ['Flipping a transparent clock face makes clockwise look anti-clockwise from behind.', 'Did moving the camera alter the battery or wire current?'],
      exp: '[1M] Moving the camera never alters physical current or B. [1A] CW/CCW is strictly relative to the observer’s viewpoint.',
    },
    ans: 1,
    demo: (s) => { s.station = 1; s.sci.s1Mode = 'wire'; s.sci.s1Current = 4.0; s.pres.camPreset = 'paper-back'; s.pres.viewingBack = true; },
  },
  {
    id: 'q16',
    station: 1,
    kind: 'numeric',
    quantity: 'B',
    expectedSI: 1.2e-5,
    units: ['T', 'mT', 'μT'],
    defaultUnit: 'μT',
    hide: { B: true },
    zh: {
      q: '【帶單位計算】一條理想無限長直導線載有傳統電流 3.0 A。求距離導線軸 5.0 cm 處的磁場強度 B（可接受 1.5% 誤差；μ₀ = 4π × 10⁻⁷ T m A⁻¹）。',
      hints: ['第一步換算國際單位：r = 5.0 cm = 0.050 m（不可直接代 5！）。', '代入公式 B = μ₀I / (2πr) = (4π × 10⁻⁷ × 3.0) / (2π × 0.050)。', '先約簡 μ₀ / (2π) = 2 × 10⁻⁷，得出 1.2 × 10⁻⁵ T = 12 μT = 0.012 mT。'],
      exp: '【1M】r = 0.050 m，B = (4π × 10⁻⁷ × 3.0) / (2π × 0.050)。【1A】B = 1.20 × 10⁻⁵ T（即 12.0 μT 或 0.0120 mT）。',
    },
    en: {
      q: '[Numeric + Unit] An ideal infinite straight wire carries 3.0 A. Find B at 5.0 cm from the wire axis (1.5% tolerance; μ₀ = 4π × 10⁻⁷ T m A⁻¹).',
      hints: ['Convert cm to metres first: r = 5.0 cm = 0.050 m.', 'Substitute into B = μ₀I / (2πr) = (4π × 10⁻⁷ × 3.0) / (2π × 0.050).', 'Cancel μ₀/(2π) = 2 × 10⁻⁷ ⇒ 1.2 × 10⁻⁵ T = 12 μT = 0.012 mT.'],
      exp: '[1M] r = 0.050 m, B = (4π × 10⁻⁷ × 3.0) / (2π × 0.050). [1A] B = 1.20 × 10⁻⁵ T (12.0 μT or 0.0120 mT).',
    },
    demo: (s) => { s.station = 1; s.sci.s1Mode = 'wire'; s.sci.s1Current = 3.0; s.sci.s1Radius = 0.05; s.pres.camPreset = 'iso'; s.pres.viewingBack = false; },
  },
  {
    id: 'q17',
    station: 2,
    kind: 'choice',
    hide: { F: true, hand: true },
    zh: {
      q: '【彈弓場因果】左 N 右 S 的均勻磁場（B 向右）中放一條垂直出紙面（⊙）的載流直導線。合成磁力線在哪一側較密、中性點在哪一側，以及導線受力方向是？',
      opts: ['下方較密 · 上方出現中性點 · 導線向上受力', '上方較密 · 下方出現中性點 · 導線向下受力', '左右一樣密 · 無中性點 · 導線向右受力', '上下一樣密 · 中心出現中性點 · 零磁力'],
      hints: ['右手握拳定則：電流 ⊙（出紙面），環繞磁場為逆時針（上方指向左，下方指向右）。', '比較均勻場 B（向右）：下方同向疊加變密，上方反向抵消變疏出現 B=0。', '磁力把導線由磁力線較密推向較疏一側。'],
      exp: '【1M】逆時針環繞場在下方與向右均勻場疊加（密），上方抵消（疏＋中性點）。【1A】導線由密推向疏，向上受力（與弗林明左手一致）。',
    },
    en: {
      q: '[Catapult Field] A wire carrying current out of the paper (⊙) sits in a uniform field pointing right (N left, S right). Where are field lines denser, where is the null point, and which way is the force?',
      opts: ['Denser below · Null above · Force upward', 'Denser above · Null below · Force downward', 'Symmetric · No null · Force right', 'Symmetric · Null at center · Zero force'],
      hints: ['Right-Hand Grip Rule: ⊙ produces an anti-clockwise field (left above wire, right below wire).', 'Compare with rightward uniform B: below reinforces (dense), above cancels (sparse + null).', 'Magnetic force pushes the wire from dense to sparse field lines.'],
      exp: '[1M] Wire field adds to B_ext below (dense) and opposes it above (sparse + null point). [1A] Force pushes upward (matches Fleming Left-Hand Rule).',
    },
    ans: 0,
    demo: (s) => { s.station = 2; s.sci.s2Mode = 'wire'; s.sci.s2FieldB = 0.25; s.sci.s2AngleDeg = 90; s.sci.s2Current = 5.0; s.sci.s2ShowCatapult = true; s.pres.camPreset = 'front'; },
  },
  {
    id: 'q18',
    station: 1,
    kind: 'numeric',
    quantity: 'B',
    expectedSI: 1.2566370614359173e-3,
    units: ['T', 'mT', 'μT'],
    defaultUnit: 'mT',
    hide: { B: true },
    zh: {
      q: '【帶單位計算】一空心理想長螺線管有 N = 100 匝，長度 ℓ = 20.0 cm，載有電流 I = 2.0 A。求管內中心磁感應強度 B（1.5% 誤差；μ₀ = 4π × 10⁻⁷ T m A⁻¹）。',
      hints: ['先換長度單位：ℓ = 20.0 cm = 0.200 m，每米匝數 n = N / ℓ = 500 m⁻¹。', '代入 B = μ₀NI / ℓ = 4π × 10⁻⁷ × 500 × 2.0。', '得出 4π × 10⁻⁴ T ≈ 1.26 × 10⁻³ T = 1.26 mT（管口則約為一半 0.63 mT）。'],
      exp: '【1M】n = 100 / 0.200 = 500 m⁻¹，B = μ₀nI。【1A】B = 1.26 × 10⁻³ T（即 1.26 mT）。',
    },
    en: {
      q: '[Numeric + Unit] An air-core ideal long solenoid has N = 100 turns, length ℓ = 20.0 cm, and current I = 2.0 A. Find B at its center (1.5% tolerance; μ₀ = 4π × 10⁻⁷ T m A⁻¹).',
      hints: ['Convert length first: ℓ = 20.0 cm = 0.200 m, so n = N/ℓ = 500 m⁻¹.', 'Substitute into B = μ₀NI / ℓ = 4π × 10⁻⁷ × 500 × 2.0.', 'Result: 4π × 10⁻⁴ T ≈ 1.26 × 10⁻³ T = 1.26 mT (about half at each end).'],
      exp: '[1M] n = 100 / 0.200 = 500 m⁻¹, B = μ₀nI. [1A] B = 1.26 × 10⁻³ T (1.26 mT).',
    },
    demo: (s) => { s.station = 1; s.sci.s1Mode = 'solenoid'; s.sci.s1Turns = 100; s.sci.s1SolLength = 0.20; s.sci.s1Current = 2.0; s.sci.s1SoftIron = false; s.pres.camPreset = 'iso'; s.pres.viewingBack = false; },
  },
  {
    id: 'q19',
    station: 5,
    kind: 'choice',
    zh: {
      q: '【高危陷阱】把一個 12 V 直流電池（D.C.）接上理想變壓器原線圈（Nₚ = 200, Nₛ = 100）。閉合開關持續通電後，副電壓 Vₛ 是多少？而在開關剛閉合瞬間呢？',
      opts: ['副電壓 6 V；瞬間 0 V', '副電壓 0 V；瞬間閃現短暫電壓脈衝', '副電壓 24 V；瞬間 24 V', '副電壓 0 V；瞬間亦永遠 0 V'],
      hints: ['法拉第定律指出只有磁通量發生變化（ΔΦ/Δt ≠ 0）才會產生感生電動勢。', '恆定直流電的磁通不變（副電壓 0 V），但開關「剛接通」一刻電流由 0 升至恆定值。'],
      exp: '【1M】恆定直流電產生不變磁通，ΔΦ/Δt = 0 ⇒ 副電壓 0 V。【1A】開關接通／斷開瞬間磁通突變，副線圈會短暫閃現一個脈衝電壓。',
    },
    en: {
      q: '[D.C. Trap] A 12 V D.C. battery is connected to the primary coil (Nₚ = 200, Nₛ = 100) of an ideal transformer. After reaching steady state, what is Vₛ? And at the instant the switch closes?',
      opts: ['Steady 6 V; instant 0 V', 'Steady 0 V; brief voltage pulse at switch-on', 'Steady 24 V; instant 24 V', 'Steady 0 V; always 0 V even at switch-on'],
      hints: ['Faraday’s law requires changing magnetic flux (ΔΦ/Δt ≠ 0) to induce e.m.f.', 'Steady D.C. produces constant flux, whereas closing the switch abruptly changes current from 0.'],
      exp: '[1M] Steady D.C. gives constant flux (ΔΦ/Δt = 0) ⇒ Vₛ = 0 V. [1A] Switch make/break briefly changes flux, inducing a momentary pulse.',
    },
    ans: 1,
    demo: (s) => { s.station = 5; s.sci.txSourceType = 'dc'; s.sci.txDcTransient = 0; s.sci.txVp = 12; s.sci.txNp = 200; s.sci.txNs = 100; s.pres.s5PlotTab = 'wave'; s.pres.explode = 0.25; s.pres.camPreset = 'iso'; },
  },
  {
    id: 'q20',
    station: 5,
    kind: 'numeric',
    quantity: 'I',
    expectedSI: 0.25,
    units: ['A', 'mA'],
    defaultUnit: 'A',
    zh: {
      q: '【非理想效率計算】一個降壓變壓器接 220 V 交流電源（Nₚ = 1000, Nₛ = 100），副線圈輸出電流 Iₛ = 2.0 A，效率為 η = 80%。求原線圈電流 Iₚ（不可直接套用理想公式！）。',
      hints: ['先求副線圈電壓 Vₛ = Vₚ × (Nₛ/Nₚ) = 220 × (100/1000) = 22 V。', '求輸出功率 P_out = VₛIₛ = 22 × 2.0 = 44 W。', '由 η = P_out / P_in ⇒ P_in = 44 / 0.80 = 55 W ⇒ Iₚ = P_in / Vₚ = 55 / 220 = 0.25 A（250 mA）。'],
      exp: '【1M】Vₛ = 22 V，P_out = 44 W；由 η = 0.80 得 P_in = 44 / 0.80 = 55 W。【1A】Iₚ = 55 / 220 = 0.250 A（即 250 mA；理想誤算會得出 0.200 A）。',
    },
    en: {
      q: '[Non-Ideal Efficiency] A step-down transformer on 220 V A.C. (Nₚ = 1000, Nₛ = 100) delivers Iₛ = 2.0 A at η = 80% efficiency. Find the primary current Iₚ.',
      hints: ['First find secondary voltage: Vₛ = 220 × (100 / 1000) = 22 V.', 'Compute output power: P_out = VₛIₛ = 22 × 2.0 = 44 W.', 'Apply η = P_out / P_in ⇒ P_in = 44 / 0.80 = 55 W ⇒ Iₚ = 55 / 220 = 0.25 A (250 mA).'],
      exp: '[1M] Vₛ = 22 V, P_out = 44 W, so P_in = 44 / 0.80 = 55 W. [1A] Iₚ = 55 / 220 = 0.250 A (250 mA; ignoring η wrongly yields 0.200 A).',
    },
    demo: (s) => { s.station = 5; s.sci.txSourceType = 'ac'; s.sci.txVp = 220; s.sci.txNp = 1000; s.sci.txNs = 100; s.sci.txLoadConnected = true; s.pres.s5PlotTab = 'loss'; s.pres.explode = 0.25; s.pres.camPreset = 'iso'; },
  },
];

export const STUDY_CONTENT = {
  zh: {
    eqByStation: {
      0: 'I → B → F (BIl sin θ) → τ (NBIA cos θ) ↔ ε (−NΔΦ/Δt)',
      1: '直導線: B = μ₀I / (2πr)   ·   長螺線管: B = μ₀NI / l',
      2: '單導線: F = BIl sin θ   ·   運動電荷: F = BQv sin θ',
      3: 'τ = NBIA cos θ（θ 為線圈面與磁場夾角）   ·   延伸: ε_b = kE ω',
      4: 'Φ = BA sin θ   ·   ε = −NΔΦ/Δt   ·   正弦 V_rms = V₀ / √2',
      5: 'Vₛ/Vₚ = Nₛ/Nₚ   ·   η = (VₛIₛ)/(VₚIₚ)   ·   P_loss = I²R（D.C.: ΔΦ/Δt = 0）',
    },
    stepsByStation: {
      0: [
        '1. 電流產生磁場（右手握拳定則 I → B）。',
        '2. 載流線圈置於磁場中受磁力偶（弗林明左手定則 B+I → F）。',
        '3. 旋轉線圈切割磁通量感生電動勢（弗林明右手定則與楞次定律）。',
      ],
      1: [
        '1. 右手拇指指向傳統電流（+ → −）方向。',
        '2. 四指彎曲方向即為同心圓磁場線方向（或螺線管電流環繞方向）。',
        '3. 插入軟鐵芯會集中磁力線，大幅提高磁通密度 B。',
      ],
      2: [
        '1. 判斷外部（或導線 1 產生之）磁場 B 方向。',
        '2. 伸出弗林明左手：食指 B、中指 I、拇指即受力 F。',
        '3. 若導線與 B 平行（θ = 0°/180°），sin θ = 0 故磁力為零。',
      ],
      3: [
        '1. 外接電源令線圈左邊與右邊產生相反電流方向（⊙ 與 ⊗）。',
        '2. 用弗林明左手判斷：兩邊受力等大反向形成力偶，驅動線圈轉動。',
        '3. 每過 90° 垂直縫隙靠慣性衝過，紅／藍分瓣換向器對調碳刷接觸反轉線圈電流，維持同向轉動！',
      ],
      4: [
        '1. 外力轉動線圈令磁通量 Φ = BA sin θ 隨時間週期性變化。',
        '2. 水平位置（0°/180°）Φ = 0 但切割最快，感生電動勢 |ε| 達頂峰。',
        '3. 雙滑環保持輸出交流（A.C.）；分瓣換向器作機械整流輸出脈動直流（D.C.）。',
      ],
      5: [
        '1. 原線圈通入交流電產生交變磁通 Φ(t)，經閉合軟鐵芯耦合至副線圈（接恆定 D.C. 時 ΔΦ/Δt = 0 ⇒ 副電壓 0 V）。',
        '2. 四大損耗與改善：①渦流（疊層絕緣片）②銅損 I²R（低阻粗銅線）③漏磁（閉合環形軟鐵芯）④磁滯（易磁化退磁軟鐵）。',
        '3. 非理想變壓器先用 η = VₛIₛ/(VₚIₚ) 求 Iₚ；高壓輸電升壓 ×10 ⇒ 電流 ÷10 ⇒ 電纜損耗 ÷100。',
      ],
    },
    glossaryHead: ['中文術語', 'English Term', '核心意義'],
    glossaryRows: [
      ['磁場 / 磁通密度', 'Magnetic flux density (B)', '單位特斯拉 T；由 N 指向 S'],
      ['傳統電流', 'Conventional current (I)', '由電池正極 (+) 流向負極 (−)'],
      ['電磁力', 'Magnetic force (F)', 'F = BIl sin θ，垂直於 B 與 I'],
      ['力偶 / 力矩', 'Couple / Torque (τ)', '等大反向平行力產生轉動效應'],
      ['分瓣換向器', 'Split-ring commutator', '每半圈對調線圈與外電路連接'],
      ['雙滑環', 'Slip rings', '保持固定接觸，輸出 A.C.'],
      ['絕緣縫隙', 'Insulating gap', '90°/270° 暫時開路防電源短路'],
      ['碳刷', 'Carbon brush', '固定石墨導電塊，具自潤滑性'],
      ['慣性', 'Inertia', '令線圈越過 90° 無力矩死點'],
      ['電磁感應', 'Electromagnetic induction', '磁通變化率產生感生電動勢 ε'],
      ['楞次定律', 'Lenz’s law', '感生電流必產生反抗運動之阻力'],
      ['疊層軟鐵芯', 'Laminated soft-iron core', '集中磁通並大幅壓低渦電流損耗'],
      ['互感', 'Mutual induction', '原線圈交變電流經磁通感應副線圈'],
      ['漏磁損耗', 'Flux leakage', '部分磁力線未穿過副線圈而散失'],
      ['銅損', 'Copper loss (I²R)', '線圈電阻引起之焦耳發熱損耗'],
      ['磁滯損耗', 'Hysteresis loss', '反覆磁化與退磁消耗的能量'],
    ],
  },
  en: {
    eqByStation: {
      0: 'I → B → F (BIl sin θ) → τ (NBIA cos θ) ↔ ε (−NΔΦ/Δt)',
      1: 'Straight Wire: B = μ₀I / (2πr)   ·   Solenoid: B = μ₀NI / l',
      2: 'Wire: F = BIl sin θ   ·   Charge: F = BQv sin θ',
      3: 'τ = NBIA cos θ (θ = coil plane to B)   ·   Ext: ε_b = kE ω',
      4: 'Φ = BA sin θ   ·   ε = −NΔΦ/Δt   ·   Sine V_rms = V₀ / √2',
      5: 'Vₛ/Vₚ = Nₛ/Nₚ   ·   η = (VₛIₛ)/(VₚIₚ)   ·   P_loss = I²R (D.C.: ΔΦ/Δt = 0)',
    },
    stepsByStation: {
      0: [
        '1. Current creates a magnetic field (Right-Hand Grip Rule: I → B).',
        '2. A current-carrying coil feels a force couple in B (Fleming Left: B+I → F).',
        '3. Spinning coil cuts flux to induce e.m.f. (Fleming Right & Lenz’s law).',
      ],
      1: [
        '1. Point right thumb along conventional current (+ to −).',
        '2. Curled fingers show concentric B-field lines (or solenoid grip).',
        '3. Inserting a soft-iron core concentrates flux lines to amplify B.',
      ],
      2: [
        '1. Determine external field B (or Wire 1’s B₁ at Wire 2).',
        '2. Apply Fleming’s Left-Hand Rule: Index=B, Middle=I, Thumb=F.',
        '3. Parallel to B (θ = 0°/180°): sin θ = 0 ⇒ zero magnetic force.',
      ],
      3: [
        '1. Battery sends opposite currents through Side A (⊙) and Side B (⊗).',
        '2. Fleming Left-Hand Rule yields equal opposite forces forming a couple.',
        '3. Past 90°, inertia carries coil over the gap while Red/Blue split rings reverse coil current to keep rotation continuous.',
      ],
      4: [
        '1. Mechanical rotation varies flux linkage Φ = BA sin θ periodically.',
        '2. At horizontal (0°/180°), Φ = 0 yet flux cuts fastest ⇒ |ε| peaks.',
        '3. Slip rings pass AC through; split-ring commutator rectifies output to DC.',
      ],
      5: [
        '1. Primary A.C. drives alternating flux Φ(t) through the closed soft-iron core (steady D.C. gives ΔΦ/Δt = 0 ⇒ Vₛ = 0).',
        '2. 4 loss reductions: ①Eddy (laminations) ②Copper I²R (thick copper) ③Flux leakage (closed core) ④Hysteresis (soft iron).',
        '3. Non-ideal transformers require η = VₛIₛ/(VₚIₚ) to find Iₚ; HV grid V×10 ⇒ I÷10 ⇒ I²R loss÷100.',
      ],
    },
    glossaryHead: ['Chinese', 'English Term', 'Key Meaning'],
    glossaryRows: [
      ['磁場 / 磁通密度', 'Magnetic flux density (B)', 'Tesla (T); points N to S'],
      ['傳統電流', 'Conventional current (I)', 'Flows from + to − outside source'],
      ['電磁力', 'Magnetic force (F)', 'F = BIl sin θ, perp. to B and I'],
      ['力偶 / 力矩', 'Couple / Torque (τ)', 'Equal opposite forces causing turn'],
      ['分瓣換向器', 'Split-ring commutator', 'Swaps coil leads every half-turn'],
      ['雙滑環', 'Slip rings', 'Fixed contact passing AC output'],
      ['絕緣縫隙', 'Insulating gap', '90°/270° break prevents shorting'],
      ['碳刷', 'Carbon brush', 'Stationary self-lubricating graphite'],
      ['慣性', 'Inertia', 'Carries coil across 90° dead spot'],
      ['電磁感應', 'Electromagnetic induction', 'Rate of flux change induces ε'],
      ['楞次定律', 'Lenz’s law', 'Induced current opposes its cause'],
      ['疊層軟鐵芯', 'Laminated soft-iron core', 'Focuses flux, cuts eddy losses'],
      ['互感', 'Mutual induction', 'Primary A.C. links flux to secondary'],
      ['漏磁損耗', 'Flux leakage', 'Stray flux missing secondary coil'],
      ['銅損', 'Copper loss (I²R)', 'Joule heating in coil resistance'],
      ['磁滯損耗', 'Hysteresis loss', 'Energy lost magnetizing/demagnetizing'],
    ],
  },
};
