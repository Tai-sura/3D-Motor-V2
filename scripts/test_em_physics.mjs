#!/usr/bin/env node
// Deterministic unit & boundary tests for src/emPhysics.js (EM-001..EM-036).
import assert from 'node:assert/strict';
import {
  MU_0,
  G_EARTH,
  TWO_PI,
  formatSigFigs,
  formatSI,
  formatAutoPrefix,
  computeStraightWireB,
  computeCircularCoilCenterB,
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
  checkNumericAnswer,
} from '../src/emPhysics.js';

let passed = 0;
const test = (id, name, fn) => {
  fn();
  passed++;
  console.log(`PASS ${id}: ${name}`);
};
const approx = (a, b, rel = 1e-6, msg = '') => {
  const denom = Math.max(1, Math.abs(b));
  assert.ok(Math.abs(a - b) <= rel * denom, `${msg} expected ${b}, got ${a}`);
};

// Constants & PRECISION_POLICY
test('EM-001', 'Official physical constants match HKEAA', () => {
  approx(MU_0, 4 * Math.PI * 1e-7, 1e-12);
  assert.equal(G_EARTH, 9.81);
});

test('EM-002', 'formatSigFigs formats 3 sf and guards -0', () => {
  assert.equal(formatSigFigs(-0, 3), '0.00');
  assert.equal(formatSigFigs(0, 3), '0.00');
  assert.equal(formatSigFigs(9.81, 3), '9.81');
  assert.equal(formatSigFigs(1234, 3), '1.23 × 10^3');
  assert.equal(formatSigFigs(9.999e4, 3), '1.00 × 10^5');
  assert.equal(formatSI(0.25, 'T', 3), '0.250 T');
  assert.equal(formatAutoPrefix(0.00002, 'T', 3), '20.0 μT');
});

test('EM-003', 'formatSigFigs scientific notation for extreme values', () => {
  assert.equal(formatSigFigs(2e-5, 3), '2.00 × 10^-5');
  assert.equal(formatSigFigs(1.25e6, 3), '1.25 × 10^6');
});

// S1: Wire, Coil, Solenoid
test('EM-004', 'Straight wire B = μ0 I / (2π r)', () => {
  const s = computeStraightWireB({ I: 5, r: 0.05 });
  approx(s.B, 2e-5, 1e-10);
  assert.equal(s.direction, 'ccw');
  assert.equal(s.inModelRange, true);
});

test('EM-005', 'Straight wire scaling: I×2 -> B×2, r×2 -> B÷2', () => {
  const b1 = computeStraightWireB({ I: 4, r: 0.04 }).B;
  const b2 = computeStraightWireB({ I: 8, r: 0.04 }).B;
  const b3 = computeStraightWireB({ I: 4, r: 0.08 }).B;
  approx(b2 / b1, 2.0, 1e-12);
  approx(b3 / b1, 0.5, 1e-12);
});

test('EM-006', 'Straight wire r < minR clamps and flags out of model range', () => {
  const s = computeStraightWireB({ I: 5, r: 0.0 });
  assert.equal(s.inModelRange, false);
  assert.equal(s.r, 0.005);
  assert.ok(Number.isFinite(s.B));
});

test('EM-007', 'Straight wire reverse current switches CW', () => {
  assert.equal(computeStraightWireB({ I: -3, r: 0.05 }).direction, 'cw');
  assert.equal(computeStraightWireB({ I: 0, r: 0.05 }).direction, 'none');
});

test('EM-008', 'Circular coil center B = μ0 N I / (2R)', () => {
  const s = computeCircularCoilCenterB({ I: 2, R: 0.05, N: 10 });
  approx(s.B, (MU_0 * 10 * 2) / 0.1, 1e-12);
});

test('EM-009', 'Long solenoid B = μ0 N I / l and end ≈ B/2', () => {
  const s = computeSolenoidB({ I: 2, N: 400, length: 0.4, radius: 0.015 });
  approx(s.B_air, MU_0 * 1000 * 2, 1e-12);
  approx(s.B_end, 0.5 * s.B_air, 1e-12);
  approx(s.sampleAxialB(0.2), 0.5 * s.B_air, 0.08, 'finite end ~ B/2');
});

test('EM-010', 'Solenoid soft-iron core amplifies B by illustrative muR', () => {
  const air = computeSolenoidB({ I: 2, N: 200, length: 0.2, softIronCore: false });
  const iron = computeSolenoidB({ I: 2, N: 200, length: 0.2, softIronCore: true, muR: 200 });
  approx(iron.B_center / air.B_center, 200, 1e-12);
});

// S2: Force, Parallel Wires, Moving Charge
test('EM-011', 'Wire force F = BIl sin θ boundary angles', () => {
  approx(computeWireForce({ B: 0.5, I: 4, L: 0.2, angleDeg: 90 }).F, 0.4, 1e-12);
  approx(computeWireForce({ B: 0.5, I: 4, L: 0.2, angleDeg: 30 }).F, 0.2, 1e-12);
  const p = computeWireForce({ B: 0.5, I: 4, L: 0.2, angleDeg: 0 });
  assert.equal(p.F, 0);
  assert.equal(p.isParallel, true);
});

