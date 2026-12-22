---
name: motor-v2-pbr-physics-pipeline
description: Project-specific 3D Real Motor V2 procedural PBR geometry, cutaway exterior pairing, exploded view, and HKDSE electromagnetic physics SSOT contract (Route A — native ESM + vendored Three.js r169).
---
# 3D Real Motor V2 — Procedural PBR & Physics SSOT Pipeline (Route A)

> **Status**: Skeleton initialized. Complete all `[TO BE LOCKED AT STAGE 1 STOP POINT 1]` sections once the topic brief is provided and approved by the human reviewer.

## 1. Curriculum & Physics SSOT (`src/motorPhysics.js`)

- **Rendering Tier**: Hybrid (3D procedural PBR motor assembly + synchronized 2D cross-section & waveform graphs).
- **Three-Layer Separation**:
  - Official EDB / HKEAA HKDSE Physics syllabus boundaries: `[TO BE LOCKED AT STAGE 1 STOP POINT 1]`
  - Uni+ Teaching Standards (bilingual `zh-HK`/`en`, P1–P8 presets, 1M/1A marking points): `[TO BE LOCKED AT STAGE 1 STOP POINT 1]`
  - Model Assumptions (e.g., ideal vs real losses, uniform vs radial magnetic field, back e.m.f. / armature reaction extension labeling): `[TO BE LOCKED AT STAGE 1 STOP POINT 1]`
- **Core Formulas & `PRECISION_POLICY`**:
  - Full IEEE-754 precision internally; display rounded to `3 sf` with official SI notation (`m s⁻¹`, `N m`, `T`, `A`, `V`, `W`).
  - Degenerate/boundary guards: `B = 0`, `I = 0`, `θ = 90° / 270°`, insulating gap open circuit, zero torque, stall condition `[TO BE LOCKED AT STAGE 1 STOP POINT 1]`.

## 2. Procedural 3D Assembly & `CUTAWAY_PAIR_MAP` (`src/motorScene3d.js`)

Use vendored Three.js r169 (`vendor/three/`) with `RoomEnvironment` IBL and procedural Canvas/PBR textures (skills: `threejs-procedural-geometry`, `threejs-procedural-materials`, `threejs-lighting-and-gi`, `exploded-view`). Keep `GLTFLoader` available for optional external `.glb` additions (e.g., `assets/models/fleming-left.glb`).

Planned semantic mesh groups (to finalize at Stop Point 1):
- **Stator Housing & Exterior Shell (`CUTAWAY_PAIR_MAP`)**: `[TO BE LOCKED AT STAGE 1 STOP POINT 1]` — closed `*_Front` exterior shells hidden cleanly in Cutaway mode and visible with zero gaps in Exterior mode.
- **Curved Stator Poles (N/S) & Radial Flux Guides**: `[TO BE LOCKED AT STAGE 1 STOP POINT 1]`
- **Rotor / Armature (Laminated Silicon-Steel Core, Multi-Slot Copper Enamel Coils, Shaft & Bearings)**: `[TO BE LOCKED AT STAGE 1 STOP POINT 1]`
- **Commutator (Split-Ring / Multi-Segment) & Spring-Loaded Carbon Brush Rig**: `[TO BE LOCKED AT STAGE 1 STOP POINT 1]`
- **3D Force/Field/Current Overlays & `fleming-left.glb` Alignment**: `[TO BE LOCKED AT STAGE 1 STOP POINT 1]`

## 3. Material & State Safety Contracts

- Save `{ transparent, opacity, depthWrite, colorHex }` in a `WeakMap` before any X-Ray / Ghost override and restore cleanly on mode/stage switch and `resetAll()`.
- Enable `THREE.DoubleSide` on open cutaway bowls; share exact explode vectors across linked rotor/coil/commutator sub-assemblies.
- Capture base local transforms (`anatBasePos` / `basePos`) once on creation and compose dynamic explode/vibration offsets on top of base values.
- Decouple flowing current/flux particle `pulseTime` from armature rotation clock; drive camera flights via monotonic `performance.now()`.
- Expose read-only inspection APIs: `window.__sim`, `window.__app = { renderer }`, and `window.__ready = true`.

## 4. MicroStage Views & Interactive Controls

- Macro ↔ Micro transitions (e.g., motor housing ↔ commutator/brush contact arc ↔ electromagnetic slot cross-section): `[TO BE LOCKED AT STAGE 1 STOP POINT 1]`.
- P1–P8 teaching presets (`Predict → Manipulate → Observe → Explain → Apply`): `[TO BE LOCKED AT STAGE 1 STOP POINT 1]`.
