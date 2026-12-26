// Zero-DOM Single Source of Truth (SSOT) electromagnetic physics & torque solver
// for HKDSE Physics E&M Overview & 3D Real Motor / Generator V2.
//
// Right-handed 3D convention (viewed from +Z toward -Z):
//   +X: Right (default external B field N -> S)
//   +Y: Up
//   +Z: Out of page toward viewer (odot)
//   theta = 0 rad: Coil plane horizontal (Side A at -X, Side B at +X)
//   Increasing theta rotates CLOCKWISE from +Z:
//     xA = -r * cos(theta), yA = +r * sin(theta)
//     xB = +r * cos(theta), yB = -r * sin(theta)
//   At theta = pi/2 (90 deg): Side A at Top (0, +r), coil plane vertical (dead spot for motor; max flux for generator).

export const MU_0 = 4 * Math.PI * 1e-7; // T m A^-1
export const G_EARTH = 9.81; // m s^-2 (standard gravitational acceleration)
export const TWO_PI = Math.PI * 2;
export const DEFAULT_IRON_MU_R = 200; // Illustrative unsaturated soft-iron core multiplier for S1 solenoid
export const DEFAULT_MOTOR_IRON_BOOST = 2.5; // Illustrative air-gap flux boost with laminated soft-iron rotor core

export const PRECISION_POLICY = Object.freeze({
  internal: 'IEEE_754_DOUBLE',
  physicsDisplaySf: 3,
  units: Object.freeze({
    B: 'T',
    B_mT: 'mT',
    I: 'A',
    V: 'V',
    R: 'Ω',
    F: 'N',
    torque: 'N m',
    flux: 'Wb',
    power: 'W',
    length: 'm',
    freq: 'Hz',
    omega: 'rad s⁻¹',
    speed: 'm s⁻¹',
  }),
});

export function clamp(x, min, max) {
  return x < min ? min : x > max ? max : x;
}

export function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function normalizeAngleRad(rad) {
  return ((rad % TWO_PI) + TWO_PI) % TWO_PI;
}

export function cleanZero(x, eps = 1e-15) {
  if (!Number.isFinite(x)) return x;
  return Math.abs(x) < eps ? 0 : x;
}

/**
 * Format numeric value to significant figures (default 3 sf) with -0 guard.
 */
export function formatSigFigs(val, sf = PRECISION_POLICY.physicsDisplaySf) {
  if (!Number.isFinite(val)) return '∞';
  const v = cleanZero(val);
  if (v === 0) return (0).toFixed(Math.max(0, sf - 1));
  const abs = Math.abs(v);
  if (abs >= Math.pow(10, sf) || abs < 1e-2) {
    let exp = Math.floor(Math.log10(abs));
    let mant = v / Math.pow(10, exp);
    const rounded = Number(mant.toFixed(Math.max(0, sf - 1)));
    if (Math.abs(rounded) >= 10) {
      mant = rounded / 10;
      exp += 1;
    } else {
      mant = rounded;
    }
    return `${mant.toFixed(Math.max(0, sf - 1))} × 10^${exp}`;
  }
  const s = v.toPrecision(sf);
  return s === '-0' || /^-0(\.0+)?$/.test(s) ? (0).toFixed(Math.max(0, sf - 1)) : s;
}

export function formatSI(val, unit = '', sf = PRECISION_POLICY.physicsDisplaySf) {
  const num = formatSigFigs(val, sf);
  return unit ? `${num} ${unit}` : num;
}

export function formatAutoPrefix(val, baseUnit, sf = 3) {
  if (!Number.isFinite(val)) return `∞ ${baseUnit}`.trim();
  const v = cleanZero(val, 1e-24);
  const abs = Math.abs(v);
  if (abs === 0) return `${formatSigFigs(0, sf)} ${baseUnit}`;
  if (abs >= 1e6) return `${formatSigFigs(v / 1e6, sf)} M${baseUnit}`;
  if (abs >= 1e3) return `${formatSigFigs(v / 1e3, sf)} k${baseUnit}`;
  if (abs >= 1) return `${formatSigFigs(v, sf)} ${baseUnit}`;
  if (abs >= 1e-3) return `${formatSigFigs(v * 1e3, sf)} m${baseUnit}`;
  if (abs >= 1e-6) return `${formatSigFigs(v * 1e6, sf)} μ${baseUnit}`;
  if (abs >= 1e-9) return `${formatSigFigs(v * 1e9, sf)} n${baseUnit}`;
  if (abs >= 1e-12) return `${formatSigFigs(v * 1e12, sf)} p${baseUnit}`;
  if (abs >= 1e-15) return `${formatSigFigs(v * 1e15, sf)} f${baseUnit}`;
  if (abs >= 1e-18) return `${formatSigFigs(v * 1e18, sf)} a${baseUnit}`;
  return `${formatSigFigs(v, sf)} ${baseUnit}`;
}