test('EM-012', 'Parallel wires attract (same dir) and repel (opposite)', () => {
  const same = computeParallelWires({ I1: 5, I2: 8, d: 0.02, L: 1.0, sameDirection: true });
  const opp = computeParallelWires({ I1: 5, I2: 8, d: 0.02, L: 1.0, sameDirection: false });
  assert.equal(same.interaction, 'attract');
  assert.equal(opp.interaction, 'repel');
  approx(same.F, (MU_0 * 5 * 8) / (TWO_PI * 0.02), 1e-12);
  approx(same.F, opp.F, 1e-12);
});

test('EM-013', 'Parallel wires zero current and minD guard', () => {
  assert.equal(computeParallelWires({ I1: 0, I2: 5, d: 0.05, L: 1 }).interaction, 'zero');
  const clamped = computeParallelWires({ I1: 5, I2: 5, d: 0, L: 1 });
  assert.equal(clamped.inModelRange, false);
  assert.equal(clamped.d, 0.01);
});

test('EM-014', 'Moving charge F = BQv sin θ and B=0 infinity radius guard', () => {
  const c = computeChargeForce({ B: 0.1, Q: 1.6e-19, v: 1e6, angleDeg: 90, m: 9.11e-31 });
  approx(c.F, 1.6e-14, 1e-12);
  approx(c.radius, (9.11e-31 * 1e6) / (1.6e-19 * 0.1), 1e-10);
  const zeroB = computeChargeForce({ B: 0, Q: 1.6e-19, v: 1e6, angleDeg: 90 });
  assert.equal(zeroB.isStraight, true);
  assert.equal(zeroB.radius, Infinity);
});

// S3: D.C. Motor
test('EM-015', 'Simple D.C. motor torque at theta=0 is NBIA', () => {
  const s = computeMotorState({ thetaRad: 0, B: 0.25, I: 2, N: 10, A: 0.004 });
  approx(s.torque, 10 * 0.25 * 2 * 0.004, 1e-12);
  assert.equal(s.iA, 1);
  assert.equal(s.fA_sign, 1);
});

test('EM-016', 'Simple D.C. motor insulating gap opens circuit at 90 deg', () => {
  const s = computeMotorState({ thetaRad: Math.PI / 2, coilCount: 1, ringType: 'commutator' });
  assert.equal(s.inGap, true);
  assert.equal(s.openCircuit, true);
  assert.equal(s.torque, 0);
  assert.equal(s.deadSpot, true);
});

test('EM-017', 'Commutator keeps torque positive past 90 deg; slip ring reverses', () => {
  const theta = (135 * Math.PI) / 180;
  const comm = computeMotorState({ thetaRad: theta, ringType: 'commutator', coilCount: 1 });
  const slip = computeMotorState({ thetaRad: theta, ringType: 'slip', coilCount: 1 });
  assert.equal(comm.swapped, true);
  assert.ok(comm.torque > 0, 'commutator must keep positive CW torque');
  assert.ok(slip.torque < 0, 'slip ring must reverse torque past 90 deg');
  assert.equal(slip.modeNote, 'torque_reversed');
});

test('EM-018', 'Battery reversal vs poles swap vs both', () => {
  const base = computeMotorState({ thetaRad: 0 });
  const revBat = computeMotorState({ thetaRad: 0, batteryReversed: true });
  const revPole = computeMotorState({ thetaRad: 0, polesSwapped: true });
  const revBoth = computeMotorState({ thetaRad: 0, batteryReversed: true, polesSwapped: true });
  approx(revBat.torque, -base.torque, 1e-12);
  approx(revPole.torque, -base.torque, 1e-12);
  approx(revBoth.torque, base.torque, 1e-12);
});

test('EM-019', 'Motor B=0 and switch open give zero torque', () => {
  assert.equal(computeMotorState({ thetaRad: 0, magnetEnabled: false }).torque, 0);
  assert.equal(computeMotorState({ thetaRad: 0, circuitClosed: false }).torque, 0);
});

test('EM-020', 'Curved radial poles + 6 coils dramatically lowers torque ripple', () => {
  const simple = sampleMotorTorqueCurve({ poleType: 'flat', coilCount: 1, ringType: 'commutator' });
  const practical = sampleMotorTorqueCurve({ poleType: 'curved', coilCount: 6, ringType: 'commutator' });
  assert.ok(practical.avgTorque > simple.avgTorque, 'practical avg torque > simple');
  assert.ok(practical.ripplePct < simple.ripplePct * 0.4, `expected lower ripple: ${practical.ripplePct} vs ${simple.ripplePct}`);
  assert.ok(practical.minTorque > 0, '6-coil commutator eliminates zero-torque dead spot');
});

test('EM-021', 'Motor soft-iron core boosts torque consistently', () => {
  const air = computeMotorState({ thetaRad: 0, softIronCore: false });
  const iron = computeMotorState({ thetaRad: 0, softIronCore: true, ironBoost: 2.5 });
  approx(iron.torque / air.torque, 2.5, 1e-12);
});

