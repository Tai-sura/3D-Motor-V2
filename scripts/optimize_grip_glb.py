#!/usr/bin/env python3
"""Compress righthandgrip04-web.glb (8.16 MB 4K PNG/JPG) into WebP 1024px GLB for 3D-Motor-V2.

Preserves geometry bufferViews byte-for-byte (57,566 verts / 79,999 tris) and re-encodes
only embedded image bufferViews as 1024x1024 WebP via Pillow with EXT_texture_webp.
"""

from __future__ import annotations

import argparse
import io
import json
import struct
from pathlib import Path

from PIL import Image

DEFAULT_IN = (
    "/home/antigravity/.gemini/jetski/brain/v1/default/"
    "jetski_remote_agents_3p_devbox/a45430f4-d837-45e6-a487-aa2603b229a1/"
    "scratch/phy_b_field/models/righthandgrip04-web.glb"
)
DEFAULT_OUT = "assets/models/righthandgrip-web.glb"


def pad4(buf: bytearray, fill: bytes = b"\x00") -> int:
    rem = len(buf) % 4
    if rem:
        pad = 4 - rem
        buf.extend(fill * pad)
        return pad
    return 0


def optimize_glb(in_path: Path, out_path: Path, size: int = 1024, quality: int = 86) -> dict:
    raw = in_path.read_bytes()
    magic, version, total_len = struct.unpack_from("<4sII", raw, 0)
    if magic != b"glTF" or version != 2:
        raise ValueError(f"Unsupported GLB header: magic={magic!r}, version={version}")
    if total_len != len(raw):
        raise ValueError(f"GLB length mismatch: header={total_len}, file={len(raw)}")

    json_len, json_type = struct.unpack_from("<I4s", raw, 12)
    if json_type != b"JSON":
        raise ValueError(f"Expected JSON chunk, got {json_type!r}")
    gltf = json.loads(raw[20 : 20 + json_len].decode("utf-8"))

    bin_off = 20 + json_len
    bin_len, bin_type = struct.unpack_from("<I4s", raw, bin_off)
    if bin_type != b"BIN\x00":
        raise ValueError(f"Expected BIN chunk, got {bin_type!r}")
    bin_data = raw[bin_off + 8 : bin_off + 8 + bin_len]

    image_bvs = {img["bufferView"]: idx for idx, img in enumerate(gltf.get("images", [])) if "bufferView" in img}

    new_bin = bytearray()
    new_bvs = []
    img_stats = []

    for bv_idx, bv in enumerate(gltf.get("bufferViews", [])):
        off = bv.get("byteOffset", 0)
        length = bv["byteLength"]
        chunk = bin_data[off : off + length]

        pad4(new_bin, b"\x00")
        new_off = len(new_bin)

        if bv_idx in image_bvs:
            im_idx = image_bvs[bv_idx]
            img_meta = gltf["images"][im_idx]
            im = Image.open(io.BytesIO(chunk))
            orig_size = im.size
            orig_mode = im.mode
            if im.mode not in ("RGB", "RGBA"):
                im = im.convert("RGB")
            if max(im.size) > size:
                im = im.resize((size, size), Image.Resampling.LANCZOS)
            out_buf = io.BytesIO()
            im.save(out_buf, format="WEBP", quality=quality, method=6)
            chunk = out_buf.getvalue()
            img_meta["mimeType"] = "image/webp"
            img_stats.append(
                {
                    "name": img_meta.get("name", f"image_{im_idx}"),
                    "orig_dim": list(orig_size),
                    "new_dim": list(im.size),
                    "mode": orig_mode,
                    "orig_bytes": length,
                    "new_bytes": len(chunk),
                }
            )

        new_bin.extend(chunk)
        bv_copy = dict(bv)
        bv_copy["byteOffset"] = new_off
        bv_copy["byteLength"] = len(chunk)
        new_bvs.append(bv_copy)

    pad4(new_bin, b"\x00")
    gltf["bufferViews"] = new_bvs
    gltf["buffers"][0]["byteLength"] = len(new_bin)

    # Declare EXT_texture_webp and migrate texture.source into texture.extensions.EXT_texture_webp.source
    ext_used = list(gltf.get("extensionsUsed") or [])
    if "EXT_texture_webp" not in ext_used:
        ext_used.append("EXT_texture_webp")
    gltf["extensionsUsed"] = ext_used

    ext_req = list(gltf.get("extensionsRequired") or [])
    if "EXT_texture_webp" not in ext_req:
        ext_req.append("EXT_texture_webp")
    gltf["extensionsRequired"] = ext_req

    for tex in gltf.get("textures", []):
        if "source" in tex:
            src_idx = tex.pop("source")
            tex_ext = tex.setdefault("extensions", {})
            tex_ext["EXT_texture_webp"] = {"source": src_idx}

    json_bytes = bytearray(json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
    pad4(json_bytes, b" ")

    out_total = 12 + 8 + len(json_bytes) + 8 + len(new_bin)
    out = bytearray()
    out.extend(struct.pack("<4sII", b"glTF", 2, out_total))
    out.extend(struct.pack("<I4s", len(json_bytes), b"JSON"))
    out.extend(json_bytes)
    out.extend(struct.pack("<I4s", len(new_bin), b"BIN\x00"))
    out.extend(new_bin)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(out)

    return {
        "in_bytes": len(raw),
        "out_bytes": len(out),
        "ratio": round(len(out) / len(raw), 3),
        "images": img_stats,
    }


def main() -> None:
    p = argparse.ArgumentParser(description="Re-encode embedded GLB textures to resized WebP via Pillow.")
    p.add_argument("--in", dest="in_path", default=DEFAULT_IN)
    p.add_argument("--out", dest="out_path", default=DEFAULT_OUT)
    p.add_argument("--size", type=int, default=1024)
    p.add_argument("--quality", type=int, default=86)
    args = p.parse_args()
    stats = optimize_glb(Path(args.in_path), Path(args.out_path), size=args.size, quality=args.quality)
    print(json.dumps(stats, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
