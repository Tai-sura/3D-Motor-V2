#!/usr/bin/env python3
"""Layer 2 Playwright E2E & Responsive Viewport Matrix verification for 3D-Motor-V2.

Tests 6 viewports (1440x900, 1180x740, 768x1024, 390x844, 390x743, 844x390),
desktop->mobile resize path, S0-S5 & P1-P8 transitions, Explode/Cutaway/X-Ray,
Simple<->Practical & Motor<->AC/DC swaps, zh-HK<->EN lossless toggle,
Tour & POE Quiz SessionStateStack Escape restore, Mobile Theatre >= 68% clear canvas,
76px bottom-right safe zone, >=44px mobile touch targets, zero horizontal overflow,
and Rule 31 negative DOM/HTML checks.
"""
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18895/"
OUT_DIR = Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/motor_v2_qa_shots")
OUT_DIR.mkdir(parents=True, exist_ok=True)

VIEWPORTS = [
    (1440, 900, "desktop_1440x900"),
    (1180, 740, "embed_1180x740"),
    (768, 1024, "tablet_768x1024"),
    (390, 844, "iphone_390x844"),
    (390, 743, "embed_mobile_390x743"),
    (844, 390, "landscape_844x390"),
]

BANNED_DOM = [
    "btn-share",
    "share-modal",
    "copy-embed",
    "iframe-copy",
    "tai-sura",
    "github.io",
    "github.com",
    "squarespace",
]


def wait_ready(page):
    page.goto(URL, wait_until="domcontentloaded")
    page.wait_for_function("window.__ready === true", timeout=20000)
    page.wait_for_timeout(450)


def check_viewport(browser, w, h, tag, errors, report):
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"[{tag}] pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"[{tag}] console.error: {m.text}") if m.type == "error" else None)

    wait_ready(page)
    metrics = page.evaluate("() => window.__sim.getUiMetrics()")
    overflow = metrics["scrollWidth"] - metrics["viewportW"]
    assert overflow <= 1, f"[{tag}] horizontal overflow: {metrics['scrollWidth']} > {metrics['viewportW']}"
    assert metrics["canvasW"] >= 100 and metrics["canvasH"] >= 100, f"[{tag}] tiny canvas: {metrics}"

    # Capture default S0 Overview
    page.screenshot(path=str(OUT_DIR / f"{tag}_s0.png"))

    # Switch to S3 DC Motor cutaway
    page.evaluate("() => window.__sim.setStation(3)")
    page.wait_for_timeout(350)
    page.screenshot(path=str(OUT_DIR / f"{tag}_s3.png"))

    # Mobile-specific Theatre, WhatsApp 76px safe zone & 44px touch targets
    theatre_ratio = None
    small_targets = []
    if w <= 680 and h >= 600:
        # Check touch target sizes in topbar + transport + station tabs
        small_targets = page.evaluate("""() => {
          const els = document.querySelectorAll('.topbar button, .transport-bar button, .transport-bar select, .cam-hud button');
          const bad = [];
          for (const el of els) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            if (r.height < 43.5 || r.width < 43.5) {
              bad.push({ id: el.id || el.textContent.trim().slice(0,16), w: Math.round(r.width), h: Math.round(r.height) });
            }
          }
          return bad;
        }""")
        # Verify transport bar reserves bottom-right 76px safe zone
        safe_pad = page.evaluate("() => parseFloat(getComputedStyle(document.getElementById('transportBar')).paddingRight) || 0")
        assert safe_pad >= 74, f"[{tag}] bottom-right WhatsApp safe zone padding too small: {safe_pad}px"

        # Theatre mode clear canvas >= 68%
        page.evaluate("() => window.__sim.toggleTheatre(true)")
        page.wait_for_timeout(250)
        tm = page.evaluate("() => window.__sim.getUiMetrics()")
        theatre_ratio = tm["canvasHeightRatio"]
        page.screenshot(path=str(OUT_DIR / f"{tag}_theatre.png"))
        assert theatre_ratio >= 0.68, f"[{tag}] theatre clear canvas ratio {theatre_ratio:.3f} < 0.68"
        page.evaluate("() => window.__sim.toggleTheatre(false)")

    report[tag] = {
        "overflowPx": overflow,
        "canvas": f"{metrics['canvasW']}x{metrics['canvasH']}",
        "htmlLang": metrics["htmlLang"],
        "theatreRatio": round(theatre_ratio, 3) if theatre_ratio is not None else None,
        "smallTargets": small_targets,
    }
    ctx.close()