test('EM-022', 'Motor optional back e.m.f. reduces armature current with speed', () => {
  const stall = computeMotorState({ thetaRad: 0, backEmfEnabled: true, omegaRadS: 0, supplyV: 12, R_arm: 4 });
  const fast = computeMotorState({ thetaRad: 0, backEmfEnabled: true, omegaRadS: 50, supplyV: 12, R_arm: 4, kE: 0.08 });
  approx(stall.I_eff, 3.0, 1e-12);
  assert.ok(fast.I_eff < stall.I_eff);
  assert.ok(fast.backEmf > 0);
});

// S4: A.C. / D.C. Generator
test('EM-023', 'Generator flux-emf 90 deg phase quadrature (exact Faraday minus sign)', () => {
  const s0 = computeGeneratorState({ thetaRad: 0, omegaRadS: TWO_PI, B: 0.25, N: 20, A: 0.004 });
  const s90 = computeGeneratorState({ thetaRad: Math.PI / 2, omegaRadS: TWO_PI, B: 0.25, N: 20, A: 0.004 });
  assert.equal(s0.flux, 0);
  approx(s0.emfOut, -s0.emfPeak, 1e-12);
  assert.equal(s0.iA_sign, -1);
  approx(s90.flux, s90.fluxMax, 1e-12);
  assert.equal(s90.emfOut, 0);
});

test('EM-024', 'Generator omega×2 doubles BOTH amplitude and frequency', () => {
  const g1 = computeGeneratorState({ thetaRad: 0, omegaRadS: TWO_PI * 1 });
  const g2 = computeGeneratorState({ thetaRad: 0, omegaRadS: TWO_PI * 2 });
  approx(g2.emfPeak / g1.emfPeak, 2.0, 1e-12);
  approx(g2.freqHz / g1.freqHz, 2.0, 1e-12);
});

test('EM-025', 'A.C. generator V_rms = V_0 / sqrt(2) matches numerical RMS', () => {
  const params = { omegaRadS: TWO_PI * 2, B: 0.3, N: 25, A: 0.004, ringType: 'slip', poleType: 'flat' };
  const s = computeGeneratorState(params);
  approx(s.emfRms, s.emfPeak / Math.SQRT2, 1e-12);
  const wave = sampleGeneratorWaveforms(params, 2, 400);
  approx(wave.numericRms, s.emfRms, 1e-3);
});

test('EM-026', 'D.C. generator rectifies output non-negative; multi-coil smooths', () => {
  const dc1 = sampleGeneratorWaveforms({ ringType: 'commutator', coilCount: 1, poleType: 'flat' }, 1, 180);
  assert.ok(dc1.points.every((p) => p.emfOut >= 0));
  const dc6 = sampleGeneratorWaveforms({ ringType: 'commutator', coilCount: 6, poleType: 'curved' }, 1, 180);
  const min6 = Math.min(...dc6.points.map((p) => p.emfOut));
  assert.ok(min6 > 0.5 * Math.max(...dc6.points.map((p) => p.emfOut)), '6-coil DC smoothed');
});

test('EM-027', 'Lenz braking torque satisfies exact energy conservation T_lenz * ω = P_elec', () => {
  const open = computeGeneratorState({ thetaRad: 0, loadConnected: false });
  assert.equal(open.I_ind, 0);
  assert.equal(open.lenzTorque, 0);
  const loaded = computeGeneratorState({ thetaRad: 0, omegaRadS: 10, loadConnected: true, R_load: 8, R_coil: 2 });
  approx(loaded.lenzTorque * loaded.omegaRadS, loaded.P_elec, 1e-12);
  approx(loaded.P_load + loaded.P_loss_coil, loaded.P_elec, 1e-12);
  // Lenz force opposes Side A upward motion (+Y) => negative (-Y)
  assert.equal(loaded.fLenzA_sign, -1);
});

// S5: Eddy, Transformer, High-Voltage Grid
test('EM-028', 'Laminated core suppresses eddy losses by 1/N^2 factor', () => {
  const e = computeEddyComparison({ B: 0.5, f: 50, laminated: true, lamCount: 20 });
  approx(e.P_solid / e.P_laminated, 400, 1e-12);
  const e2 = computeEddyComparison({ B: 0.5, f: 100, laminated: false });
  approx(e2.P_solid / e.P_solid, 4, 1e-12);
});

test('EM-029', 'Transformer Vs/Vp = Ns/Np (step-down and step-up)', () => {
  const down = computeTransformer({ Vp: 220, Np: 1000, Ns: 50, R_load: 11, efficiency: 0.96, coreType: 'laminated' });
  approx(down.Vs, 11, 1e-12);
  assert.equal(down.kind, 'step_down');
  approx(down.P_out, 11, 1e-12);
  approx(down.P_in, 11 / 0.96, 1e-12);
  const up = computeTransformer({ Vp: 220, Np: 100, Ns: 500, R_load: 1000 });
  approx(up.Vs, 1100, 1e-12);
  assert.equal(up.kind, 'step_up');
});