// ---------------------------------------------------------------------------
// S1: Electric Current & Magnetic Field (Oersted / Right-Hand Grip Rule)
// ---------------------------------------------------------------------------

export function computeStraightWireB({ I = 5, r = 0.05, minR = 0.005 } = {}) {
  const safeR = Math.max(Number(r) || 0, minR);
  const inModelRange = (Number(r) || 0) >= minR;
  const B = (MU_0 * Math.abs(I)) / (TWO_PI * safeR);
  const direction = Math.abs(I) < 1e-12 ? 'none' : I > 0 ? 'ccw' : 'cw';
  return {
    I,
    rRequested: r,
    r: safeR,
    minR,
    inModelRange,
    B: cleanZero(B),
    B_mT: cleanZero(B * 1e3),
    B_uT: cleanZero(B * 1e6),
    direction, // viewed from +Y toward origin (S1 wire lies along Y-axis; +Y = current out of page)
  };
}

export function computeCircularCoilCenterB({ I = 5, R = 0.06, N = 10, minR = 0.01 } = {}) {
  const safeR = Math.max(Number(R) || 0, minR);
  const safeN = Math.max(1, Math.round(N));
  const B = (MU_0 * safeN * Math.abs(I)) / (2 * safeR);
  return {
    I,
    R: safeR,
    N: safeN,
    inModelRange: (Number(R) || 0) >= minR,
    B: cleanZero(B),
    B_mT: cleanZero(B * 1e3),
    polarity: Math.abs(I) < 1e-12 ? 'none' : I > 0 ? 'north_front' : 'south_front',
  };
}

export function computeSolenoidB({
  I = 2,
  N = 200,
  length = 0.2,
  radius = 0.025,
  softIronCore = false,
  muR = DEFAULT_IRON_MU_R,
  minLen = 0.02,
} = {}) {
  const L = Math.max(Number(length) || 0, minLen);
  const safeN = Math.max(1, Math.round(N));
  const safeR = Math.max(0.005, Number(radius) || 0.025);
  const n = safeN / L; // turns m^-1
  const B_air = MU_0 * n * Math.abs(I);
  const effMu = softIronCore ? muR : 1;
  const B_center = B_air * effMu;
  const B_end_air = 0.5 * B_air;
  // Consistent with sampleAxialB(±L/2) ≈ 0.5 * B_center (idealized rod core, demagnetization ignored)
  const B_end = 0.5 * B_center;

  // Finite solenoid axial profile helper (x = 0 at center, solenoid spans [-L/2, +L/2])
  const sampleAxialB = (xMeters) => {
    const x1 = xMeters + L / 2;
    const x2 = xMeters - L / 2;
    const cos1 = x1 / Math.hypot(x1, safeR);
    const cos2 = x2 / Math.hypot(x2, safeR);
    const ratio = 0.5 * (cos1 - cos2); // ~1 inside center, ~0.5 at ends
    return cleanZero(B_center * Math.max(0, ratio));
  };

  return {
    I,
    N: safeN,
    length: L,
    radius: safeR,
    n,
    softIronCore,
    muR: effMu,
    B_air: cleanZero(B_air),
    B_end_air: cleanZero(B_end_air),
    B_end: cleanZero(B_end),
    B_center: cleanZero(B_center),
    B_center_mT: cleanZero(B_center * 1e3),
    polarity: Math.abs(I) < 1e-12 ? 'none' : I > 0 ? 'north_right' : 'north_left',
    sampleAxialB,
  };
}

// ---------------------------------------------------------------------------
// S2: Force on Current-Carrying Conductor, Parallel Wires & Moving Charge
// ---------------------------------------------------------------------------

export function computeWireForce({ B = 0.25, I = 4, L = 0.2, angleDeg = 90 } = {}) {
  const thetaRad = (angleDeg * Math.PI) / 180;
  const sinT = Math.sin(thetaRad);
  const F = Math.abs(B * I * L * sinT);
  const isParallel = Math.abs(sinT) < 1e-6;
  return {
    B,
    I,
    L,
    angleDeg,
    sinTheta: cleanZero(sinT),
    F: cleanZero(F),
    isParallel,
    directionSign: Math.sign(B * I * sinT) || 0,
  };
}

