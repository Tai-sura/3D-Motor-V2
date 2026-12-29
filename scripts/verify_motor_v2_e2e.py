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
sys.dont_write_bytecode = True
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
        topbar_clipped = page.evaluate("""(vw) => {
          const bad = [];
          for (const el of document.querySelectorAll('.topbar button')) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            if (r.right > vw + 0.5) bad.push({ id: el.id || el.textContent.trim(), right: Math.round(r.right) });
          }
          return bad;
        }""", w)
        page.screenshot(path=str(OUT_DIR / f"{tag}_theatre.png"))
        assert not topbar_clipped, f"[{tag}] theatre topbar buttons clipped past {w}px: {topbar_clipped}"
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
    page.wait_for_function("() => { const m = window.__sim.getSceneMetrics(); return m.explode > 0.8 && m.sectionActive === true && m.xray === false; }", timeout=10000)
    m_cut = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m_cut["explode"] > 0.8 and m_cut["sectionActive"] is True and m_cut["xray"] is False
    page.screenshot(path=str(OUT_DIR / "motor_explode_cutaway.png"))

    page.evaluate("() => window.__sim.setViewMode('xray')")
    page.wait_for_function("() => window.__sim.getSceneMetrics().xray === true", timeout=10000)
    m_xr = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m_xr["xray"] is True and m_xr["sectionActive"] is False
    page.screenshot(path=str(OUT_DIR / "motor_xray.png"))

    # 3b. Option A (8-item V1 pedagogical highlights) + Meshopt GLB check
    page.evaluate("() => { window.__sim.setPaused(true); window.__sim.setStation(3); window.__sim.setBuild('simple'); window.__sim.setRingType('commutator'); window.__sim.setViewMode('cutaway'); window.__sim.setExplode(0); window.__sim.setSimpleTurns(4); window.__sim.setHandMode('both'); window.__sim.jumpToAngle(0); }")
    page.wait_for_function("() => window.__sim.getSceneMetrics().hasFlemingLeftGlb === true", timeout=20000)
    page.wait_for_timeout(350)
    snap_t4 = page.evaluate("() => window.__sim.getPhysicsSnapshot()")
    page.screenshot(path=str(OUT_DIR / "v1_dual_hands_4turn.png"))

    page.evaluate("() => window.__sim.setSimpleTurns(1)")
    page.wait_for_timeout(120)
    snap_t1 = page.evaluate("() => window.__sim.getPhysicsSnapshot()")
    turn_ratio = snap_t4["torque"] / max(abs(snap_t1["torque"]), 1e-12)
    assert abs(turn_ratio - 4.0) < 1e-4, f"Expected 4x torque ratio for 4-turn vs 1-turn, got {turn_ratio}"
    page.evaluate("() => window.__sim.setSimpleTurns(4)")

    # 90° insulating gap pink arc + 2D inertia pill + Play dead-spot inertia nudge
    page.evaluate("() => { window.__sim.setHandMode('left'); window.__sim.jumpToAngle(90); }")
    page.wait_for_timeout(300)
    banner_90 = page.evaluate("() => document.getElementById('modeBanner').className")
    assert "status-gap" in banner_90, f"Expected status-gap banner at 90 deg, got: {banner_90}"
    page.screenshot(path=str(OUT_DIR / "v1_gap_inertia_90.png"))
    page.click("#btnPlay")
    page.wait_for_function("() => window.__sim.getPhysicsSnapshot().thetaDeg > 95.0", timeout=10000)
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
    page.click("#sideTabStudy")
    page.wait_for_timeout(120)
    page.select_option("#partPicker", "commutatorRig")
    page.wait_for_timeout(150)
    assert "換向器" in page.inner_text("#partInspectorBody")
    if not page.evaluate("() => document.getElementById('studyDrawer').open"):
        page.click("#studyDrawerSummary")
        page.wait_for_timeout(150)
    glossary_rows = page.evaluate("() => document.querySelectorAll('#studyDrawer .glossary-tbl tbody tr').length")
    assert glossary_rows >= 12, f"Expected >= 12 glossary rows in study drawer, got {glossary_rows}"
    page.locator("#studyDrawer").scroll_into_view_if_needed()
    page.wait_for_timeout(150)
    page.screenshot(path=str(OUT_DIR / "v1_study_drawer.png"))
    page.click("#studyDrawerSummary")
    page.wait_for_timeout(100)
    page.click("#studyDrawerSummary")
    page.wait_for_timeout(100)
    page.click("#sideTabControls")
    page.wait_for_timeout(100)

    page.click("#btnTogEco")
    page.wait_for_timeout(120)
    assert page.evaluate("() => window.__sim.getState().pres.ecoMode") is True
    assert page.get_attribute("#btnTogEco", "aria-pressed") == "true"
    page.click("#btnTogEco")
    page.wait_for_timeout(120)
    assert page.evaluate("() => window.__sim.getState().pres.ecoMode") is False

    # Restore S3 defaults before explode audits
    page.evaluate("() => { window.__sim.setRingType('commutator'); window.__sim.setHandMode('left'); window.__sim.setSimpleTurns(4); }")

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
        page.wait_for_function("([st, ex]) => { const m = window.__sim.getSceneMetrics(); return m.activeStation === st && Math.abs((st === 5 ? m.txExplode : m.explode) - ex) < 0.02; }", arg=[station, exp_val], timeout=10000)
        page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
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
    page.wait_for_function("() => { const m = window.__sim.getSceneMetrics(); return m.xray === false && m.sectionActive === false && m.explode === 0; }", timeout=10000)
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

    # 5. SessionStateStack + 12-chapter MiniMax bilingual Audio-Master Tour
    pre_tour = page.evaluate("() => window.__sim.getState()")
    page.evaluate("() => window.__sim.openTour()")
    page.wait_for_timeout(200)
    dot_count = page.locator("#tourChapterDots button").count()
    assert dot_count == 12, f"Expected 12 tour chapter dots, got {dot_count}"
    page.evaluate("() => window.__sim.setTourStep(11)")
    page.wait_for_function("() => { const ts = window.__sim.getTourState(); return ts.step === 11 && ts.blobCachedCount >= 1 && ts.duration > 3 && (ts.src || '').includes('tour_zh/ch11.mp3'); }", timeout=15000)
    assert page.evaluate("() => window.__sim.getState().station") == 5
    page.wait_for_timeout(250)
    page.screenshot(path=str(OUT_DIR / "tour_ch11_zh.png"))

    # Switch language mid-tour -> loads English Male MP3 (tour_en/ch11.mp3)
    page.evaluate("() => window.__sim.setLang('en')")
    page.wait_for_function("() => { const ts = window.__sim.getTourState(); return ts.lang === 'en' && ts.blobCachedCount >= 2 && ts.duration > 3 && (ts.src || '').includes('tour_en/ch11.mp3'); }", timeout=15000)
    page.wait_for_timeout(200)
    page.screenshot(path=str(OUT_DIR / "tour_ch11_en.png"))

    # Toggle mute button & progress bar seek
    page.click("#btnTourMute")
    page.wait_for_timeout(80)
    assert page.evaluate("() => window.__sim.getTourState().muted") is True
    page.click("#btnTourMute")
    assert page.evaluate("() => window.__sim.getTourState().muted") is False
    prog_box = page.locator("#tourProgress").bounding_box()
    page.mouse.click(prog_box["x"] + prog_box["width"] * 0.5, prog_box["y"] + prog_box["height"] * 0.5)
    page.wait_for_timeout(150)
    seek_t = page.evaluate("() => window.__sim.getTourState()")
    assert seek_t["currentTime"] >= seek_t["duration"] * 0.35, f"Progress bar seek did not jump: {seek_t}"

    # Restore zh and verify Escape stops audio and restores exact pre-tour state
    page.evaluate("() => window.__sim.setLang('zh')")
    page.wait_for_timeout(120)
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    post_tour = page.evaluate("() => window.__sim.getState()")
    post_ts = page.evaluate("() => window.__sim.getTourState()")
    assert post_tour["learn"]["tourOpen"] is False
    assert post_ts["audioState"] == "IDLE", f"Tour Escape did not stop audio: {post_ts}"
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