test('EM-030', 'Transformer solid core drops efficiency due to eddy currents', () => {
  const lam = computeTransformer({ coreType: 'laminated', efficiency: 0.96 });
  const sol = computeTransformer({ coreType: 'solid', efficiency: 0.96 });
  assert.ok(sol.P_loss > lam.P_loss);
  assert.ok(sol.efficiency < lam.efficiency);
});

test('EM-031', 'High-voltage transmission: V×10 -> P_loss÷100', () => {
  const lo = computeGridTransmission({ P_gen: 1e6, V_trans: 10e3, R_cable: 2 });
  const hi = computeGridTransmission({ P_gen: 1e6, V_trans: 100e3, R_cable: 2 });
  approx(lo.I_line, 100, 1e-12);
  approx(lo.P_loss, 20000, 1e-12);
  approx(hi.P_loss, 200, 1e-12);
  approx(lo.P_loss / hi.P_loss, 100, 1e-12);
});

test('EM-032', 'Grid V_trans=0 safely guards Infinity without NaN', () => {
  const z = computeGridTransmission({ P_gen: 1e6, V_trans: 0, R_cable: 2 });
  assert.equal(z.overloaded, true);
  assert.equal(z.P_delivered, 0);
  assert.equal(z.lossPct, 100);
});

// Cross-check angle wrap and symmetry
test('EM-033', 'Motor angle wraps cleanly across negative and >2π angles', () => {
  const a = computeMotorState({ thetaRad: -Math.PI / 4 });
  const b = computeMotorState({ thetaRad: (7 * Math.PI) / 4 });
  approx(a.torque, b.torque, 1e-12);
  approx(a.thetaDeg, b.thetaDeg, 1e-9);
});

test('EM-034', 'Generator angle wraps cleanly across negative and >2π angles', () => {
  const a = computeGeneratorState({ thetaRad: -Math.PI / 6 });
  const b = computeGeneratorState({ thetaRad: (11 * Math.PI) / 6 });
  approx(a.emfOut, b.emfOut, 1e-12);
  approx(a.flux, b.flux, 1e-12);
});

test('EM-035', 'Generator omega=0 produces zero e.m.f. and finite outputs', () => {
  const s = computeGeneratorState({ thetaRad: 0, omegaRadS: 0 });
  assert.equal(s.emfOut, 0);
  assert.equal(s.lenzTorque, 0);
  assert.equal(s.periodSec, Infinity);
});

test('EM-036', 'Motor torque curve with slip ring averages to 0 over full 360 deg', () => {
  const slip = sampleMotorTorqueCurve({ ringType: 'slip', poleType: 'flat', coilCount: 1 }, 360);
  assert.ok(Math.abs(slip.avgTorque) < 1e-9, `expected ~0 avg torque, got ${slip.avgTorque}`);
});

test('EM-037', 'Solenoid iron-core B_end equals 0.5 * B_center (SSOT with sampleAxialB)', () => {
  const sol = computeSolenoidB({ I: 4, N: 200, length: 0.2, softIronCore: true });
  approx(sol.B_end, 0.5 * sol.B_center, 1e-12);
  approx(sol.B_end_air, 0.5 * sol.B_air, 1e-12);
});

test('EM-038', 'Generator polesSwapped flips flux, emfCoil, and iA_sign while keeping Lenz force opposing motion', () => {
  const nrm = computeGeneratorState({ thetaRad: 0.3, polesSwapped: false, loadConnected: true });
  const swp = computeGeneratorState({ thetaRad: 0.3, polesSwapped: true, loadConnected: true });
  approx(swp.flux, -nrm.flux, 1e-12);
  approx(swp.emfCoil, -nrm.emfCoil, 1e-12);
  assert.equal(swp.iA_sign, -nrm.iA_sign);
  assert.equal(swp.fLenzA_sign, -1);
});

test('EM-039', 'Motor zero current or zero B yields iA=0 and fA_sign=0', () => {
  const zeroI = computeMotorState({ thetaRad: 0, I: 0 });
  assert.equal(zeroI.iA, 0);
  assert.equal(zeroI.fA_sign, 0);
  assert.equal(zeroI.torque, 0);
  const zeroB = computeMotorState({ thetaRad: 0, B: 0 });
  assert.equal(zeroB.fA_sign, 0);
  assert.equal(zeroB.torque, 0);
  assert.equal(zeroB.modeNote, 'no_field');
});

test('EM-040', 'Generator curved pole mode flags fluxIsApprox true', () => {
  const flat = computeGeneratorState({ poleType: 'flat' });
  const curved = computeGeneratorState({ poleType: 'curved' });
  assert.equal(flat.fluxIsApprox, false);
  assert.equal(curved.fluxIsApprox, true);
});