export function computeParallelWires({
  I1 = 5,
  I2 = 5,
  d = 0.04,
  L = 0.5,
  sameDirection = true,
  minD = 0.01,
} = {}) {
  const safeD = Math.max(Number(d) || 0, minD);
  const inModelRange = (Number(d) || 0) >= minD;
  const B1at2 = (MU_0 * Math.abs(I1)) / (TWO_PI * safeD);
  const B2at1 = (MU_0 * Math.abs(I2)) / (TWO_PI * safeD);
  const unequalCurrents =
    Math.abs(I1) > 1e-9 &&
    Math.abs(I2) > 1e-9 &&
    Math.abs(Math.abs(I1) - Math.abs(I2)) > 0.05;
  const F = B1at2 * Math.abs(I2) * Math.max(0, L);
  const forcePerMeter = (MU_0 * Math.abs(I1) * Math.abs(I2)) / (TWO_PI * safeD);
  const interaction =
    Math.abs(I1) < 1e-12 || Math.abs(I2) < 1e-12
      ? 'zero'
      : sameDirection
      ? 'attract'
      : 'repel';
  return {
    I1,
    I2,
    d: safeD,
    minD,
    L,
    sameDirection,
    inModelRange,
    B1at2: cleanZero(B1at2),
    B2at1: cleanZero(B2at1),
    unequalCurrents,
    F: cleanZero(F),
    F_uN: cleanZero(F * 1e6),
    forcePerMeter: cleanZero(forcePerMeter),
    interaction,
  };
}

export function computeChargeForce({
  B = 0.2,
  Q = 1.602e-19,
  v = 2e6,
  angleDeg = 90,
  m = 9.109e-31,
  chargeSign = -1, // -1 electron, +1 proton/alpha
} = {}) {
  const thetaRad = (angleDeg * Math.PI) / 180;
  const sinT = Math.abs(Math.sin(thetaRad));
  const absB = Math.abs(B);
  const absQ = Math.abs(Q);
  const absV = Math.abs(v);
  const F = absB * absQ * absV * sinT;
  const vPerp = absV * sinT;
  const radius =
    absB > 1e-12 && absQ > 1e-24 && vPerp > 1e-12 ? (m * vPerp) / (absQ * absB) : Infinity;
  const period =
    absB > 1e-12 && absQ > 1e-24 ? (TWO_PI * m) / (absQ * absB) : Infinity;
  return {
    B,
    Q: absQ,
    v: absV,
    vPerp: cleanZero(vPerp, 1e-12),
    vParallel: cleanZero(absV * Math.cos(thetaRad), 1e-12),
    m,
    chargeSign,
    angleDeg,
    F: cleanZero(F, 1e-24),
    radius,
    period,
    isStraight: !Number.isFinite(radius),
  };
}

// ---------------------------------------------------------------------------
// S3: Flagship D.C. Motor (Simple Textbook <-> Practical Radial Multi-Coil)
// ---------------------------------------------------------------------------

/**
 * Radial pole-shoe flux weighting factor.
 * Under flat poles: B component perpendicular to coil velocity produces cos(alpha) torque.
 * Under curved pole shoes (radial B-field): torque stays flat-topped inside pole arc and dips
 * smoothly across the inter-pole neutral zone around 90 deg / 270 deg.
 */
function radialPoleWeight(alphaRad) {
  const c = Math.cos(alphaRad);
  const mag = smoothstep(0.0, 0.34, Math.abs(c));
  return Math.sign(c) * mag;
}

