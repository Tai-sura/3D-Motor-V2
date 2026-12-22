---
name: motor-v2-pbr-physics-pipeline
description: Locked 3D Real Motor V2 procedural PBR geometry, cutaway exterior pairing, exploded view, and HKDSE E&M physics SSOT contract (Route A — native ESM + vendored Three.js r169).
---
# 3D Real Motor V2 — Procedural PBR & HKDSE E&M Physics SSOT Pipeline (Route A)

> **Status**: Locked at Stage 1 STOP POINT 1 (2026-12-22). Covers HKDSE Physics E&M Overview (`S0`–`S5`), flagship analyzable 3D Motor (`S3`) & A.C./D.C. Generator (`S4`).

## 1. Curriculum & Physics SSOT (`src/emPhysics.js`)

- **Rendering Tier**: Hybrid (procedural PBR Three.js 3D stages + synchronized equal-aspect 2D cross-section & digital oscilloscope Canvas panels).
- **Three-Layer Separation**:
  - **Official EDB / HKEAA Core (`DSE 必修`)**: `B = μ₀I/(2πr)`, `B = μ₀NI/l`, `F = BIl sin θ`, parallel current-carrying wires mutual force, `τ = NBIA cos θ`, simple D.C. motor, `F = BQv sin θ`, `Φ = BA cos θ`, Faraday's law `ε = −N ΔΦ/Δt`, Lenz's law, simple A.C./D.C. generators, eddy currents, sinusoidal `V_rms = V₀/√2`, transformer `V_s/V_p = N_s/N_p` (copper + eddy losses), high-voltage transmission `P_loss = I²R`.
  - **Excluded 2016+ Items (Do NOT teach as Core)**: Hall voltage formula `V_H = BI/(nQt)`, drift velocity `I = nAvQ`, moving-coil galvanometer structure, Ampère's law derivation, CRO internal structure, non-sinusoidal r.m.s.
  - **Engineering & Extension (`實務工程／延伸註解`)**: Curved pole shoes (radial B-field), laminated silicon-steel slotted rotor core, multi-slot drum windings, multi-segment mica-insulated commutator, spring-loaded carbon brushes, back e.m.f. & load torque-speed note.
  - **Model Assumptions (`模型假設`)**: Ideal infinite wire/solenoid, `μ_r = 200` (solenoid core illustration) vs `ironBoost = 2.5` (motor pole-gap flux illustration), classical `1/N²` eddy-lamination loss scaling, lossless bearings unless stated.
- **`PRECISION_POLICY`**: Full IEEE-754 precision internally; display rounded to **`3 sf`** via `formatSigFigs` / `formatSI` with official SI spacing (`m s⁻¹`, `N m`, `T`, `Wb`, `V`, `A`, `W`, `g = 9.81 m s⁻²`).
- **Right-Handed 3D Coordinate Convention**: `+X` right (`B = N → S`), `+Y` up, `+Z` out of page toward viewer (`⊙`). Increasing coil angle `θ` rotates **clockwise** from `+Z`. At `θ = 0°` coil plane is horizontal (flux `Φ = 0`, torque `τ` MAX, induced e.m.f. `|ε|` MAX).

## 2. Unified Vector Color Language

| Quantity | Hex | Usage |
|---|---|---|
| Magnetic Field `B` | `#22d3ee` | 3D field lines, uniform/radial flux guides, probe vectors (labeled directional only) |
| Conventional Current `I` / `I_ind` | `#f59e0b` | Decoupled `pulseTime` current beads, `⊙`/`⊗` badges |
| Magnetic Force `F` | `#a855f7` | Output motor force / Lenz opposing drag force arrows, Fleming Left thumb |
| Applied Motion `v` | `#10b981` | Generator input tangential velocity arrows, Fleming Right thumb |

## 3. Flagship Machine `CUTAWAY_PAIR_MAP` & Staged Explode (`src/sceneFactory.js`)

All outer casings carry `shell: true` and are paired cleanly with `Section` local clipping (`DoubleSide`) and `WeakMap` `Xray` overrides:

| Part ID | Stage | Shell | Explode Offset | Description |
|---|---|---|---|---|
| `housing` | `0` | `true` | `[0, 1.35, 0]` | Finned cast-iron frame, mounting feet, terminal box |
| `frontShield` | `0` | `true` | `[0, 0, 1.85]` | Bolted front end-bell (`CUTAWAY` clips front half) |
| `rearShield` | `0` | `true` | `[0, 0, -1.75]` | Bolted rear end-bell |
| `fanCover` | `0` | `true` | `[0, 0, -2.55]` | Rear cooling shroud |
| `coolingFan` | `1` | `false` | `[0, 0, -1.95]` | 10-blade angled impeller |
| `frontBearing` / `rearBearing` | `1` | `false` | `[0, 0, +1.25 / -1.15]` | Steel outer/inner races + 9 balls |
| `statorPoles` | `1` | `false` | `[±1.1, 0, 0]` (internal sub-parts) | Yoke + hot-swappable Flat Magnets ↔ Curved Pole Shoes |
| `brushAssembly` | `1` | `false` | `[0, -0.55, 1.05]` | Brass brush holders, springs, graphite carbon blocks |
| `rotorCore` | `2` | `false` | `[0, 0, 0]` | Brushed steel shaft + slotted laminated silicon-steel core |
| `armatureCoils` | `2` | `false` | `[0, 0, 0]` | Hot-swappable 1-turn/4-turn coil ↔ multi-slot copper drum |
| `commutatorRig` | `2` | `false` | `[0, 0, 0.72]` | Hot-swappable split-ring / 6- / 12-seg commutator ↔ dual slip rings |
| `externalCoupling` | `1` | `false` | `[0, -0.1, 1.75]` | DC power pack + switch (S3) ↔ drive crank + filament load bulb (S4) |

- Never mirror `fleming-left.glb` for right-hand rules; use procedural 3D Right-Hand orthogonal models for S1 Grip & S4 Generator.
- Expose `window.__sim`, `window.__app = { renderer }`, and `window.__ready = true`.

## 4. P1–P8 Teaching Presets

- `P1` Straight Wire vs Solenoid (+ Soft-Iron Core)
- `P2` Parallel Current-Carrying Wires (Same Attract vs Opposite Repel)
- `P3` Simple D.C. Motor 90° Dead Spot (Commutator vs Slip-Ring Trap)
- `P4` Practical Industrial D.C. Motor (Curved Poles + Laminated Core + 6-Coil)
- `P5` A.C. Generator (Slip Rings & `Φ–ε` 90° Quadrature)
- `P6` D.C. Generator (Split-Ring Rectifier & `ω×2` Double Effect)
- `P7` Lenz's Law & Load Braking Torque (Open Circuit vs Glowing Bulb)
- `P8` Eddy Currents (Laminated Core) & High-Voltage Grid (`V×10 ⇒ P_loss÷100`)