test('EM-041', 'Direct leads have no insulating gap at 90 deg and flag twisted wires past 150 deg', () => {
  const at90 = computeMotorState({ thetaRad: Math.PI / 2, coilCount: 1, ringType: 'direct' });
  assert.equal(at90.inGap, false);
  assert.equal(at90.openCircuit, false);
  const at135 = computeMotorState({ thetaRad: (135 * Math.PI) / 180, coilCount: 1, ringType: 'direct' });
  assert.ok(at135.torque < 0, 'direct leads reverse torque past 90 deg');
  assert.equal(at135.wiresTwisted, false);
  assert.equal(at135.modeNote, 'direct_brake');
  const at200 = computeMotorState({ thetaRad: (200 * Math.PI) / 180, coilCount: 1, ringType: 'direct' });
  assert.equal(at200.wiresTwisted, true);
  assert.equal(at200.modeNote, 'direct_twisted');
});

test('EM-042', 'Simple coil 4-turn vs 1-turn scales torque by exact 4.0x', () => {
  const t1 = computeMotorState({ thetaRad: 0, B: 0.25, I: 2, N: 1, poleType: 'flat', coilCount: 1 }).torque;
  const t4 = computeMotorState({ thetaRad: 0, B: 0.25, I: 2, N: 4, poleType: 'flat', coilCount: 1 }).torque;
  approx(t4 / t1, 4.0, 1e-12);
});

test('EM-043', 'Commutator at 105 deg swaps coil current and keeps positive CW torque', () => {
  const s105 = computeMotorState({ thetaRad: (105 * Math.PI) / 180, coilCount: 1, ringType: 'commutator' });
  assert.equal(s105.swapped, true);
  assert.equal(s105.modeNote, 'commutated');
  assert.ok(s105.torque > 0, 'commutated torque at 105 deg must remain positive CW');
});

test('EM-044', 'computeCatapultNull exact SI rNull and dense/sparse/force sides for +I vs -I', () => {
  const pos = computeCatapultNull({ B_ext: 0.25, I: 5, angleDeg: 90 });
  assert.equal(pos.hasNull, true);
  approx(pos.rNullSI, (MU_0 * 5) / (TWO_PI * 0.25), 1e-12);
  assert.equal(pos.nullSide, 'above');
  assert.equal(pos.denseSide, 'below');
  assert.equal(pos.forceDirY, 1);

  const neg = computeCatapultNull({ B_ext: 0.25, I: -5, angleDeg: 90 });
  assert.equal(neg.hasNull, true);
  approx(neg.rNullSI, pos.rNullSI, 1e-12);
  assert.equal(neg.nullSide, 'below');
  assert.equal(neg.denseSide, 'above');
  assert.equal(neg.forceDirY, -1);
});

test('EM-045', 'computeCatapultNull returns no null at angleDeg 0 or 180', () => {
  const a0 = computeCatapultNull({ B_ext: 0.25, I: 5, angleDeg: 0 });
  assert.equal(a0.hasNull, false);
  assert.equal(a0.forceDirY, 0);
  const a180 = computeCatapultNull({ B_ext: 0.25, I: 5, angleDeg: 180 });
  assert.equal(a180.hasNull, false);
  assert.equal(a180.forceDirY, 0);
});

test('EM-046', 'computeCatapultField vanishes identically at (0, k_vis/B_vis) and intensifies below', () => {
  const fNull = computeCatapultField({ B_vis: 1.0, k_vis: 0.45, x: 0, y: 0.45 });
  assert.ok(fNull.Bmag < 1e-12, `expected zero at null point, got ${fNull.Bmag}`);
  const fAbove = computeCatapultField({ B_vis: 1.0, k_vis: 0.45, x: 0, y: 0.25 });
  const fBelow = computeCatapultField({ B_vis: 1.0, k_vis: 0.45, x: 0, y: -0.25 });
  assert.ok(fBelow.Bx > 1.0 && fAbove.Bx < 1.0, `expected Bx below > 1 > Bx above, got ${fBelow.Bx}, ${fAbove.Bx}`);
});

test('EM-047', 'computeCatapultField reverses dense/sparse sides when k_vis < 0', () => {
  const fNull = computeCatapultField({ B_vis: 1.0, k_vis: -0.45, x: 0, y: -0.45 });
  assert.ok(fNull.Bmag < 1e-12, `expected zero at negative null point, got ${fNull.Bmag}`);
  const fAbove = computeCatapultField({ B_vis: 1.0, k_vis: -0.45, x: 0, y: 0.25 });
  const fBelow = computeCatapultField({ B_vis: 1.0, k_vis: -0.45, x: 0, y: -0.25 });
  assert.ok(fAbove.Bx > 1.0 && fBelow.Bx < 1.0);
});

test('EM-048', 'checkNumericAnswer handles T/mT/uT conversion, tolerance, bad units, and NaN', () => {
  assert.equal(checkNumericAnswer(1.2e-5, '1.2e-5', 'T', 'B').ok, true);
  assert.equal(checkNumericAnswer(1.2e-5, '0.012', 'mT', 'B').ok, true);
  assert.equal(checkNumericAnswer(1.2e-5, '12', 'μT', 'B').ok, true);
  assert.equal(checkNumericAnswer(1.2e-5, '12.1', 'μT', 'B').ok, true);
  assert.equal(checkNumericAnswer(1.2e-5, '15', 'μT', 'B').reason, 'tolerance');
  assert.equal(checkNumericAnswer(1.2e-5, '12', 'V', 'B').reason, 'unit');
  assert.equal(checkNumericAnswer(1.2e-5, 'abc', 'μT', 'B').reason, 'nan');
});