export function computeMotorState({
  thetaRad = 0,
  B = 0.25,
  I = 2.0,
  N = 10,
  A = 0.004,
  poleType = 'flat', // 'flat' | 'curved'
  ringType = 'commutator', // 'commutator' | 'slip'
  coilCount = 1, // 1 | 3 | 6
  batteryReversed = false,
  polesSwapped = false,
  magnetEnabled = true,
  circuitClosed = true,
  softIronCore = false,
  ironBoost = DEFAULT_MOTOR_IRON_BOOST,
  backEmfEnabled = false,
  omegaRadS = 6.0,
  supplyV = null,
  R_arm = 4.0,
  kE = 0.08,
} = {}) {
  const norm = normalizeAngleRad(thetaRad);
  const deg = (norm * 180) / Math.PI;
  const count = coilCount === 6 ? 6 : coilCount === 3 ? 3 : 1;

  const bSign = polesSwapped ? -1 : 1;
  const batSign = batteryReversed ? -1 : 1;
  const coreFactor = softIronCore ? ironBoost : 1;
  const bMag = magnetEnabled ? Math.max(0, B) * coreFactor : 0;
  const bSigned = bMag * bSign;

  // Optional back e.m.f. extension model (labelled Engineering / Extension in UI)
  const rArm = Math.max(0.1, R_arm);
  const effectiveSupplyV = supplyV != null ? supplyV : Math.max(0, I) * rArm;
  const backEmf = backEmfEnabled && magnetEnabled ? kE * Math.abs(omegaRadS) * coreFactor : 0;
  const I_net = backEmfEnabled
    ? circuitClosed
      ? (effectiveSupplyV - backEmf) / rArm
      : 0
    : circuitClosed
    ? Math.max(0, I)
    : 0;

  // Insulating gap around vertical 90 deg / 270 deg
  const halfGapRad = ((count === 1 ? 8 : 3) * Math.PI) / 180;
  const baseTorqueScale = N * bMag * Math.abs(I_net) * A;
  const netDirSign = bSign * batSign * (I_net < 0 ? -1 : 1);

  let totalTorque = 0;
  let primaryCoil = null;
  const coilStates = [];

  for (let k = 0; k < count; k++) {
    const alpha = normalizeAngleRad(norm + (k * Math.PI) / count);
    const dist90 = Math.abs(alpha - Math.PI / 2);
    const dist270 = Math.abs(alpha - (3 * Math.PI) / 2);
    const inGap =
      ringType === 'commutator' && (dist90 < halfGapRad || dist270 < halfGapRad);

    // Commutation rule:
    //   Side A on Left (cos >= 0) -> commSign = +1 (odot +Z for batSign=+1 => Force +Y => CW)
    //   Side A on Right (cos < 0) -> commSign = -1 (otimes -Z => Force -Y => still CW!)
    //   Slip ring & direct leads never reverse current inside the coil -> commSign = +1 always (oscillates!)
    const inLeftHalf = Math.cos(alpha) >= 0;
    const swapped = ringType === 'commutator' && !inLeftHalf;
    const commSign = ringType === 'commutator' ? (inLeftHalf ? 1 : -1) : 1;

    const coilCurrentOpen = !circuitClosed || inGap;
    const zeroI = Math.abs(I_net) < 1e-12;
    const iA = coilCurrentOpen || zeroI ? 0 : batSign * commSign * (I_net < 0 ? -1 : 1);
    const iB = -iA;

    // Torque from this coil (each coil shares total N turns if multi-coil? Keep constant N per coil for textbook clarity, or normalize by count for fair torque-ripple visual)
    const geoFactor = poleType === 'curved' ? radialPoleWeight(alpha) : Math.cos(alpha);
    // Force direction on Side A: l_A × B = (iA * Z) × (bSign * X) = iA * bSign * (+Y)
    const fA_sign = coilCurrentOpen || !magnetEnabled || bMag < 1e-12 || iA === 0 ? 0 : iA * bSign;
    const fB_sign = -fA_sign;
    // Torque contribution normalized by 1/count so total rated N remains comparable
    const weight = 1 / count;
    const rawCoilTorque =
      coilCurrentOpen || !magnetEnabled || bMag < 1e-12 || zeroI
        ? 0
        : (baseTorqueScale * weight) * (bSign * iA * geoFactor);

    // Simplify check: when batSign=+1, bSign=+1, commutator:
    //   Left half (cos>0): iA=+1, geoFactor>0 => tau > 0 (CW)
    //   Right half (cos<0): iA=-1, geoFactor<0 => tau > 0 (CW)!
    //   Slip ring / direct, right half: iA=+1, geoFactor<0 => tau < 0 (CCW reversal -> jams at 90 deg!)
    const cs = {
      index: k,
      alphaRad: alpha,
      alphaDeg: (alpha * 180) / Math.PI,
      inGap,
      swapped,
      iA,
      iB,
      fA_sign,
      fB_sign,
      torque: cleanZero(rawCoilTorque),
    };
    coilStates.push(cs);
    totalTorque += rawCoilTorque;
    if (k === 0) primaryCoil = cs;
  }

  const allInGap = coilStates.every((c) => c.inGap);
  const openCircuit = !circuitClosed || allInGap;
  const deadSpot =
    magnetEnabled &&
    bMag >= 1e-12 &&
    circuitClosed &&
    count === 1 &&
    (Math.abs(deg - 90) < 10 || Math.abs(deg - 270) < 10);
  const wiresTwisted = ringType === 'direct' && deg > 150 && deg < 345;
  const reversedNoComm =
    count === 1 ? Math.cos(norm) < 0 : totalTorque * netDirSign < -1e-9;

  let modeNote = 'running';
  if (!circuitClosed) modeNote = 'switch_open';
  else if (!magnetEnabled || bMag < 1e-12) modeNote = 'no_field';
  else if (ringType === 'direct' && reversedNoComm)
    modeNote = wiresTwisted ? 'direct_twisted' : 'direct_brake';
  else if (ringType === 'slip' && reversedNoComm) modeNote = 'torque_reversed';
  else if (allInGap) modeNote = 'in_gap';
  else if (deadSpot) modeNote = 'dead_spot';
  else if (ringType === 'direct') modeNote = 'direct_oscillating';
  else if (ringType === 'slip') modeNote = 'oscillating';
  else if (primaryCoil.swapped) modeNote = 'commutated';

  // Ideal max torque for scaling plots (1-coil peak at theta=0)
  const peakRefTorque = Math.max(
    N * Math.max(0.01, B) * coreFactor * Math.max(0.01, Math.abs(I)) * A,
    1e-6
  );

  return {
    thetaRad: norm,
    thetaDeg: deg,
    B_eff: cleanZero(bMag),
    B_signed: cleanZero(bSigned),
    bDir: magnetEnabled ? bSign : 0,
    batSign,
    I_eff: cleanZero(I_net),
    supplyV: cleanZero(effectiveSupplyV),
    backEmf: cleanZero(backEmf),
    poleType,
    ringType,
    coilCount: count,
    softIronCore,
    circuitClosed,
    magnetEnabled,
    inGap: primaryCoil.inGap,
    allInGap,
    openCircuit,
    swapped: primaryCoil.swapped,
    wiresTwisted,
    iA: primaryCoil.iA,
    iB: primaryCoil.iB,
    fA_sign: primaryCoil.fA_sign,
    fB_sign: primaryCoil.fB_sign,
    torque: cleanZero(totalTorque),
    torque_mNm: cleanZero(totalTorque * 1e3),
    peakRefTorque,
    deadSpot,
    modeNote,
    coils: coilStates,
    // Coil Side A & B normalized coordinates (radius = 1)
    xA: cleanZero(-Math.cos(norm)),
    yA: cleanZero(Math.sin(norm)),
    xB: cleanZero(Math.cos(norm)),
    yB: cleanZero(-Math.sin(norm)),
  };
}

