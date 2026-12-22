# Uni+ 3D Real Motor V2 (`3D-Motor-V2`) — Workspace Guardrails

Inherits Uni+ Interactive STEM Learning Engine V2.1 guardrails from `../uniplus-stem-kit/AGENTS.md` (when attached as a sibling repository) and global `uniplus-*` skills.

## 1. Baseline Preservation & Reference Audit
- **Do NOT modify or delete** baseline playbooks under `references/playbooks/` (`3D-EAR-AI-AGENT-REFERENCE.md`, `3d-eye-simulator-playbook.md`, `PROJECTILE_MOTION_PLAYBOOK.md`) or V1 repository `Tai-sura/3D-Motor`.
- Read `references/KNOWN-FAILURES-BLACKLIST.md` (and `../uniplus-stem-kit/references/KNOWN-FAILURES-BLACKLIST.md` when present) before writing application code. Never claim unread files were audited.
- Enforce the **6-Stage SOP & 4 Human Stop Points** (`uniplus-stem-orchestrator`):
  - **Stop Point 1**: Human approves HKDSE curriculum spec, physics SSOT formulas, precision policy, and P1–P8 presets.
  - **Stop Point 2**: Human reviews desktop & mobile interactive 3D prototype.
  - **Stop Point 3**: Human approves Cantonese 5-track spoken scripts before paid MiniMax TTS synthesis, and signs off by ear on final `-20.5 LUFS` MP3s.
  - **Stop Point 4**: Human approves Red-Team Audit report (`P0 = 0`, `P1 = 0`) before production promotion.

## 2. Route A — Procedural Three.js PBR & Physics SSOT Contract
- Build zero-DOM pure-function physics solver (`src/motorPhysics.js`) and pass 100% Node unit & boundary tests before wiring UI.
- Apply **Three-Layer Curriculum Separation** (Official EDB/HKEAA specs vs Uni+ Teaching Standards vs Model Assumptions). Never fabricate past-paper years or question numbers.
- Use `PRECISION_POLICY`: full IEEE-754 precision internally; `3 sf` HKDSE Physics display with official SI spacing (`m s⁻¹`, `m s⁻²`, `N m`, `g = 9.81 m s⁻²`).
- Construct realistic, analyzable 3D motor assemblies via native ESM + vendored Three.js (`vendor/three/`) with `RoomEnvironment` IBL, semantic mesh naming, `CUTAWAY_PAIR_MAP` exterior/cutaway pairing (zero gaps in `Exterior` mode), exploded-view offsets, `WeakMap` reversible X-Ray/Ghost material overrides (`{ transparent, opacity, depthWrite, colorHex }`), and `GLTFLoader` compatibility.
- Drive camera/tour animations with monotonic `performance.now()`, keep directional current/flux `pulseTime` decoupled from high-frequency rotation clocks, and expose `window.__sim`, `window.__app = { renderer }` (for `site-check`), and `window.__ready = true`.

## 3. State, Responsive Mobile Theatre & Code/IP Protection
- Separate `scientific`, `learning`, `presentation`, and `preferences` state slices; push/pop `SessionStateStack` on Tour / Quiz / Teacher exit or `Escape`; language toggles (`zh-HK ↔ en`) NEVER reset physics parameters and MUST sync `<html lang>`.
- Validate internal Deep Links via explicit allowlist only — NEVER use `Object.assign(state, JSON.parse(...))`.
- **Mandatory Code/IP Protection (Rule 31)**: NEVER add public Share / Embed buttons (`#btn-share`), modals (`#share-modal`), `<iframe>` copy boxes, or expose GitHub / repo / personal-owner / baseline links inside shipped web files (`index.html`, `src/*.js`). Enforce zero leakage via `scripts/verify_content_regression.mjs`.
- Use `ResizeObserver` on stage containers, rewrite `grid-template-rows` whenever hiding a Grid child row, verify all 6 viewports (`1440×900`, `1180×740`, `768×1024`, `390×844`, `390×743`, `844×390`), guarantee ≥ 68–70% clear canvas in Mobile Theatre Mode, `≥ 44×44 px` touch targets, and **`76px` bottom-right WhatsApp safe zone**.

## 4. Verification, Skills & Subagents
- Run all 3 QA layers after the final edit: (1) Node unit + `scripts/verify_content_regression.mjs`, (2) Chromium + WebKit Playwright (`site-check` + domain E2E using `domcontentloaded` + `window.__ready === true`, never `networkidle0`), (3) read-only `red-team-auditor` text-only Visual QA + live `browser` subagent check.
- **Project Skills**: `.agents/skills/` (15 curated MIT Three.js / procedural PBR / `exploded-view` / `site-check` skills + `canton-voice-agent` + `motor-v2-pbr-physics-pipeline`).
- **Project Subagents**: `.agents/subagents/` (`red-team-auditor`, `hkdse-physics-reviewer`, `threejs-motor-architect`, `cantonese-tour-producer`).
- Track `.agents/`, `references/`, `scripts/`, and `ASSET-LICENSE-MANIFEST.json` in Git; never commit `.env`, API keys, or temp capture artifacts.