test('EM-049', 'computeSolenoidB scales inversely with variable length and end ≈ B/2', () => {
  const s1 = computeSolenoidB({ I: 2, N: 200, length: 0.20, softIronCore: false });
  const s2 = computeSolenoidB({ I: 2, N: 200, length: 0.40, softIronCore: false });
  approx(s1.B_center / s2.B_center, 2.0, 1e-12);
  approx(s2.B_end, 0.5 * s2.B_center, 1e-12);
});

test('EM-050', 'computeStraightWireB quick-action ratio identities (I×2 -> B×2, r×2 -> B÷2)', () => {
  const base = computeStraightWireB({ I: 2, r: 0.04 });
  const i2 = computeStraightWireB({ I: 4, r: 0.04 });
  const r2 = computeStraightWireB({ I: 2, r: 0.08 });
  approx(i2.B / base.B, 2.0, 1e-12);
  approx(r2.B / base.B, 0.5, 1e-12);
});

test('EM-051', 'computeChargeForce oblique decomposition & formatAutoPrefix pN/fN', () => {
  const c90 = computeChargeForce({ B: 0.25, angleDeg: 90 });
  const c30 = computeChargeForce({ B: 0.25, angleDeg: 30 });
  const c150 = computeChargeForce({ B: 0.25, angleDeg: 150 });
  approx(c30.F, 0.5 * c90.F, 1e-12);
  approx(c150.F, 0.5 * c90.F, 1e-12);
  approx(c30.vPerp, c30.v * 0.5, 1e-6);
  approx(c30.vParallel, c30.v * Math.cos(Math.PI / 6), 1e-6);
  approx(c150.vParallel, -c30.vParallel, 1e-6);
  assert.equal(formatAutoPrefix(1.6e-14, 'N', 3), '16.0 fN');
  assert.equal(formatAutoPrefix(2.5e-11, 'N', 3), '25.0 pN');
});

test('EM-052', 'Signed B-field & current reversals across wire force, catapult null & field', () => {
  const posBposI = computeWireForce({ B: 0.5, I: 4, L: 0.2, angleDeg: 90 });
  const posBnegI = computeWireForce({ B: 0.5, I: -4, L: 0.2, angleDeg: 90 });
  const negBposI = computeWireForce({ B: -0.5, I: 4, L: 0.2, angleDeg: 90 });
  const negBnegI = computeWireForce({ B: -0.5, I: -4, L: 0.2, angleDeg: 90 });
  const zeroB = computeWireForce({ B: 0, I: 4, L: 0.2, angleDeg: 90 });

  assert.equal(posBposI.directionSign, 1);
  assert.equal(posBnegI.directionSign, -1);
  assert.equal(negBposI.directionSign, -1);
  assert.equal(negBnegI.directionSign, 1);
  assert.equal(zeroB.F, 0);
  assert.equal(zeroB.directionSign, 0);

  const nPP = computeCatapultNull({ B_ext: 0.5, I: 4, angleDeg: 90 });
  const nPN = computeCatapultNull({ B_ext: 0.5, I: -4, angleDeg: 90 });
  const nNP = computeCatapultNull({ B_ext: -0.5, I: 4, angleDeg: 90 });
  const nNN = computeCatapultNull({ B_ext: -0.5, I: -4, angleDeg: 90 });
  const n0 = computeCatapultNull({ B_ext: 0, I: 4, angleDeg: 90 });

  assert.equal(nPP.forceDirY, 1);
  assert.equal(nPP.denseSide, 'below');
  assert.equal(nPN.forceDirY, -1);
  assert.equal(nPN.denseSide, 'above');
  assert.equal(nNP.forceDirY, -1);
  assert.equal(nNP.denseSide, 'above');
  assert.equal(nNN.forceDirY, 1);
  assert.equal(nNN.denseSide, 'below');
  assert.equal(n0.hasNull, false);

  const fNP = computeCatapultField({ B_vis: -1.0, k_vis: 0.4, x: 0, y: 0.4 });
  const fNP_below = computeCatapultField({ B_vis: -1.0, k_vis: 0.4, x: 0, y: -0.4 });
  assert.ok(fNP.Bx < -1.0, 'Negative B + positive I must reinforce negatively above wire');
  approx(fNP_below.Bx, 0, 1e-12);
});

