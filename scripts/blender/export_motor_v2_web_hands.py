#!/usr/bin/env python3
"""Blender 5.3 LTS one-click baker & WebGL GLB exporter for 3D-Motor-V2 realistic human hands.

Reuses the existing fleming-hands-3d/src pipeline (config.py, hand_rig_bones.py,
fleming_scene.py) to bake Scheme-A youthful VFX skin + 4-zone unpainted keratin
nails + MesoDisp relief + MPFB2 sss.png thickness map into compact glTF-native
PBR WebP GLBs for S1 (Right-Hand Grip), S2/S3 (Fleming Left), and S4 (Fleming Right),
plus matching per-pose 27-bone BodyParts3D X-Ray GLBs.

Usage (Windows PowerShell):
  $BLENDER = "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe"
  & $BLENDER --background --python-exit-code 1 `
    --python scripts/blender/export_motor_v2_web_hands.py -- `
    --fleming-src "C:\\path\\to\\fleming-hands-3d\\src" `
    --out-dir "assets/models" `
    --tex-size 1024 --samples 24
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

try:
    import bmesh
    import bpy
    import numpy as np
    from mathutils import Matrix, Quaternion, Vector
except ImportError:
    bmesh = None
    bpy = None
    np = None
    Matrix = Quaternion = Vector = None


# 3D-Motor-V2 vector color palette (sRGB hex)
COL_B = "22d3ee"       # Cyan: Magnetic Field B
COL_I = "f59e0b"       # Amber Gold: Current I
COL_F = "a855f7"       # Vivid Violet: Force F (Motor, Left Hand)
COL_V = "10b981"       # Emerald Green: Motion v (Generator, Right Hand)
COL_MARKER = "e8f4ff"  # Neutral white-blue for 90-deg bracket & origin dot

BODYPARTS3D_ATTRIBUTION = (
    "BodyParts3D, (c) The Database Center for Life Science licensed under "
    "CC Attribution-Share Alike 2.1 Japan"
)


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []

    p = argparse.ArgumentParser(
        description="Bake fleming-hands-3d Blender 5.3 assets into WebGL GLBs for 3D-Motor-V2."
    )
    p.add_argument(
        "--fleming-src",
        type=str,
        default="",
        help="Path to fleming-hands-3d/src containing config.py, hand_rig_bones.py, fleming_scene.py.",
    )
    p.add_argument(
        "--out-dir",
        type=str,
        default="",
        help="Output directory for exported GLBs and hands_manifest.json.",
    )
    p.add_argument("--tex-size", type=int, default=1024, help="Albedo/Normal/ORM bake resolution (1024 or 2048).")
    p.add_argument("--samples", type=int, default=24, help="Cycles samples per bake pass.")
    p.add_argument("--skip-bones", action="store_true", help="Skip exporting 27-bone X-Ray GLBs.")
    p.add_argument(
        "--bone-decimate",
        type=float,
        default=0.55,
        help="Decimate ratio for 27-bone X-Ray GLBs (0.1..1.0; default 0.55 ~20k tris).",
    )
    return p.parse_args(argv)


def _auto_detect_fleming_src(explicit: str) -> Path:
    if explicit:
        p = Path(explicit).expanduser().resolve()
        if (p / "fleming_scene.py").exists():
            return p
        raise FileNotFoundError(f"--fleming-src missing fleming_scene.py: {p}")

    here = Path(__file__).resolve()
    candidates = [
        here.parents[1] / "fleming-hands-3d" / "src",
        here.parents[2] / "fleming-hands-3d" / "src",
        here.parents[3] / "fleming-hands-3d" / "src",
        Path.cwd() / "fleming-hands-3d" / "src",
        Path.cwd() / "src",
    ]
    for c in candidates:
        if (c / "fleming_scene.py").exists() and (c / "hand_rig_bones.py").exists():
            return c.resolve()
    raise FileNotFoundError(
        "Could not auto-detect fleming-hands-3d/src. Pass --fleming-src <path-to-fleming-hands-3d/src>."
    )


def _clear_selection() -> None:
    bpy.ops.object.select_all(action="DESELECT")


def _select_only(objs: list) -> None:
    _clear_selection()
    for o in objs:
        if o is not None:
            o.select_set(True)
    if objs:
        bpy.context.view_layer.objects.active = objs[0]


def _make_gltf_vec_mat(name: str, color_hex: str, hex_rgb, emissive_strength: float = 0.28):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    pb = m.node_tree.nodes["Principled BSDF"]
    rgb = (*hex_rgb(color_hex), 1.0)
    pb.inputs["Base Color"].default_value = rgb
    pb.inputs["Roughness"].default_value = 0.30
    pb.inputs["Metallic"].default_value = 0.10
    pb.inputs["Emission Color"].default_value = rgb
    pb.inputs["Emission Strength"].default_value = emissive_strength
    return m


def _make_gltf_plane_mat(name: str, color_hex: str, hex_rgb, alpha: float = 0.16):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    pb = m.node_tree.nodes["Principled BSDF"]
    rgb = (*hex_rgb(color_hex), 1.0)
    pb.inputs["Base Color"].default_value = rgb
    pb.inputs["Roughness"].default_value = 0.35
    pb.inputs["Alpha"].default_value = alpha
    pb.inputs["Emission Color"].default_value = rgb
    pb.inputs["Emission Strength"].default_value = 0.18
    return m


def _make_gltf_bone_mat(name: str, base_hex: str, em_hex: str, hex_rgb, em_strength: float = 0.32):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    pb = m.node_tree.nodes["Principled BSDF"]
    pb.inputs["Base Color"].default_value = (*hex_rgb(base_hex), 1.0)
    pb.inputs["Roughness"].default_value = 0.34
    pb.inputs["Metallic"].default_value = 0.0
    pb.inputs["Emission Color"].default_value = (*hex_rgb(em_hex), 1.0)
    pb.inputs["Emission Strength"].default_value = em_strength
    return m


def _create_empty(name: str, loc: Vector, parent, coll):
    ob = bpy.data.objects.new(name, None)
    ob.location = loc
    coll.objects.link(ob)
    if parent is not None:
        ob.parent = parent
    return ob


def _build_split_arrow(
    key: str,
    start: Vector,
    direction: Vector,
    length: float,
    shaft_r: float,
    head_r: float,
    head_len: float,
    mat,
    parent,
    coll,
):
    """Build arrow-<key> parent containing mesh-arrow-<key>-shaft & mesh-arrow-<key>-head for flemingHand.js."""
    d = direction.normalized()
    up = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
    x_ax = up.cross(d).normalized()
    y_ax = d.cross(x_ax).normalized()
    R = Matrix((x_ax, y_ax, d)).transposed().to_4x4()

    grp = _create_empty(f"arrow-{key}", Vector((0, 0, 0)), parent, coll)
    shaft_len = max(0.008, length - head_len)

    # Shaft cylinder (along local +Z from 0 to shaft_len)
    bm_s = bmesh.new()
    try:
        bmesh.ops.create_cone(
            bm_s,
            cap_ends=True,
            cap_tris=False,
            segments=20,
            radius1=shaft_r,
            radius2=shaft_r,
            depth=shaft_len,
            matrix=Matrix.Translation((0.0, 0.0, shaft_len * 0.5)),
        )
        me_s = bpy.data.meshes.new(f"mesh-arrow-{key}-shaft")
        bm_s.to_mesh(me_s)
    finally:
        bm_s.free()
    me_s.polygons.foreach_set("use_smooth", np.ones(len(me_s.polygons), dtype=bool))
    me_s.materials.append(mat)
    me_s.update()
    ob_s = bpy.data.objects.new(f"mesh-arrow-{key}-shaft", me_s)
    ob_s.matrix_world = Matrix.Translation(start) @ R
    coll.objects.link(ob_s)
    ob_s.parent = grp

    # Cone head (along local +Z from shaft_len to length)
    bm_h = bmesh.new()
    try:
        bmesh.ops.create_cone(
            bm_h,
            cap_ends=True,
            cap_tris=False,
            segments=20,
            radius1=head_r,
            radius2=0.0004,
            depth=head_len,
            matrix=Matrix.Translation((0.0, 0.0, shaft_len + head_len * 0.5)),
        )
        me_h = bpy.data.meshes.new(f"mesh-arrow-{key}-head")
        bm_h.to_mesh(me_h)
    finally:
        bm_h.free()
    me_h.polygons.foreach_set("use_smooth", np.ones(len(me_h.polygons), dtype=bool))
    me_h.materials.append(mat)
    me_h.update()
    ob_h = bpy.data.objects.new(f"mesh-arrow-{key}-head", me_h)
    ob_h.matrix_world = Matrix.Translation(start) @ R
    coll.objects.link(ob_h)
    ob_h.parent = grp
    return grp


def _curve_to_mesh_child(ob, parent):
    """Convert a Blender CURVE object (axis stem / 90-deg bracket) into a clean mesh child for glTF."""
    _select_only([ob])
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.view_layer.objects.active
    ob.parent = parent
    return ob


def _build_triad_group(
    pose_info: dict,
    mat_thumb,
    mat_B,
    mat_I,
    mat_marker,
    mat_plane,
    parent,
    coll,
    fleming_scene,
):
    """Floating 3D orthogonal coordinate Triad matching PLAYBOOK §7."""
    triad_grp = _create_empty("triad-group", Vector((0, 0, 0)), parent, coll)
    orig = pose_info["origin"]
    dF, dB, dI = pose_info["F"], pose_info["B"], pose_info["I"]
    triad_orig = orig + dF * 0.056 + dI * 0.052 + dB * 0.008
    axis_len = 0.044
    sq_sz = 0.018

    dot = fleming_scene.build_origin_dot("triad-origin", triad_orig, 0.0022, mat_marker, coll)
    dot.parent = triad_grp

    for suffix, d_ax, mat_ax in (("F", dF, mat_thumb), ("B", dB, mat_B), ("I", dI, mat_I)):
        stem = fleming_scene.build_axis_stem(f"triad-stem-{suffix}", triad_orig, d_ax, axis_len, 0.0012, mat_ax, coll)
        _curve_to_mesh_child(stem, triad_grp)

    for suffix, u1, u2 in (("FB", dF, dB), ("BI", dB, dI), ("FI", dF, dI)):
        sq = fleming_scene.build_right_angle_marker(f"triad-sq-{suffix}", triad_orig, u1, u2, sq_sz, 0.0008, mat_marker, coll)
        _curve_to_mesh_child(sq, triad_grp)
        pl = fleming_scene.build_ortho_plane(f"triad-plane-{suffix}", triad_orig, u1, u2, sq_sz, mat_plane, coll)
        pl.parent = triad_grp

    return triad_grp


def solve_right_grip_pose(hand: dict, set_bone_world_dir) -> dict:
    """Pose RightHand_Rig into S1 Right-Hand Grip Rule (thumb +Z, 4 fingers curled CCW around +Z wire)."""
    rig = hand["rig"]
    bname = hand["bname"]
    sx = -1.0  # Right hand

    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
        pb.location = Vector((0, 0, 0))
    bpy.context.view_layer.update()

    rig_R = rig.matrix_world.to_3x3().normalized()

    # Thumb straight along +Z (current direction I)
    set_bone_world_dir(rig, bname("finger1-1.L"), rig_R @ Vector((0.05 * sx, 0.20, 0.98)).normalized(), 1.0)
    set_bone_world_dir(rig, bname("finger1-2.L"), rig_R @ Vector((0.0, 0.0, 1.0)), 1.0)
    set_bone_world_dir(rig, bname("finger1-3.L"), rig_R @ Vector((0.0, 0.0, 1.0)), 1.0)

    # Four fingers stacked smoothly along Z wrapping around a hollow r ~ 20mm wire cylinder
    z_offsets = [0.08, 0.0, -0.08, -0.16]
    for fi, z_off in enumerate(z_offsets, start=2):
        # Slight metacarpal cup for natural fist silhouette
        if fi >= 3:
            set_bone_world_dir(
                rig,
                bname(f"metacarpal{fi - 1}.L"),
                rig_R @ Vector((0.12 * sx, 0.97, z_off * 0.6)).normalized(),
                0.65,
            )
        dirs = [
            Vector((sx * 0.80, 0.55, z_off)),
            Vector((sx * 0.60, -0.78, z_off * 0.5)),
            Vector((-sx * 0.45, -0.88, 0.0)),
        ]
        for j, d in enumerate(dirs, start=1):
            set_bone_world_dir(rig, bname(f"finger{fi}-{j}.L"), rig_R @ d.normalized(), 1.0)

    # Compute hollow grip axis center from mid-proximal centers of index..pinky
    ring_pts = []
    for fi in (2, 3, 4, 5):
        pb = rig.pose.bones[bname(f"finger{fi}-2.L")]
        ring_pts.append(0.5 * (rig.matrix_world @ pb.head + rig.matrix_world @ pb.tail))
    grip_center = sum(ring_pts, Vector((0, 0, 0))) / len(ring_pts)
    thumb_tip = rig.matrix_world @ rig.pose.bones[bname("finger1-3.L")].tail

    return {
        "origin": grip_center,
        "I": Vector((0.0, 0.0, 1.0)),
        "tip_I": thumb_tip,
        "grip_center": grip_center,
    }


def _find_principled_and_output(nt):
    pb = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"), None)
    if pb is None or out is None:
        raise RuntimeError("Skin material missing Principled BSDF or Material Output node.")
    return pb, out


def _get_or_create_gltf_output_group():
    """Return a ShaderNodeTree named 'glTF Material Output' with an 'Occlusion' float input socket."""
    ng = bpy.data.node_groups.get("glTF Material Output")
    if ng is None:
        ng = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        ng.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
        ng.nodes.new("NodeGroupInput")
    return ng


def _bake_socket_to_image(sc, obj, nt, out_node, target_img, src_socket, default_val=None, samples: int = 8):
    """Route src_socket (or constant default_val) through Emission -> Material Output and bake EMIT."""
    old_surf = out_node.inputs["Surface"].links[0].from_socket if out_node.inputs["Surface"].is_linked else None
    em = nt.nodes.new("ShaderNodeEmission")
    if src_socket is not None:
        nt.links.new(src_socket, em.inputs["Color"])
    elif default_val is not None:
        if isinstance(default_val, (int, float)):
            em.inputs["Color"].default_value = (float(default_val), float(default_val), float(default_val), 1.0)
        else:
            em.inputs["Color"].default_value = (*default_val[:3], 1.0)
    nt.links.new(em.outputs["Emission"], out_node.inputs["Surface"])

    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = target_img
    for n in nt.nodes:
        n.select = False
    tex.select = True
    nt.nodes.active = tex

    prev_samples = sc.cycles.samples
    sc.cycles.samples = samples
    _select_only([obj])
    bpy.ops.object.bake(
        type="EMIT",
        margin=16,
        margin_type="EXTEND",
        use_clear=True,
        use_selected_to_active=False,
    )
    sc.cycles.samples = prev_samples

    nt.nodes.remove(tex)
    nt.nodes.remove(em)
    if old_surf is not None:
        nt.links.new(old_surf, out_node.inputs["Surface"])


def _bake_pass_to_image(sc, obj, nt, target_img, bake_type: str, samples: int = 16, **kwargs):
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = target_img
    for n in nt.nodes:
        n.select = False
    tex.select = True
    nt.nodes.active = tex

    prev_samples = sc.cycles.samples
    sc.cycles.samples = samples
    _select_only([obj])
    bpy.ops.object.bake(
        type=bake_type,
        margin=16,
        margin_type="EXTEND",
        use_clear=True,
        use_selected_to_active=False,
        **kwargs,
    )
    sc.cycles.samples = prev_samples
    nt.nodes.remove(tex)


def _new_bake_image(name: str, size: int, is_data: bool = False):
    img = bpy.data.images.new(name=name, width=size, height=size, alpha=False, float_buffer=False)
    img.colorspace_settings.name = "Non-Color" if is_data else "sRGB"
    return img


def bake_skin_to_pbr(
    sc: bpy.types.Scene,
    skin_ob: bpy.types.Object,
    src_mat: bpy.types.Material,
    tag: str,
    tex_size: int,
    samples: int,
    coll,
):
    """Evaluate posed skin + MesoDisp, Smart-UV unwrap, Cycles-bake PBR + SSS Pack, return glTF-ready mesh obj."""
    nt = src_mat.node_tree

    # 1. Force opaque youthful skin branch (no X-Ray mix during baking)
    if "XRayMix" in nt.nodes:
        nt.nodes["XRayMix"].outputs[0].default_value = 0.0

    # 2. Pin source image textures explicitly to original 'UVMap' before creating 'BakeUV'
    uv_src_node = nt.nodes.new("ShaderNodeUVMap")
    uv_src_node.uv_map = "UVMap"
    for n in nt.nodes:
        if n.type == "TEX_IMAGE" and n.image is not None:
            if "fingernail" in n.image.name.lower() or "sss" in n.image.name.lower():
                nt.links.new(uv_src_node.outputs["UV"], n.inputs["Vector"])

    # 3. Evaluate posed Armature -> CorrectiveSmooth -> Subsurf(level=2) copy
    sub_mod = next((m for m in skin_ob.modifiers if m.type == "SUBSURF"), None)
    prev_levels = (sub_mod.levels, sub_mod.render_levels) if sub_mod else None
    if sub_mod is not None:
        sub_mod.levels = 2
        sub_mod.render_levels = 2
    bpy.context.view_layer.update()

    deps = bpy.context.evaluated_depsgraph_get()
    eval_obj = skin_ob.evaluated_get(deps)
    eval_me = bpy.data.meshes.new_from_object(eval_obj, preserve_all_data_layers=True, depsgraph=deps)
    eval_me.name = f"mesh-hand-skin-{tag}"
    if sub_mod is not None and prev_levels is not None:
        sub_mod.levels, sub_mod.render_levels = prev_levels

    # Apply world transform to mesh vertices and reset object matrix to identity
    eval_skin = bpy.data.objects.new(f"mesh-hand-skin-{tag}", eval_me)
    eval_skin.matrix_world = skin_ob.matrix_world.copy()
    coll.objects.link(eval_skin)
    _select_only([eval_skin])
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Bake MesoDisp * ForearmFade physically into vertex positions (nail plate, cuticle, tendons, creases)
    if "MesoDisp" in eval_me.attributes:
        n_v = len(eval_me.vertices)
        meso = np.zeros(n_v, dtype=np.float32)
        eval_me.attributes["MesoDisp"].data.foreach_get("value", meso)
        fade = np.ones(n_v, dtype=np.float32)
        if "ForearmFade" in eval_me.attributes:
            eval_me.attributes["ForearmFade"].data.foreach_get("value", fade)
        disp = meso * fade
        for i, v in enumerate(eval_me.vertices):
            if abs(float(disp[i])) > 1e-7:
                v.co += v.normal * float(disp[i])
        eval_me.update()

    # Keep only source material on evaluated copy
    eval_me.materials.clear()
    eval_me.materials.append(src_mat)

    # 4. Create non-overlapping 'BakeUV' covering hand + 3-ring watertight wrist dome cap
    if "UVMap" not in eval_me.uv_layers:
        raise RuntimeError("Evaluated skin mesh is missing original 'UVMap' layer.")
    bake_uv = eval_me.uv_layers.new(name="BakeUV")
    eval_me.uv_layers.active = bake_uv
    bake_uv.active_render = True

    _select_only([eval_skin])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.015, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode="OBJECT")

    # Hide original skin/bones so Cycles bake never self-occludes against duplicate mesh
    prev_hide = {}
    for ob in list(bpy.data.objects):
        if ob != eval_skin and ob.type == "MESH":
            prev_hide[ob.name] = ob.hide_render
            ob.hide_render = True

    # 5. Cycles Bake setup
    sc.render.engine = "CYCLES"
    if hasattr(sc.cycles, "denoising_use_gpu"):
        sc.cycles.denoising_use_gpu = False
    sc.cycles.use_denoising = False  # Keep baked texture edges razor crisp

    pb, out_node = _find_principled_and_output(nt)
    half_sz = max(256, tex_size // 2)

    img_albedo = _new_bake_image(f"bake_{tag}_albedo", tex_size, is_data=False)
    img_normal = _new_bake_image(f"bake_{tag}_normal", tex_size, is_data=True)
    img_rough = _new_bake_image(f"bake_{tag}_rough", tex_size, is_data=True)
    img_ao = _new_bake_image(f"bake_{tag}_ao", tex_size, is_data=True)
    img_coat_w = _new_bake_image(f"bake_{tag}_coat_w", half_sz, is_data=True)
    img_coat_r = _new_bake_image(f"bake_{tag}_coat_r", half_sz, is_data=True)
    img_sss_pack = _new_bake_image(f"bake_{tag}_sss", half_sz, is_data=True)

    # Pass A: De-lit Albedo (Base Color upstream -> Emission)
    bc_sock = pb.inputs["Base Color"].links[0].from_socket if pb.inputs["Base Color"].is_linked else None
    _bake_socket_to_image(sc, eval_skin, nt, out_node, img_albedo, bc_sock, pb.inputs["Base Color"].default_value, samples=max(8, samples // 2))

    # Pass B: Tangent-Space Normal (full bump + pores + creases + nail ridges)
    _bake_pass_to_image(sc, eval_skin, nt, img_normal, "NORMAL", samples=samples, normal_space="TANGENT")

    # Pass C: Roughness & AO
    rg_sock = pb.inputs["Roughness"].links[0].from_socket if pb.inputs["Roughness"].is_linked else None
    _bake_socket_to_image(sc, eval_skin, nt, out_node, img_rough, rg_sock, pb.inputs["Roughness"].default_value, samples=4)
    _bake_pass_to_image(sc, eval_skin, nt, img_ao, "AO", samples=min(16, samples))

    # Pass D: Coat Weight & Coat Roughness (skin sebum vs high-gloss keratin nails)
    cw_sock = pb.inputs["Coat Weight"].links[0].from_socket if pb.inputs["Coat Weight"].is_linked else None
    cr_sock = pb.inputs["Coat Roughness"].links[0].from_socket if pb.inputs["Coat Roughness"].is_linked else None
    _bake_socket_to_image(sc, eval_skin, nt, out_node, img_coat_w, cw_sock, pb.inputs["Coat Weight"].default_value, samples=4)
    _bake_socket_to_image(sc, eval_skin, nt, out_node, img_coat_r, cr_sock, pb.inputs["Coat Roughness"].default_value, samples=4)

    # Pass E: SSS Pack (R = normalized thickness [0..1], G = nailMask [0..1], B = BloodFlush [0..1])
    mr_t = nt.nodes.new("ShaderNodeMapRange")
    mr_t.clamp = True
    mr_t.inputs["From Min"].default_value = 0.0035
    mr_t.inputs["From Max"].default_value = 0.0085
    mr_t.inputs["To Min"].default_value = 0.0
    mr_t.inputs["To Max"].default_value = 1.0
    if pb.inputs["Subsurface Scale"].is_linked:
        nt.links.new(pb.inputs["Subsurface Scale"].links[0].from_socket, mr_t.inputs["Value"])
    else:
        mr_t.inputs["Value"].default_value = 0.006

    nail_sock = None
    if bc_sock is not None and bc_sock.node.type == "MIX":
        fac_in = bc_sock.node.inputs.get("Factor")
        if fac_in is not None and fac_in.is_linked:
            nail_sock = fac_in.links[0].from_socket

    attr_flush = nt.nodes.new("ShaderNodeAttribute")
    attr_flush.attribute_name = "BloodFlush"

    comb = nt.nodes.new("ShaderNodeCombineColor")
    comb.mode = "RGB"
    nt.links.new(mr_t.outputs["Result"], comb.inputs["Red"])
    if nail_sock is not None:
        nt.links.new(nail_sock, comb.inputs["Green"])
    else:
        comb.inputs["Green"].default_value = 0.0
    nt.links.new(attr_flush.outputs["Fac"], comb.inputs["Blue"])

    _bake_socket_to_image(sc, eval_skin, nt, out_node, img_sss_pack, comb.outputs["Color"], samples=4)

    nt.nodes.remove(comb)
    nt.nodes.remove(attr_flush)
    nt.nodes.remove(mr_t)
    nt.nodes.remove(uv_src_node)

    # Restore render visibility
    for name, was_hidden in prev_hide.items():
        ob = bpy.data.objects.get(name)
        if ob is not None:
            ob.hide_render = was_hidden

    # 6. Pack ORM texture (R=AO, G=Roughness, B=0.0 Metallic) via numpy
    ao_px = np.array(img_ao.pixels[:], dtype=np.float32).reshape((tex_size, tex_size, 4))
    rg_px = np.array(img_rough.pixels[:], dtype=np.float32).reshape((tex_size, tex_size, 4))
    orm_px = np.zeros((tex_size, tex_size, 4), dtype=np.float32)
    orm_px[:, :, 0] = np.clip(ao_px[:, :, 0], 0.0, 1.0)
    orm_px[:, :, 1] = np.clip(rg_px[:, :, 0], 0.0, 1.0)
    orm_px[:, :, 2] = 0.0
    orm_px[:, :, 3] = 1.0
    img_orm = _new_bake_image(f"bake_{tag}_orm", tex_size, is_data=True)
    img_orm.pixels.foreach_set(orm_px.ravel())

    # Pack images inside .blend memory so glTF exporter writes them cleanly
    for im in (img_albedo, img_normal, img_orm, img_coat_w, img_coat_r, img_sss_pack):
        im.pack()

    # 7. Clean up old UVMap, keep BakeUV renamed to UVMap
    old_uv = eval_me.uv_layers.get("UVMap")
    if old_uv is not None:
        eval_me.uv_layers.remove(old_uv)
    eval_me.uv_layers["BakeUV"].name = "UVMap"
    eval_me.uv_layers["UVMap"].active = True
    eval_me.uv_layers["UVMap"].active_render = True

    # 8. Build clean glTF-native Principled BSDF material
    mat_web = bpy.data.materials.new(f"mat_hand_skin_{tag}")
    mat_web.use_nodes = True
    wnt = mat_web.node_tree
    wnt.nodes.clear()

    wout = wnt.nodes.new("ShaderNodeOutputMaterial")
    wpb = wnt.nodes.new("ShaderNodeBsdfPrincipled")
    wpb.inputs["Metallic"].default_value = 0.0
    wpb.inputs["IOR"].default_value = 1.40
    wpb.inputs["Specular IOR Level"].default_value = 0.54
    wpb.inputs["Sheen Weight"].default_value = 0.22
    wpb.inputs["Sheen Roughness"].default_value = 0.52
    wpb.inputs["Emission Strength"].default_value = 0.0001  # >0 prevents io_scene_gltf2 from stripping silent sss_pack emissiveTexture; flemingHand.js leaves skinMat.emissive=0

    t_alb = wnt.nodes.new("ShaderNodeTexImage")
    t_alb.image = img_albedo
    wnt.links.new(t_alb.outputs["Color"], wpb.inputs["Base Color"])

    t_nrm = wnt.nodes.new("ShaderNodeTexImage")
    t_nrm.image = img_normal
    nrm_node = wnt.nodes.new("ShaderNodeNormalMap")
    nrm_node.inputs["Strength"].default_value = 1.0
    wnt.links.new(t_nrm.outputs["Color"], nrm_node.inputs["Color"])
    wnt.links.new(nrm_node.outputs["Normal"], wpb.inputs["Normal"])

    t_orm = wnt.nodes.new("ShaderNodeTexImage")
    t_orm.image = img_orm
    sep_orm = wnt.nodes.new("ShaderNodeSeparateColor")
    sep_orm.mode = "RGB"
    wnt.links.new(t_orm.outputs["Color"], sep_orm.inputs["Color"])
    wnt.links.new(sep_orm.outputs["Green"], wpb.inputs["Roughness"])
    wnt.links.new(sep_orm.outputs["Blue"], wpb.inputs["Metallic"])

    # glTF AO output hook
    gltf_out = wnt.nodes.new("ShaderNodeGroup")
    gltf_out.node_tree = _get_or_create_gltf_output_group()
    wnt.links.new(sep_orm.outputs["Red"], gltf_out.inputs["Occlusion"])

    t_cw = wnt.nodes.new("ShaderNodeTexImage")
    t_cw.image = img_coat_w
    wnt.links.new(t_cw.outputs["Color"], wpb.inputs["Coat Weight"])

    t_cr = wnt.nodes.new("ShaderNodeTexImage")
    t_cr.image = img_coat_r
    wnt.links.new(t_cr.outputs["Color"], wpb.inputs["Coat Roughness"])

    # Embed SSS Pack (R=thickness, G=nailMask, B=BloodFlush) into emissiveTexture with factor 0
    t_sss = wnt.nodes.new("ShaderNodeTexImage")
    t_sss.image = img_sss_pack
    wnt.links.new(t_sss.outputs["Color"], wpb.inputs["Emission Color"])

    wnt.links.new(wpb.outputs["BSDF"], wout.inputs["Surface"])

    eval_me.materials.clear()
    eval_me.materials.append(mat_web)
    eval_me.polygons.foreach_set("use_smooth", np.ones(len(eval_me.polygons), dtype=bool))
    eval_me.update()

    # Drop temporary unused bake images to keep memory tidy
    bpy.data.images.remove(img_ao)
    bpy.data.images.remove(img_rough)

    return eval_skin


def _export_glb(objects: list, out_path: Path) -> None:
    _select_only(objects)
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    kw = dict(
        filepath=str(out_path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    if "export_image_format" in props:
        enum_ids = {item.identifier for item in props["export_image_format"].enum_items}
        kw["export_image_format"] = "WEBP" if "WEBP" in enum_ids else "AUTO"
    if "export_image_quality" in props:
        kw["export_image_quality"] = 88
    bpy.ops.export_scene.gltf(**kw)
    print(f"EXPORTED: {out_path} ({out_path.stat().st_size:,} bytes)")


def _export_bones_glb(
    bone_objs: list,
    root_origin: Vector,
    is_right_fleming: bool,
    decimate_ratio: float,
    hex_rgb,
    out_path: Path,
    coll,
) -> None:
    """Duplicate 27 BodyParts3D bone meshes in exact posed world space, decimate, recolor to V2 palette, export GLB."""
    bone_mats = {
        "BoneIvory": _make_gltf_bone_mat("BoneIvory_V2", "ece3d2", "b8d8f0", hex_rgb, 0.20),
        "BoneF": _make_gltf_bone_mat(
            "BoneF_V2",
            "d4f2e6" if is_right_fleming else "e6d6f5",
            COL_V if is_right_fleming else COL_F,
            hex_rgb,
            0.46,
        ),
        "BoneB": _make_gltf_bone_mat("BoneB_V2", "cdeaf5", COL_B, hex_rgb, 0.46),
        "BoneI": _make_gltf_bone_mat("BoneI_V2", "f8e8c8", COL_I, hex_rgb, 0.46),
    }

    bones_root = _create_empty("bones-root", Vector((0, 0, 0)), None, coll)
    exported = [bones_root]
    clones = []
    deps = bpy.context.evaluated_depsgraph_get()
    ratio = max(0.15, min(1.0, float(decimate_ratio)))

    for bo in bone_objs:
        eval_bo = bo.evaluated_get(deps)
        me = bpy.data.meshes.new_from_object(eval_bo, preserve_all_data_layers=False, depsgraph=deps)
        me.name = f"{bo.name}_Web"
        clone = bpy.data.objects.new(bo.name, me)
        clone.matrix_world = bo.matrix_world.copy()
        coll.objects.link(clone)
        _select_only([clone])
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        # Shift relative to root_origin if requested (kept identity when skin uses world identity)
        if root_origin.length_squared > 1e-12:
            clone.location -= root_origin
            bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

        if ratio < 0.99:
            dec = clone.modifiers.new("Decimate", "DECIMATE")
            dec.ratio = ratio
            bpy.ops.object.modifier_apply(modifier=dec.name)

        src_mat_name = bo.data.materials[0].name if bo.data.materials else "BoneIvory"
        mat_key = "BoneIvory"
        for k in ("BoneF", "BoneB", "BoneI", "BoneIvory"):
            if src_mat_name.startswith(k):
                mat_key = k
                break
        clone.data.materials.clear()
        clone.data.materials.append(bone_mats[mat_key])
        clone.parent = bones_root
        clones.append(clone)
        exported.append(clone)

    _export_glb(exported, out_path)
    for ob in clones + [bones_root]:
        bpy.data.objects.remove(ob, do_unlink=True)


def _export_single_hand_job(
    job_key: str,
    side: str,
    pose_kind: str,
    out_dir: Path,
    tex_size: int,
    samples: int,
    skip_bones: bool,
    bone_decimate: float,
    cfg,
    hand_rig_bones,
    fleming_scene,
) -> dict:
    sc = cfg.reset_scene()
    cfg.configure_render(sc, width=512, height=512, samples=samples, motion_blur=False)
    coll = bpy.data.collections.new(f"Export_{job_key}")
    sc.collection.children.link(coll)

    mats = fleming_scene.make_materials(f"_{job_key}")
    prefix = "RightHand" if side == "R" else "LeftHand"
    hand = hand_rig_bones.build_hand_assembly(prefix, side, mats, coll, world_offset=Vector((0.0, 0.0, 0.0)))

    if pose_kind == "grip":
        pose_info = solve_right_grip_pose(hand, fleming_scene.set_bone_world_dir)
    else:
        pose_info = fleming_scene.solve_fleming_pose(hand, 1.0, 1.0, 1.0, 1.0)

    hand_rig_bones.enforce_zero_bone_poke_through(hand, [lambda: None], margin=0.0012)

    # Bake posed skin + MesoDisp + Scheme-A VFX PBR textures
    web_skin = bake_skin_to_pbr(sc, hand["skin"], mats["skin"], job_key, tex_size, samples, coll)

    # Build clean V2 hierarchy expected by src/flemingHand.js
    hand_root = _create_empty("hand-root", Vector((0, 0, 0)), None, coll)
    web_skin.name = "mesh-hand-skin"
    web_skin.parent = hand_root

    export_objs = [hand_root, web_skin]
    mat_B = _make_gltf_vec_mat(f"mat-arrow-B-{job_key}", COL_B, cfg.hex_rgb)
    mat_I = _make_gltf_vec_mat(f"mat-arrow-I-{job_key}", COL_I, cfg.hex_rgb)
    mat_thumb = _make_gltf_vec_mat(
        f"mat-arrow-thumb-{job_key}",
        COL_V if pose_kind == "fleming_right" else COL_F,
        cfg.hex_rgb,
    )
    mat_marker = _make_gltf_vec_mat(f"mat-marker-{job_key}", COL_MARKER, cfg.hex_rgb, 0.55)
    mat_plane = _make_gltf_plane_mat(f"mat-plane-{job_key}", COL_B, cfg.hex_rgb, 0.16)

    def _collect_tree(root_obj):
        export_objs.append(root_obj)
        for ch in root_obj.children_recursive:
            export_objs.append(ch)

    if pose_kind == "grip":
        arr_i = _build_split_arrow(
            "I",
            pose_info["tip_I"] + pose_info["I"] * 0.008,
            pose_info["I"],
            0.070,
            0.0034,
            0.0090,
            0.022,
            mat_I,
            hand_root,
            coll,
        )
        _collect_tree(arr_i)
        grip_axis = _create_empty("grip-axis", pose_info["grip_center"], hand_root, coll)
        export_objs.append(grip_axis)
    else:
        for k, d_ax, tip, m_ax in (
            ("F", pose_info["F"], pose_info["tip_F"], mat_thumb),
            ("B", pose_info["B"], pose_info["tip_B"], mat_B),
            ("I", pose_info["I"], pose_info["tip_I"], mat_I),
        ):
            arr = _build_split_arrow(k, tip + d_ax * 0.008, d_ax, 0.072, 0.0034, 0.0090, 0.022, m_ax, hand_root, coll)
            _collect_tree(arr)
        triad = _build_triad_group(pose_info, mat_thumb, mat_B, mat_I, mat_marker, mat_plane, hand_root, coll, fleming_scene)
        _collect_tree(triad)

    glb_name = f"hand_{job_key}.glb"
    glb_path = out_dir / glb_name
    _export_glb(export_objs, glb_path)

    bones_name = None
    if not skip_bones:
        bones_name = f"hand_{job_key}_bones.glb"
        _export_bones_glb(
            hand["bones"],
            Vector((0, 0, 0)),
            is_right_fleming=(pose_kind == "fleming_right"),
            decimate_ratio=bone_decimate,
            hex_rgb=cfg.hex_rgb,
            out_path=out_dir / bones_name,
            coll=coll,
        )

    return {
        "url": f"./assets/models/{glb_name}",
        "bonesUrl": f"./assets/models/{bones_name}" if bones_name else None,
        "format": "mpfb2-baked-pbr-v1",
        "hasSssPack": True,
        "bytes": glb_path.stat().st_size,
    }


def main() -> None:
    args = parse_args()
    if bpy is None:
        raise RuntimeError(
            "Run this script inside Blender 5.3 LTS:\n"
            "  blender.exe --background --python-exit-code 1 --python export_motor_v2_web_hands.py -- --fleming-src <dir>"
        )

    fleming_src = _auto_detect_fleming_src(args.fleming_src)
    sys.path.insert(0, str(fleming_src))
    import config as cfg
    import fleming_scene
    import hand_rig_bones

    out_dir = Path(args.out_dir).expanduser().resolve() if args.out_dir else (fleming_src.parent / "out" / "web_hands")
    out_dir.mkdir(parents=True, exist_ok=True)

    print(f"=== Exporting 3D-Motor-V2 WebGL Hands ===")
    print(f"fleming-src : {fleming_src}")
    print(f"out-dir     : {out_dir}")
    print(f"tex-size    : {args.tex_size}, samples: {args.samples}, skip-bones: {args.skip_bones}")

    jobs = [
        ("fleming_left", "L", "fleming_left"),
        ("fleming_right", "R", "fleming_right"),
        ("right_grip", "R", "grip"),
    ]
    manifest = {
        "version": 1,
        "source": "MPFB2 / MakeHuman CC0 (baked Scheme-A VFX skin + 4-zone unpainted nails)",
        "bonesLicense": "CC BY-SA 2.1 Japan" if not args.skip_bones else None,
        "bonesAttribution": BODYPARTS3D_ATTRIBUTION if not args.skip_bones else None,
        "hands": {},
    }

    for job_key, side, pose_kind in jobs:
        key_map = {"fleming_left": "left", "fleming_right": "right", "right_grip": "grip"}
        info = _export_single_hand_job(
            job_key=job_key,
            side=side,
            pose_kind=pose_kind,
            out_dir=out_dir,
            tex_size=args.tex_size,
            samples=args.samples,
            skip_bones=args.skip_bones,
            bone_decimate=args.bone_decimate,
            cfg=cfg,
            hand_rig_bones=hand_rig_bones,
            fleming_scene=fleming_scene,
        )
        manifest["hands"][key_map[job_key]] = info

    manifest_path = out_dir / "hands_manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    attr_path = out_dir / "BODYPARTS3D_ATTRIBUTION.txt"
    attr_path.write_text(BODYPARTS3D_ATTRIBUTION + "\n", encoding="utf-8")

    print(f"MANIFEST_WRITTEN: {manifest_path}")
    print("ALL_3_HANDS_EXPORTED_OK")


if __name__ == "__main__":
    main()
