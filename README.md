# 3D Real Motor V2 — Interactive HKDSE Physics Lab

Interactive, analyzable 3D Real Motor teaching lab for HKDSE Physics (Uni+ Interactive STEM Learning Engine V2.1).

## Architecture (Route A — Zero-Dependency Native ESM)

- **3D Engine**: Offline-vendored Three.js r169 (`vendor/three/`) loaded via native ES Modules (`<script type="importmap">`), with `GLTFLoader` ready for external `.glb` assets and procedural PBR geometry + `RoomEnvironment` IBL for real-time cutaway/exploded inspection.
- **Physics SSOT**: Pure-function, zero-DOM electromagnetic & torque solver under `src/` with `PRECISION_POLICY` (`3 sf` HKDSE Physics display; full IEEE-754 internally).
- **Bilingual & Voice Tour**: Hong Kong Traditional Chinese (`zh-HK`) + English (`en`) via `SessionStateStack`, Scheme A v2 5-track guided tour, and Audio-Master (`fetch → blob:`).
- **Workspace Customizations**:
  - `.agents/skills/`: 17 project skills (15 curated MIT Three.js / procedural PBR / `exploded-view` / `site-check` skills + `canton-voice-agent` + `motor-v2-pbr-physics-pipeline`).
  - `.agents/subagents/`: 4 specialized role specifications (`red-team-auditor`, `hkdse-physics-reviewer`, `threejs-motor-architect`, `cantonese-tour-producer`).
  - `references/playbooks/`: Read-only baseline playbooks from `3D Ear`, `3D Eye`, and `Projectile Motion`.
  - `references/KNOWN-FAILURES-BLACKLIST.md`: 31 mandatory Uni+ V2.1 engineering & IP red-line rules.

## Local Preview

Serve with HTTP Range support (required for ES modules and audio/video seeking):

```bash
python3 scripts/serve.py . --port 8080
```

## Quality Assurance Commands

```bash
# Layer 1 — Content & IP/Security Regression
node scripts/verify_content_regression.mjs

# Layer 2 — Cross-Browser Chromium + WebKit 3D Verification
python3 .agents/skills/site-check/scripts/check.py http://127.0.0.1:8080/ \
  --out qa-out --widths 1440,1180,768,390 --browser both \
  --ready "window.__ready === true"
```

## Licensing & Attribution

See [ASSET-LICENSE-MANIFEST.json](./ASSET-LICENSE-MANIFEST.json) for full provenance and licenses of all vendored libraries, 3D models, and agent skills.