test('EM-053', 'Transformer D.C. steady state outputs zero Vs and zero eddy loss; transient pulse induces Vs', () => {
  const dcSteady = computeTransformer({ Vp: 220, Np: 1000, Ns: 50, sourceType: 'dc', transientPulse: 0 });
  assert.equal(dcSteady.dcSteadyZero, true);
  assert.equal(dcSteady.Vs, 0);
  assert.equal(dcSteady.Is, 0);
  assert.equal(dcSteady.Ip, 0);
  const dcEddy = computeEddyComparison({ B: 0.5, f: 50, laminated: false, sourceType: 'dc' });
  assert.equal(dcEddy.P_active, 0);
  assert.equal(dcEddy.P_solid, 100);
  const dcPulse = computeTransformer({ Vp: 220, Np: 1000, Ns: 50, sourceType: 'dc', transientPulse: 0.8 });
  assert.equal(dcPulse.dcSteadyZero, false);
  approx(dcPulse.Vs, 11 * 0.8, 1e-12);
  assert.ok(dcPulse.Is > 0);
});

test('EM-054', 'Transformer open-circuit secondary preserves Vs while Is, Ip, and P_out are zero', () => {
  const oc = computeTransformer({ Vp: 220, Np: 1000, Ns: 50, loadConnected: false });
  approx(oc.Vs, 11, 1e-12);
  assert.equal(oc.Is, 0);
  assert.equal(oc.P_out, 0);
  assert.equal(oc.P_in, 0);
  assert.equal(oc.Ip, 0);
});

test('EM-055', 'All 4 transformer loss factors reduce efficiency; leakage lowers Vs', () => {
  const opt = computeTransformer({ Vp: 220, Np: 1000, Ns: 50, coreType: 'laminated', copperThick: true, fluxClosed: true, softIron: true });
  approx(opt.efficiency, 0.96, 1e-12);
  approx(opt.lossBreakdown.eddyPct + opt.lossBreakdown.copperPct + opt.lossBreakdown.leakagePct + opt.lossBreakdown.hysteresisPct, 4.0, 1e-12);
  const leak = computeTransformer({ Vp: 220, Np: 1000, Ns: 50, fluxClosed: false });
  approx(leak.Vs, 11 * 0.82, 1e-12);
  assert.ok(leak.efficiency < opt.efficiency);
  const thin = computeTransformer({ copperThick: false });
  const hard = computeTransformer({ softIron: false });
  assert.ok(thin.efficiency < opt.efficiency);
  assert.ok(hard.efficiency < opt.efficiency);
  const worst = computeTransformer({ coreType: 'solid', copperThick: false, fluxClosed: false, softIron: false });
  approx(worst.efficiency, 0.57, 1e-12);
});

test('EM-056', 'Non-ideal transformer Ip accounts for efficiency and checkNumericAnswer supports I (A/mA)', () => {
  // Vp=220, Np=1000, Ns=100 -> Vs=22 V; R_load=11 -> Is=2.0 A, P_out=44 W; eff=0.80 -> P_in=55 W -> Ip=0.25 A
  const tx = computeTransformer({ Vp: 220, Np: 1000, Ns: 100, R_load: 11, efficiency: 0.80, coreType: 'laminated' });
  approx(tx.Vs, 22, 1e-12);
  approx(tx.Is, 2.0, 1e-12);
  approx(tx.idealIp, 0.20, 1e-12);
  approx(tx.Ip, 0.25, 1e-12);
  assert.equal(checkNumericAnswer(0.25, '0.25', 'A', 'I', 0.015).ok, true);
  assert.equal(checkNumericAnswer(0.25, '250', 'mA', 'I', 0.015).ok, true);
  assert.equal(checkNumericAnswer(0.25, '0.20', 'A', 'I', 0.015).ok, false);
});

test('EM-057', 'Practical 6-coil uncommutated torque crosses zero at 15 deg and flags reversal at 45/90 deg', () => {
  const s15 = computeMotorState({ thetaRad: (15 * Math.PI) / 180, B: 0.25, I: 2, N: 60, poleType: 'curved', ringType: 'slip', coilCount: 6, softIronCore: true });
  const s45 = computeMotorState({ thetaRad: (45 * Math.PI) / 180, B: 0.25, I: 2, N: 60, poleType: 'curved', ringType: 'slip', coilCount: 6, softIronCore: true });
  const s90 = computeMotorState({ thetaRad: (90 * Math.PI) / 180, B: 0.25, I: 2, N: 60, poleType: 'curved', ringType: 'slip', coilCount: 6, softIronCore: true });
  const d45 = computeMotorState({ thetaRad: (45 * Math.PI) / 180, B: 0.25, I: 2, N: 60, poleType: 'curved', ringType: 'direct', coilCount: 6, softIronCore: true });
  approx(s15.torque_mNm, 0, 1e-6);
  approx(s45.torque_mNm, -100, 1e-6);
  approx(s90.torque_mNm, -250, 1e-6);
  assert.equal(s45.modeNote, 'torque_reversed');
  assert.equal(s90.modeNote, 'torque_reversed');
  assert.equal(d45.modeNote, 'direct_brake');
  // Simple single-coil slip ring still flips at 90 deg
  const simple45 = computeMotorState({ thetaRad: (45 * Math.PI) / 180, B: 0.25, I: 2, N: 4, poleType: 'flat', ringType: 'slip', coilCount: 1 });
  assert.equal(simple45.modeNote, 'oscillating');
});