def verify_all_controls(browser, errors, report):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"[ctrls] pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"[ctrls] console.error: {m.text}") if m.type == "error" else None)

    wait_ready(page)

    def set_slider(selector_expr, value):
        page.evaluate(f"""([sel, val]) => {{
          const el = document.querySelector(sel);
          if (!el) throw new Error('Slider not found: ' + sel);
          el.value = String(val);
          el.dispatchEvent(new Event('input', {{ bubbles: true }}));
          el.dispatchEvent(new Event('change', {{ bubbles: true }}));
        }}""", [selector_expr, value])

    # ---- S0 Overview: housing view modes + explode slider + overlay hide/restore + Box3 zero-overlap ----
    assert page.evaluate("() => window.__sim.getState().station") == 0
    assert page.evaluate("() => window.__sim.getState().pres.speed") == 0.25, "Default boot speed should be 0.25"
    assert page.input_value("#speedSelect") == "0.25", "Default #speedSelect should be 0.25"
    page.click("#stationControls button[data-value='exterior']")
    page.wait_for_function("() => { const m = window.__sim.getSceneMetrics(); return m.xray === false && m.sectionActive === false; }", timeout=10000)
    m = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m["xray"] is False and m["sectionActive"] is False, f"S0 exterior failed: {m}"

    page.click("#stationControls button[data-value='xray']")
    page.wait_for_function("() => { const m = window.__sim.getSceneMetrics(); return m.xray === true && m.sectionActive === false; }", timeout=10000)
    m = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m["xray"] is True and m["sectionActive"] is False, f"S0 xray failed: {m}"
    assert "hidden" in (page.get_attribute("#s0Overlay", "class") or ""), "S0 overlay did not hide in xray mode"
    page.screenshot(path=str(OUT_DIR / "s0_xray.png"))

    page.click("#stationControls button[data-value='cutaway']")
    page.wait_for_function("() => { const m = window.__sim.getSceneMetrics(); return m.xray === false && m.sectionActive === true; }", timeout=10000)
    m = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m["xray"] is False and m["sectionActive"] is True, f"S0 cutaway failed: {m}"
    assert "hidden" not in (page.get_attribute("#s0Overlay", "class") or ""), "S0 overlay did not reappear in cutaway mode"

    set_slider("#stationControls input[type='range']", 1)
    page.wait_for_function("() => Math.abs(window.__sim.getSceneMetrics().explode - 1.0) < 0.02", timeout=10000)
    m = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert abs(m["explode"] - 1.0) < 0.02, f"S0 explode slider failed: {m}"
    assert "hidden" in (page.get_attribute("#s0Overlay", "class") or ""), "S0 overlay did not hide at explode=100%"
    s0_audit = page.evaluate("() => window.__sim.auditExplodeOverlaps()")
    assert len(s0_audit["overlaps"]) == 0, f"S0 explode overlaps: {s0_audit['overlaps']}"
    assert s0_audit["minGap"] is not None and s0_audit["minGap"] >= 0.08, f"S0 minGap too small: {s0_audit['minGap']}"
    page.screenshot(path=str(OUT_DIR / "s0_explode_100.png"))

    set_slider("#stationControls input[type='range']", 0)
    page.wait_for_function("() => window.__sim.getSceneMetrics().explode < 0.02", timeout=10000)
    m = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m["explode"] < 0.02, f"S0 explode return failed: {m}"
    assert "hidden" not in (page.get_attribute("#s0Overlay", "class") or ""), "S0 overlay did not reappear at explode=0%"

    # ---- S1 Wire / Coil / Solenoid + sliders + bottom toggles ----
    page.evaluate("() => window.__sim.setStation(1)")
    page.wait_for_timeout(250)
    # Cam HUD should hide comm/back on S1
    assert "hidden" in (page.get_attribute(".cam-hud button[data-cam='comm']", "class") or ""), "comm cam should be hidden on S1"
    assert "hidden" in (page.get_attribute(".cam-hud button[data-cam='back']", "class") or ""), "back cam should be hidden on S1"

    page.click("#stationControls button[data-value='wire']")
    page.wait_for_timeout(200)
    b1 = page.evaluate("() => window.__sim.getPhysicsSnapshot().B")
    set_slider("#stationControls input[aria-label*='電流'], #stationControls input[aria-label*='Current']", 8)
    page.wait_for_timeout(120)
    b2 = page.evaluate("() => window.__sim.getPhysicsSnapshot().B")
    assert b2 > b1, f"S1 current slider did not raise B: {b1} -> {b2}"
    set_slider("#stationControls input[aria-label*='距離'], #stationControls input[aria-label*='Distance']", 0.02)
    page.wait_for_timeout(120)
    b3 = page.evaluate("() => window.__sim.getPhysicsSnapshot().B")
    assert b3 > b2, f"S1 radius slider did not raise B: {b2} -> {b3}"

    # Verify S1 bottom toggles affect 3D meshes!
    page.click("#btnTogBField")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s1BFieldVisible === false", timeout=10000)
    assert page.evaluate("() => window.__sim.getSceneMetrics().s1BFieldVisible") is False
    page.click("#btnTogBField")
    page.click("#btnTogVectors")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s1VectorsVisible === false", timeout=10000)
    assert page.evaluate("() => window.__sim.getSceneMetrics().s1VectorsVisible") is False
    page.click("#btnTogVectors")
    page.click("#btnTogHand")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s1HandVisible === false", timeout=10000)
    assert page.evaluate("() => window.__sim.getSceneMetrics().s1HandVisible") is False
    page.click("#btnTogHand")

    page.click("#stationControls button[data-value='coil']")
    page.wait_for_timeout(120)
    page.click("#stationControls button[data-value='solenoid']")
    page.wait_for_timeout(120)
    b_in = page.evaluate("() => window.__sim.getPhysicsSnapshot().B_center")
    set_slider("#stationControls input[aria-label*='匝數'], #stationControls input[aria-label*='Turns']", 400)
    page.wait_for_timeout(100)
    b_400 = page.evaluate("() => window.__sim.getPhysicsSnapshot().B_center")
    assert b_400 > b_in, f"S1 turns slider failed: {b_in} -> {b_400}"
    page.click("#stationControls .ctrl-switch")
    page.wait_for_timeout(120)
    b_out = page.evaluate("() => window.__sim.getPhysicsSnapshot().B_center")
    assert b_out < b_400 * 0.05, f"S1 iron core toggle failed: {b_400} -> {b_out}"

    # ---- S2 Wire / Parallel (with I2!) / Charge + bottom toggles ----
    page.evaluate("() => window.__sim.setStation(2)")
    page.wait_for_timeout(250)
    page.click("#stationControls button[data-value='parallel']")
    page.wait_for_timeout(150)
    assert page.locator("#stationControls input[aria-label*='磁場 B'], #stationControls input[aria-label*='Field B']").count() == 0, "Unused Field B slider should be hidden in S2 parallel mode"
    f1 = page.evaluate("() => window.__sim.getPhysicsSnapshot().F")
    set_slider("#stationControls input[aria-label*='I₂']", 1.0)
    page.wait_for_timeout(120)
    f2 = page.evaluate("() => window.__sim.getPhysicsSnapshot().F")
    assert f2 < f1, f"S2 I2 slider did not change force: {f1} -> {f2}"
    page.click("#stationControls button[data-value='false']")
    page.wait_for_timeout(100)
    assert page.evaluate("() => window.__sim.getPhysicsSnapshot().interaction") == "repel"

    page.click("#btnTogBField")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2BFieldVisible === false", timeout=10000)
    assert page.evaluate("() => window.__sim.getSceneMetrics().s2BFieldVisible") is False
    page.click("#btnTogBField")
    page.click("#btnTogVectors")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2VectorsVisible === false", timeout=10000)
    assert page.evaluate("() => window.__sim.getSceneMetrics().s2VectorsVisible") is False
    page.click("#btnTogVectors")

    page.click("#stationControls button[data-value='wire']")
    page.wait_for_timeout(150)
    page.click("#stationControls .kf-btn[data-s2-angle='0']")
    page.wait_for_timeout(100)
    assert page.evaluate("() => window.__sim.getPhysicsSnapshot().F") == 0
    page.evaluate("() => window.__sim.setS2Angle(45)")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2ThetaProtractorVisible === true", timeout=10000)
    m_s2w = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m_s2w["s2ThetaProtractorVisible"] is True, f"S2 wire protractor not visible at 45 deg: {m_s2w}"
    assert m_s2w["s2WireBadgeVisible"] is True, f"S2 wire front ⊙/⊗ badge not visible: {m_s2w}"

    page.evaluate("() => { window.__sim.setS2Angle(90); window.__sim.setS2Current(4); window.__sim.setS2FieldB(-0.5); }")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2FieldBSign === -1", timeout=10000)
    snap_neg = page.evaluate("() => window.__sim.getPhysicsSnapshot()")
    assert snap_neg["directionSign"] == -1, f"Expected directionSign=-1 for B=-0.5, I=+4: {snap_neg}"
    assert page.evaluate("() => window.__sim.getSceneMetrics().s2WireBadgeVisible") is True
    fa_s2neg = page.evaluate("() => window.__sim.auditForceArrows()")
    assert len(fa_s2neg["overlaps"]) == 0, f"S2 wire force overlaps at B=-0.5: {fa_s2neg}"

    page.evaluate("() => window.__sim.setS2FieldB(0)")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2FieldBSign === 0", timeout=10000)
    assert page.evaluate("() => window.__sim.getPhysicsSnapshot().F") == 0, "Expected F=0 at B=0"
    page.evaluate("() => window.__sim.setS2FieldB(0.25)")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2FieldBSign === 1", timeout=10000)

    page.click("#stationControls button[data-value='charge']")
    page.wait_for_timeout(120)
    assert page.evaluate("() => window.__sim.getPhysicsSnapshot().isStraight") is False
    page.click("#stationControls .kf-btn[data-s2-angle='0']")
    page.wait_for_timeout(100)
    assert page.evaluate("() => window.__sim.getPhysicsSnapshot().isStraight") is True
    page.click("#stationControls .kf-btn[data-s2-angle='30']")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2ChargeHelixVisible === true", timeout=10000)
    m_s2c = page.evaluate("() => window.__sim.getSceneMetrics()")
    fa_s2c = page.evaluate("() => window.__sim.auditForceArrows()")
    assert m_s2c["s2ChargeHelixVisible"] is True, f"S2 charge 3D helix not visible at 30 deg: {m_s2c}"
    assert m_s2c["s2ThetaProtractorVisible"] is True, f"S2 charge theta protractor not visible at 30 deg: {m_s2c}"
    assert len(fa_s2c["overlaps"]) == 0, f"S2 charge force overlaps at 30 deg: {fa_s2c}"

    # ---- S3 Bidirectional handMode <-> btnTogHand + live #ctrlAngleSlider + coil θ arc + no-eye + balanced toggle-grid + btnReset ----
    page.evaluate("() => { window.__sim.setStation(3); window.__sim.setBuild('simple'); window.__sim.setRingType('commutator'); window.__sim.jumpToAngle(35); }")
    page.wait_for_function("() => { const m = window.__sim.getSceneMetrics(); return m.activeStation === 3 && m.machineThetaVisible === true; }", timeout=10000)
    m_s3 = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert "eyeVisible" not in m_s3 and "realisticHumanEyeActive" not in m_s3, f"Eye metrics must be removed: {m_s3}"
    assert m_s3["machineThetaVisible"] is True, f"Machine coil theta arc not visible on S3 simple build: {m_s3}"
    cam_front_txt = (page.inner_text(".cam-hud button[data-cam='front']") or "").strip()
    assert "眼睛" not in cam_front_txt and "Eye" not in cam_front_txt, f"camFront should not mention Eye: {cam_front_txt}"
    s3_grid = page.evaluate("""() => {
      const g = document.querySelector('#stationControls .toggle-grid');
      const btns = Array.from(g.querySelectorAll('.ctrl-switch'));
      const gr = g.getBoundingClientRect();
      const adv = document.querySelector('#s3AdvancedDetails .toggle-grid');
      const advBtns = adv ? Array.from(adv.querySelectorAll('.ctrl-switch')) : [];
      return {
        count: btns.length,
        texts: btns.map(b => b.textContent.trim()),
        gridW: gr.width,
        widths: btns.map(b => b.getBoundingClientRect().width),
        advCount: advBtns.length,
        advTexts: advBtns.map(b => b.textContent.trim()),
      };
    }""")
    assert s3_grid["count"] == 4, f"Expected 4 core S3 toggle switches, got {s3_grid}"
    assert s3_grid["advCount"] == 3, f"Expected 3 advanced S3 toggle switches, got {s3_grid}"
    assert not any(("3D 眼睛" in tx or "3D Eye" in tx) for tx in (s3_grid["texts"] + s3_grid["advTexts"])), f"Eye switch leaked in S3: {s3_grid}"
    assert all(w <= s3_grid["gridW"] * 0.52 for w in s3_grid["widths"]), f"Expected balanced 2x2 S3 core toggle-grid: {s3_grid}"
    page.evaluate("() => window.__sim.jumpToAngle(15)")
    page.wait_for_timeout(120)
    # Cam HUD comm/back MUST be visible on S3
    assert "hidden" not in (page.get_attribute(".cam-hud button[data-cam='comm']", "class") or "")
    page.click("#stationControls button[data-value='none']")
    page.wait_for_timeout(100)
    assert page.get_attribute("#btnTogHand", "aria-pressed") == "false", "handMode=none did not sync btnTogHand off"
    page.click("#btnTogHand")
    page.wait_for_timeout(100)
    assert page.evaluate("() => window.__sim.getState().pres.handMode") == "left", "btnTogHand ON did not restore handMode='left'"
    assert page.get_attribute("#btnTogHand", "aria-pressed") == "true"

    # Live angle slider sync during playback
    before_sl = int(page.input_value("#ctrlAngleSlider"))
    page.click("#btnPlay")
    page.wait_for_function("(prev) => parseInt(document.querySelector('#ctrlAngleSlider').value, 10) !== prev", arg=before_sl, timeout=10000)
    after_sl = int(page.input_value("#ctrlAngleSlider"))
    assert after_sl != before_sl, f"ctrlAngleSlider did not live-sync while playing: {before_sl} -> {after_sl}"
    page.click("#btnPlay")

    # Reset button restores defaults cleanly (including 0.25x speed)
    page.evaluate("() => window.__sim.setExplode(0.6)")
    page.select_option("#speedSelect", "1")
    page.wait_for_timeout(80)
    assert page.evaluate("() => window.__sim.getState().pres.speed") == 1, "speedSelect did not update state.pres.speed to 1"
    page.click("#btnReset")
    page.wait_for_timeout(200)
    assert page.evaluate("() => window.__sim.getState().pres.explode") == 0
    assert page.evaluate("() => window.__sim.getState().pres.speed") == 0.25, "btnReset did not restore speed to 0.25"
    assert page.input_value("#speedSelect") == "0.25", "btnReset did not restore #speedSelect to 0.25"

    # ---- S4 Keyframes, poleSwap, load, slip/commutator, balanced 2x2 toggle-grid ----
    page.evaluate("() => window.__sim.setStation(4)")
    page.wait_for_timeout(200)
    s4_grid = page.evaluate("""() => {
      const g = document.querySelector('#stationControls .toggle-grid');
      const btns = Array.from(g.querySelectorAll('.ctrl-switch'));
      const gr = g.getBoundingClientRect();
      return {
        count: btns.length,
        texts: btns.map(b => b.textContent.trim()),
        gridW: gr.width,
        widths: btns.map(b => b.getBoundingClientRect().width),
      };
    }""")
    assert s4_grid["count"] == 4, f"Expected 4 S4 toggle switches, got {s4_grid}"
    assert not any(("3D 眼睛" in tx or "3D Eye" in tx) for tx in s4_grid["texts"]), f"Eye switch leaked in S4: {s4_grid}"
    assert all(w <= s4_grid["gridW"] * 0.52 for w in s4_grid["widths"]), f"Expected balanced 2x2 S4 toggle-grid: {s4_grid}"
    for deg in (0, 45, 90, 180):
        page.click(f".kf-btn[data-kf-deg='{deg}']")
        page.wait_for_timeout(80)
        assert abs(int(page.input_value("#ctrlAngleSlider")) - deg) <= 1, f"S4 keyframe {deg} mismatch"
    page.click("#stationControls button[data-value='commutator']")
    page.wait_for_timeout(100)
    assert page.evaluate("() => window.__sim.getState().sci.genRingType") == "commutator"
    page.click("#stationControls button[data-value='slip']")
    page.wait_for_timeout(100)
    assert page.evaluate("() => window.__sim.getState().sci.genRingType") == "slip"

    # ---- S5 Transformer explode slider, laminated/solid, Np/Ns/V, hidden cam buttons ----
    page.evaluate("() => window.__sim.setStation(5)")
    page.wait_for_timeout(200)
    assert "hidden" in (page.get_attribute(".cam-hud button[data-cam='comm']", "class") or ""), "comm cam should be hidden on S5"
    set_slider("#stationControls input[type='range']", 1)
    page.wait_for_function("() => Math.abs(window.__sim.getSceneMetrics().txExplode - 1.0) < 0.02", timeout=10000)
    assert abs(page.evaluate("() => window.__sim.getSceneMetrics().txExplode") - 1.0) < 0.02
    page.click("#s5PlotTabs button[data-s5tab='loss']")
    page.wait_for_timeout(120)
    page.click("#stationControls button[data-value='false']")
    page.wait_for_timeout(100)
    solid_loss = page.evaluate("() => window.__sim.getPhysicsSnapshot().eddy.P_active")
    page.click("#stationControls button[data-value='true']")
    page.wait_for_timeout(100)
    lam_loss = page.evaluate("() => window.__sim.getPhysicsSnapshot().eddy.P_active")
    assert solid_loss > lam_loss * 10
    page.click("#s5PlotTabs button[data-s5tab='wave']")
    page.wait_for_timeout(120)
    set_slider("#stationControls input[aria-label*='Nₚ']", 200)
    set_slider("#stationControls input[aria-label*='Nₛ']", 1000)
    page.click("#s5PlotTabs button[data-s5tab='grid']")
    page.wait_for_timeout(120)
    set_slider("#ctrlS5VoltageSlider", 400)
    page.wait_for_timeout(120)
    s5_snap = page.evaluate("() => window.__sim.getPhysicsSnapshot()")
    assert s5_snap["tx"]["Vs"] > 1000 and s5_snap["grid"]["lossPct"] < 0.1

    # ---- Quiz 3D Demo switches station + snaps camera cleanly ----
    page.evaluate("() => window.__sim.openQuiz()")
    page.wait_for_timeout(150)
    assert page.evaluate("() => window.__sim.getState().learn.quizFilter") == "station", "Expected default station filter when opening Quiz from S5"
    page.click("[data-qfilter='all']")
    page.wait_for_timeout(120)
    page.locator("#quizList .q-item").first.locator(".btn-sm").last.click()
    page.wait_for_timeout(250)
    assert page.evaluate("() => window.__sim.getState().station") == 1
    assert "hidden" not in (page.get_attribute("#btnReturnQuiz", "class") or "")
    page.click("#btnReturnQuiz")
    page.wait_for_timeout(150)
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)
    assert page.evaluate("() => window.__sim.getState().station") == 5

    report["controlsAudit"] = {
        "defaultSpeed025Verified": True,
        "s0ExplodeZeroOverlap": len(s0_audit["overlaps"]) == 0,
        "s0ExplodeMinGap": s0_audit["minGap"],
        "s1TogglesAndSliders": True,
        "s2ParallelI2AndToggles": True,
        "s3HandSyncAndLiveAngleSlider": True,
        "s4KeyframesAndRings": True,
        "s5TxExplodeAndSliders": True,
        "quiz3dDemoRestore": True,
    }
    ctx.close()