export function sampleMotorTorqueCurve(params, steps = 180) {
  const points = [];
  let sum = 0;
  let minT = Infinity;
  let maxT = -Infinity;
  for (let i = 0; i <= steps; i++) {
    const deg = (i / steps) * 360;
    const rad = (deg * Math.PI) / 180;
    const s = computeMotorState({ ...params, thetaRad: rad });
    points.push({ deg, rad, torque: s.torque, inGap: s.inGap });
    if (i < steps) {
      sum += s.torque;
      if (s.torque < minT) minT = s.torque;
      if (s.torque > maxT) maxT = s.torque;
    }
  }
  const avgTorque = sum / steps;
  const reversesSign = minT < -1e-9 && maxT > 1e-9;
  const hasTorque = Math.max(Math.abs(minT), Math.abs(maxT)) > 1e-9;
  const ripplePct =
    hasTorque && !reversesSign && Math.abs(avgTorque) > 1e-12
      ? cleanZero(((maxT - minT) / Math.abs(avgTorque)) * 100)
      : null;
  return {
    points,
    avgTorque: cleanZero(avgTorque),
    minTorque: cleanZero(minT),
    maxTorque: cleanZero(maxT),
    reversesSign,
    hasTorque,
    ripplePct,
  };
}

// ---------------------------------------------------------------------------
// S4: Flagship A.C. / D.C. Generator (Slip Rings <-> Split-Ring Commutator)
// ---------------------------------------------------------------------------

/**
 * Exact quadrature convention (matching S3 axes):
 *   theta = 0: Coil plane horizontal (parallel to B) -> Flux Phi = 0, |e.m.f.| = MAX
 *   theta = 90 deg: Coil plane vertical (perp to B) -> Flux Phi = BA (MAX), e.m.f. = 0
 */
