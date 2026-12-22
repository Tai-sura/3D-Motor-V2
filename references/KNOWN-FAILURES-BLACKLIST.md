# Uni+ Historical Failures Blacklist & 31 Mandatory Red-Line Rules

Derived from verified bugs and security/IP lessons across **3D Human Ear**, **3D Human Eye**, **Projectile Motion**, and **`一個點嘅旅程.html` V1–V3.0** (aligned with `uniplus-stem-kit/references/KNOWN-FAILURES-BLACKLIST.md` @ `feat/init-v2-kit`). Every release audit MUST verify compliance.

## A. 31 Mandatory Red-Line Rules

1. Never derive raw user state from rounded or derived metrics (e.g., inferring angle or operating mode from a formatted display string).
2. Never let subject/language mode switching overwrite active scientific parameters.
3. Never leave stale highlights, transparency (`X-Ray` / Ghost), or temporary states active after exiting Guided Tour or Quiz.
4. Never share one hard-coded camera origin/target across distinct scenes or multi-scale presets.
5. Never drive real-time camera/tour duration from clamped `dt` or frame count — use `performance.now()`.
6. Never couple directional signal particle clocks (`pulseTime`) to high-frequency oscillation/rotation clocks (`simTime`), preventing wagon-wheel reversal.
7. Never let voiced tour timelines advance while audio is buffering or unready (`waitFrozen`).
8. Never assume CDNs support HTTP `Content-Range` on MP3 seeking — preload via `fetch → blob:`.
9. Never rely solely on `window.resize` — use `ResizeObserver` on stage containers.
10. Never hide a CSS Grid child row with `display: none` without updating `grid-template-rows` on the same selector.
11. Never sign off on desktop alone — verify `1440×900`, `1180×740`, `768×1024`, `390×844`, `390×743`, `844×390`, landscape, iframe, and Theatre Mode.
12. Never let embedded floating buttons (e.g., Squarespace bottom-right WhatsApp widget) cover core controls — reserve `76px` bottom-right clearance.
13. Never show cutaway meshes in `Exterior` mode (`CUTAWAY_PAIR_MAP` + `*_Front` closed shells required).
14. Never skip GLB re-import / Three.js verification after exporting or modifying any `.glb` asset.
15. Never uniformly scale planar backplates (`scale.setScalar`) — scale XY only (`scale.set(s, s, 1)`).
16. Never explode composite assemblies asymmetrically (linked parts share exact explode vectors).
17. Never restore only `opacity` after material ghosting — restore `{ transparent, opacity, depthWrite, colorHex }` from `WeakMap`.
18. Never mix parameters across different physical/optical models without explicit separation.
19. Never hardcode texts, equations, graphs, and preset conclusions separately from the SSOT solver.
20. Never round values early inside internal scientific or mathematical calculations.
21. Never ignore degenerate/boundary cases (e.g., `B = 0`, `I = 0`, vertical dead spot `θ = 90°/270°`, insulating gap open circuit, division by zero, zero torque).
22. Never equate visual snap tolerance with exact analytical equality.
23. Never conflate theoretical/algebraic solution sets with physically valid domains.
24. Never rely solely on ASR for Cantonese TTS sign-off — human listening verification on the final MP3 is mandatory.
25. Never claim unexecuted tests passed.
26. Never modify production websites or ship features during a documentation-only task.
27. Never drop third-party asset licenses and visible attributions (`ASSET-LICENSE-MANIFEST.json`).
28. Never put local-only absolute machine paths in cross-agent documentation.
29. Never commit API keys, `.env`, temp files, or `.agents/` exclusions in `.gitignore`.
30. Every significant bug discovered must become an automated regression assertion or explicit QA checklist item.
31. Never add public Share / Embed buttons, modals, `<iframe>` copy snippets, or expose GitHub / repo / personal-owner / baseline HTML links inside shipped web apps — protect Uni+ code & IP for custom domains (keep allowlisted URL query parsing internal-only and enforce zero leakage via `scripts/verify_content_regression.mjs`).

## B. 3D Real Motor V2 High-Priority Focus Checks

- **Cutaway & Housing Integrity**: Exterior shell (`*_Front` / `housingOuter`) must close cleanly in `Exterior` mode with zero cutaway gaps or Z-fighting.
- **Exploded Assembly Consistency**: Linked rotor sub-parts (laminated silicon-steel core, enamel coil windings, commutator segments, shaft) must share aligned axis/radial explode offsets so nothing clips awkwardly.
- **Current/Force/Field Vector Clarity**: Decouple flowing electron/current bead `pulseTime` from high-RPM armature rotation to avoid backward wagon-wheel aliasing; keep Fleming's Left-Hand vectors aligned to active coil sides.
- **Insulating Gap & Dead Spot Handling**: Explicitly separate `circuitClosed === false`, insulating gap open circuit around `90° / 270°`, and `magnetEnabled === false` (`B = 0`) states in the SSOT solver and 2D synchronized plots.
- **Mobile Theatre & `site-check`**: Expose `window.__app = { renderer }`, `window.__sim`, and `window.__ready = true`; keep `sx === sy` equal aspect on 2D cross-section plots and ≥ 68–70% clear 3D canvas in Mobile Theatre Mode.