def run_functional_flows(browser, errors, report):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"[flows] pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"[flows] console.error: {m.text}") if m.type == "error" else None)

    wait_ready(page)

    # 1. Rule 31 negative check on rendered HTML & outerHTML
    html_lower = page.content().lower()
    found_banned = [b for b in BANNED_DOM if b in html_lower]
    assert not found_banned, f"Rule 31 banned tokens found in DOM: {found_banned}"

    # 2. All stations S0-S5 + P1-P8 presets
    for st in range(6):
        page.evaluate(f"() => window.__sim.setStation({st})")
        page.wait_for_timeout(280)
        snap = page.evaluate("() => window.__sim.getPhysicsSnapshot()")
        assert snap is not None
        if st in (1, 2, 4, 5):
            page.screenshot(path=str(OUT_DIR / f"desktop_s{st}.png"))

    for pid in ["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8"]:
        page.evaluate(f"() => window.__sim.applyPreset('{pid}')")
        page.wait_for_timeout(850 if pid == "P4" else 250)
        st = page.evaluate("() => window.__sim.getState()")
        assert st["learn"]["activePreset"] == pid
        if pid in ("P3", "P4", "P5", "P8"):
            page.screenshot(path=str(OUT_DIR / f"preset_{pid}.png"))

    # 3. Explode / Cutaway / X-Ray / Exterior restoration
    page.evaluate("() => window.__sim.setStation(3)")
    page.evaluate("() => window.__sim.setBuild('practical')")
    page.evaluate("() => window.__sim.setExplode(0.85)")
    page.evaluate("() => window.__sim.setViewMode('cutaway')")
    page.wait_for_timeout(350)
    m_cut = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m_cut["explode"] > 0.8 and m_cut["sectionActive"] is True and m_cut["xray"] is False
    page.screenshot(path=str(OUT_DIR / "motor_explode_cutaway.png"))

    page.evaluate("() => window.__sim.setViewMode('xray')")
    page.wait_for_timeout(250)
    m_xr = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m_xr["xray"] is True and m_xr["sectionActive"] is False
    page.screenshot(path=str(OUT_DIR / "motor_xray.png"))

    # 3b. Option A (8-item V1 pedagogical highlights) + Meshopt GLB check
    page.evaluate("() => { window.__sim.setPaused(true); window.__sim.setStation(3); window.__sim.setBuild('simple'); window.__sim.setRingType('commutator'); window.__sim.setViewMode('cutaway'); window.__sim.setExplode(0); window.__sim.setSimpleTurns(4); window.__sim.setHandMode('both'); window.__sim.setShowEye(true); window.__sim.jumpToAngle(0); }")
    page.wait_for_function("() => window.__sim.getSceneMetrics().hasFlemingLeftGlb === true", timeout=20000)
    page.wait_for_timeout(350)
    snap_t4 = page.evaluate("() => window.__sim.getPhysicsSnapshot()")
    page.screenshot(path=str(OUT_DIR / "v1_dual_hands_4turn_eye.png"))

    page.evaluate("() => window.__sim.setSimpleTurns(1)")
    page.wait_for_timeout(120)
    snap_t1 = page.evaluate("() => window.__sim.getPhysicsSnapshot()")
    turn_ratio = snap_t4["torque"] / max(abs(snap_t1["torque"]), 1e-12)
    assert abs(turn_ratio - 4.0) < 1e-4, f"Expected 4x torque ratio for 4-turn vs 1-turn, got {turn_ratio}"
    page.evaluate("() => window.__sim.setSimpleTurns(4)")

    # 90° insulating gap pink arc + 2D inertia pill + Play dead-spot inertia nudge
    page.evaluate("() => { window.__sim.setHandMode('left'); window.__sim.setShowEye(false); window.__sim.jumpToAngle(90); }")
    page.wait_for_timeout(300)
    banner_90 = page.evaluate("() => document.getElementById('modeBanner').className")
    assert "status-gap" in banner_90, f"Expected status-gap banner at 90 deg, got: {banner_90}"
    page.screenshot(path=str(OUT_DIR / "v1_gap_inertia_90.png"))
    page.click("#btnPlay")
    page.wait_for_timeout(450)
    after_nudge = page.evaluate("() => window.__sim.getPhysicsSnapshot().thetaDeg")
    assert after_nudge > 95.0, f"Expected 90 deg dead-spot play nudge to advance past 95 deg, got {after_nudge}"
    page.evaluate("() => window.__sim.setPaused(true)")

    # 105° commutated state (cyan status-swap banner)
    page.evaluate("() => window.__sim.jumpToAngle(105)")
    page.wait_for_timeout(280)
    banner_105 = page.evaluate("() => document.getElementById('modeBanner').className")
    assert "status-swap" in banner_105, f"Expected status-swap banner at 105 deg, got: {banner_105}"
    page.screenshot(path=str(OUT_DIR / "v1_commutated_105.png"))

    # Direct leads twisting at 180° (red status-err banner + wiresTwisted)
    page.evaluate("() => { window.__sim.setRingType('direct'); window.__sim.jumpToAngle(180); }")
    page.wait_for_timeout(300)
    banner_180 = page.evaluate("() => document.getElementById('modeBanner').className")
    snap_180 = page.evaluate("() => window.__sim.getPhysicsSnapshot()")
    assert "status-err" in banner_180, f"Expected status-err banner for direct twisted wires, got: {banner_180}"
    assert snap_180.get("wiresTwisted") is True, f"Expected wiresTwisted=true at 180 deg direct, got: {snap_180}"
    page.screenshot(path=str(OUT_DIR / "v1_direct_twisted.png"))

    # Part Picker dropdown + Study Drawer (12-row bilingual glossary) + Eco Mode roundtrip
    page.evaluate("() => { window.__sim.setRingType('commutator'); window.__sim.jumpToAngle(30); }")
    page.select_option("#partPicker", "commutatorRig")
    page.wait_for_timeout(150)
    assert "換向器" in page.inner_text("#partInspectorBody")
    page.click("#studyDrawerSummary")
    page.wait_for_timeout(200)
    glossary_rows = page.evaluate("() => document.querySelectorAll('#studyDrawer .glossary-tbl tbody tr').length")
    assert glossary_rows >= 12, f"Expected >= 12 glossary rows in study drawer, got {glossary_rows}"
    page.locator("#studyDrawer").scroll_into_view_if_needed()
    page.wait_for_timeout(150)
    page.screenshot(path=str(OUT_DIR / "v1_study_drawer.png"))
    page.click("#studyDrawerSummary")
    page.wait_for_timeout(100)

    page.click("#btnTogEco")
    page.wait_for_timeout(120)
    assert page.evaluate("() => window.__sim.getState().pres.ecoMode") is True
    assert page.get_attribute("#btnTogEco", "aria-pressed") == "true"
    page.click("#btnTogEco")
    page.wait_for_timeout(120)
    assert page.evaluate("() => window.__sim.getState().pres.ecoMode") is False

    # Restore S3 defaults before explode audits
    page.evaluate("() => { window.__sim.setRingType('commutator'); window.__sim.setShowEye(false); window.__sim.setHandMode('left'); window.__sim.setSimpleTurns(4); }")

    # 3c. Exploded-View Zero-Overlap 3D Box3 Audit (6 configurations)
    explode_configs = [
        ("s3_practical_100", 3, "practical", "commutator", 1.0, 35, "explode_s3_practical.png"),
        ("s3_practical_85", 3, "practical", "commutator", 0.85, 90, None),
        ("s3_simple_100", 3, "simple", "commutator", 1.0, 45, "explode_s3_simple.png"),
        ("s4_ac_slip_100", 4, "practical", "slip", 1.0, 135, "explode_s4_ac_slip.png"),
        ("s4_dc_comm_100", 4, "simple", "commutator", 1.0, 135, "explode_s4_dc_comm.png"),
        ("s5_tx_100", 5, None, None, 1.0, 0, "explode_s5_tx.png"),
    ]
    explode_audits = {}
    for cfg_name, station, build, ring, exp_val, angle_deg, shot_name in explode_configs:
        page.evaluate(
            """([st, b, r, ex, ang]) => {
              window.__sim.setPaused(true);
              window.__sim.setStation(st);
              if (b) window.__sim.setBuild(b);
              if (r) window.__sim.setRingType(r);
              window.__sim.setViewMode('cutaway');
              window.__sim.setAngleDeg(ang);
              window.__sim.setExplode(ex);
            }""",
            [station, build, ring, exp_val, angle_deg],
        )
        page.wait_for_timeout(350)
        audit = page.evaluate("() => window.__sim.auditExplodeOverlaps()")
        explode_audits[cfg_name] = {
            "station": audit["station"],
            "explode": audit["explode"],
            "partCount": audit["partCount"],
            "overlaps": audit["overlaps"],
            "minGap": audit["minGap"],
        }
        if shot_name:
            page.screenshot(path=str(OUT_DIR / shot_name))
        assert len(audit["overlaps"]) == 0, f"[{cfg_name}] exploded part overlaps: {audit['overlaps']}"
        assert audit["minGap"] is not None and audit["minGap"] >= 0.08, (
            f"[{cfg_name}] minGap too small: {audit['minGap']}"
        )

    # Mid-transition 50% visual check (no overlap assertion at 50% since parts are exiting)
    page.evaluate("""() => {
      window.__sim.setPaused(true);
      window.__sim.setStation(4);
      window.__sim.setBuild('practical');
      window.__sim.setRingType('slip');
      window.__sim.setViewMode('cutaway');
      window.__sim.setAngleDeg(135);
      window.__sim.setExplode(0.5);
    }""")
    page.wait_for_timeout(350)
    page.screenshot(path=str(OUT_DIR / "explode_s4_50pct.png"))
    page.evaluate("() => window.__sim.setPaused(false)")

    page.evaluate("() => { window.__sim.setViewMode('exterior'); window.__sim.setExplode(0); }")
    page.wait_for_timeout(250)
    m_ext = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m_ext["xray"] is False and m_ext["sectionActive"] is False and m_ext["explode"] == 0

    # 4. Lossless zh-HK <-> EN toggle preserves sci state + syncs <html lang>
    page.evaluate("() => { window.__sim.setPaused(true); window.__sim.setStation(4); window.__sim.setRingType('slip'); window.__sim.setAngleDeg(37); }")
    before_sci = page.evaluate("() => window.__sim.getState().sci")
    page.evaluate("() => window.__sim.setLang('en')")
    page.wait_for_timeout(200)
    assert page.evaluate("() => document.documentElement.lang") == "en"
    after_en = page.evaluate("() => window.__sim.getState().sci")
    assert abs(before_sci["thetaRad"] - after_en["thetaRad"]) < 1e-6 and after_en["genRingType"] == "slip"
    page.screenshot(path=str(OUT_DIR / "generator_ac_en.png"))
    page.evaluate("() => { window.__sim.setLang('zh'); window.__sim.setPaused(false); }")
    assert page.evaluate("() => document.documentElement.lang") == "zh-HK"

    # 5. SessionStateStack: Tour open -> change chapter -> Escape restores exact prior state!
    pre_tour = page.evaluate("() => window.__sim.getState()")
    page.evaluate("() => window.__sim.openTour()")
    page.wait_for_timeout(200)
    page.evaluate("() => window.__sim.setTourStep(7)")
    page.wait_for_timeout(250)
    assert page.evaluate("() => window.__sim.getState().station") == 5
    page.screenshot(path=str(OUT_DIR / "tour_ch7.png"))
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    post_tour = page.evaluate("() => window.__sim.getState()")
    assert post_tour["learn"]["tourOpen"] is False
    assert post_tour["station"] == pre_tour["station"], f"Tour Escape did not restore station: {post_tour['station']} vs {pre_tour['station']}"

    # 6. POE Quiz open -> answer -> Teacher Mode -> Escape restore
    page.evaluate("() => window.__sim.openQuiz()")
    page.wait_for_timeout(200)
    page.evaluate("() => window.__sim.answerQuiz('q1', 2)")
    page.screenshot(path=str(OUT_DIR / "quiz_open.png"))
    page.evaluate("() => window.__sim.toggleTeacherMode(true)")
    page.wait_for_timeout(120)
    assert "教師模式" in page.inner_text("#quizList")
    page.evaluate("() => window.__sim.toggleTeacherMode(false)")
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)
    assert page.evaluate("() => window.__sim.getState().learn.quizOpen") is False

    # 7. Part picker inspector click state
    page.evaluate("() => { window.__sim.setStation(3); window.__sim.pickPart('commutatorRig'); }")
    page.wait_for_timeout(150)
    assert "換向器" in page.inner_text("#partInspectorBody")

    # 8. Desktop -> mobile resize path
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(250)
    rm = page.evaluate("() => window.__sim.getUiMetrics()")
    assert rm["scrollWidth"] <= rm["viewportW"] + 1, f"Resize overflow: {rm}"

    # 9. Verify zero truncated station tab labels on desktop
    page.set_viewport_size({"width": 1440, "height": 900})
    page.wait_for_timeout(200)
    trunc = page.evaluate("""() => {
      const bad = [];
      for (const b of document.querySelectorAll('.station-tab, .topbar-actions .btn-chip')) {
        if (b.scrollWidth > b.clientWidth + 2) bad.push(b.textContent.trim());
      }
      return bad;
    }""")
    assert not trunc, f"Truncated header buttons: {trunc}"

    # 10. Scene metrics check (lazy fleming-left GLB loaded after S3!)
    sm = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert sm["hasFlemingLeftGlb"] is True, f"Expected fleming-left.glb loaded via MeshoptDecoder, got: {sm}"
    report["flows"] = {
        "rule31Clean": True,
        "allStationsAndPresets": True,
        "optionAFeatures": {
            "hasFlemingLeftGlb": sm["hasFlemingLeftGlb"],
            "turnRatio4vs1": round(turn_ratio, 4),
            "afterGapNudgeDeg": round(after_nudge, 2),
            "directTwisted": True,
            "glossaryRows": glossary_rows,
            "ecoModeRoundtrip": True,
        },
        "explodeCutawayXrayRoundtrip": True,
        "explodeOverlaps": explode_audits,
        "langTogglePreserved": True,
        "tourEscapeRestored": True,
        "quizAndTeacherMode": True,
        "desktopToMobileResize": True,
        "sceneMetrics": sm,
    }
    ctx.close()


def main():
    errors = []
    report = {"viewports": {}, "flows": {}}
    with sync_playwright() as p:
        os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/opt/ms-playwright")
        browser = p.chromium.launch(headless=True)
        for w, h, tag in VIEWPORTS:
            check_viewport(browser, w, h, tag, errors, report["viewports"])
        run_functional_flows(browser, errors, report)
        browser.close()

    report["errors"] = errors
    out_json = OUT_DIR / "report.json"
    out_json.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(report, indent=2, ensure_ascii=False))
    if errors:
        sys.exit(1)
    # Fail if any mobile touch target is too small
    for tag, vp in report["viewports"].items():
        if vp.get("smallTargets"):
            print(f"FAIL [{tag}] small touch targets: {vp['smallTargets']}", file=sys.stderr)
            sys.exit(1)
    print("ALL LAYER 2 E2E CHECKS PASSED")


if __name__ == "__main__":
    main()