export function computeGeneratorState({
  thetaRad = 0,
  omegaRadS = TWO_PI, // 1 rev/s = 1 Hz default
  B = 0.25,
  N = 20,
  A = 0.004,
  ringType = 'slip', // 'slip' (A.C.) | 'commutator' (D.C.)
  poleType = 'flat', // 'flat' | 'curved'
  coilCount = 1, // 1 | 3 | 6
  polesSwapped = false,
  softIronCore = false,
  ironBoost = DEFAULT_MOTOR_IRON_BOOST,
  loadConnected = true,
  R_load = 10,
  R_coil = 2,
} = {}) {
  const norm = normalizeAngleRad(thetaRad);
  const deg = (norm * 180) / Math.PI;
  const count = coilCount === 6 ? 6 : coilCount === 3 ? 3 : 1;
  const omega = Math.max(0, Number(omegaRadS) || 0);
  const bSign = polesSwapped ? -1 : 1;
  const coreFactor = softIronCore ? ironBoost : 1;
  const bEff = Math.max(0, B) * coreFactor;
  const fluxMax = bEff * A;
  const totalFluxLinkageMax = N * fluxMax;
  const emfPeak = N * bEff * A * omega;
  const freqHz = omega / TWO_PI;

  // Exact Faraday Law quadrature matching S3 axes:
  //   Phi(theta) = bSign * B * A * sin(theta)
  //   emf(theta) = -N * dPhi/dt = -bSign * N * B * A * omega * cos(theta)
  const flux = bSign * fluxMax * Math.sin(norm);
  const fluxLinkage = N * flux;

  let emfCoil;
  if (poleType === 'curved') {
    emfCoil = -bSign * emfPeak * radialPoleWeight(norm);
  } else {
    emfCoil = -bSign * emfPeak * Math.cos(norm);
  }

  let emfOut;
  let swapped = false;
  if (ringType === 'slip') {
    emfOut = emfCoil; // A.C. sinusoidal output via slip rings
  } else {
    // D.C. split-ring / multi-segment commutator rectification
    if (count === 1) {
      swapped = emfCoil > 0;
      emfOut = Math.abs(emfCoil);
    } else {
      // Multi-coil commutator picks the highest instantaneous phase (illustrative envelope)
      let maxE = 0;
      for (let k = 0; k < count; k++) {
        const a = normalizeAngleRad(norm + (k * Math.PI) / count);
        const ek =
          poleType === 'curved'
            ? emfPeak * Math.abs(radialPoleWeight(a))
            : emfPeak * Math.abs(Math.cos(a));
        if (ek > maxE) maxE = ek;
      }
      swapped = emfCoil > 0;
      emfOut = maxE;
    }
  }

  const totalR = Math.max(0.1, R_load + R_coil);
  const I_ind = loadConnected ? emfOut / totalR : 0;
  const P_elec = I_ind * I_ind * totalR; // total electrical power generated = mechanical power input
  const P_load = loadConnected ? I_ind * I_ind * Math.max(0, R_load) : 0;
  const P_loss_coil = loadConnected ? I_ind * I_ind * Math.max(0, R_coil) : 0;
  const lenzTorque = omega > 1e-6 ? P_elec / omega : 0;

  // For A.C. sinusoidal waveform (flat poles, slip rings), exact V_rms = V_0 / sqrt(2)
  const emfRms =
    ringType === 'slip' && poleType === 'flat' ? emfPeak / Math.SQRT2 : null;
  const I_rms = emfRms !== null && loadConnected ? emfRms / totalR : null;

  // Induced current direction on primary coil Side A (Fleming Right-Hand Rule, CW rotation):
  //   At theta=0, Side A at Left moves +Y, B = bSign * (+X) -> v x B = -bSign * Z
  //   Matches sign(emfCoil) directly!
  const iA_sign = Math.abs(emfCoil) < 1e-9 ? 0 : Math.sign(emfCoil);
  const iB_sign = -iA_sign;
  // Opposing Lenz magnetic force on Side A when loadConnected: (iA * Z) x (bSign * X) = iA * bSign * (+Y)
  const fLenzA_sign = loadConnected && iA_sign !== 0 ? iA_sign * bSign : 0;

  return {
    thetaRad: norm,
    thetaDeg: deg,
    omegaRadS: omega,
    freqHz: cleanZero(freqHz),
    periodSec: freqHz > 1e-6 ? 1 / freqHz : Infinity,
    B_eff: cleanZero(bEff),
    polesSwapped,
    ringType,
    poleType,
    coilCount: count,
    softIronCore,
    loadConnected,
    flux: cleanZero(flux),
    fluxMax: cleanZero(fluxMax),
    fluxLinkage: cleanZero(fluxLinkage),
    totalFluxLinkageMax: cleanZero(totalFluxLinkageMax),
    fluxIsApprox: poleType === 'curved',
    emfCoil: cleanZero(emfCoil),
    emfOut: cleanZero(emfOut),
    emfPeak: cleanZero(emfPeak),
    emfRms: emfRms !== null ? cleanZero(emfRms) : null,
    I_ind: cleanZero(I_ind),
    I_rms: I_rms !== null ? cleanZero(I_rms) : null,
    P_elec: cleanZero(P_elec),
    P_load: cleanZero(P_load),
    P_loss_coil: cleanZero(P_loss_coil),
    lenzTorque: cleanZero(lenzTorque),
    swapped,
    iA_sign,
    iB_sign,
    fLenzA_sign,
    // Position markers
    xA: cleanZero(-Math.cos(norm)),
    yA: cleanZero(Math.sin(norm)),
    xB: cleanZero(Math.cos(norm)),
    yB: cleanZero(-Math.sin(norm)),
  };
}

export function sampleGeneratorWaveforms(params, cycles = 2, steps = 200) {
  const omega = Math.max(0.1, params.omegaRadS || TWO_PI);
  const T = TWO_PI / omega;
  const totalT = T * cycles;
  const points = [];
  let sumSq = 0;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * totalT;
    const thetaRad = omega * t;
    const s = computeGeneratorState({ ...params, thetaRad });
    points.push({
      t,
      deg: (thetaRad * 180) / Math.PI,
      flux: s.flux,
      fluxLinkage: s.fluxLinkage,
      emfCoil: s.emfCoil,
      emfOut: s.emfOut,
    });
    if (i < steps) {
      sumSq += s.emfOut * s.emfOut;
    }
  }
  const numericRms = Math.sqrt(sumSq / steps);
  return {
    points,
    periodSec: T,
    totalT,
    numericRms: cleanZero(numericRms),
  };
}

// ---------------------------------------------------------------------------
// S5: Eddy Currents, Transformer & High-Voltage A.C. Transmission
// ---------------------------------------------------------------------------