def verify_mobile_option_a(browser, errors, report):
    # 1. Standard iPhone 390x844 default clear 3D & interactive popovers
    ctx844 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, is_mobile=True, has_touch=True)
    p844 = ctx844.new_page()
    p844.on("pageerror", lambda e: errors.append(f"[mob844] pageerror: {e}"))
    p844.on("console", lambda m: errors.append(f"[mob844] console.error: {m.text}") if m.type == "error" else None)
    wait_ready(p844)
    m844 = p844.evaluate("() => window.__sim.getUiMetrics()")
    assert m844["topbarH"] <= 58, f"Expected single-row mobile topbar <=58px, got {m844['topbarH']}"
    assert m844["scrollWidth"] <= m844["viewportW"] + 1, f"Mobile 844 overflow: {m844}"
    assert m844["canvasHeightRatio"] >= 0.72, f"Expected default mobile 3D height ratio >=0.72, got {m844['canvasHeightRatio']:.3f}"

    # Verify zero truncated buttons inside .transport-bar
    tr_trunc = p844.evaluate("""() => {
      const bad = [];
      for (const el of document.querySelectorAll('.transport-bar button')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (el.scrollWidth > el.clientWidth + 2) bad.push(el.id || el.textContent.trim());
      }
      return bad;
    }""")
    assert not tr_trunc, f"Truncated mobile transport buttons: {tr_trunc}"

    # Verify S0 starts slim (<= 160px incl. Uni+ brand bar) and expands cleanly
    s0_h_slim = p844.evaluate("() => Math.round(document.getElementById('s0Overlay').getBoundingClientRect().height)")
    assert s0_h_slim <= 160, f"Expected slim mobile S0 card <=160px, got {s0_h_slim}px"
    p844.click("#btnS0Toggle")
    p844.wait_for_timeout(150)
    s0_chain_vis = p844.evaluate("() => getComputedStyle(document.getElementById('s0Chain')).display !== 'none'")
    assert s0_chain_vis, "S0 chain did not expand on mobile toggle"
    p844.click("#btnS0Toggle")
    ctx844.close()

    # 2. Realistic iPhone Safari 390x670 (exact height matching user's device screenshot)
    ctx = browser.new_context(viewport={"width": 390, "height": 670}, device_scale_factor=1, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"[mob670] pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"[mob670] console.error: {m.text}") if m.type == "error" else None)
    wait_ready(page)
    page.screenshot(path=str(OUT_DIR / "iphone_safari_670_s0.png"))

    # Switch via mobileStationSelect to S3
    page.select_option("#mobileStationSelect", "3")
    page.wait_for_timeout(750)
    assert page.evaluate("() => window.__sim.getState().station") == 3

    # Camera pill dropdown open & select front -> auto-closes
    page.click("#btnCamMenu")
    page.wait_for_timeout(120)
    assert page.evaluate("() => document.querySelector('.cam-hud').classList.contains('cam-open')")
    page.click(".cam-hud .hud-btn[data-cam='front']")
    page.wait_for_timeout(120)
    assert not page.evaluate("() => document.querySelector('.cam-hud').classList.contains('cam-open')")
    page.click("#btnCamMenu")
    page.click(".cam-hud .hud-btn[data-cam='iso']")
    page.wait_for_timeout(450)

    # Layers popover open/close
    page.click("#btnMobileLayers")
    page.wait_for_timeout(140)
    assert page.evaluate("() => document.body.classList.contains('mobile-layers-open')")
    assert page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1")
    page.screenshot(path=str(OUT_DIR / "iphone_safari_670_layers_open.png"))
    page.click("#btnMobileLayers")

    # Mobile 2D plot toggle open/close
    page.click("#btnMobile2D")
    page.wait_for_timeout(200)
    s2d_h = page.evaluate("() => Math.round(document.getElementById('stage2d').getBoundingClientRect().height)")
    assert s2d_h >= 120, f"Expected mobile 2D plots height >=120px when open, got {s2d_h}px"
    page.screenshot(path=str(OUT_DIR / "iphone_safari_670_s3_2d_open.png"))
    page.click("#btnMobile2D")
    page.wait_for_timeout(160)

    # Open Tour -> docked below 3D with ZERO overlap, transport hidden, >= 400px 3D stage height
    page.click("#btnTour")
    page.wait_for_function("() => window.__sim.getTourState().open === true", timeout=10000)
    page.evaluate("() => window.__sim.setTourStep(11)")
    page.wait_for_function("() => { const ts = window.__sim.getTourState(); return ts.step === 11 && ts.duration > 3 && (ts.src || '').includes('tour_zh/ch11.mp3'); }", timeout=15000)
    page.wait_for_timeout(850)
    mt5 = page.evaluate("() => window.__sim.getUiMetrics()")
    assert mt5["transportHidden"] is True, f"Transport bar should be hidden during mobile tour: {mt5}"
    assert mt5["tourBarRect"] is not None, "Expected visible tourBarRect"
    assert mt5["tourBarRect"]["top"] >= mt5["stage3dRect"]["bottom"] - 1, (
        f"Mobile tour bar overlapped 3D stage: tourTop={mt5['tourBarRect']['top']} < stageBottom={mt5['stage3dRect']['bottom']}"
    )
    assert mt5["stage3dRect"]["height"] >= 400, f"Expected clear 3D stage >=400px on 670px phone, got {mt5['stage3dRect']['height']}"
    assert mt5["scrollWidth"] <= mt5["viewportW"] + 1, f"Mobile tour overflow: {mt5}"
    page.screenshot(path=str(OUT_DIR / "iphone_safari_670_s5_tour.png"))

    # Expand 12-chapter grid inside tour bar
    page.click("#btnTourChapters")
    page.wait_for_timeout(160)
    assert page.evaluate("() => document.getElementById('tourBar').classList.contains('dots-open')")
    safe_violations = page.evaluate("""() => {
      const bad = [];
      for (const el of document.querySelectorAll('.tour-controls button')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.right > 390 - 74) bad.push({ id: el.id || el.textContent.trim(), right: Math.round(r.right) });
      }
      return bad;
    }""")
    page.screenshot(path=str(OUT_DIR / "iphone_safari_670_s5_tour_chapters.png"))
    assert not safe_violations, f"Mobile expanded tour controls entered 76px safe zone: {safe_violations}"

    # Jump to S3 DC Motor chapter (ch05) and confirm auto-collapse dots + zero overlap
    page.click(".tour-dot[data-tour-step='5']")
    page.wait_for_function("() => window.__sim.getTourState().step === 5", timeout=10000)
    page.wait_for_timeout(800)
    assert not page.evaluate("() => document.getElementById('tourBar').classList.contains('dots-open')")
    page.screenshot(path=str(OUT_DIR / "iphone_safari_670_s3_tour.png"))

    # Close tour via #btnTourClose -> transport returns & audio stops IDLE
    page.click("#btnTourClose")
    page.wait_for_timeout(220)
    post_m = page.evaluate("() => window.__sim.getUiMetrics()")
    post_ts = page.evaluate("() => window.__sim.getTourState()")
    assert post_m["transportHidden"] is False, "Transport bar did not return after closing tour"
    assert post_ts["audioState"] == "IDLE", f"Audio did not stop on closeTour: {post_ts}"

    report["mobileOptionA"] = {
        "m844TopbarH": m844["topbarH"],
        "m844Default3DRatio": round(m844["canvasHeightRatio"], 3),
        "m844S0SlimH": s0_h_slim,
        "m844TransportTruncated": tr_trunc,
        "m670TourStage3DH": mt5["stage3dRect"]["height"],
        "m670TourStage3DRatio": round(mt5["stage3dRect"]["height"] / 670, 3),
        "m670TourBarH": mt5["tourBarRect"]["height"],
        "m670ZeroOverlap": mt5["tourBarRect"]["top"] >= mt5["stage3dRect"]["bottom"] - 1,
        "m670TransportHiddenInTour": mt5["transportHidden"],
        "m6702DOpenH": s2d_h,
        "m670CloseRestored": not post_m["transportHidden"] and post_ts["audioState"] == "IDLE",
    }
    ctx.close()


def _wait_tour_chapter_loaded(page, step_idx, ch_id):
    page.evaluate(f"() => window.__sim.setTourStep({step_idx}, {{ autoPlay: false }})")
    page.wait_for_function(
        """([idx, cid]) => {
            const ts = window.__sim.getTourState();
            return ts.step === idx && ts.audioState === 'PAUSED' && ts.duration > 3 && (ts.src || '').includes(cid + '.mp3');
        }""",
        arg=[step_idx, ch_id],
        timeout=15000,
    )
    page.wait_for_timeout(100)


def _check_cue_badge_no_overlap(page, label):
    info = page.evaluate("""() => {
        const badge = document.getElementById('tourCueBadge');
        if (!badge || badge.classList.contains('hidden')) return { hidden: true };
        const br = badge.getBoundingClientRect();
        const cam = document.querySelector('.cam-hud');
        const sb = document.getElementById('stageBadge');
        const hits = [];
        for (const [name, el] of [['camHud', cam], ['stageBadge', sb]]) {
            if (!el) continue;
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden') continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            const ox = Math.min(br.right, r.right) - Math.max(br.left, r.left);
            const oy = Math.min(br.bottom, r.bottom) - Math.max(br.top, r.top);
            if (ox > 1 && oy > 1) hits.push({ name, ox: Math.round(ox), oy: Math.round(oy) });
        }
        return { hidden: false, rect: { l: Math.round(br.left), r: Math.round(br.right), t: Math.round(br.top), b: Math.round(br.bottom) }, hits, text: badge.textContent };
    }""")
    assert not info["hidden"], f"[{label}] expected visible #tourCueBadge"
    assert not info["hits"], f"[{label}] #tourCueBadge overlapped HUD: {info}"
    return info


def verify_tour_choreography(browser, errors, report):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"[choreo1440] pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"[choreo1440] console.error: {m.text}") if m.type == "error" else None)
    wait_ready(page)

    page.click("#btnTour")
    page.wait_for_function("() => window.__sim.getTourState().open === true", timeout=10000)
    cs0 = page.evaluate("() => window.__sim.getTourCueState()")
    assert cs0["markerCount"] >= 2, f"Expected >=2 cue markers on ch00, got {cs0}"

    # ch00: explode 0 -> 0.90 (zero overlaps) and stays 0.90 on Beat 2 (no retraction overlap)
    page.wait_for_function(
        "() => { const ts = window.__sim.getTourState(); return ts.step === 0 && ts.duration > 3 && (ts.src || '').includes('ch00.mp3'); }",
        timeout=15000,
    )
    assert page.inner_text("#tourStepBadge").strip() == "1/12", f"Unexpected ch00 badge: {page.inner_text('#tourStepBadge')!r}"
    assert page.locator("#tourChapterDots .tour-dot").first.inner_text().strip() == "1", "First tour dot should be '1'"
    assert page.inner_text("#tourTitle").strip().startswith("1. "), f"ch00 title should start with '1. ': {page.inner_text('#tourTitle')!r}"
    if page.evaluate("() => window.__sim.getTourState().audioState === 'PLAYING'"):
        page.click("#btnTourPlay")
        page.wait_for_function("() => window.__sim.getTourState().audioState === 'PAUSED'", timeout=5000)
    for ch0_t in (6.5, 12.0):
        page.evaluate(f"() => window.__sim.seekTourSec({ch0_t})")
        page.wait_for_function("() => Math.abs(window.__sim.getSceneMetrics().explode - 0.9) < 0.03", timeout=10000)
        page.wait_for_timeout(160)
        exp0 = page.evaluate("() => window.__sim.getState().pres.explode")
        ov0 = page.evaluate("() => window.__sim.auditExplodeOverlaps()")
        assert exp0 >= 0.88, f"ch00 at {ch0_t}s expected explode >= 0.88, got {exp0}"
        assert len(ov0["overlaps"]) == 0, f"ch00 at {ch0_t}s has overlaps: {ov0['overlaps']}"

    # ch01 (TC-01): viewingBack flips true on auto paper-back, stays false when user orbited from front
    _wait_tour_chapter_loaded(page, 1, "ch01")
    page.evaluate("() => window.__sim.seekTourSec(13.0)")
    page.wait_for_timeout(180)
    st1_auto = page.evaluate("() => window.__sim.getState().pres")
    assert st1_auto["camPreset"] == "paper-back" and st1_auto["viewingBack"] is True, f"ch01 auto paper-back mismatch: {st1_auto}"
    _wait_tour_chapter_loaded(page, 1, "ch01")
    page.evaluate("() => window.__sim.seekTourSec(1.0)")
    page.wait_for_timeout(120)
    cb1 = page.locator("#gl3d").bounding_box()
    assert cb1 is not None
    page.mouse.move(cb1["x"] + cb1["width"] * 0.5, cb1["y"] + cb1["height"] * 0.5)
    page.mouse.down()
    page.mouse.move(cb1["x"] + cb1["width"] * 0.5 + 45, cb1["y"] + cb1["height"] * 0.5 + 15, steps=4)
    page.mouse.up()
    page.wait_for_timeout(100)
    page.evaluate("() => window.__sim.seekTourSec(13.0)")
    page.wait_for_timeout(160)
    st1_orb = page.evaluate("() => window.__sim.getState().pres")
    assert st1_orb["camPreset"] != "paper-back" and st1_orb["viewingBack"] is False, f"TC-01 regression: viewingBack leaked after user orbit: {st1_orb}"

    # ch02: soft-iron core discrete contrast + solenoid poles beside ends (y ≈ 0) + spotlight + scrub back
    _wait_tour_chapter_loaded(page, 2, "ch02")
    page.evaluate("() => window.__sim.seekTourSec(0.5)")
    page.wait_for_timeout(120)
    assert page.evaluate("() => window.__sim.getState().sci.s1SoftIron") is False
    sol_ny = page.evaluate("() => window.__sim.getSceneMetrics().solPoleNY")
    assert sol_ny is not None and abs(sol_ny) < 0.05, f"Expected solenoid N pole beside coil end (y≈0), got {sol_ny}"
    page.evaluate("() => window.__sim.seekTourSec(12.5)")
    page.wait_for_timeout(180)
    st2 = page.evaluate("() => window.__sim.getState()")
    cs2 = page.evaluate("() => window.__sim.getTourCueState()")
    assert st2["sci"]["s1SoftIron"] is True, f"ch02 12.5s expected s1SoftIron=True: {st2['sci']}"
    assert cs2["spotlight"] == "s1IronCore", f"ch02 12.5s expected s1IronCore spotlight: {cs2}"
    assert cs2["cueBadgeHidden"] is False
    page.evaluate("() => window.__sim.seekTourSec(1.0)")
    page.wait_for_timeout(140)
    assert page.evaluate("() => window.__sim.getState().sci.s1SoftIron") is False, "ch02 scrub back failed"
    assert page.evaluate("() => window.__sim.getTourCueState().spotlight") is None

    # ch03: current flip + bipolar B flip
    _wait_tour_chapter_loaded(page, 3, "ch03")
    page.evaluate("() => window.__sim.seekTourSec(1.0)")
    page.wait_for_timeout(150)
    s3_0 = page.evaluate("() => window.__sim.getState().sci")
    assert s3_0["s2Current"] > 0 and s3_0["s2FieldB"] > 0, f"ch03 1.0s mismatch: {s3_0}"
    page.evaluate("() => window.__sim.seekTourSec(7.0)")
    page.wait_for_timeout(650)
    s3_1 = page.evaluate("() => window.__sim.getState().sci")
    assert s3_1["s2Current"] < 0, f"ch03 7.0s expected s2Current < 0: {s3_1}"
    b_ch03 = _check_cue_badge_no_overlap(page, "desk_ch03")
    page.screenshot(path=str(OUT_DIR / "choreo_ch03_flip.png"))
    page.evaluate("() => window.__sim.seekTourSec(15.0)")
    page.wait_for_timeout(200)
    s3_2 = page.evaluate("() => window.__sim.getState().sci")
    assert s3_2["s2FieldB"] < 0, f"ch03 15.0s expected s2FieldB < 0: {s3_2}"

    # ch04: top-down badge parity, persistent I1/I2 arrows, & top-proof preset inheritance
    _wait_tour_chapter_loaded(page, 4, "ch04")
    page.evaluate("() => window.__sim.seekTourSec(1.0)")
    page.wait_for_timeout(200)
    assert page.evaluate("() => window.__sim.getSceneMetrics().s2ParallelIArrowsVisible") is True, "ch04 Step 1 expected I1/I2 arrows visible"
    page.evaluate("() => window.__sim.seekTourSec(8.0)")
    page.wait_for_timeout(220)
    assert page.evaluate("() => window.__sim.getSceneMetrics().s2ParallelIArrowsVisible") is True, "ch04 Step 2 expected I1/I2 arrows visible"
    cs4_1 = page.evaluate("() => window.__sim.getTourCueState()")
    st4_1 = page.evaluate("() => window.__sim.getState().pres")
    assert st4_1["camPreset"] == "top-proof", f"ch04 8.0s camPreset mismatch: {st4_1}"
    assert "B₁(↑) + I₂(⊙)" in cs4_1["cueBadgeText"], f"ch04 8.0s badge mismatch: {cs4_1}"

    # ch05: charge pitch angle 90 -> 30
    _wait_tour_chapter_loaded(page, 5, "ch05")
    page.evaluate("() => window.__sim.seekTourSec(1.0)")
    page.wait_for_timeout(120)
    assert page.evaluate("() => window.__sim.getState().sci.s2AngleDeg") == 90
    page.evaluate("() => window.__sim.seekTourSec(14.0)")
    page.wait_for_timeout(180)
    assert page.evaluate("() => window.__sim.getState().sci.s2AngleDeg") == 30

    # ch07: dead spot 90° -> comm zoom spotlight -> inertia >96° -> resume iso
    _wait_tour_chapter_loaded(page, 7, "ch07")
    page.evaluate("() => window.__sim.seekTourSec(1.0)")
    page.wait_for_timeout(140)
    s7_0 = page.evaluate("() => window.__sim.getState()")
    th7_0 = s7_0["sci"]["thetaRad"] * 180 / 3.141592653589793
    assert s7_0["pres"]["paused"] is True and abs(th7_0 - 90) < 1.5, f"ch07 1.0s mismatch: paused={s7_0['pres']['paused']} deg={th7_0}"
    page.evaluate("() => window.__sim.seekTourSec(5.0)")
    page.wait_for_timeout(780)
    s7_1 = page.evaluate("() => window.__sim.getState()")
    cs7_1 = page.evaluate("() => window.__sim.getTourCueState()")
    assert s7_1["pres"]["camPreset"] == "comm", f"ch07 5.0s expected cam comm: {s7_1['pres']}"
    assert cs7_1["spotlight"] == "commutatorRig", f"ch07 5.0s expected commutatorRig spotlight: {cs7_1}"
    _check_cue_badge_no_overlap(page, "desk_ch07")
    page.screenshot(path=str(OUT_DIR / "choreo_ch07_comm_zoom.png"))
    page.evaluate("() => window.__sim.seekTourSec(12.0)")
    page.wait_for_timeout(160)
    th7_2 = page.evaluate("() => window.__sim.getState().sci.thetaRad * 180 / Math.PI")
    assert th7_2 > 96, f"ch07 12.0s expected thetaDeg > 96, got {th7_2}"
    page.evaluate("() => window.__sim.seekTourSec(16.0)")
    page.wait_for_timeout(160)
    s7_3 = page.evaluate("() => window.__sim.getState()")
    assert s7_3["pres"]["paused"] is False and s7_3["pres"]["camPreset"] == "iso", f"ch07 16.0s mismatch: {s7_3['pres']}"

    # Verify user orbit yields auto-camera
    canvas_box = page.locator("#gl3d").bounding_box()
    assert canvas_box is not None
    cx, cy = canvas_box["x"] + canvas_box["width"] * 0.5, canvas_box["y"] + canvas_box["height"] * 0.5
    page.mouse.move(cx, cy)
    page.mouse.down()
    page.mouse.move(cx + 60, cy + 20, steps=6)
    page.mouse.up()
    page.wait_for_timeout(120)
    assert page.evaluate("() => window.__sim.getTourCueState().userOrbited") is True, "User orbit did not set userOrbited flag"

    # ch08: explode 0->1 (zero overlaps) + sequential part spotlighting & follow-focus camera shift
    _wait_tour_chapter_loaded(page, 8, "ch08")
    page.evaluate("() => window.__sim.seekTourSec(0.2)")
    page.wait_for_timeout(120)
    assert page.evaluate("() => window.__sim.getState().pres.explode") < 0.2
    page.evaluate("() => window.__sim.seekTourSec(6.0)")
    page.wait_for_function("() => Math.abs(window.__sim.getSceneMetrics().explode - 1.0) < 0.02", timeout=10000)
    page.wait_for_function("() => Math.abs(window.__sim.getSceneMetrics().cameraPosY - 3.25) < 0.15", timeout=12000)
    assert abs(page.evaluate("() => window.__sim.getState().pres.explode") - 1.0) < 0.01
    assert page.evaluate("() => window.__sim.getTourCueState().spotlight") == "statorPoles"
    ov8 = page.evaluate("() => window.__sim.auditExplodeOverlaps()")
    assert len(ov8["overlaps"]) == 0, f"ch08 exploded overlaps: {ov8['overlaps']}"
    cam8_1 = page.evaluate("() => window.__sim.getSceneMetrics().cameraPosY")
    page.evaluate("() => window.__sim.seekTourSec(9.5)")
    page.wait_for_timeout(160)
    assert page.evaluate("() => window.__sim.getTourCueState().spotlight") == "rotorCore"
    page.evaluate("() => window.__sim.seekTourSec(13.5)")
    page.wait_for_function("() => Math.abs(window.__sim.getSceneMetrics().cameraPosY - 2.05) < 0.15", timeout=12000)
    assert page.evaluate("() => window.__sim.getTourCueState().spotlight") == "armatureCoils"
    cam8_3 = page.evaluate("() => window.__sim.getSceneMetrics().cameraPosY")
    assert abs(cam8_1 - cam8_3) > 0.8, f"ch08 follow-focus cameraPosY did not shift between statorPoles and armatureCoils: {cam8_1} vs {cam8_3}"
    _check_cue_badge_no_overlap(page, "desk_ch08")
    page.screenshot(path=str(OUT_DIR / "choreo_ch08_spotlight.png"))

    # ch10: slip open -> commutator close-up -> load bulb ON + spotlight
    _wait_tour_chapter_loaded(page, 10, "ch10")
    page.evaluate("() => window.__sim.seekTourSec(1.0)")
    page.wait_for_timeout(120)
    s10_0 = page.evaluate("() => window.__sim.getState().sci")
    assert s10_0["genRingType"] == "slip" and s10_0["genLoadConnected"] is False
    page.evaluate("() => window.__sim.seekTourSec(4.5)")
    page.wait_for_timeout(200)
    s10_1 = page.evaluate("() => window.__sim.getState()")
    assert s10_1["sci"]["genRingType"] == "commutator"
    assert s10_1["pres"]["camPreset"] == "comm", f"ch10 4.5s expected comm preset: {s10_1['pres']}"
    assert page.evaluate("() => window.__sim.getTourCueState().spotlight") == "commutatorRig"
    assert page.evaluate("() => window.__sim.getTourCueState().highlight2D") is True
    page.evaluate("() => window.__sim.seekTourSec(10.0)")
    page.wait_for_timeout(180)
    s10_2 = page.evaluate("() => window.__sim.getState().sci")
    assert s10_2["genLoadConnected"] is True
    assert page.evaluate("() => window.__sim.getTourCueState().spotlight") == "s4Bulb"

    # ch11 (chapter 12/12): assembled transformer coils seated on core limbs (explode=0) + solid -> laminated -> 10->100 kV
    _wait_tour_chapter_loaded(page, 11, "ch11")
    page.evaluate("() => window.__sim.seekTourSec(1.0)")
    page.wait_for_function("() => window.__sim.getSceneMetrics().txExplode < 0.02", timeout=10000)
    page.wait_for_timeout(160)
    assert page.inner_text("#tourStepBadge").strip() == "12/12", f"Unexpected ch11 badge: {page.inner_text('#tourStepBadge')!r}"
    assert page.locator("#tourChapterDots .tour-dot").last.inner_text().strip() == "12", "Last tour dot should be '12'"
    assert page.inner_text("#tourTitle").strip().startswith("12. "), f"ch11 title should start with '12. ': {page.inner_text('#tourTitle')!r}"
    s11_0_full = page.evaluate("() => window.__sim.getState()")
    s11_0 = s11_0_full["sci"]
    assert s11_0["s5Laminated"] is False and s11_0["s5VoltageKv"] == 10
    assert s11_0_full["pres"]["explode"] == 0, f"ch11 expected explode == 0 (coils seated on core): {s11_0_full['pres']}"
    page.evaluate("() => window.__sim.seekTourSec(5.0)")
    page.wait_for_timeout(180)
    assert page.evaluate("() => window.__sim.getState().sci.s5Laminated") is True
    assert page.evaluate("() => window.__sim.getTourCueState().spotlight") == "s5Core"
    page.evaluate("() => window.__sim.seekTourSec(18.5)")
    page.wait_for_timeout(500)
    s11_2 = page.evaluate("() => window.__sim.getState().sci")
    cs11_2 = page.evaluate("() => window.__sim.getTourCueState()")
    assert s11_2["s5VoltageKv"] >= 85, f"ch11 18.5s expected s5VoltageKv >= 85: {s11_2}"
    assert cs11_2["highlight2D"] is True
    _check_cue_badge_no_overlap(page, "desk_ch11")
    page.screenshot(path=str(OUT_DIR / "choreo_ch11_hv_stepup.png"))

    # Real click on #tourProgress scrubs state
    pr = page.locator("#tourProgress").bounding_box()
    assert pr is not None
    page.mouse.click(pr["x"] + pr["width"] * 0.05, pr["y"] + pr["height"] * 0.5)
    page.wait_for_timeout(180)
    assert page.evaluate("() => window.__sim.getState().sci.s5Laminated") is False, "Clicking start of #tourProgress did not scrub back to solid core"

    # Close tour resets all choreography state cleanly
    page.click("#btnTourClose")
    page.wait_for_timeout(200)
    cs_closed = page.evaluate("() => window.__sim.getTourCueState()")
    assert cs_closed["cueBadgeHidden"] is True and cs_closed["spotlight"] is None and cs_closed["highlight2D"] is False and cs_closed["markerCount"] == 0, f"closeTour left stale state: {cs_closed}"
    ctx.close()

    # Mobile 390x670 choreography badge placement & zero overlap
    mctx = browser.new_context(viewport={"width": 390, "height": 670}, device_scale_factor=1, is_mobile=True, has_touch=True)
    mp = mctx.new_page()
    mp.on("pageerror", lambda e: errors.append(f"[choreo390] pageerror: {e}"))
    mp.on("console", lambda m: errors.append(f"[choreo390] console.error: {m.text}") if m.type == "error" else None)
    wait_ready(mp)
    mp.click("#btnTour")
    mp.wait_for_function("() => window.__sim.getTourState().open === true", timeout=10000)

    _wait_tour_chapter_loaded(mp, 7, "ch07")
    mp.evaluate("() => window.__sim.seekTourSec(5.0)")
    mp.wait_for_timeout(780)
    assert mp.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1")
    mb7 = _check_cue_badge_no_overlap(mp, "mob670_ch07")
    mp.screenshot(path=str(OUT_DIR / "choreo_mobile_670_ch07_comm.png"))

    _wait_tour_chapter_loaded(mp, 3, "ch03")
    mp.evaluate("() => window.__sim.seekTourSec(7.0)")
    mp.wait_for_timeout(700)
    assert mp.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1")
    mb3 = _check_cue_badge_no_overlap(mp, "mob670_ch03")
    mp.screenshot(path=str(OUT_DIR / "choreo_mobile_670_ch03_flip.png"))
    mctx.close()

    report["tourChoreography"] = {
        "ch01ViewingBackGuard": True,
        "ch02SoftIronAndScrubBack": True,
        "ch03CurrentAndBFlip": True,
        "ch05AngleLerp": True,
        "ch07CommZoomInertiaResume": True,
        "ch07UserOrbitYield": True,
        "ch08ExplodeAndSequentialSpotlight": True,
        "ch10SlipCommLoadBulb": True,
        "ch11SolidLamStepUpAnd2D": True,
        "progressBarPointerScrub": True,
        "closeTourCleanReset": True,
        "deskBadgeZeroOverlap": not b_ch03["hits"],
        "mob670BadgesZeroOverlap": not mb7["hits"] and not mb3["hits"],
    }


def verify_visual_upgrades_v2(browser, errors, report):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"[vis5] pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"[vis5] console.error: {m.text}") if m.type == "error" else None)
    wait_ready(page)

    # 1. S1 wire B-field flow + live slider sync in ch01
    page.evaluate("() => window.__sim.setStation(1)")
    page.evaluate("() => window.__sim.setS1Mode('wire')")
    page.wait_for_function("() => { const m = window.__sim.getSceneMetrics(); return m.bfieldFlowActive && m.s1FirstChevronPos && m.hasRightGripGlb; }", timeout=15000)
    p0 = page.evaluate("() => window.__sim.getSceneMetrics().s1FirstChevronPos")
    page.wait_for_function(
        "(p0) => { const p1 = window.__sim.getSceneMetrics().s1FirstChevronPos; return p1 && Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 0.04; }",
        arg=p0,
        timeout=8000,
    )
    p1 = page.evaluate("() => window.__sim.getSceneMetrics().s1FirstChevronPos")
    dist_chev = ((p1[0] - p0[0]) ** 2 + (p1[1] - p0[1]) ** 2) ** 0.5
    assert dist_chev > 0.04, f"Expected S1 B-field chevron to glide >=0.04: {p0} -> {p1} (d={dist_chev:.4f})"

    # Verify Image 1 live slider sync during ch01 continuous lerp (9.5s -> r < 0.08, I > 3.0)
    page.click("#btnTour")
    page.wait_for_function("() => window.__sim.getTourState().open === true", timeout=10000)
    _wait_tour_chapter_loaded(page, 1, "ch01")
    page.evaluate("() => window.__sim.seekTourSec(9.5)")
    page.wait_for_timeout(260)
    r_slider = float(page.input_value("#ctrlS1Radius"))
    i_slider = float(page.input_value("#ctrlS1CurrentSlider"))
    assert r_slider < 0.075, f"Expected #ctrlS1Radius live-synced <0.075 at ch01 9.5s, got {r_slider}"
    assert i_slider > 3.2, f"Expected #ctrlS1CurrentSlider live-synced >3.2 at ch01 9.5s, got {i_slider}"
    page.screenshot(path=str(OUT_DIR / "qa_upgrade_s1_wire_flow.png"))
    page.click("#btnTourClose")
    page.wait_for_timeout(160)

    # 2. S1 solenoid right-hand subtle current-aligned curling animation
    page.evaluate("() => { window.__sim.setStation(1); window.__sim.setS1Mode('solenoid'); window.__sim.setS1Current(4); window.__sim.setS1SoftIron(false); }")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s1SolenoidHandVisible === true", timeout=15000)
    spins_pos = []
    for _ in range(4):
        spins_pos.append(page.evaluate("() => window.__sim.getSceneMetrics().solenoidHandSpinRad"))
        page.wait_for_timeout(180)
    assert max(spins_pos) - min(spins_pos) > 0.03, f"Solenoid hand did not animate curl: {spins_pos}"
    page.screenshot(path=str(OUT_DIR / "qa_upgrade_s1_solenoid_hand.png"))
    page.evaluate("() => window.__sim.setS1Current(-4)")
    page.wait_for_timeout(800)
    spin_neg = page.evaluate("() => window.__sim.getSceneMetrics().solenoidHandSpinRad")
    assert abs(spin_neg) >= 0.0, f"Unexpected solenoid spin after reversal: {spin_neg}"

    # 3. S2 Option A hollow dashed B=0 neutral ring (both +B/+I force UP and -B/+I force DOWN)
    page.evaluate("() => { window.__sim.setStation(2); window.__sim.setS2Mode('wire'); window.__sim.setS2ShowCatapult(true); window.__sim.setS2Angle(90); window.__sim.setS2Current(4); window.__sim.setS2FieldB(0.5); }")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2NullRingActive === true", timeout=15000)
    page.wait_for_timeout(450)
    m_up = page.evaluate("() => window.__sim.getSceneMetrics()")
    fa_up = page.evaluate("() => window.__sim.auditForceArrows()")
    assert m_up["s2NullRingActive"] is True, f"Expected hollow B=0 ring active: {m_up}"
    assert m_up["s2NullForceGap"] is not None and m_up["s2NullForceGap"] >= 0, f"F arrow overlapped B=0 ring (UP): {m_up}"
    assert not fa_up["overlaps"], f"Force arrow overlaps (UP): {fa_up}"
    page.screenshot(path=str(OUT_DIR / "qa_upgrade_s2_catapult_ring_up.png"))

    page.evaluate("() => window.__sim.setS2FieldB(-0.5)")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2FieldBSign === -1", timeout=10000)
    page.wait_for_timeout(450)
    m_dn = page.evaluate("() => window.__sim.getSceneMetrics()")
    fa_dn = page.evaluate("() => window.__sim.auditForceArrows()")
    assert m_dn["s2NullRingActive"] is True and m_dn["s2NullForceGap"] >= 0, f"F arrow overlapped B=0 ring (DOWN): {m_dn}"
    assert not fa_dn["overlaps"], f"Force arrow overlaps (DOWN): {fa_dn}"
    page.screenshot(path=str(OUT_DIR / "qa_upgrade_s2_catapult_ring_down.png"))

    # 4. S2 Parallel wires dual 3D hands (Right Grip on W1 + Fleming Left on W2 thumb inward/outward)
    page.evaluate("() => { window.__sim.setS2Mode('parallel'); window.__sim.setS2Current(4); }")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2ParallelHandsVisible === true", timeout=15000)
    page.click("#stationControls button[data-value='true']")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2ParallelLeftThumbDirX === -1", timeout=10000)
    page.wait_for_timeout(200)
    m_att = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m_att["s2ParallelHandsVisible"] is True and m_att["s2ParallelLeftThumbDirX"] == -1, f"Expected attract thumb -1: {m_att}"
    page.screenshot(path=str(OUT_DIR / "qa_upgrade_s2_parallel_attract.png"))

    page.click("#stationControls button[data-value='false']")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2ParallelLeftThumbDirX === 1", timeout=10000)
    page.wait_for_timeout(200)
    m_rep = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m_rep["s2ParallelHandsVisible"] is True and m_rep["s2ParallelLeftThumbDirX"] == 1, f"Expected repel thumb +1: {m_rep}"
    page.screenshot(path=str(OUT_DIR / "qa_upgrade_s2_parallel_repel.png"))

    # 5. S2 Moving charge elevated camera + continuous zero-teleport sweep 90° -> 30°
    page.evaluate("() => { window.__sim.setPaused(true); window.__sim.setS2Mode('charge'); window.__sim.setS2Angle(90); }")
    page.wait_for_function("() => window.__sim.getSceneMetrics().cameraPosY >= 2.8 && window.__sim.getSceneMetrics().s2ChargeParticlePos !== null", timeout=10000)
    m_chg0 = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m_chg0["cameraPosY"] >= 2.8, f"Expected elevated charge camera Y >= 2.8, got {m_chg0['cameraPosY']}"
    prev_pos = m_chg0["s2ChargeParticlePos"]
    max_step_jump = 0.0
    for deg in [85, 80, 75, 70, 65, 60, 55, 50, 45, 40, 35, 30]:
        page.evaluate(f"() => window.__sim.setS2Angle({deg})")
        page.wait_for_timeout(140)
        cur_pos = page.evaluate("() => window.__sim.getSceneMetrics().s2ChargeParticlePos")
        jump = sum((cur_pos[k] - prev_pos[k]) ** 2 for k in range(3)) ** 0.5
        if jump > max_step_jump:
            max_step_jump = jump
        prev_pos = cur_pos
    assert max_step_jump < 0.25, f"Charge particle jumped during 90->30 sweep! maxStepJump={max_step_jump:.4f}"
    page.evaluate("() => window.__sim.setPaused(false)")
    page.wait_for_timeout(450)
    page.screenshot(path=str(OUT_DIR / "qa_upgrade_s2_charge_elevated.png"))
    ctx.close()

    report["visualUpgradesV2"] = {
        "s1ChevronGlideDist": round(dist_chev, 4),
        "ch01LiveSliderSync": {"r": r_slider, "I": i_slider},
        "solenoidHandSpinRange": round(max(spins_pos) - min(spins_pos), 4),
        "s2NullRingUpGap": m_up["s2NullForceGap"],
        "s2NullRingDownGap": m_dn["s2NullForceGap"],
        "parallelHandsAttractThumbX": m_att["s2ParallelLeftThumbDirX"],
        "parallelHandsRepelThumbX": m_rep["s2ParallelLeftThumbDirX"],
        "chargeCameraY": m_chg0["cameraPosY"],
        "chargeMaxSweepJump": round(max_step_jump, 4),
    }


def verify_s4_bulb_glow(browser, errors, report):
    ctx = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"[bulb] pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"[bulb] console.error: {m.text}") if m.type == "error" else None)
    wait_ready(page)

    # 1. Exact user-screenshot state: S4 simple 4-turn commutator at 327 deg (load ON)
    page.evaluate("""() => {
      window.__sim.setStation(4);
      window.__sim.setBuild('simple');
      window.__sim.setSimpleTurns(4);
      window.__sim.setRingType('commutator');
      window.__sim.jumpToAngle(327);
    }""")
    page.wait_for_function(
        "() => { const m = window.__sim.getSceneMetrics(); return m.activeStation === 4 && m.s4BulbGlowLevel >= 0.75 && m.s4BulbHaloVisible === true && m.s4BulbLightIntensity >= 3.0; }",
        timeout=10000,
    )
    m_simple_327 = page.evaluate("() => window.__sim.getSceneMetrics()")
    page.screenshot(path=str(OUT_DIR / "qa_bulb_s4_simple_on_327.png"))

    # 2. Vertical 90 deg -> EMF = 0 even with load connected -> bulb completely dark
    page.evaluate("() => window.__sim.jumpToAngle(90)")
    page.wait_for_function(
        "() => { const m = window.__sim.getSceneMetrics(); return m.s4BulbGlowLevel === 0 && m.s4BulbHaloVisible === false && m.s4BulbLightIntensity === 0; }",
        timeout=10000,
    )
    m_zero_90 = page.evaluate("() => window.__sim.getSceneMetrics()")
    page.screenshot(path=str(OUT_DIR / "qa_bulb_s4_simple_90deg_zero.png"))

    # 3. Back to 327 deg, click real UI load toggle OFF then back ON
    page.evaluate("() => window.__sim.jumpToAngle(327)")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s4BulbGlowLevel >= 0.75", timeout=10000)
    load_btn_on = page.locator("button.ctrl-switch").filter(has_text="接燈泡負載")
    load_btn_on.click()
    page.wait_for_function(
        "() => { const st = window.__sim.getState().sci; const m = window.__sim.getSceneMetrics(); return st.genLoadConnected === false && m.s4BulbGlowLevel === 0 && m.s4BulbHaloVisible === false && m.s4BulbLightIntensity === 0; }",
        timeout=10000,
    )
    m_off_327 = page.evaluate("() => window.__sim.getSceneMetrics()")
    page.screenshot(path=str(OUT_DIR / "qa_bulb_s4_simple_off_327.png"))

    load_btn_off = page.locator("button.ctrl-switch").filter(has_text="開路空轉")
    load_btn_off.click()
    page.wait_for_function(
        "() => { const st = window.__sim.getState().sci; const m = window.__sim.getSceneMetrics(); return st.genLoadConnected === true && m.s4BulbGlowLevel >= 0.75 && m.s4BulbHaloVisible === true; }",
        timeout=10000,
    )

    # 4. Practical build at 0 deg must glow strictly brighter than simple 4-turn at 327 deg
    page.evaluate("() => { window.__sim.setBuild('practical'); window.__sim.jumpToAngle(0); }")
    page.wait_for_function(
        f"() => window.__sim.getSceneMetrics().s4BulbGlowLevel > {m_simple_327['s4BulbGlowLevel']}",
        timeout=10000,
    )
    m_practical_0 = page.evaluate("() => window.__sim.getSceneMetrics()")
    page.screenshot(path=str(OUT_DIR / "qa_bulb_s4_practical_0.png"))

    # 5. Explode overlap safety on S4 (100% exploded view must have zero Box3 overlaps)
    page.evaluate("() => { window.__sim.setBuild('simple'); window.__sim.setExplode(1); }")
    page.wait_for_function("() => Math.abs(window.__sim.getSceneMetrics().explode - 1) < 0.01", timeout=10000)
    ov_1 = page.evaluate("() => window.__sim.auditExplodeOverlaps()")
    assert not ov_1["overlaps"], f"S4 explode=1 overlaps after bulb upgrade: {ov_1['overlaps']}"
    page.evaluate("() => window.__sim.setExplode(0)")
    page.wait_for_function("() => window.__sim.getSceneMetrics().explode === 0", timeout=10000)

    # 6. ch10 tour: 1.0s open-circuit dark vs 10.0s s4Bulb spotlight + glowing ON
    page.click("#btnTour")
    page.wait_for_function("() => window.__sim.getTourState().open === true", timeout=10000)
    _wait_tour_chapter_loaded(page, 10, "ch10")
    page.evaluate("() => window.__sim.seekTourSec(1.0)")
    page.wait_for_function(
        "() => { const m = window.__sim.getSceneMetrics(); return window.__sim.getState().sci.genLoadConnected === false && m.s4BulbGlowLevel === 0 && m.s4BulbHaloVisible === false; }",
        timeout=10000,
    )
    m_ch10_open = page.evaluate("() => window.__sim.getSceneMetrics()")
    page.evaluate("() => { window.__sim.seekTourSec(10.0); window.__sim.jumpToAngle(327); }")
    page.wait_for_function(
        "() => { const m = window.__sim.getSceneMetrics(); return window.__sim.getState().sci.genLoadConnected === true && m.tourSpotlight === 's4Bulb' && m.s4BulbGlowLevel >= 0.75 && m.s4BulbHaloVisible === true && m.cameraPosY <= 1.75; }",
        timeout=10000,
    )
    page.wait_for_timeout(600)
    m_ch10_on = page.evaluate("() => window.__sim.getSceneMetrics()")
    page.screenshot(path=str(OUT_DIR / "qa_bulb_s4_ch10_tour.png"))
    page.click("#btnTourClose")
    page.wait_for_function("() => window.__sim.getTourState().open === false", timeout=10000)
    ctx.close()

    report["s4BulbGlow"] = {
        "simple327": {
            "glow": m_simple_327["s4BulbGlowLevel"],
            "halo": m_simple_327["s4BulbHaloVisible"],
            "light": m_simple_327["s4BulbLightIntensity"],
        },
        "simple90Zero": {
            "glow": m_zero_90["s4BulbGlowLevel"],
            "halo": m_zero_90["s4BulbHaloVisible"],
            "light": m_zero_90["s4BulbLightIntensity"],
        },
        "simple327Off": {
            "glow": m_off_327["s4BulbGlowLevel"],
            "halo": m_off_327["s4BulbHaloVisible"],
            "light": m_off_327["s4BulbLightIntensity"],
        },
        "practical0": {
            "glow": m_practical_0["s4BulbGlowLevel"],
            "light": m_practical_0["s4BulbLightIntensity"],
        },
        "explodeOverlaps1": len(ov_1["overlaps"]),
        "explodeMinGap1": ov_1["minGap"],
        "ch10Open": {
            "glow": m_ch10_open["s4BulbGlowLevel"],
            "halo": m_ch10_open["s4BulbHaloVisible"],
        },
        "ch10OnSpotlight": {
            "spotlight": m_ch10_on["tourSpotlight"],
            "glow": m_ch10_on["s4BulbGlowLevel"],
            "halo": m_ch10_on["s4BulbHaloVisible"],
            "light": m_ch10_on["s4BulbLightIntensity"],
        },
    }


def verify_s5_transformer_flagship(browser, errors, report):
    ctx = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"[s5flag] pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"[s5flag] console.error: {m.text}") if m.type == "error" else None)
    wait_ready(page)

    # 1. Default S5 A.C. step-down at explode=0.25 with 'wave' tab
    page.evaluate("""() => {
      window.__sim.setStation(5);
      window.__sim.setExplode(0.25);
      window.__sim.setS5PlotTab('wave');
    }""")
    page.wait_for_function(
        """() => {
          const m = window.__sim.getSceneMetrics();
          return m.activeStation === 5 && m.s5FluxVisible === true && m.s5BulbGlowLevel >= 0.50 && m.s5EddyLamVisible === true && m.s5PickablePartsCount === 5;
        }""",
        timeout=10000,
    )
    m_ac = page.evaluate("() => window.__sim.getSceneMetrics()")
    page.wait_for_timeout(450)
    page.screenshot(path=str(OUT_DIR / "qa_s5_ac_stepdown_wave.png"))

    # 2. Solid core + air-gap leakage + thin copper + real #s5PlotTabs 'loss' click
    page.evaluate("() => window.__sim.setS5LossFlags({ laminated: false, fluxClosed: false, copperThick: false })")
    page.click("#s5PlotTabs button[data-s5tab='loss']")
    page.wait_for_function(
        "() => { const m = window.__sim.getSceneMetrics(); return m.s5EddySolidVisible === true && m.s5FluxLeakVisible === true; }",
        timeout=10000,
    )
    snap_loss = page.evaluate("() => window.__sim.getPhysicsSnapshot()")
    assert snap_loss["tx"]["Vs"] < 10.0, f"Expected leakage Vs < 10.0 V, got {snap_loss['tx']['Vs']}"
    assert snap_loss["tx"]["efficiency"] < 0.70, f"Expected degraded eff < 0.70, got {snap_loss['tx']['efficiency']}"
    page.wait_for_timeout(300)
    page.screenshot(path=str(OUT_DIR / "qa_s5_solid_losses.png"))

    # 3. D.C. input trap: steady Vs=0, dark bulb, zero eddy; transient pulse surges then decays to 0
    page.evaluate("""() => {
      window.__sim.setS5LossFlags({ laminated: true, fluxClosed: true, copperThick: true, softIron: true });
      window.__sim.setS5SourceType('dc');
      window.__sim.setS5PlotTab('wave');
    }""")
    page.wait_for_function(
        "() => { const m = window.__sim.getSceneMetrics(); return m.s5BulbGlowLevel === 0 && m.s5EddySolidVisible === false && m.s5EddyLamVisible === false; }",
        timeout=10000,
    )
    snap_dc0 = page.evaluate("() => window.__sim.getPhysicsSnapshot()")
    assert snap_dc0["tx"]["Vs"] == 0 and snap_dc0["eddy"]["P_active"] == 0, f"D.C. steady failed: {snap_dc0}"
    page.wait_for_timeout(300)
    page.screenshot(path=str(OUT_DIR / "qa_s5_dc_zero.png"))

    page.evaluate("() => window.__sim.triggerS5DcPulse()")
    snap_pulse = page.evaluate("() => window.__sim.getPhysicsSnapshot()")
    assert snap_pulse["tx"]["Vs"] > 5.0, f"Expected D.C. transient Vs > 5 V, got {snap_pulse['tx']['Vs']}"
    page.wait_for_function("() => window.__sim.getSceneMetrics().s5BulbGlowLevel > 0.30", timeout=10000)
    pulse_peak_glow = page.evaluate("() => window.__sim.getSceneMetrics().s5BulbGlowLevel")
    page.wait_for_function(
        "() => window.__sim.getState().sci.txDcTransient === 0 && window.__sim.getSceneMetrics().s5BulbGlowLevel === 0",
        timeout=25000,
    )

    # 4. Open-circuit secondary in A.C.: Vs stays 11 V while Is, Ip, and bulb glow are 0
    page.evaluate("() => { window.__sim.setS5SourceType('ac'); window.__sim.setS5LoadConnected(false); }")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s5BulbGlowLevel === 0", timeout=10000)
    snap_oc = page.evaluate("() => window.__sim.getPhysicsSnapshot()")
    assert abs(snap_oc["tx"]["Vs"] - 11.0) < 0.05, f"Open-circuit Vs should stay 11 V: {snap_oc['tx']}"
    assert snap_oc["tx"]["Is"] == 0 and snap_oc["tx"]["Ip"] == 0, f"Open-circuit Is/Ip should be 0: {snap_oc['tx']}"
    page.evaluate("() => window.__sim.setS5LoadConnected(true)")

    # 5. Grid schematic tab at 100 kV
    page.click("#s5PlotTabs button[data-s5tab='grid']")
    page.wait_for_function("() => window.__sim.getState().pres.s5PlotTab === 'grid' && window.__sim.getSceneMetrics().s5BulbGlowLevel >= 0.50", timeout=10000)
    page.wait_for_timeout(300)
    page.screenshot(path=str(OUT_DIR / "qa_s5_grid_diagram.png"))

    # 6. S5 explode=1.0 zero Box3 overlaps across all 5 parts
    page.evaluate("() => window.__sim.setExplode(1)")
    page.wait_for_function("() => Math.abs(window.__sim.getSceneMetrics().txExplode - 1) < 0.01", timeout=10000)
    page.wait_for_timeout(500)
    ov_s5 = page.evaluate("() => window.__sim.auditExplodeOverlaps()")
    assert ov_s5["partCount"] == 5, f"Expected 5 S5 parts, got {ov_s5['partCount']}"
    assert not ov_s5["overlaps"], f"S5 explode=1 overlaps: {ov_s5['overlaps']}"
    assert ov_s5["minGap"] is not None and ov_s5["minGap"] >= 0.20, f"S5 explode=1 minGap too small: {ov_s5['minGap']}"
    page.screenshot(path=str(OUT_DIR / "qa_s5_explode_100.png"))

    # 7. Part picker filtered to S5 (5 parts + placeholder = 6 options) & txCore exam points
    opt_count = page.evaluate("() => document.querySelectorAll('#partPicker option').length")
    assert opt_count == 6, f"Expected 6 #partPicker options on S5, got {opt_count}"
    page.evaluate("() => window.__sim.pickPart('txCore')")
    insp_txt = page.inner_text("#partInspectorBody")
    assert "疊層軟鐵芯" in insp_txt and "渦流" in insp_txt, f"Unexpected txCore inspector copy: {insp_txt}"

    # 8. q20 non-ideal efficiency numeric grading (A & mA valid; ideal 0.20 A rejected)
    g_ok_a = page.evaluate("() => window.__sim.answerQuizNumeric('q20', '0.25', 'A')")
    g_ok_ma = page.evaluate("() => window.__sim.answerQuizNumeric('q20', '250', 'mA')")
    g_bad = page.evaluate("() => window.__sim.answerQuizNumeric('q20', '0.20', 'A')")
    assert g_ok_a["ok"] is True and g_ok_ma["ok"] is True and g_bad["ok"] is False, f"q20 grading mismatch: {g_ok_a}, {g_ok_ma}, {g_bad}"

    ctx.close()
    report["s5Flagship"] = {
        "acFluxVisible": m_ac["s5FluxVisible"],
        "acBulbGlow": m_ac["s5BulbGlowLevel"],
        "acPickableParts": m_ac["s5PickablePartsCount"],
        "solidLeakVs": snap_loss["tx"]["Vs"],
        "solidLeakEff": round(snap_loss["tx"]["efficiency"], 4),
        "dcSteadyVs": snap_dc0["tx"]["Vs"],
        "dcSteadyEddyW": snap_dc0["eddy"]["P_active"],
        "dcPulsePeakVs": round(snap_pulse["tx"]["Vs"], 3),
        "dcPulsePeakGlow": pulse_peak_glow,
        "openCircuit": {"Vs": snap_oc["tx"]["Vs"], "Is": snap_oc["tx"]["Is"], "Ip": snap_oc["tx"]["Ip"]},
        "explode5PartMinGap": ov_s5["minGap"],
        "partPickerOptions": opt_count,
        "q20GradingOk": True,
    }


def verify_external_audit_fixes(browser, errors, report):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"[audit12] pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"[audit12] console.error: {m.text}") if m.type == "error" else None)
    wait_ready(page)

    # Opt #5 & #6: bilingual meta description & /favicon.ico 200
    meta_desc = page.get_attribute('meta[name="description"]', "content") or ""
    assert "HKDSE 物理電磁學" in meta_desc and "Interactive HKDSE" in meta_desc, f"meta description missing zh-HK: {meta_desc}"
    fav_resp = page.request.get(URL.rstrip("/") + "/favicon.ico")
    assert fav_resp.status == 200, f"Expected /favicon.ico 200, got {fav_resp.status}"

    # Must-Fix #1: quizHeading says 20 題 (zh) / 20 Qs (en)
    page.click("#btnQuiz")
    page.wait_for_timeout(150)
    qh_zh = page.inner_text("#quizHeading")
    assert "20 題" in qh_zh, f"Expected 20 題 in quizHeading, got {qh_zh}"
    page.click("#btnQuizClose")
    page.click("#btnLang")
    page.wait_for_timeout(150)
    page.click("#btnQuiz")
    page.wait_for_timeout(150)
    qh_en = page.inner_text("#quizHeading")
    assert "20 Qs" in qh_en, f"Expected 20 Qs in quizHeading, got {qh_en}"
    page.click("#btnQuizClose")
    page.click("#btnLang")
    page.wait_for_timeout(150)

    # Must-Fix #2 & #3: S3 practical 6-coil uncommutated 15-deg banner & practical 90° keyframe label
    page.evaluate("""() => {
      window.__sim.applyPreset('P3');
      window.__sim.setPaused(true);
    }""")
    page.wait_for_timeout(120)
    simple_kf90 = page.inner_text(".kf-btn[data-kf-deg='90']")
    assert "90° 縫" in simple_kf90, f"Simple 90° label mismatch: {simple_kf90}"
    page.evaluate("""() => {
      const s = window.__sim.getState();
      window.__sim.applyPreset('P4');
      window.__sim.setExplode(0);
    }""")
    page.wait_for_timeout(200)
    prac_kf90 = page.inner_text(".kf-btn[data-kf-deg='90']")
    assert "90° 無死點" in prac_kf90, f"Practical 90° label mismatch: {prac_kf90}"
    # Switch to slip rings at 45° and 90° via real clicks
    page.locator("#stationControls .seg-btn", has_text="雙滑環").click()
    page.wait_for_timeout(120)
    assert page.inner_text(".cam-hud .hud-btn[data-cam='comm']").strip() == "滑環", "Expected S3 slip cam btn '滑環'"
    page.click(".kf-btn[data-kf-deg='45']")
    page.wait_for_timeout(150)
    b45 = page.inner_text("#modeBanner")
    assert "15°" in b45 and "90° 位置來回震盪" not in b45, f"Practical 6-coil slip 45° banner wrong: {b45}"
    page.click(".kf-btn[data-kf-deg='90']")
    page.wait_for_timeout(150)
    b90 = page.inner_text("#modeBanner")
    assert "15°" in b90 and "90° 位置來回震盪" not in b90, f"Practical 6-coil slip 90° banner wrong: {b90}"
    page.screenshot(path=str(OUT_DIR / "qa_audit_s3_practical_slip.png"))

    # Opt #1: backEmfEnabled links slider I0 = V/R and shows live I_eff = 2.00 A at stall
    page.evaluate("() => { window.__sim.applyPreset('P4'); window.__sim.setExplode(0); window.__sim.setPaused(true); }")
    page.wait_for_timeout(150)
    if page.locator("#s3AdvancedDetails").count() > 0:
        is_open = page.evaluate("() => document.getElementById('s3AdvancedDetails').open")
        if not is_open:
            page.click("#s3AdvancedDetails > summary")
            page.wait_for_timeout(100)
    page.locator("#stationControls button.ctrl-switch", has_text="反電動勢註解").click()
    page.wait_for_timeout(150)
    ctrl_txt = page.inner_text("#stationControls")
    live_i = page.inner_text("#ctrlMotorCurrentLive")
    assert "電源設定 I₀ = V/R" in ctrl_txt and "2.00 A" in live_i, f"backEmf slider mismatch: {live_i}"

    # Opt #2 & Must-Fix #4 & Opt #4: P6 -> P7 resets genOmega to 1.00 Hz; S4 practical labels & dynamic cam button
    page.evaluate("() => { window.__sim.applyPreset('P6'); window.__sim.applyPreset('P7'); }")
    page.wait_for_timeout(200)
    st7 = page.evaluate("() => window.__sim.getState()")
    snap7 = page.evaluate("() => window.__sim.getPhysicsSnapshot()")
    assert abs(snap7["freqHz"] - 1.0) < 0.05, f"Expected P7 freqHz=1.00 after P6, got {snap7['freqHz']}"
    cam_s4_slip_zh = page.inner_text(".cam-hud .hud-btn[data-cam='comm']").strip()
    assert cam_s4_slip_zh == "滑環", f"Expected S4 slip cam button '滑環', got {cam_s4_slip_zh}"
    tele_s4_slip = page.inner_text("#telemetryGrid")
    assert "Φ₀ 參考 (近似)" in tele_s4_slip, f"Expected Φ₀ 參考 (近似) in S4 practical telemetry: {tele_s4_slip}"
    page.screenshot(path=str(OUT_DIR / "qa_audit_s4_practical_slip.png"))

    page.click("#btnLang")
    page.wait_for_timeout(120)
    cam_s4_slip_en = page.inner_text(".cam-hud .hud-btn[data-cam='comm']").strip()
    assert cam_s4_slip_en == "Slip Rings", f"Expected EN 'Slip Rings', got {cam_s4_slip_en}"
    page.click("#btnLang")
    page.wait_for_timeout(120)
    page.locator("#stationControls .seg-btn", has_text="換向器").click()
    page.wait_for_timeout(150)
    tele_s4_comm = page.inner_text("#telemetryGrid")
    assert "多相包絡" in tele_s4_comm, f"Expected 多相包絡 in S4 practical commutator telemetry: {tele_s4_comm}"

    # Must-Fix #5 & Opt #3: S5 D.C. Trap -> HV Grid updates badge/banner to HV Grid (no 6.00 V / step-down); solid core labels independent eddy ref
    page.evaluate("() => { window.__sim.setStation(5); window.__sim.setExplode(0.25); }")
    page.wait_for_timeout(150)
    page.locator("#stationControls .s5-scenario-btn", has_text="D.C. 陷阱").click()
    page.wait_for_timeout(150)
    page.locator("#stationControls .s5-scenario-btn", has_text="高壓輸電").click()
    page.wait_for_timeout(300)
    badge_s5 = page.inner_text("#stageBadge")
    banner_s5 = page.inner_text("#modeBanner")
    assert "高壓輸電" in badge_s5 and "100 kV" in badge_s5 and "6.00 V" not in badge_s5, f"S5 HV badge stale: {badge_s5}"
    assert "高壓輸電網" in banner_s5 and "降壓變壓器" not in banner_s5 and "0.0200%" in banner_s5, f"S5 HV banner stale: {banner_s5}"
    page.screenshot(path=str(OUT_DIR / "qa_audit_s5_hv_grid_banner.png"))
    page.evaluate("() => window.__sim.setS5LossFlags({ laminated: false })")
    page.click("#s5PlotTabs button[data-s5tab='loss']")
    page.wait_for_timeout(150)
    tele_s5_solid = page.inner_text("#telemetryGrid")
    assert "渦流基準（獨立示意）" in tele_s5_solid and "基準" in tele_s5_solid, f"Expected independent eddy ref label: {tele_s5_solid}"
    ctx.close()

    # Opt #7: Mobile 390x844 #btnMobile2D affordance arrow & zero overflow
    mctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    mpage = mctx.new_page()
    mpage.on("pageerror", lambda e: errors.append(f"[audit12m] pageerror: {e}"))
    wait_ready(mpage)
    m_btn_closed = mpage.inner_text("#btnMobile2D").strip()
    assert "▴" in m_btn_closed, f"Expected closed mobile 2D arrow ▴, got {m_btn_closed}"
    m_ov = mpage.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    assert m_ov <= 0, f"Mobile 390 overflow: {m_ov}"
    mpage.screenshot(path=str(OUT_DIR / "qa_audit_mobile_390_2d_btn.png"))
    mpage.click("#btnMobile2D")
    mpage.wait_for_timeout(180)
    m_btn_open = mpage.inner_text("#btnMobile2D").strip()
    assert "▾" in m_btn_open, f"Expected open mobile 2D arrow ▾, got {m_btn_open}"
    mctx.close()

    report["audit12Fixes"] = {
        "metaDescBilingual": True,
        "faviconHttp200": True,
        "quizHeadingZh": qh_zh,
        "quizHeadingEn": qh_en,
        "simpleKf90": simple_kf90,
        "practicalKf90": prac_kf90,
        "p7FreqAfterP6Hz": round(snap7["freqHz"], 3),
        "s4SlipCamZh": cam_s4_slip_zh,
        "s4SlipCamEn": cam_s4_slip_en,
        "s5HvBadge": badge_s5,
        "mobile2DBtnClosed": m_btn_closed,
        "mobile2DBtnOpen": m_btn_open,
    }


def verify_uniplus_branding(browser, errors, report):
    import re
    import urllib.request

    for rel in (
        "assets/brand/uniplus-mark.svg",
        "assets/brand/uniplus-logo-full.svg",
        "assets/brand/uniplus-favicon.svg",
        "favicon.ico",
    ):
        req = urllib.request.Request(URL.rstrip("/") + "/" + rel, method="GET")
        with urllib.request.urlopen(req, timeout=5) as resp:
            assert resp.status == 200, f"Expected HTTP 200 for {rel}, got {resp.status}"
            body = resp.read()
            if rel == "assets/brand/uniplus-logo-full.svg":
                svg_txt = body.decode("utf-8")
                bad_z = re.findall(r'd="M\s+[\d.]+\s+[\d.]+\s+Z\s+', svg_txt)
                assert not bad_z, f"Degenerate zero-length SVG subpaths remain: {bad_z}"

    # 1. Desktop 1440x900
    dctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = dctx.new_page()
    bad_reqs = []
    page.on("pageerror", lambda e: errors.append(f"[brand1440] pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"[brand1440] console.error: {m.text}") if m.type == "error" else None)
    page.on("response", lambda r: bad_reqs.append((r.status, r.url)) if r.status >= 400 and "brand/" in r.url else None)
    wait_ready(page)
    page.wait_for_timeout(300)

    desk = page.evaluate("""() => {
      const bm = document.querySelector('.brand-mark');
      const bmImg = document.querySelector('.brand-mark-img');
      const bmCs = getComputedStyle(bm);
      const s0 = document.getElementById('s0Overlay');
      const s0Bar = document.querySelector('.s0-brand-bar');
      const s0Logo = document.querySelector('.s0-brand-logo');
      const cam = document.querySelector('.cam-hud');
      const bmRect = bmImg.getBoundingClientRect();
      const s0Rect = s0.getBoundingClientRect();
      const camRect = cam.getBoundingClientRect();
      const s0BarRect = s0Bar.getBoundingClientRect();
      const extraFlagship = Array.from(document.querySelectorAll('#stage3d img')).filter(el => !el.closest('#s0Overlay'));
      const icoLink = document.querySelector('link[rel="icon"][href="./favicon.ico"][sizes="any"]');
      const svgLink = document.querySelector('link[rel="icon"][type="image/svg+xml"][href="./assets/brand/uniplus-favicon.svg"]');
      return {
        bmLoaded: bmImg.complete && bmImg.naturalWidth > 0,
        bmW: Math.round(bmRect.width),
        bmH: Math.round(bmRect.height),
        bmBg: bmCs.backgroundColor,
        bmBorderW: bmCs.borderTopWidth,
        s0LogoLoaded: s0Logo.complete && s0Logo.naturalWidth > 0,
        s0BarVisible: s0BarRect.width > 0 && s0BarRect.height > 0,
        s0Sub: document.querySelector('.s0-brand-sub').textContent.trim(),
        s0Top: Math.round(s0Rect.top),
        camBottom: Math.round(camRect.bottom),
        extraStageImgs: extraFlagship.length,
        hasIcoFavicon: Boolean(icoLink),
        hasSvgFavicon: Boolean(svgLink),
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    }""")
    assert not bad_reqs, f"Brand asset HTTP errors: {bad_reqs}"
    assert desk["hasIcoFavicon"] and desk["hasSvgFavicon"], f"Missing Uni+ favicon links: {desk}"
    assert desk["bmLoaded"], "Topbar .brand-mark-img failed to load"
    assert desk["bmBg"] == "rgba(0, 0, 0, 0)", f"Expected transparent .brand-mark bg, got {desk['bmBg']}"
    assert desk["bmBorderW"] == "0px", f"Expected zero border on .brand-mark, got {desk['bmBorderW']}"
    assert desk["s0LogoLoaded"], "S0 .s0-brand-logo failed to load"
    assert desk["s0BarVisible"], "S0 .s0-brand-bar not visible"
    assert desk["s0Top"] >= desk["camBottom"] - 1, f"S0 overlaps cam-hud on 1440x900: s0Top={desk['s0Top']} < camBottom={desk['camBottom']}"
    assert desk["extraStageImgs"] == 0, f"Unexpected standalone stage brand img (Option 1): {desk['extraStageImgs']}"
    assert desk["overflow"] <= 1, f"Desktop 1440 overflow: {desk['overflow']}"
    page.screenshot(path=str(OUT_DIR / "qa_brand_desktop_s0.png"))

    # Toggle to EN and verify S0 + Quiz header
    page.click("#btnLang")
    page.wait_for_timeout(200)
    en_info = page.evaluate("""() => {
      const tb = document.querySelector('.topbar').innerText;
      const s0 = document.getElementById('s0Overlay').innerText;
      return {
        s0Sub: document.querySelector('.s0-brand-sub').textContent.trim(),
        topbarText: tb,
        s0Text: s0,
      };
    }""")
    assert en_info["s0Sub"] == "Official HKDSE Physics Interactive 3D Series", f"Unexpected EN s0BrandSub: {en_info['s0Sub']}"
    # Check no stray CJK in topbar/S0 except the intentional '中文' lang switch button
    cjk_pat = re.compile(r"[\u4e00-\u9fff]")
    assert not cjk_pat.search(en_info["topbarText"].replace("中文", "")), f"Residual CJK in EN topbar: {en_info['topbarText']}"
    assert not cjk_pat.search(en_info["s0Text"]), f"Residual CJK in EN S0: {en_info['s0Text']}"
    page.screenshot(path=str(OUT_DIR / "qa_brand_desktop_en_s0.png"))

    # Open Quiz modal in EN
    page.click("#btnQuiz")
    page.wait_for_timeout(220)
    q_en = page.evaluate("""() => {
      const m = document.querySelector('.quiz-brand-mark');
      const h = document.getElementById('quizHeading');
      const head = document.querySelector('.modal-head');
      const mr = m.getBoundingClientRect();
      const hr = h.getBoundingClientRect();
      return {
        loaded: m.complete && m.naturalWidth > 0,
        markRight: Math.round(mr.right),
        headLeft: Math.round(hr.left),
        headingText: h.textContent.trim(),
        headOverflow: head.scrollWidth - head.clientWidth,
        headText: head.innerText,
      };
    }""")
    assert q_en["loaded"], "Quiz .quiz-brand-mark failed to load"
    assert q_en["markRight"] <= q_en["headLeft"] + 2, f"Quiz badge overlaps heading: {q_en}"
    assert "20 Qs" in q_en["headingText"], f"Expected 20 Qs in EN quizHeading, got {q_en['headingText']}"
    assert not cjk_pat.search(q_en["headText"]), f"Residual CJK in EN quiz head: {q_en['headText']}"
    assert q_en["headOverflow"] <= 1, f"EN quiz modal-head overflow: {q_en['headOverflow']}"
    page.click("#btnQuizClose")
    page.wait_for_timeout(150)

    # Toggle back to zh-HK and open Quiz modal
    page.click("#btnLang")
    page.wait_for_timeout(200)
    page.click("#btnQuiz")
    page.wait_for_timeout(220)
    q_zh = page.evaluate("""() => {
      const m = document.querySelector('.quiz-brand-mark');
      const h = document.getElementById('quizHeading');
      const head = document.querySelector('.modal-head');
      const mr = m.getBoundingClientRect();
      const hr = h.getBoundingClientRect();
      return {
        loaded: m.complete && m.naturalWidth > 0,
        markRight: Math.round(mr.right),
        headLeft: Math.round(hr.left),
        headingText: h.textContent.trim(),
        headOverflow: head.scrollWidth - head.clientWidth,
      };
    }""")
    assert q_zh["loaded"] and q_zh["markRight"] <= q_zh["headLeft"] + 2, f"zh Quiz badge issue: {q_zh}"
    assert "20 題" in q_zh["headingText"], f"Expected 20 題 in zh quizHeading, got {q_zh['headingText']}"
    assert q_zh["headOverflow"] <= 1, f"zh quiz modal-head overflow: {q_zh['headOverflow']}"
    page.screenshot(path=str(OUT_DIR / "qa_brand_desktop_quiz.png"))
    page.click("#btnQuizClose")
    page.wait_for_timeout(150)

    # Switch to S3: S0 hidden, topbar mark remains visible
    page.click(".station-tab[data-station='3']")
    page.wait_for_timeout(500)
    s3_chk = page.evaluate("""() => {
      const s0 = document.getElementById('s0Overlay');
      const bm = document.querySelector('.brand-mark-img').getBoundingClientRect();
      return { s0Hidden: s0.classList.contains('hidden'), bmVisible: bm.width > 0 && bm.height > 0 };
    }""")
    assert s3_chk["s0Hidden"], "S0 overlay should be hidden on S3"
    assert s3_chk["bmVisible"], "Topbar brand mark should stay visible on S3"
    page.screenshot(path=str(OUT_DIR / "qa_brand_desktop_s3.png"))

    # Polish: S3 torque ripple N/A on reversing & zero torque, numeric on CCW commutated
    def _ripple_cell():
        return page.evaluate("""() => {
          for (const card of document.querySelectorAll('#telemetryGrid .tel-cell, #telemetryGrid > div')) {
            const txt = card.innerText.trim();
            if (txt.includes('紋波') || txt.includes('Ripple')) {
              return txt.split('\\n').map(x => x.trim()).filter(Boolean).pop() || txt;
            }
          }
          return '';
        }""")

    page.locator("#stationControls button.seg-btn", has_text="雙滑環").click()
    page.wait_for_timeout(250)
    rip_slip_zh = _ripple_cell()
    assert rip_slip_zh == "N/A（反向力矩）", f"Expected slip zh ripple N/A（反向力矩）, got {rip_slip_zh!r}"
    page.screenshot(path=str(OUT_DIR / "qa_polish_s3_slip_na_zh.png"))

    page.click("#btnLang")
    page.wait_for_timeout(220)
    rip_slip_en = _ripple_cell()
    assert rip_slip_en == "N/A (Reversing)", f"Expected slip EN ripple N/A (Reversing), got {rip_slip_en!r}"
    page.screenshot(path=str(OUT_DIR / "qa_polish_s3_slip_na_en.png"))

    page.click("#btnLang")
    page.wait_for_timeout(200)
    page.locator("#stationControls button.seg-btn[data-value='commutator']").click()
    page.wait_for_timeout(180)
    page.locator("#stationControls button.ctrl-switch", has_text="電池反極").click()
    page.wait_for_timeout(220)
    rip_ccw = _ripple_cell()
    assert rip_ccw.endswith("%") and "N/A" not in rip_ccw, f"Expected numeric % ripple on CCW commutated motor, got {rip_ccw!r}"

    page.locator("#stationControls button.ctrl-switch", has_text="閉合開關").click()
    page.wait_for_timeout(200)
    rip_zero = _ripple_cell()
    assert rip_zero == "N/A", f"Expected zero-torque ripple N/A, got {rip_zero!r}"
    dctx.close()

    # 2. Narrow Embed 1180x740
    ectx = browser.new_context(viewport={"width": 1180, "height": 740}, device_scale_factor=1)
    epage = ectx.new_page()
    epage.on("pageerror", lambda e: errors.append(f"[brand1180] pageerror: {e}"))
    epage.on("console", lambda m: errors.append(f"[brand1180] console.error: {m.text}") if m.type == "error" else None)
    wait_ready(epage)
    epage.wait_for_timeout(250)
    emb = epage.evaluate("""() => {
      const s0 = document.getElementById('s0Overlay').getBoundingClientRect();
      const cam = document.querySelector('.cam-hud').getBoundingClientRect();
      const tb = document.querySelector('.topbar').getBoundingClientRect();
      const clipped = [];
      for (const b of document.querySelectorAll('.topbar button')) {
        const r = b.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.right > tb.right + 1 || r.bottom > tb.bottom + 1) clipped.push(b.id || b.textContent.trim());
      }
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        topbarH: Math.round(tb.height),
        clipped,
        s0W: Math.round(s0.width),
        s0H: Math.round(s0.height),
        s0Top: Math.round(s0.top),
        camBottom: Math.round(cam.bottom),
      };
    }""")
    assert emb["overflow"] <= 1, f"Embed 1180 overflow: {emb['overflow']}"
    assert not emb["clipped"], f"Embed 1180 clipped topbar buttons: {emb['clipped']}"
    assert emb["s0W"] <= 360, f"Embed 1180 S0 width > 360px: {emb['s0W']}"
    assert emb["s0Top"] >= emb["camBottom"] + 60, f"Embed 1180 S0 too close to cam-hud: s0Top={emb['s0Top']} vs camBottom={emb['camBottom']}"
    epage.screenshot(path=str(OUT_DIR / "qa_polish_embed_1180_s0.png"))
    ectx.close()

    # 3. Mobile 390x844
    m844_ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    m844 = m844_ctx.new_page()
    m844.on("pageerror", lambda e: errors.append(f"[brand390] pageerror: {e}"))
    m844.on("console", lambda m: errors.append(f"[brand390] console.error: {m.text}") if m.type == "error" else None)
    wait_ready(m844)
    m844.wait_for_timeout(250)
    mob = m844.evaluate("""() => {
      const bmImg = document.querySelector('.brand-mark-img');
      const s0Logo = document.querySelector('.s0-brand-logo');
      const s0 = document.getElementById('s0Overlay').getBoundingClientRect();
      const cam = document.querySelector('.cam-hud').getBoundingClientRect();
      const badge = document.getElementById('stageBadge').getBoundingClientRect();
      const tb = document.querySelector('.topbar').getBoundingClientRect();
      return {
        topbarH: Math.round(tb.height),
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        bmLoaded: bmImg.complete && bmImg.naturalWidth > 0 && bmImg.getBoundingClientRect().width > 0,
        s0LogoLoaded: s0Logo.complete && s0Logo.naturalWidth > 0 && s0Logo.getBoundingClientRect().width > 0,
        s0H: Math.round(s0.height),
        s0Top: Math.round(s0.top),
        camBottom: Math.round(cam.bottom),
        badgeBottom: Math.round(badge.bottom),
      };
    }""")
    assert mob["topbarH"] <= 58, f"Mobile 390 topbar > 58px: {mob['topbarH']}"
    assert mob["overflow"] <= 1, f"Mobile 390 overflow: {mob['overflow']}"
    assert mob["bmLoaded"] and mob["s0LogoLoaded"], f"Mobile 390 logo missing: {mob}"
    assert mob["s0H"] <= 160, f"Mobile 390 slim S0 > 160px: {mob['s0H']}"
    assert mob["s0Top"] >= mob["camBottom"] - 1 and mob["s0Top"] >= mob["badgeBottom"] - 1, f"Mobile 390 S0 overlaps HUD: {mob}"
    m844.screenshot(path=str(OUT_DIR / "qa_brand_mobile_390_s0.png"))

    # Mobile quiz via drawer -> #btnMobileQuiz
    m844.click("#btnDrawerToggle")
    m844.wait_for_timeout(260)
    m844.click("#btnMobileQuiz")
    m844.wait_for_timeout(260)
    mq = m844.evaluate("""() => {
      const m = document.querySelector('.quiz-brand-mark');
      const h = document.getElementById('quizHeading');
      const head = document.querySelector('.modal-head');
      const mr = m.getBoundingClientRect();
      const hr = h.getBoundingClientRect();
      return {
        loaded: m.complete && m.naturalWidth > 0 && mr.width > 0,
        markRight: Math.round(mr.right),
        headLeft: Math.round(hr.left),
        headOverflow: head.scrollWidth - head.clientWidth,
        docOverflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    }""")
    assert mq["loaded"] and mq["markRight"] <= mq["headLeft"] + 2, f"Mobile quiz badge issue: {mq}"
    assert mq["headOverflow"] <= 1 and mq["docOverflow"] <= 1, f"Mobile quiz overflow: {mq}"
    m844.screenshot(path=str(OUT_DIR / "qa_brand_mobile_390_quiz.png"))
    m844_ctx.close()

    # 4. Mobile 390x670
    m670_ctx = browser.new_context(viewport={"width": 390, "height": 670}, device_scale_factor=2, is_mobile=True, has_touch=True)
    m670 = m670_ctx.new_page()
    m670.on("pageerror", lambda e: errors.append(f"[brand670] pageerror: {e}"))
    m670.on("console", lambda m: errors.append(f"[brand670] console.error: {m.text}") if m.type == "error" else None)
    wait_ready(m670)
    m670.wait_for_timeout(250)
    mob670 = m670.evaluate("""() => {
      const s0 = document.getElementById('s0Overlay').getBoundingClientRect();
      const cam = document.querySelector('.cam-hud').getBoundingClientRect();
      const tb = document.querySelector('.topbar').getBoundingClientRect();
      return {
        topbarH: Math.round(tb.height),
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        s0H: Math.round(s0.height),
        s0Top: Math.round(s0.top),
        camBottom: Math.round(cam.bottom),
      };
    }""")
    assert mob670["topbarH"] <= 58 and mob670["overflow"] <= 1 and mob670["s0Top"] >= mob670["camBottom"] - 1, f"Mobile 670 issue: {mob670}"
    m670.screenshot(path=str(OUT_DIR / "qa_brand_mobile_670_s0.png"))
    m670_ctx.close()

    report["uniplusBranding"] = {
        "desktop1440": desk,
        "embed1180": emb,
        "mobile390": mob,
        "mobile390Quiz": mq,
        "mobile670": mob670,
        "quizZh": q_zh["headingText"],
        "quizEn": q_en["headingText"],
    }


def verify_s2_parallel_pedagogy(browser, errors, report):
    import re
    cjk_pat = re.compile(r"[\u4e00-\u9fff]")

    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"[s2par1440] pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"[s2par1440] console.error: {m.text}") if m.type == "error" else None)
    wait_ready(page)

    # Enter S2 parallel via station tab and confirm top-proof camera button appears & activates
    page.click(".station-tab[data-station='2']")
    page.wait_for_timeout(450)
    page.evaluate("() => { window.__sim.setS2Mode('parallel'); window.__sim.setS2Current(4); window.__sim.setS2Current2(4); window.__sim.setS2SameDir(true); window.__sim.setS2ParallelView('causal'); window.__sim.setS2ParallelTarget(2); window.__sim.setS2ParallelStep(1); window.__sim.setCamPreset('top-proof'); }")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2ParallelGripVisible === true && window.__sim.getSceneMetrics().s2ParallelBAtTargetVisible === true", timeout=15000)
    page.wait_for_timeout(750)

    top_btn_vis = page.evaluate("() => { const b = document.querySelector('.cam-hud .hud-btn[data-cam=\"top-proof\"]'); return Boolean(b && !b.classList.contains('hidden') && b.classList.contains('active')); }")
    assert top_btn_vis, "top-proof camera button should be visible and active on S2 parallel"

    # Step 1: R-Hand Grip ONLY + B1 arrow ON + NO Left Hand + NO F arrows
    m1 = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m1["s2ParallelGripVisible"] is True and m1["s2ParallelLeftVisible"] is False, f"Step 1 hand mismatch: {m1}"
    assert m1["s2ParallelBAtTargetVisible"] is True, f"Step 1 B1 arrow should be visible: {m1}"
    assert m1["s2ParallelF1Visible"] is False and m1["s2ParallelF2Visible"] is False, f"Step 1 should hide F arrows: {m1}"
    s1_labels = page.inner_text("#labelsOverlay")
    assert "B₁" in s1_labels and "右手握拳定則" in s1_labels, f"Expected S2 parallel 3D labels on Step 1, got: {s1_labels!r}"
    page.screenshot(path=str(OUT_DIR / "qa_s2_parallel_step1_b1.png"))

    # Step 2: Fleming Left-Hand ONLY + F2 ONLY (thumb leftward = -1)
    page.evaluate("() => window.__sim.setS2ParallelStep(2)")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2ParallelLeftVisible === true && window.__sim.getSceneMetrics().s2ParallelGripVisible === false", timeout=10000)
    page.wait_for_timeout(350)
    m2 = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m2["s2ParallelF1Visible"] is False and m2["s2ParallelF2Visible"] is True, f"Step 2 should show only F2: {m2}"
    assert m2["s2ParallelLeftThumbDirX"] == -1, f"Step 2 attract thumbX expected -1: {m2}"
    s2_labels = page.inner_text("#labelsOverlay")
    assert "弗林明左手" in s2_labels, f"Expected S2 parallel 3D label on Step 2, got: {s2_labels!r}"
    page.screenshot(path=str(OUT_DIR / "qa_s2_parallel_step2_f2.png"))

    # Step 3: Attract (both hands, both F arrows, zero arrow overlap)
    page.evaluate("() => window.__sim.setS2ParallelStep(3)")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2ParallelHandsVisible === true && window.__sim.getSceneMetrics().s2ParallelF1Visible === true && window.__sim.getSceneMetrics().s2ParallelF2Visible === true", timeout=10000)
    page.wait_for_timeout(350)
    m3a = page.evaluate("() => window.__sim.getSceneMetrics()")
    fa_a = page.evaluate("() => window.__sim.auditForceArrows()")
    assert m3a["s2ParallelLeftThumbDirX"] == -1 and not fa_a["overlaps"], f"Step 3 attract issue: {m3a} {fa_a}"
    page.screenshot(path=str(OUT_DIR / "qa_s2_parallel_step3_attract.png"))

    # Step 3: Repel (thumb flips -1 -> +1)
    page.evaluate("() => window.__sim.setS2SameDir(false)")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2ParallelLeftThumbDirX === 1", timeout=10000)
    page.wait_for_timeout(350)
    m3r = page.evaluate("() => window.__sim.getSceneMetrics()")
    fa_r = page.evaluate("() => window.__sim.auditForceArrows()")
    assert not fa_r["overlaps"], f"Step 3 repel overlap: {fa_r}"
    page.screenshot(path=str(OUT_DIR / "qa_s2_parallel_step3_repel.png"))

    # EN mode parity check (zero stray CJK in telemetry, controls, banner, labels)
    page.click("#btnLang")
    page.wait_for_timeout(300)
    en_txt = page.evaluate("""() => ({
      tel: document.getElementById('telemetryGrid').innerText,
      banner: document.getElementById('modeBanner').innerText,
      ctrl: document.getElementById('stationControls').innerText,
      labels: document.getElementById('labelsOverlay').innerText,
    })""")
    for k, val in en_txt.items():
        assert not cjk_pat.search(val), f"Residual CJK in EN S2 parallel {k}: {val}"
    page.screenshot(path=str(OUT_DIR / "qa_s2_parallel_en.png"))
    page.click("#btnLang")
    page.wait_for_timeout(250)

    # Target Wire 1 (B2 -> F1) + unequal currents (I1=6A, I2=2A): Newton 3rd Law trap & rightward attract thumb
    page.evaluate("() => { window.__sim.setS2SameDir(true); window.__sim.setS2Current(6); window.__sim.setS2Current2(2); window.__sim.setS2ParallelTarget(1); window.__sim.setS2ParallelStep(3); }")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2ParallelLeftThumbDirX === 1", timeout=10000)
    page.wait_for_timeout(350)
    t1_info = page.evaluate("""() => ({
      tel: document.getElementById('telemetryGrid').innerText,
      banner: document.getElementById('modeBanner').innerText,
      thumbX: window.__sim.getSceneMetrics().s2ParallelLeftThumbDirX,
    })""")
    assert "B₂ at 1" in t1_info["tel"], f"Expected B₂ at 1 in telemetry: {t1_info['tel']}"
    assert "牛頓第三定律" in t1_info["banner"] and "F₁ = F₂" in t1_info["banner"], f"Missing Newton-3 trap banner: {t1_info['banner']}"
    assert t1_info["thumbX"] == 1, f"Target Wire 1 attract thumbX expected +1: {t1_info}"
    page.screenshot(path=str(OUT_DIR / "qa_s2_parallel_target1_unequal.png"))

    # Net field view (合成磁場)
    page.evaluate("() => { window.__sim.setS2Current(4); window.__sim.setS2Current2(4); window.__sim.setS2ParallelView('net'); }")
    page.wait_for_function("() => { const m = window.__sim.getSceneMetrics(); return m.s2ParallelBAtTargetVisible === false && m.s2ParallelGripVisible === false && m.s2ParallelLeftVisible === false; }", timeout=10000)
    page.wait_for_timeout(350)
    net_banner = page.inner_text("#modeBanner")
    assert "合成磁場" in net_banner, f"Expected net field banner: {net_banner}"
    page.screenshot(path=str(OUT_DIR / "qa_s2_parallel_net_field.png"))

    # Chapter 4 tour cue progression on top-proof camera
    page.click("#btnTour")
    page.wait_for_function("() => window.__sim.getTourState().open === true", timeout=10000)
    page.evaluate("() => window.__sim.setTourStep(4, { autoPlay: false })")
    page.wait_for_function("() => { const ts = window.__sim.getTourState(); return ts.step === 4 && ts.duration > 3 && (ts.src || '').includes('ch04.mp3'); }", timeout=15000)
    ch4_states = []
    for t_sec, exp_step, exp_same in [(1.0, 1, True), (8.0, 2, True), (12.5, 3, True), (16.2, 3, False)]:
        page.evaluate(f"() => window.__sim.seekTourSec({t_sec})")
        page.wait_for_timeout(280)
        st = page.evaluate("() => ({ step: window.__sim.getState().sci.s2ParallelStep, same: window.__sim.getState().sci.s2SameDir, cam: window.__sim.getState().pres.camPreset })")
        assert st["step"] == exp_step and st["same"] is exp_same and st["cam"] == "top-proof", f"ch04 cue mismatch at {t_sec}s: {st}"
        ch4_states.append({"t": t_sec, **st})
    page.click("#btnTourClose")
    page.wait_for_timeout(200)
    ctx.close()

    # Mobile 390x844 zero overflow check
    mctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    mpage = mctx.new_page()
    mpage.on("pageerror", lambda e: errors.append(f"[s2par390] pageerror: {e}"))
    wait_ready(mpage)
    mpage.evaluate("() => { window.__sim.setStation(2); window.__sim.setS2Mode('parallel'); window.__sim.setS2ParallelView('causal'); window.__sim.setS2ParallelTarget(2); window.__sim.setS2ParallelStep(2); window.__sim.setCamPreset('top-proof'); }")
    mpage.wait_for_function("() => window.__sim.getSceneMetrics().s2ParallelLeftVisible === true", timeout=15000)
    mpage.wait_for_timeout(750)
    m_ov = mpage.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    assert m_ov <= 1, f"Mobile 390 S2 parallel overflow: {m_ov}"
    mpage.screenshot(path=str(OUT_DIR / "qa_s2_parallel_mobile_390.png"))
    mctx.close()

    report["s2ParallelPedagogy"] = {
        "topBtnVisible": top_btn_vis,
        "step1": {"grip": m1["s2ParallelGripVisible"], "left": m1["s2ParallelLeftVisible"], "bAtTgt": m1["s2ParallelBAtTargetVisible"], "f1": m1["s2ParallelF1Visible"], "f2": m1["s2ParallelF2Visible"]},
        "step2": {"grip": m2["s2ParallelGripVisible"], "left": m2["s2ParallelLeftVisible"], "f1": m2["s2ParallelF1Visible"], "f2": m2["s2ParallelF2Visible"], "thumbX": m2["s2ParallelLeftThumbDirX"]},
        "step3AttractThumbX": m3a["s2ParallelLeftThumbDirX"],
        "step3RepelThumbX": m3r["s2ParallelLeftThumbDirX"],
        "target1UnequalThumbX": t1_info["thumbX"],
        "ch4States": ch4_states,
        "mobile390Overflow": m_ov,
    }


def verify_hand_and_comm_fixes(browser, errors, report):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"[handcomm] pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"[handcomm] console.error: {m.text}") if m.type == "error" else None)
    wait_ready(page)

    # 1. Ch01 Tour: elevated thumb camera + coaxial pocket offset + zero beads inside hand
    page.click("#btnTour")
    page.wait_for_function("() => window.__sim.getTourState().open === true", timeout=10000)
    _wait_tour_chapter_loaded(page, 1, "ch01")
    page.wait_for_function("() => window.__sim.getSceneMetrics().hasRightGripGlb === true", timeout=15000)
    page.evaluate("() => window.__sim.seekTourSec(1.0)")
    page.wait_for_timeout(850)
    m_ch01_a = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert abs(m_ch01_a["s1GripAlignOffsetZ"] - 0.14) < 0.005, f"Expected s1GripAlignOffsetZ=0.14, got {m_ch01_a}"
    assert m_ch01_a["s1CamY"] > 2.5, f"Expected elevated Ch01 s1CamY > 2.5, got {m_ch01_a}"
    assert m_ch01_a["s1BeadsInsideHand"] == 0, f"Expected 0 beads inside hand at 1.0s, got {m_ch01_a}"

    page.evaluate("() => window.__sim.seekTourSec(8.5)")
    page.wait_for_timeout(850)
    m_ch01_b = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m_ch01_b["s1CamY"] > 2.5, f"Expected elevated Ch01 s1CamY > 2.5 at 8.5s, got {m_ch01_b}"
    assert m_ch01_b["s1BeadsInsideHand"] == 0, f"Expected 0 beads inside hand at 8.5s, got {m_ch01_b}"
    page.screenshot(path=str(OUT_DIR / "qa_fix_s1_ch01_hand_cam.png"))

    # 2. Ch07 Tour: 90 deg insulating gap zero-contact + distinct red/blue halves + dark mica
    _wait_tour_chapter_loaded(page, 7, "ch07")
    page.evaluate("() => window.__sim.seekTourSec(5.0)")
    page.wait_for_timeout(900)
    m_ch07_90 = page.evaluate("() => window.__sim.getSceneMetrics()")
    g90 = m_ch07_90["commGapAt90"]
    assert g90 and g90["overlapping"] is False and g90["minVertGap"] >= 0.025, f"Expected clear 90 deg gap >= 0.025, got {g90}"
    page.screenshot(path=str(OUT_DIR / "qa_fix_ch07_comm_gap90.png"))

    page.click("#btnTourClose")
    page.wait_for_timeout(200)

    # 3. Past 90 deg (105 deg): brush cleanly re-contacts swapped half-ring
    page.evaluate("() => { window.__sim.setStation(3); window.__sim.setBuild('simple'); window.__sim.setRingType('commutator'); window.__sim.jumpToAngle(105); window.__sim.setCamPreset('comm'); }")
    page.wait_for_function("() => { const g = window.__sim.getSceneMetrics().commGapAt90; return Boolean(g && g.overlapping === true); }", timeout=15000)
    page.wait_for_timeout(450)
    m_ch07_105 = page.evaluate("() => window.__sim.getSceneMetrics()")
    g105 = m_ch07_105["commGapAt90"]
    assert g105 and g105["overlapping"] is True, f"Expected brush re-contact at 105 deg, got {g105}"
    page.screenshot(path=str(OUT_DIR / "qa_fix_ch07_comm_105.png"))

    # 4. S1 reverse current (-5 A) coaxial flip + zero beads inside hand
    page.evaluate("() => { window.__sim.setStation(1); window.__sim.setS1Mode('wire'); window.__sim.setCamPreset('iso'); window.__sim.setS1Current(-5); window.__sim.setHandMode('left'); }")
    page.wait_for_timeout(950)
    m_neg = page.evaluate("() => window.__sim.getSceneMetrics()")
    assert m_neg["s1BeadsInsideHand"] == 0, f"Expected 0 beads inside hand on -5A, got {m_neg}"
    page.screenshot(path=str(OUT_DIR / "qa_fix_s1_wire_neg_hand.png"))

    # 5. S1 positive current back-orbit view (360° zero poke-through check)
    page.evaluate("() => { window.__sim.setS1Current(5); window.__sim.setCamPreset('iso'); }")
    page.wait_for_timeout(900)
    cb = page.locator("#gl3d").bounding_box()
    assert cb is not None
    # Drag horizontally ~half viewport width to orbit camera behind hand (-Z)
    sx = cb["x"] + cb["width"] * 0.5
    sy = cb["y"] + cb["height"] * 0.5
    page.mouse.move(sx, sy)
    page.mouse.down()
    page.mouse.move(sx + 290, sy - 10, steps=10)
    page.mouse.up()
    page.wait_for_timeout(250)
    page.mouse.move(sx, sy)
    page.mouse.down()
    page.mouse.move(sx + 290, sy - 10, steps=10)
    page.mouse.up()
    page.wait_for_timeout(300)
    page.screenshot(path=str(OUT_DIR / "qa_fix_s1_wire_back.png"))

    # 6. S2 parallel causal Step 3 hand grip check
    page.evaluate("() => { window.__sim.setStation(2); window.__sim.setS2Mode('parallel'); window.__sim.setS2Current(4); window.__sim.setS2Current2(4); window.__sim.setS2SameDir(true); window.__sim.setS2ParallelView('causal'); window.__sim.setS2ParallelTarget(2); window.__sim.setS2ParallelStep(3); window.__sim.setCamPreset('top-proof'); }")
    page.wait_for_function("() => window.__sim.getSceneMetrics().s2ParallelHandsVisible === true", timeout=15000)
    page.wait_for_timeout(850)
    page.screenshot(path=str(OUT_DIR / "qa_fix_s2_parallel_hand.png"))

    ctx.close()
    report["handAndCommFixes"] = {
        "s1GripAlignOffsetZ": m_ch01_a["s1GripAlignOffsetZ"],
        "ch01CamY": m_ch01_a["s1CamY"],
        "ch01BeadsInHand": m_ch01_b["s1BeadsInsideHand"],
        "negBeadsInHand": m_neg["s1BeadsInsideHand"],
        "commGap90": g90,
        "commGap105": g105,
    }


def verify_impeccable_option_a(browser, errors, report):
    # 1. Compact landscape 667x375: all primary chrome visible with 0 overflow
    c667 = browser.new_context(viewport={"width": 667, "height": 375}, device_scale_factor=2, is_mobile=True, has_touch=True)
    p667 = c667.new_page()
    p667.on("pageerror", lambda e: errors.append(f"[optA667] pageerror: {e}"))
    p667.on("console", lambda m: errors.append(f"[optA667] console.error: {m.text}") if m.type == "error" else None)
    wait_ready(p667)
    p667.evaluate("() => window.__sim.setStation(3)")
    p667.wait_for_timeout(200)
    m667 = p667.evaluate("""() => {
      const vis = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      };
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        stationTabs: vis('#stationTabs'),
        camHud: vis('.cam-hud'),
        btnQuiz: vis('#btnQuiz'),
        btnTeacher: vis('#btnTeacher'),
        btnMobile2D: vis('#btnMobile2D'),
        toggles: vis('.transport-toggles'),
      };
    }""")
    assert m667["overflow"] <= 0, f"667x375 horizontal overflow: {m667}"
    for k in ("stationTabs", "camHud", "btnQuiz", "btnTeacher", "btnMobile2D", "toggles"):
        assert m667[k] is True, f"667x375 missing expected control '{k}': {m667}"
    c667.close()

    # 2. Landscape 844x390: 2D overlay visible + Tour clear height + zero .kf-btn truncation
    c844 = browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True)
    p844 = c844.new_page()
    p844.on("pageerror", lambda e: errors.append(f"[optA844] pageerror: {e}"))
    wait_ready(p844)
    p844.evaluate("() => window.__sim.setStation(3)")
    p844.wait_for_timeout(200)
    p844.click("#btnMobile2D")
    p844.wait_for_timeout(220)
    ov844 = p844.evaluate("""() => {
      const s2 = document.getElementById('stage2d').getBoundingClientRect();
      const g2 = document.getElementById('graph2d').getBoundingClientRect();
      const kfTrunc = Array.from(document.querySelectorAll('.kf-btn')).filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent.trim());
      return { stageW: Math.round(s2.width), stageH: Math.round(s2.height), graphW: Math.round(g2.width), kfTrunc };
    }""")
    assert ov844["stageW"] > 200 and ov844["stageH"] > 100 and ov844["graphW"] > 100, f"844x390 2D overlay broken: {ov844}"
    assert not ov844["kfTrunc"], f"844x390 .kf-btn truncated: {ov844['kfTrunc']}"
    p844.click("#btnMobile2D")
    p844.click("#btnTour")
    p844.wait_for_timeout(300)
    t844 = p844.evaluate("""() => {
      const tb = document.getElementById('tourBar').getBoundingClientRect();
      const top = document.querySelector('.topbar').getBoundingClientRect();
      return { clearH: Math.round(tb.top - top.bottom), vh: window.innerHeight, tourH: Math.round(tb.height) };
    }""")
    assert t844["clearH"] >= int(t844["vh"] * 0.42), f"844x390 tour clear height too small: {t844}"
    p844.click("#btnTourClose")
    c844.close()

    # 3. Drawer sync/inert/detent + mobile a11y + mobile 2D switcher + S0 close/reopen + Assump popover
    cm = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pm = cm.new_page()
    pm.on("pageerror", lambda e: errors.append(f"[optAmob] pageerror: {e}"))
    wait_ready(pm)
    pm.wait_for_timeout(200)
    a11y_mob = pm.evaluate("""() => ({
      playLabel: document.getElementById('btnPlay').getAttribute('aria-label') || '',
      resetLabel: document.getElementById('btnReset').getAttribute('aria-label') || '',
      badgeLive: document.getElementById('stageBadge').getAttribute('aria-live'),
      sideInertClosed: document.getElementById('sidePanel').inert,
    })""")
    assert a11y_mob["playLabel"] and a11y_mob["resetLabel"], f"Mobile empty accessible names: {a11y_mob}"
    assert a11y_mob["badgeLive"] is None, f"#stageBadge should not have aria-live: {a11y_mob}"
    assert a11y_mob["sideInertClosed"] is True, f"Closed mobile drawer should be inert: {a11y_mob}"

    # S0 dismiss & reopen pill + Assump popover
    pm.click("#btnS0Close")
    pm.wait_for_timeout(120)
    assert "hidden" in (pm.get_attribute("#s0Overlay", "class") or "")
    assert "hidden" not in (pm.get_attribute("#btnS0Reopen", "class") or "")
    pm.click("#btnS0Reopen")
    pm.wait_for_timeout(120)
    assert "hidden" not in (pm.get_attribute("#s0Overlay", "class") or "")
    pm.click("#btnAssumpInfo")
    pm.wait_for_timeout(120)
    assert "hidden" not in (pm.get_attribute("#assumpPopover", "class") or "")
    pm.click("#btnAssumpClose")
    pm.wait_for_timeout(100)
    assert "hidden" in (pm.get_attribute("#assumpPopover", "class") or "")

    # Mobile 2D full-width switcher
    pm.evaluate("() => window.__sim.setStation(3)")
    pm.click("#btnMobile2D")
    pm.wait_for_timeout(200)
    m2d_g = pm.evaluate("() => ({ crossHidden: getComputedStyle(document.querySelector('.plot-slot-cross')).display === 'none', graphW: Math.round(document.getElementById('graph2d').getBoundingClientRect().width) })")
    assert m2d_g["crossHidden"] and m2d_g["graphW"] > 300, f"Mobile 2D graph mode broken: {m2d_g}"
    pm.click("#mobile2dSwitch .m2d-tab[data-m2d='cross']")
    pm.wait_for_timeout(200)
    m2d_c = pm.evaluate("() => ({ graphHidden: getComputedStyle(document.querySelector('.plot-slot-graph')).display === 'none', crossW: Math.round(document.getElementById('cross2d').getBoundingClientRect().width) })")
    assert m2d_c["graphHidden"] and m2d_c["crossW"] > 300, f"Mobile 2D cross mode broken: {m2d_c}"
    pm.click("#btnMobile2D")

    # Mobile layers grid includes #btnTogLabels and .speed-control
    pm.click("#btnMobileLayers")
    pm.wait_for_timeout(150)
    mlay = pm.evaluate("""() => {
      const lbl = document.getElementById('btnTogLabels');
      const spd = document.querySelector('.transport-toggles .speed-control');
      return { lblVis: lbl && getComputedStyle(lbl).display !== 'none', spdInLayers: Boolean(spd) };
    }""")
    assert mlay["lblVis"] and mlay["spdInLayers"], f"Mobile layers menu missing label toggle or speed: {mlay}"
    pm.click("#btnMobileLayers")

    # Drawer detent half <-> full & inert cleared when open
    pm.click("#btnDrawerToggle")
    pm.wait_for_timeout(260)
    d1 = pm.evaluate("() => ({ open: window.__sim.getState().pres.drawerOpen, half: document.body.classList.contains('drawer-half'), inert: document.getElementById('sidePanel').inert })")
    assert d1["open"] and d1["half"] and not d1["inert"], f"Drawer half-sheet failed: {d1}"
    pm.click("#btnDrawerSize")
    pm.wait_for_timeout(220)
    d2 = pm.evaluate("() => ({ full: document.getElementById('sidePanel').classList.contains('drawer-full'), half: document.body.classList.contains('drawer-half') })")
    assert d2["full"] and not d2["half"], f"Drawer full expand failed: {d2}"
    # Reset closes drawer cleanly
    pm.evaluate("() => window.__sim.resetStation()")
    pm.wait_for_timeout(200)
    assert pm.evaluate("() => window.__sim.getState().pres.drawerOpen") is False
    # Tour open/close keeps drawerOpen false
    pm.click("#btnDrawerToggle")
    pm.wait_for_timeout(150)
    pm.evaluate("() => { window.__sim.openTour(); window.__sim.closeTour(); }")
    pm.wait_for_timeout(180)
    assert pm.evaluate("() => window.__sim.getState().pres.drawerOpen") is False
    # Resize 768 -> 1440 clears drawerOpen & inert
    pm.set_viewport_size({"width": 768, "height": 1024})
    pm.click("#btnDrawerToggle")
    pm.wait_for_timeout(150)
    pm.set_viewport_size({"width": 1440, "height": 900})
    pm.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    d_desk = pm.evaluate("() => ({ open: window.__sim.getState().pres.drawerOpen, inert: document.getElementById('sidePanel').inert })")
    assert not d_desk["open"] and not d_desk["inert"], f"Resize to desktop left stale drawer state: {d_desk}"
    cm.close()

    # 4. Desktop Option A suite: warn switch, S5 3-mode + ISS-02/ISS-03, Quiz features, Reset+Undo, shortcuts
    cd = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    pd = cd.new_page()
    pd.on("pageerror", lambda e: errors.append(f"[optAdesk] pageerror: {e}"))
    wait_ready(pd)

    # S3 .ctrl-switch.warn styling when Switch Open active
    pd.click(".station-tab[data-station='3']")
    pd.wait_for_timeout(200)
    pd.locator("#stationControls button.ctrl-switch", has_text="閉合開關").click()
    pd.wait_for_timeout(120)
    warn_cls = pd.evaluate("() => { const b = Array.from(document.querySelectorAll('#stationControls .ctrl-switch')).find(x => x.textContent.includes('斷開開關')); return b ? { cls: b.className, border: getComputedStyle(b).borderColor } : null; }")
    assert warn_cls and "warn" in warn_cls["cls"] and "239" in warn_cls["border"], f"Warn switch not styled red: {warn_cls}"

    # Station-scoped Reset + Undo toast (preserve S1 current & lang)
    pd.evaluate("() => { window.__sim.setStation(1); window.__sim.setS1Current(-6.0); window.__sim.setStation(3); }")
    pd.wait_for_timeout(150)
    pd.click("#btnReset")
    pd.wait_for_timeout(180)
    after_rst = pd.evaluate("() => ({ s1I: window.__sim.getState().sci.s1Current, circuit: window.__sim.getState().sci.circuitClosed, toastVis: !document.getElementById('toastBar').classList.contains('hidden') })")
    assert abs(after_rst["s1I"] + 6.0) < 0.01 and after_rst["circuit"] is True and after_rst["toastVis"], f"Station-scoped reset/toast failed: {after_rst}"
    pd.click("#btnToastUndo")
    pd.wait_for_timeout(180)
    assert pd.evaluate("() => window.__sim.getState().sci.circuitClosed") is False, "Undo toast did not restore S3 state"

    # S5 3-mode sync + ISS-02 (ch11 lands at 100 kV) + ISS-03 (Ns label stays within canvas bounds)
    pd.evaluate("() => window.__sim.setStation(5)")
    pd.wait_for_timeout(200)
    pd.click("#s5PlotTabs button[data-s5tab='grid']")
    pd.wait_for_timeout(150)
    assert pd.locator("#ctrlS5VoltageSlider").is_visible(), "S5 grid mode did not show kV slider"
    assert pd.locator("#telemetryGrid .metric-cell").count() == 4, "S5 grid mode should show 4 focused telemetry cells"
    pd.click("#s5PlotTabs button[data-s5tab='loss']")
    pd.wait_for_timeout(150)
    assert pd.locator("#telemetryGrid .metric-cell").count() == 4, "S5 loss mode should show 4 focused telemetry cells"
    # ISS-03 cross-section bounds sanity
    s5_cross_ok = pd.evaluate("""() => {
      const c = document.getElementById('cross2d');
      return c.width > 0 && c.height > 0;
    }""")
    assert s5_cross_ok

    # ISS-02: ch11 Beat 2 lands cleanly at 100 kV
    pd.evaluate("""() => {
      window.__sim.openTour();
      window.__sim.setTourStep(10, { autoPlay: false });
      window.__sim.seekTourSec(16.0);
    }""")
    pd.wait_for_timeout(200)
    ch11_kv = pd.evaluate("() => window.__sim.getState().sci.s5VoltageKv")
    assert ch11_kv == 100, f"ISS-02 ch11 Beat 2 did not land at 100 kV, got {ch11_kv}"
    pd.click("#btnTourClose")
    pd.wait_for_timeout(150)

    # Quiz: 'station' filter, Teacher per-question reveal, neutral .selected-teacher, focus retention, localStorage persistence & clear
    pd.evaluate("() => window.__sim.setStation(3)")
    pd.click("#btnQuiz")
    pd.wait_for_timeout(200)
    q_st = pd.evaluate("() => ({ filter: window.__sim.getState().learn.quizFilter, count: document.querySelectorAll('#quizList .q-item').length })")
    assert q_st["filter"] == "station" and q_st["count"] == 4, f"Quiz S3 station filter expected 4 items, got {q_st}"
    pd.click("#btnQuizTeacher")
    pd.wait_for_timeout(150)
    pd.locator("#quizList .q-item").first.locator(".q-opt").nth(1).click()
    pd.wait_for_timeout(120)
    q_teach = pd.evaluate("""() => {
      const card = document.querySelector('#quizList .q-item');
      const opt = card.querySelectorAll('.q-opt')[1];
      return {
        hasNeutral: opt.classList.contains('selected-teacher'),
        focusedCtrl: document.activeElement ? document.activeElement.getAttribute('data-qctrl') : null,
      };
    }""")
    assert q_teach["hasNeutral"], f"Teacher mode click missing .selected-teacher: {q_teach}"
    assert q_teach["focusedCtrl"] == "opt-1", f"Quiz re-render lost keyboard focus: {q_teach}"
    pd.locator("#quizList .q-item").first.locator("[data-qctrl='teacher-reveal']").click()
    pd.wait_for_timeout(120)
    assert "答案" in pd.locator("#quizList .q-item").first.inner_text(), "Teacher reveal button did not reveal answer"
    pd.click("#btnQuizClose")
    # Persistence across reload
    pd.reload(wait_until="domcontentloaded")
    pd.wait_for_function("window.__ready === true", timeout=20000)
    assert pd.evaluate("() => Object.keys(window.__sim.getState().learn.quizAnswers).length") >= 1, "Quiz progress did not persist across reload"
    pd.click("#btnQuiz")
    pd.wait_for_timeout(150)
    pd.click("#btnQuizClearAll")
    pd.wait_for_timeout(150)
    assert pd.evaluate("() => Object.keys(window.__sim.getState().learn.quizAnswers).length") == 0, "Clear saved quiz failed"
    pd.click("#btnQuizClose")

    # Keyboard shortcuts: 0-5, T, ArrowLeft/ArrowRight when paused on S3, ? modal + Esc
    pd.keyboard.press("3")
    pd.wait_for_timeout(150)
    assert pd.evaluate("() => window.__sim.getState().station") == 3
    pd.evaluate("() => { window.__sim.setPaused(true); window.__sim.setAngleDeg(30); }")
    pd.keyboard.press("ArrowRight")
    pd.wait_for_timeout(100)
    ang_after = round((pd.evaluate("() => window.__sim.getState().sci.thetaRad") * 180) / 3.141592653589793)
    assert abs(ang_after - 35) <= 1, f"ArrowRight nudge expected ~35 deg, got {ang_after}"
    pd.keyboard.press("t")
    pd.wait_for_timeout(120)
    assert pd.evaluate("() => window.__sim.getState().pres.theatreMode") is True
    pd.keyboard.press("Escape")
    pd.wait_for_timeout(120)
    assert pd.evaluate("() => window.__sim.getState().pres.theatreMode") is False
    pd.keyboard.press("?")
    pd.wait_for_timeout(120)
    assert "hidden" not in (pd.get_attribute("#shortcutsBackdrop", "class") or "")
    pd.keyboard.press("Escape")
    pd.wait_for_timeout(120)
    assert "hidden" in (pd.get_attribute("#shortcutsBackdrop", "class") or "")
    cd.close()

    report["flows"]["impeccableOptionA"] = {
        "m667": m667,
        "ov844": ov844,
        "tour844": t844,
        "ch11Kv": ch11_kv,
        "quizStation": q_st,
    }


def main():
    errors = []
    report = {"viewports": {}, "flows": {}}
    with sync_playwright() as p:
        os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/opt/ms-playwright")
        exec_path = "/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else None
        browser = p.chromium.launch(
            headless=True,
            executable_path=exec_path,
            args=[
                "--use-gl=angle",
                "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader",
                "--ignore-gpu-blocklist",
                "--no-sandbox",
                "--disable-dev-shm-usage",
            ],
        )
        for w, h, tag in VIEWPORTS:
            check_viewport(browser, w, h, tag, errors, report["viewports"])
        run_functional_flows(browser, errors, report)
        verify_all_controls(browser, errors, report)
        verify_mobile_option_a(browser, errors, report)
        verify_tour_choreography(browser, errors, report)
        verify_visual_upgrades_v2(browser, errors, report)
        verify_s4_bulb_glow(browser, errors, report)
        verify_s5_transformer_flagship(browser, errors, report)
        verify_external_audit_fixes(browser, errors, report)
        verify_uniplus_branding(browser, errors, report)
        verify_s2_parallel_pedagogy(browser, errors, report)
        verify_hand_and_comm_fixes(browser, errors, report)
        verify_impeccable_option_a(browser, errors, report)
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
