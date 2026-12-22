# 3D-Motor-V2 Subagent Roster (4 Custom + 2 Built-in)

Because `define_subagent` registrations live within an active Antigravity conversation, these persistent specification files let any orchestrator re-register the exact same 4-subagent team in future sessions.

| Subagent | Write Tools | Primary Skills | Role |
|---|---|---|---|
| `red-team-auditor` | `false` (Strictly Read-Only) | `uniplus-qa-and-visual-audit`, `site-check` | Independent audit against 12 Quality Gates, 31 red-line rules, Rule 31 IP protection; **text-only** Visual QA of PNG screenshots; P0–P3 defect reports |
| `hkdse-physics-reviewer` | `false` (Read-Only) | `uniplus-hkdse-pedagogy-science` | HKDSE Physics curriculum boundaries, 3-layer separation, electromagnetism & motor formulas, 3 sf `PRECISION_POLICY`, SI notation, 1M/1A marking points, bilingual parity |
| `threejs-motor-architect` | `true` (Read-Write) | `uniplus-3d-engine-patterns`, `threejs-*`, `exploded-view`, `motor-v2-pbr-physics-pipeline` | Route A zero-DOM physics SSOT (`src/motorPhysics.js` + unit tests), procedural PBR 3D motor, `CUTAWAY_PAIR_MAP`, exploded view, `WeakMap` Ghost/X-Ray, `SessionStateStack`, `window.__sim` |
| `cantonese-tour-producer` | `true` (Read-Write) | `uniplus-cantonese-voice-tour`, `canton-voice-agent` | Scheme A v2 5-track spoken/subtitle scripts, Stop Point 3 gate before MiniMax TTS, G2P 53/53, `uniplus-audio` `-20.5 LUFS` mastering, Audio-Master `fetch → blob:` sync |

Plus Antigravity built-in subagents:
- **`browser`** (`Model: "flash"`): Live browser / iframe UI testing and real click/drag verification.
- **`research`**: Read-only codebase and documentation lookup.