export function computeEddyComparison({
  B = 0.5,
  f = 50,
  laminated = true,
  lamCount = 20,
  baseLossSolidW = 100,
  sourceType = 'ac',
} = {}) {
  const safeLam = Math.max(1, Math.round(lamCount));
  const scale = Math.pow(Math.max(0, B) / 0.5, 2) * Math.pow(Math.max(0, f) / 50, 2);
  const P_solid = baseLossSolidW * scale;
  const P_laminated = P_solid / (safeLam * safeLam);
  const P_active = sourceType === 'dc' ? 0 : (laminated ? P_laminated : P_solid);
  const reductionFactor = P_laminated > 0 ? P_solid / P_laminated : 1;
  return {
    B,
    f,
    laminated,
    lamCount: safeLam,
    sourceType,
    P_solid: cleanZero(P_solid),
    P_laminated: cleanZero(P_laminated),
    P_active: cleanZero(P_active),
    reductionFactor,
  };
}

export function computeTransformer({
  Vp = 220,
  Np = 1000,
  Ns = 50,
  R_load = 10,
  efficiency = 0.96,
  coreType = 'laminated', // 'laminated' | 'solid'
  loadConnected = true,
  sourceType = 'ac', // 'ac' | 'dc'
  transientPulse = 0,
  copperThick = true,
  fluxClosed = true,
  softIron = true,
} = {}) {
  const safeNp = Math.max(1, Math.round(Np));
  const safeNs = Math.max(1, Math.round(Ns));
  const turnsRatio = safeNs / safeNp;
  const fluxCoupling = fluxClosed ? 1.0 : 0.82;
  const eddyPct = coreType === 'laminated' ? 0.8 : 18.8;
  const copperPct = copperThick ? 1.6 : 9.6;
  const leakagePct = fluxClosed ? 0.6 : 6.6;
  const hysteresisPct = softIron ? 1.0 : 8.0;
  const extraPenalty =
    (coreType === 'solid' ? 0.18 : 0) +
    (copperThick ? 0 : 0.08) +
    (fluxClosed ? 0 : 0.06) +
    (softIron ? 0 : 0.07);
  const eff = clamp(clamp(efficiency, 0.1, 1.0) - extraPenalty, 0.35, 1.0);
  const pulse = clamp(Number(transientPulse) || 0, 0, 1);
  const dcSteadyZero = sourceType === 'dc' && pulse <= 0.01;
  const Vs =
    sourceType === 'dc'
      ? dcSteadyZero
        ? 0
        : Math.max(0, Vp) * turnsRatio * fluxCoupling * pulse
      : Math.max(0, Vp) * turnsRatio * fluxCoupling;
  const Is = loadConnected && R_load > 0 ? Vs / R_load : 0;
  const P_out = Vs * Is;
  const P_in = eff > 0 ? P_out / eff : 0;
  const P_loss = Math.max(0, P_in - P_out);
  const Ip = Vp > 0 ? P_in / Vp : 0;
  const idealIp = Vp > 0 ? P_out / Vp : 0;
  const kind = safeNs > safeNp ? 'step_up' : safeNs < safeNp ? 'step_down' : 'isolating';
  return {
    Vp,
    Np: safeNp,
    Ns: safeNs,
    turnsRatio,
    Vs: cleanZero(Vs),
    Ip: cleanZero(Ip),
    idealIp: cleanZero(idealIp),
    Is: cleanZero(Is),
    P_in: cleanZero(P_in),
    P_out: cleanZero(P_out),
    P_loss: cleanZero(P_loss),
    efficiency: eff,
    coreType,
    kind,
    loadConnected,
    sourceType,
    dcSteadyZero,
    transientPulse: cleanZero(pulse),
    fluxCoupling,
    copperThick,
    fluxClosed,
    softIron,
    lossBreakdown: {
      eddyPct,
      copperPct,
      leakagePct,
      hysteresisPct,
      totalLossPct: cleanZero((1 - eff) * 100),
    },
  };
}

export function computeGridTransmission({
  P_gen = 1_000_000, // 1 MW default
  V_trans = 10_000, // 10 kV default
  R_cable = 2.0, // 2 ohm total
} = {}) {
  const safeP = Math.max(0, Number(P_gen) || 0);
  const safeV = Math.max(0, Number(V_trans) || 0);
  const safeR = Math.max(0, Number(R_cable) || 0);
  if (safeV < 1e-6) {
    return {
      P_gen: safeP,
      V_trans: safeV,
      R_cable: safeR,
      I_line: Infinity,
      P_loss: Infinity,
      P_delivered: 0,
      lossPct: 100,
      effPct: 0,
      overloaded: true,
    };
  }
  const I_line = safeP / safeV;
  const P_loss = I_line * I_line * safeR;
  const P_delivered = Math.max(0, safeP - P_loss);
  const overloaded = P_loss >= safeP && safeP > 0;
  const lossPct = safeP > 0 ? Math.min(100, (P_loss / safeP) * 100) : 0;
  const effPct = Math.max(0, 100 - lossPct);
  return {
    P_gen: cleanZero(safeP),
    V_trans: safeV,
    R_cable: safeR,
    I_line: cleanZero(I_line),
    P_loss: cleanZero(P_loss),
    P_delivered: cleanZero(P_delivered),
    lossPct: cleanZero(lossPct),
    effPct: cleanZero(effPct),
    overloaded,
  };
}

