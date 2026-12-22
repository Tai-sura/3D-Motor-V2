# Blender 5.3 一鍵烘焙匯出 WebGL 真人手指南（`3D-Motor-V2`）

本腳本會直接呼叫你本機 `fleming-hands-3d/src/` 的現有模組（`config.py`、`hand_rig_bones.py`、`fleming_scene.py`），把 **方案 A 年輕細緻皮膚、4 分區自然素甲、`MesoDisp` 凹凸位移、`sss.png` 厚度圖** 烘焙成 WebGL 即時可用的 glTF PBR + WebP 壓縮 `.glb`，同時輸出與皮膚**完全同座標零穿模**的 27 塊 `BodyParts3D` 手骨 `.glb`。

## 1. Windows PowerShell 一鍵執行指令

> **強制提醒**：必須加上 `--python-exit-code 1`，否則 Python 發生錯誤時 Blender CLI 仍會回傳 0。

```powershell
$BLENDER = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
$FLEMING_SRC = "C:\Users\surat\OneDrive\Antigravity google\Ai animation\fleming-hands-3d\src"
$OUT_DIR = ".\assets\models"

& $BLENDER --background --python-exit-code 1 `
  --python .\scripts\blender\export_motor_v2_web_hands.py -- `
  --fleming-src $FLEMING_SRC `
  --out-dir $OUT_DIR `
  --tex-size 1024 `
  --samples 24 `
  --bone-decimate 0.55
```

- 預設 `--tex-size 1024`（手機與桌面速度最佳；如想更極致微距可改 `2048`）。
- 若暫時不想匯出 27 塊手骨，可加上 `--skip-bones`。

## 2. 產出檔案清單（可直接放入 `assets/models/`）

| 檔案 | 用途 | 授權備註 |
| :--- | :--- | :--- |
| `hand_fleming_left.glb` | S2／S3 弗萊明左手定則（`F` 紫 / `B` 青 / `I` 琥珀 + 正交 Triad） | CC0 1.0（MPFB2 / MakeHuman） |
| `hand_fleming_right.glb` | S4 弗萊明右手定則（`v` 綠 / `B` 青 / `I` 琥珀 + 正交 Triad） | CC0 1.0（MPFB2 / MakeHuman） |
| `hand_right_grip.glb` | S1 右手螺旋握拳（`I` 琥珀向上 + `grip-axis` 空節點） | CC0 1.0（MPFB2 / MakeHuman） |
| `hand_*_bones.glb`（可選 3 檔） | 開啟 X-Ray 透視時延遲載入的 27 塊真實手骨 | **CC BY-SA 2.1 Japan**（須保留署名） |
| `hands_manifest.json` | 網頁端 [`flemingHand.js`](../../src/flemingHand.js) 自動偵測並熱切換的清單 | — |
| `BODYPARTS3D_ATTRIBUTION.txt` | BodyParts3D 強制署名文字 | — |

## 3. 匯入 `3D-Motor-V2` 步驟

1. 將上述產出檔複製覆蓋進 `assets/models/`（無須改動任何 JavaScript 程式碼，`src/flemingHand.js` 會自動讀取 `hands_manifest.json` 並啟用 `mpfb-baked-pbr-v1` 的 **Wrap-SSS + 逆光透紅 + 素甲 Clearcoat + 延遲 27 塊手骨 X-Ray**）。
2. 在公開版頁面或 `ASSET-LICENSE-MANIFEST.json` 附上 `BODYPARTS3D_ATTRIBUTION.txt` 署名文字：
   > `BodyParts3D, (c) The Database Center for Life Science licensed under CC Attribution-Share Alike 2.1 Japan`
3. 執行專案回歸檢查與 E2E：
   - `node scripts/test_em_physics.mjs`
   - `node scripts/verify_content_regression.mjs`