test('EM-058', 'Back e.m.f. derives supplyV = I * R_arm when omitted while keeping explicit supplyV', () => {
  const stall = computeMotorState({ thetaRad: 0, I: 2.0, backEmfEnabled: true, omegaRadS: 0, R_arm: 4.0 });
  approx(stall.supplyV, 8.0, 1e-12);
  approx(stall.I_eff, 2.0, 1e-12);
  const run = computeMotorState({ thetaRad: 0, I: 2.0, backEmfEnabled: true, omegaRadS: 20, R_arm: 4.0, kE: 0.08 });
  assert.ok(run.I_eff < 2.0 && run.I_eff > 0);
  const explicit = computeMotorState({ thetaRad: 0, I: 2.0, backEmfEnabled: true, omegaRadS: 0, supplyV: 12, R_arm: 4.0 });
  approx(explicit.I_eff, 3.0, 1e-12);
});

test('EM-059', 'Practical curved-pole generator flags fluxIsApprox while simple generator keeps exact quadrature', () => {
  const simple0 = computeGeneratorState({ thetaRad: 0, poleType: 'flat', coilCount: 1, ringType: 'slip' });
  const simple90 = computeGeneratorState({ thetaRad: Math.PI / 2, poleType: 'flat', coilCount: 1, ringType: 'slip' });
  assert.equal(simple0.fluxIsApprox, false);
  approx(simple0.flux, 0, 1e-12);
  assert.ok(Math.abs(simple0.emfOut) > 0);
  approx(simple90.emfOut, 0, 1e-12);
  const prac45 = computeGeneratorState({ thetaRad: Math.PI / 4, poleType: 'curved', coilCount: 6, ringType: 'slip' });
  assert.equal(prac45.fluxIsApprox, true);
});

test('EM-060', 'sampleMotorTorqueCurve returns null ripple on reversing/zero torque and keeps CCW commutated numeric', () => {
  const base = { B: 0.25, I: 2.0, N: 60, poleType: 'curved', coilCount: 6, softIronCore: true };
  const cw = sampleMotorTorqueCurve({ ...base, ringType: 'commutator' }, 72);
  assert.ok(cw.minTorque >= 0 && cw.maxTorque > 0);
  assert.equal(cw.reversesSign, false);
  assert.equal(cw.hasTorque, true);
  assert.ok(typeof cw.ripplePct === 'number' && cw.ripplePct > 0);

  const ccw = sampleMotorTorqueCurve({ ...base, ringType: 'commutator', batteryReversed: true }, 72);
  assert.ok(ccw.minTorque < 0 && ccw.maxTorque <= 0);
  assert.equal(ccw.reversesSign, false);
  assert.equal(ccw.hasTorque, true);
  approx(ccw.ripplePct, cw.ripplePct, 1e-9);

  for (const ringType of ['slip', 'direct']) {
    const simpleRev = sampleMotorTorqueCurve({ B: 0.25, I: 2.0, N: 4, poleType: 'flat', coilCount: 1, ringType }, 72);
    assert.equal(simpleRev.reversesSign, true);
    assert.equal(simpleRev.hasTorque, true);
    assert.equal(simpleRev.ripplePct, null);

    const pracRev = sampleMotorTorqueCurve({ ...base, ringType }, 72);
    assert.equal(pracRev.reversesSign, true);
    assert.equal(pracRev.hasTorque, true);
    assert.equal(pracRev.ripplePct, null);
  }

  const offSwitch = sampleMotorTorqueCurve({ ...base, ringType: 'commutator', circuitClosed: false }, 72);
  assert.equal(offSwitch.hasTorque, false);
  assert.equal(offSwitch.reversesSign, false);
  assert.equal(offSwitch.ripplePct, null);

  const offB = sampleMotorTorqueCurve({ ...base, ringType: 'commutator', magnetEnabled: false }, 72);
  assert.equal(offB.hasTorque, false);
  assert.equal(offB.reversesSign, false);
  assert.equal(offB.ripplePct, null);
});

test('EM-061', 'computeParallelWires exposes symmetric B2at1, equal Newton-3 forces, and unequalCurrents flag', () => {
  const unq = computeParallelWires({ I1: 6, I2: 2, d: 0.04, L: 0.5, sameDirection: true });
  approx(unq.B1at2, 3 * unq.B2at1, 1e-12);
  approx(unq.B1at2 * 2 * 0.5, unq.F, 1e-12);
  approx(unq.B2at1 * 6 * 0.5, unq.F, 1e-12);
  assert.equal(unq.unequalCurrents, true);

  const eq = computeParallelWires({ I1: 4, I2: 4, d: 0.04, L: 0.5, sameDirection: false });
  approx(eq.B1at2, eq.B2at1, 1e-12);
  assert.equal(eq.unequalCurrents, false);

  const zeroOne = computeParallelWires({ I1: 4, I2: 0, d: 0.04, L: 0.5 });
  assert.equal(zeroOne.unequalCurrents, false);
  assert.equal(zeroOne.B2at1, 0);
});

console.log(`\nALL ${passed}/61 EM PHYSICS SSOT TESTS PASSED`);