// ---------------------------------------------------------------------------
// S2 Catapult Field (Uniform B_ext along +X + Wire I along +Z) & Quiz Grader
// ---------------------------------------------------------------------------

/**
 * Exact SI neutral/null point where wire B(r) cancels uniform B_ext.
 * Convention: B_ext along +X (N left, S right); wire axis +Z (I > 0 out of page ⊙).
 * For I_perp * B_ext > 0: wire field opposes B_ext ABOVE (+Y, sparse/null) and reinforces BELOW (-Y, dense),
 * producing upward force F = I × B along +Y.
 */
export function computeCatapultNull({ B_ext = 0.25, I = 5, angleDeg = 90 } = {}) {
  const b = Number(B_ext);
  const curr = Number(I);
  const ang = Number(angleDeg);
  if (!Number.isFinite(b) || !Number.isFinite(curr) || !Number.isFinite(ang)) {
    return { hasNull: false, rNullSI: Infinity, nullSide: 'none', denseSide: 'none', forceDirY: 0, I_perp: 0 };
  }
  const I_perp = cleanZero(curr * Math.sin((ang * Math.PI) / 180));
  if (Math.abs(I_perp) < 1e-12 || Math.abs(b) < 1e-12) {
    return { hasNull: false, rNullSI: Infinity, nullSide: 'none', denseSide: 'none', forceDirY: 0, I_perp: 0 };
  }
  const rNullSI = (MU_0 * Math.abs(I_perp)) / (TWO_PI * Math.abs(b));
  const sign = Math.sign(I_perp) * Math.sign(b);
  return {
    hasNull: true,
    rNullSI: cleanZero(rNullSI),
    nullSide: sign > 0 ? 'above' : 'below',
    denseSide: sign > 0 ? 'below' : 'above',
    forceDirY: sign,
    I_perp,
  };
}

/**
 * 2D stream-function catapult field in XY plane (wire at origin along +Z, B_ext along +X).
 *   psi = B_vis * y - 0.5 * k_vis * ln(r^2)
 *   Bx = dpsi/dy = B_vis - k_vis * y / r^2
 *   By = -dpsi/dx = +k_vis * x / r^2
 * Null point lies identically at (0, k_vis / B_vis).
 */
export function computeCatapultField({ B_vis = 1, k_vis = 0.45, x = 0, y = 0, minR = 0.04 } = {}) {
  const r2 = Math.max(x * x + y * y, minR * minR);
  const Bx = B_vis - (k_vis * y) / r2;
  const By = (k_vis * x) / r2;
  const psi = B_vis * y - 0.5 * k_vis * Math.log(r2);
  return {
    Bx: cleanZero(Bx),
    By: cleanZero(By),
    Bmag: cleanZero(Math.hypot(Bx, By)),
    psi: cleanZero(psi),
  };
}

const UNIT_FACTORS = Object.freeze({
  B: { T: 1, mT: 1e-3, 'μT': 1e-6, uT: 1e-6, microT: 1e-6 },
  F: { N: 1, mN: 1e-3 },
  V: { V: 1, mV: 1e-3 },
  I: { A: 1, mA: 1e-3 },
  torque: { 'N m': 1, 'N·m': 1, 'mN m': 1e-3, 'mN·m': 1e-3 },
});

/**
 * Validate a student numeric answer + unit against expectedSI within relative tolerance.
 */
export function checkNumericAnswer(expectedSI, value, unit, quantity = 'B', relTol = 0.015) {
  const raw = typeof value === 'string' ? value.trim() : value;
  const v = raw === '' || raw === null || raw === undefined ? NaN : Number(raw);
  if (!Number.isFinite(v)) {
    return { ok: false, reason: 'nan', rel: Infinity, valueSI: NaN, expectedSI };
  }
  const table = UNIT_FACTORS[quantity] || UNIT_FACTORS.B;
  const uKey = String(unit || '').trim();
  const factor = table[uKey];
  if (!factor) {
    return { ok: false, reason: 'unit', rel: Infinity, valueSI: NaN, expectedSI };
  }
  const valueSI = v * factor;
  const denom = Math.max(Math.abs(expectedSI), 1e-12);
  const rel = Math.abs(valueSI - expectedSI) / denom;
  return {
    ok: rel <= relTol,
    reason: rel <= relTol ? 'ok' : 'tolerance',
    rel,
    valueSI,
    expectedSI,
  };
}

