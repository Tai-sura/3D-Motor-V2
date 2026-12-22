---
name: canton-voice-agent
description: 粵語配音與音準查核（Cantonese voice production & verification）。以 MiniMax speech-2.8-hd 為主要出音引擎、Edge zh-HK 為免費副選；用分層粵語詞庫標音、固定清單閘門、雙層 CER、F0 與響度量度，判斷「詞庫錯／引擎錯／ASR 限制」，並以人耳作最終簽收。適用於教學片旁白、中英夾雜術語句、粵語 TTS 選型與回歸測試。
---

# Canton Voice Agent v1.1.2

> **Cloud Runtime Pointer**: In this environment, the full toolkit (`scripts/`, `lexicon/`, `docs/`, `tests/`) is staged at `$CANTON_VOICE_AGENT_DIR` (`/home/antigravity/tools/canton-voice-agent`, v1.1.2). Use `~/.local/bin/uniplus-audio` (`master` / `probe` / `to-wav` / `pcm`) and the PyAV-backed `~/.local/bin/ffmpeg` & `ffprobe` shims for `-20.5 LUFS` MP3 mastering and audio decoding without upstream apt `ffmpeg`.

（2026-12-20 更新。給 AI agent 用的操作手冊。所有數字都注明來源與日期；出貨前先讀 `docs/08-benchmarks.md` 與 `docs/07-pitfalls.md` G 節。）


> **本機 Python 環境**：如已自備獨立 venv（建議 Python 3.10–3.12，預裝 `torch`、`transformers`、`edge_tts`、`numpy`），可透過環境變數 `$env:CANTON_VOICE_PYTHON` 或 `<your-venv>\Scripts\python.exe` 呼叫以執行本機 GPU Whisper ASR 驗證。

## 0. 三十秒版

1. **先標音，後出音**：`python scripts/g2p.py --text "句子"`，有 ⚠ 或多音字就查詞典。
2. **主要用 MiniMax**：`speech-2.8-hd` ＋ `language_boost: "Chinese,Yue"`；沒有 key 才用 Edge `zh-HK-*Neural`（免費）。
3. **出音後一定要驗**：whisper 或 Grok STT 回譯 → 漢字 CER ＋粵拼音節 CER；有疑點才量 F0／時長／峰值。
4. **單次 CER 不可判優劣**：同一設定重跑可差 0.105，跨時段可差 0.475。要 3 次取中位。
5. **機器只可否決，不可批准**：「似唔似香港人講」一定由人耳決定。
6. **改讀音先改詞庫**：詞庫錯改 `words/terms/proper_nouns/overrides`；引擎錯記 `overrides`；`words_auto` 不是 ground truth。

## 1. 何時用、何時不用

用：
- 粵語教學片／Reels 旁白、術語句、中英夾雜句。
- 已有文字稿，要出「讀得準」的聲，或要查某個字為何讀錯。
- 要比較引擎／聲線／參數（pitch、speed）的音準。
- 要為一個專案建立可重跑的回歸閘門。

不用：
- 純音樂、純音效（另有工具）。
- 要「克隆某人的聲」——本套件**不包含任何聲線模型、參考錄音、克隆音檔**；聲音克隆與 CosyVoice／GPT-SoVITS／RVC 等外部引擎不屬本套件範圍，且不可用機器 CER 代替人耳驗收。
- 要「未經人耳就簽收”好聽”」——做不到。

## 2. 四條硬規則

| # | 規則 | 原因（實測） |
|---|---|---|
| 1 | 讀音唯一權威是**詞典**：粵典 words.hk、維基辭典、現代粵語詞典、開放粵語詞典；可用 jyutjyu.com 一次比對多部 | 語感、F0、`words_auto` 都會錯。曾把「重力」判成 zung6 lik6，實為 cung5 lik6 |
| 2 | **人工層壓自動層**，分數 = 層權重 × 詞長；同層才比長度 | 「咁」(words 100×1) 應贏「咁老」(words_auto 10×2)；改成純長度優先會讓自動層的錯侵蝕人工層 |
| 3 | **固定清單才是閘門**；`--sample` 只作探索 | 隨機抽樣每次不同，10/10 只是那次好運 |
| 4 | **byte hash 不可作閘門**；**單次 CER 也不可** | Edge 同句兩次 md5 不同（0/5）；MiniMax 同設定重跑 CER 可差 0.105–0.475 |

## 3. 安裝與環境

需要：Python 3.10–3.12、`ffmpeg`／`ffprobe` 在 PATH。

```bash
# 核心（lookup／g2p／cer／minimax 只用標準庫）
python --version

# Edge 副選（免費、需上網）
pip install edge-tts

# F0 量度（measure.py --f0）
pip install numpy

# 本機 ASR（可選，連 transformers／torch）
pip install transformers torch
```

金鑰（永不寫入檔案、永不打印）：

```powershell
# PowerShell
$env:MINIMAX_API_KEY = "<your key>"     # 國際站 platform.minimax.io
```

```bash
# bash
export MINIMAX_API_KEY="<your key>"
```

本套件也認 `DSH_SECRET_MINIMAX_API_KEY`（若你的 agent 用 Secrets 注入）。

**站點**：國際站 `https://api.minimax.io/v1/t2a_v2`；中國站 `https://api.minimaxi.com/v1/t2a_v2`。兩邊 key 不通用；同一把國際站 key 打中國站會回 `2049 invalid api key`。用 `MINIMAX_BASE_URL` 覆寫。

## 4. 標準工作流（八步）

### 第 1 步：確認文本與時間窗口

- 影片專案：**先鎖片，後配音**。未收到「已鎖片」的母片與入點表，不要開始錄，否則改畫面就要重錄。
- 朗讀稿要與畫面文字逐字一致（電刷／碳刷、力矩／扭矩 不可混）。**例外（音字分軌）**：涉及符號（`≠`/`Δ_w`）、評分代碼（`[1M]`/`[1A]`）或易連讀英文時，畫面字幕維持正式寫法，TTS 稿改用口語展開（如 `Delta W`、`拎一分`、`UniPlus`、`冇任何 net force`），每句建議 ≤ 15 字、用句號代替分號。
- 短片／網頁導覽採 **Audio-Master**：先完成並量度音軌輸出 `timeline.json`，再以實測秒數驅動畫面與字幕；交付前務必對 **Final MP3** 再跑一次 ASR。
- 每句計預留秒數；旁白塞不進窗口就**回報超長句**，不可加快語速硬塞。

### 第 2 步：標音（先查錯，後出聲）

```bash
python scripts/g2p.py --text "重力同重心係兩個唔同嘅概念。"
# 或
python scripts/lookup.py --file tests/sentences-30.csv   # lookup 讀純文字逐行
```

輸出每個詞的來源層。規則：
- `⚠` ＝ 只靠單字表拼出的多音字，或詞表有詞無音 → 逐個查詞典。
- `override`／`term`／`word`／`proper_noun` 有明確讀音就可以信。
- 英文詞看 `terms.csv` 的 `mode`：`zh` 讀中文、`keep` 保留英文。

### 第 3 步：出音

**主：MiniMax**

```bash
python scripts/minimax_say.py \
  --text "今日我哋用 free body diagram 睇呢個 object。" \
  --voice "Cantonese_ProfessionalHost（F)" \
  --out out/s01.wav
```

- 模型 `speech-2.8-hd`、`language_boost=Chinese,Yue`、`pitch=0`、`speed=1.0`、`vol=1.0`。
- 輸出 44.1 kHz WAV；交付前用 `to_wav.py` 轉 48 kHz 單聲道 16-bit。
- 每次呼叫 2–8 秒；`extra_info.usage_characters` 是計費字數（HD $100／1M 字）。
- 用 `--dry-run` 只看請求，不發送。

**副：Edge（免費）**

```bash
python scripts/edge_say.py --text "句子" --voice WanLung --rate "+6%" --out out/s01.mp3
python scripts/to_wav.py --in out/s01.mp3 --out out/s01.wav --trim
```

- 三把聲：`HiuGaai`（女）、`HiuMaan`（女）、`WanLung`（男）。英文另用 `en-HK-YanNeural`／`en-HK-SamNeural`。
- 教學旁白用 `rate +6%`（SSML prosody，合成時調整，不是事後變速）。
- Edge 每段尾部常有約 1.1 秒靜音；交付前要剪。
- Edge **不接受** `<break>`／`<mstts:silence>`；停頓用「分段合成＋接縫插數位靜音」：`scripts/apply_prosody.py`。

### 第 4 步：轉交付格式

```bash
python scripts/to_wav.py --in out --out out-wav --trim
```

交付：**48 kHz／單聲道／16-bit PCM WAV，一句一檔**，檔名 `<序號>-<id>.wav`。

### 第 5 步：ASR 回譯

```bash
# 需要已安裝 transformers + torch，並可下載／快取模型
python scripts/asr_verify.py --files out-wav/s01.wav --ref "今日我哋用 free body diagram 睇呢個 object。"
```

判讀：
- 漢字 CER ≤ 0.15 過；0.15–0.35 看差異在邊個字；> 0.35 通常漏句或整段讀錯。
- **粵拼音節 CER** 才是音準：同音字（袋→代、啦→喇）字面不同但粵拼相同，不算錯。
- ASR 對純聲調序列（詩史試時市事）、字母、英文詞、符號（θ、mg、sinθ）不可靠；不可當判詞。

### 第 6 步：疑點量度（只在需要時）

```bash
python scripts/measure.py out-wav/s01.wav --f0 --chars 17
```

- 時長、峰值 dBFS、RMS、字／秒、有聲段、F0 中位與 p10–p90。
- F0 只作旁證：每音節短於約 0.3 秒時，F0 錨點不可靠；短句（<約 10 字）不要用 F0 判差異。
- 同一設定至少跑 **3 次取中位**，再比較。

### 第 7 步：判斷（三層診斷）

| 現象 | 判斷 | 動作 |
|---|---|---|
| 粵拼標錯 | 詞庫錯 | 改 `words/terms/proper_nouns`；重跑 `g2p.py --selfcheck` |
| 粵拼對、引擎讀錯 | 引擎／前端錯 | 記 `overrides.csv`（附引擎、日期、對策）；試改寫法或換聲 |
| 字面不同但粵拼相同 | ASR 同音字 | 不算錯，記錄 |
| 聲調錯但字對 | 可能聲調問題 | 人耳確認；ASR 對聲調不敏感 |
| 純聲調序列 CER 高 | ASR 盲點 | 以人耳為準 |
| 英文／字母／符號被聽成中文 | ASR 限制 | 逐詞人耳聽；或用時長差證明「有讀」 |

### 第 8 步：人耳簽收與交付

- 交付時附：讀稿、粵拼、每句秒數、峰值、CER、未解疑點。
- 只過機器、未經人耳的，一律標「未簽收」。
- 專案要留版本號；新版本不覆蓋舊版。

## 5. 引擎選擇

> **決策優先序**：本套件預設主引擎為 **MiniMax `speech-2.8-hd`**；若所屬團隊或專案明確指定免費 **Edge**（或沒有 API Key），則跟從團隊規定。

| 情境 | 用甚麼 | 理由（實測） |
|---|---|---|
| 純中文旁白 | Edge 或 MiniMax 都可；套件預設 MiniMax，零成本或團隊指定時用 Edge | 30 句 CER：MiniMax 0.046／Edge 0.059，差距小；Edge 穩定、免費 |
| 中英夾雜多（free body diagram、mass、newton） | **MiniMax** | 3 句中英夾雜：英文詞 11/15 vs Edge 3/15；full CER 0.306 vs 0.597 |
| 符號／術語句（θ、mg sinθ） | MiniMax 較完整，但 θ 仍要另法 | v21 8 句漢字 CER 0.238 vs Edge 0.349；兩邊都讀不好 `theta`／`sine` |
| 沒有 MiniMax key／要零成本 | Edge zh-HK 三把聲 | 免費、無金鑰、需上網 |
| 英文詞要真英文 | Edge 用 en-HK 分段；或 MiniMax | Edge zh-HK 讀 `direction`→「導致」、`free body diagram`→「free 巴黎大學」 |
| 要真 /θ/ | Edge＋B3 擦音替換 | Edge zh-HK 把 `theta` 讀 /ˈfiːtə/（θ→f）；只換開頭 50–70 ms 的 /f/ 為 en-HK 的 /θ/，其餘保留原聲 |

**MiniMax 聲線**（`/v1/get_voice` 只有 voice_id／name／description／created_time，**冇語言欄位**）：

| voice_id | 性別 | 描述 | 實測 |
|---|---|---|---|
| `Cantonese_ProfessionalHost（F)` | 女 | 專業女主持（podcast 款） | 用戶聽後定為現時最好；full CER 0.27、英文 9/15 |
| `Cantonese_KindWoman` | 女 | 友善親切 | full CER 0.20、英文 12/15，但數字句會拖長（s02 9.72 s） |
| `Cantonese_GentleLady` | 女 | 平靜溫柔 | 30 句 CER 0.046（21/30）；長句較弱 |
| `Cantonese_CuteGirl` | 女 | 柔和可愛 | full 0.32、英文 10/15；語速最慢 |
| `Cantonese_PlayfulMan` | 男 | 有感情、俏皮 | 男聲首選：full 0.22、英文 12/15、唯一 full 句 theta 讀對 |
| `Cantonese_ProfessionalHost（M)` | 男 | 專業男主持 | full 0.30、英文 10/15；峰值 −0.0 dBFS，用前要壓 |
| `Cantonese_podacast_host_1` | 男 | podcast（**不在清單內**但可用） | 中英夾雜首輪 0.306／英文 11/15 |

（`ProfessionalHost（F)`／`（M)` 的括號是全形，要照串。清單不完整，不可只信 `/get_voice`。）

**已驗證雙人粵語 Podcast 黃金配對（2026-12-19，`dse_cannon_cart_q2c_40s.mp4` 實測）**：
- 👦 男學生（提問）：`Cantonese_PlayfulMan`，原生 `speed = 1.20`，立體聲偏左 `-14%`
- 👩 女導師（解題）：`Cantonese_ProfessionalHost（F)`，原生 `speed = 1.12`，立體聲偏右 `+14%`
- 實測語速約 **`3.6–4.0 字/秒`**；`≤ 40 s` 短片預算約 **8 句、`125–140` 漢字＋精簡英文詞**（禁止後期 ffmpeg `atempo` 硬拉速）。

**MiniMax 參數**（官方 OpenAPI）：
- `pitch`：整數 **−12…+12 半音**（不是倍率）；超出回 2013。
- `speed`：0.5–2.0；`vol`：(0,10]。
- `emotion`：happy／sad／angry／fearful／disgusted／surprised／calm／fluent／whisper（2.8 支援；whisper 只 2.6）。
- `voice_modify`：pitch −100…100、intensity、timbre（未充分實測）。
- `emotion=happy` 對粵語 KindWoman **冇年輕效果**（F0 反而低、CER 更差）→ 年輕化用 `pitch`，不要用 emotion。

## 6. 詞庫

```
lexicon/
  chars.csv          單字（LSHK，CC BY 4.0）          分數 1
  wordlist.txt       分詞詞表（rime，LGPL-3.0）        2（只作切詞）
  polyphones.csv     多音字風險清單                     —
  words_auto.csv     自動詞音（rime 詞 + LSHK 音）      10
  words.csv          人工詞表                          100
  terms.csv          學科術語／英文詞 mode             200
  proper_nouns.csv   香港地名、校名                    500
  overrides.csv      詞典／實測確認的修正              1000
```

**分詞**：評分式動態規劃，`分數 = 層權重 × 詞長`；同層比長度，人工層一定壓過自動層。**不要**改成純長度優先，也不要用貪心最長匹配（「三十度水平」曾切成「度水|平」）。

**加詞流程**：
1. 先查詞典（至少兩部；有爭議就記來源）。
2. 決定放哪層：
   - 學科術語 → `terms.csv`（200）。自動層的重要詞要升上來，否則一個人工單字就可以蓋住它。
   - 香港地名／校名 → `proper_nouns.csv`（500）。
   - 一般人工詞 → `words.csv`（100）。
   - 詞典確認的修正、或引擎實測錯 → `overrides.csv`（1000），寫 `reason` 與 `date`。
3. 重跑 `g2p.py --selfcheck`（固定清單），確認沒有回歸。
4. 不動無關條目、不刪任何詞庫（除非用戶明確批准）。

**已確認的讀音案例**（完整見 `docs/02-lexicon.md`）：

| 詞 | 正確 | 常見錯誤 |
|---|---|---|
| 重力 | cung5 lik6 | zung6 lik6（錯） |
| 重心 | zung6 sam1 | cung5 sam1（`words_auto` 錯） |
| 重新 | cung4 san1 | cung5 san1 |
| 重複 | cung4 fuk6 | cung5 fuk1（已於 2026-12-19 overrides 修復） |
| 車 | ce1 | geoi1（chars 首讀，僅作象棋「車」） |
| 無 | mou4 | mo4（chars 首讀，僅作「南無」） |
| 南無 | naam1 mo4 | 被單字「無」mou4 蓋過 |
| 返 | faan1 | faan2（chars 首讀，異體） |
| 粒 | lap1 | nap1（chars 首讀，懶音） |
| 平地 | ping4 dei6 | peng4；句首 MiniMax 易偏，加「喺平地」 |
| 卵／卵圓窗 | leon2／leon2 jyun4 coeng1 | 罕用字「稐」讀成「鬧」（2026-12-20 人耳確認原字 `leon2`） |
| 呢個 | ni1 go3 | nei4 go3（2026-12-20 人耳確認原字第 1 聲 `ni1`） |
| 磁通匝鏈數 | ci4 tung1 zaap3 lin4 sou3 | lin6（2026-12-20 人耳確認原字「匝鏈」讀 `zaap3 lin4`） |
| 內／內淋巴 | noi6／noi6 lam4 baa1 | naap6（chars 首讀為破音「納」） |
| 葉／顳葉 | jip6／nip6 jip6 | sip3（chars 首讀為古姓氏／地名） |
| 聽神經／聽道／聽覺 | ting1 | teng1（學術文讀 ting1；口語「好聽／聽日／聽講／聽歌」保白讀 teng1） |
| 千克 | cin1 hak1 | cin1 haak1（words_auto 誤標） |
| 銀行 | ngan4 hong4 | haang4 |
| 行街 | haang4 gaai1 | hong4 |
| 長短 | coeng4 | zoeng2 |
| 校長 | zoeng2 | coeng4 |
| 龜 | gwai1 | gau1（只作「龜茲」） |
| 不 | bat1 | fau2（只作「否」異體） |
| 讀到 | duk6 dou3 | dau6（只作「句讀」） |
| 句讀 | geoi3 dau6 | duk6（`words_auto` 錯） |
| 數（磁通匝鏈數） | sou3 | cuk1 |
| 調平 | tiu4 peng4 | diu6（切換位置） |
| 凍檸茶 | dung3 ning2 caa4 | ning4（檸檬的讀音） |
| 咁 | gam3 | gam2（LSHK 主讀音是另一讀） |

## 7. 驗收與數字

**CER 定義**：正規化（NFKC，只留中文字與英文字母），Needleman–Wunsch 對齊，`(S+D+I)/N`。越低越好。
- ≤ 0.15 過；0.15–0.35 要逐字看；> 0.35 通常整段錯。
- **音節 CER**：把原文與 ASR 文字都用 `chars.csv` 轉粵拼再比；同音字不算錯。
- **不要用單次 CER 排名**：同設定重跑 0.105、跨時段 0.475 的差異，遠大於引擎之間的差距。

**F0**（只在需要時）：
- 自相關，70–400 Hz，40 ms 窗、10 ms hop，只計 RMS > 0.01 的有聲幀；報中位與 p10–p90。
- 短於約 0.3 秒的音節不可靠；短句（<約 10 字）不可用 F0 判差異。
- 長句的 pitch 效果可信：KindWoman `pitch +4` 全段 F0 219→251 Hz（+2.3 半音），重跑只差 1.3 Hz。
- 短句同一設定重跑可差 21.1 Hz，會蓋過 pitch 效果。

**其他客觀量**：時長、字／秒、峰值 dBFS（避免貼 0）、RMS、句間停頓、響度（LUFS／TP）。

**必須人耳**：似唔似香港人、語氣、年齡感、英文口音是否一致、有沒有「唱歌感」。

## 8. 回歸閘門

```bash
python scripts/g2p.py --selfcheck
# 輸出：GATE 通過 53/53（本套件現況，PENDING 0）
# exit 0 = 全過；exit 1 = 有回歸
```

- 固定清單，不可用隨機樣本。
- ground truth 只可用**詞典**、`overrides.csv`、或用戶人耳確認；**不可用 `words_auto`**（「咁老」曾因 auto 層標 gam2 而被誤判）。
- `PENDING` 顯示 ✗ 但不計入 pass/fail；修好就搬入 `GATE`。
- 不要寫死條數；程式自己印 `N/M`。
- 連跑兩次要完全一樣（deterministic）。

## 9. 影片混音（需要時）

- 收到鎖片母片後 `ffprobe` 核：解析度、幀率、幀數、時長、有無音軌。
- 每句 48 kHz 單聲道 WAV；timecode 由音頻長度累加，不靠感覺。
- 混音：`-map 0:v -c:v copy`，**不改畫面**；音軌 AAC 48 kHz。
- 響度：`loudnorm I=-14`；TP 平順旁白 −2.0、有鼓點 −2.5；以 `ebur128` 實測成品為準。
- 只核**影像串流 md5**（`ffmpeg -i out.mp4 -map 0:v -c copy -f md5 -`），不核整檔 md5。
- 旁白塞不進窗口 → 列出哪幾句超長，回報，不可加速硬塞；不可自行移位超過 ±150 ms。

詳細指令與實測數字見 `docs/06-mixing.md`。

## 10. 已知陷阱（先讀，省幾小時）

1. **孤立「百」**：Edge 三把聲都讀 baat3（八）；「一百」「幾百」「百二蚊」正常。加前綴。
2. **`go`**：Edge zh-HK 讀「告」；試過 7 種寫法全部失敗 → 改寫「去」，或交 en-HK。
3. **`theta`**：Edge 讀 /ˈfiːtə/；`sinθ` 要寫全拼 `sine theta`；`a₁／a₂` 會讀成數字 → 講「加速度」。真 /θ/ 用 B3 擦音替換。
4. **「少甜」**：Edge 讀 siu3；寫「小甜」鎖 siu2（實測三把聲都升調）。
5. **「檸」變調**：凍檸茶＝ning2，檸檬＝ning4；WanLung 做不到 ning2（引擎前端限制），HiuGaai 可以（+5.2 半音）。
6. **Edge 尾部靜音約 1.1 秒**：不剪會拖長句子。
7. **Edge 拒絕 `<break>`／`<mstts:silence>`**：回 NoAudioReceived；停頓要分段＋插靜音。
8. **Edge byte 不確定**：同句兩次 md5 不同；不可用 byte hash 做閘門。
9. **MiniMax 粵拼覆寫不可靠**：`(gwai1)` 反而讀「貴」、`(baak3)` 仍讀「八」；語法要「取代該字」，加在字後會多音節。交付以純文字為準。
10. **MiniMax 清單不完整**：`Cantonese_podacast_host_1` 不在 `/get_voice` 但可用；清單冇語言欄位。
11. **MiniMax 站點**：國際站 key 打中國站回 2049；不要混。
12. **MiniMax 非確定**：重跑 md5 不同；byte 不可作閘門。
13. **單次 CER 不可信**：同設定可差 0.105，跨時段 0.475。
14. **短句 F0 不可信**：重跑差 21.1 Hz，會蓋過 pitch 效果。
15. **`emotion=happy` 對粵語冇用**：F0 反而低。
16. **HostM 峰值 −0.0 dBFS**：貼削波，用前要壓。
17. **ASR 對純聲調序列無能**：T5「詩史試時市事」CER 0.46–0.82，但人耳全部可以。
18. **ASR 對字母／英文／符號不可靠**：A 被聽成「一」、`theta`→Theater、`sine`→Sign。
19. **「電刷」-t 尾音 ASR 不穩**：試盡改語序、慢讀、MFCC 指紋都不可靠；人耳定案。
20. **loudnorm 在有鼓點的音樂底會 overshoot**：TP 要設 −2.5；單用 loudnorm 可能只到 −15.3（high crest），要加 gain＋limiter 或用兩遍。
21. **`a₁／a₂`**：任何引擎都可能讀成數字；寫「加速度」。
22. **短詞／孤立音節易錯**（凍檸茶、A餐）：加音節或標點做上下文；但改寫法要由內容方決定，因為畫面文字可能不能改。
23. **孤立物理單字母與底線符號（`g→J`、`R→E`、`Δ_w→Delta Warp`）**：加中文語境與大寫（「地球重力加速度 G」「平地射程 R」），底線符號展開為 `Delta W` / `Delta L`。
24. **句首「平地」讀偏**：MiniMax HostF 置於句首易偏音；前置口語「喺平地…」。
25. **「扣分」偶讀成「吐分／套分」**：3-take 擇優，仍錯則 TTS 稿改「失分」（字幕維持「扣分」）。
26. **品牌與英文連讀吞音**：`Uni Plus` → `UNIPLAST`（改駝峰連寫＋逗號停頓 `UniPlus` / `D M UniPlus`）；`無 net force` → `Monetforce`（改口語 `冇任何 net force`）。
27. **評分代碼連讀走音**：`攞 one M` → `Law and M`、`1M 分` → `三六六`；採音字分軌，口語講「拎一分／再拎一分」，畫面照顯 `[1M]` / `[1A]`。
28. **Final MP3 覆核與 Whisper 英語盲點**：壓縮 MP3 交付前必再跑 ASR；`whisper-small-cantonese` 常把 `net force` 誤寫成 `Netflix`，屬 ASR 限制，須靠人耳簽收。
29. **長句分號與書面符號入稿**：TTS 在分號處幾乎不停頓；每句建議 ≤ 15 字、句號代分號、破折號停 0.2–0.4 s，並將 `≠`／`≈`／`½`／`²` 展開為口語。
30. **腳本 API 與同步陷阱**：`cer.one()` 回傳鍵名為 `"cer"`／`"syllable_cer"`；MP3 時長須用 `ffprobe`（不可用 `wave.open()`）；影片／導覽須採 Audio-Master（先鎖音軌再鎖畫面，CDN 無 Range 可用 `fetch → blob:`）。
31. **跨段一致性與響度漂移**：同一符號在不同段落可一次對一次錯（如 `g` 在 01 讀 J、08 讀 G），必須逐段獨立核；同系列多段整合響度差 `> 1.5 dB` 須標出並對齊。
32. **勿用罕用字／錯調字強逼異讀**：2026-12-20 實測原字「卵」（`leon2`）、「呢個」（`ni1`）、「磁通匝鏈數」（`zaap3 lin4`）引擎直出皆正確（人耳簽收）；「稐」誤讀「鬧」、「尼個」讀歪、「砸鏈」多餘。一律先聽原字（plain）。
33. **純中文句孤立 `u`（及大寫 `U`）被 MiniMax 讀成「於（jyu1）」**：26 段實測證實 MiniMax `u` **4/4**、`U` **3/3** 誤讀「於/如」，`字母 U` 仍偶發 **1/3**；改寫 **`you`** 達 **0/3**（**2026-12-20 用戶人耳確認非常準確**）；含其他英語詞之公式句 **5/5** 正常；Edge `zh-HK` **0/8** 無此問題。詳見 `docs/07-pitfalls.md #37`。

## 11. 交付清單

- [ ] 讀稿（一般字詞與畫面一致；符號／評分碼／易連讀英文採**音字分軌**，畫面留正式寫法、TTS 稿口語展開）
- [ ] 每句粵拼（`g2p.py` 輸出）
- [ ] 48 kHz／單聲道／16-bit WAV，一句一檔
- [ ] 每句時長、峰值、CER（漢字＋音節）
- [ ] 未解疑點與「要人耳聽」清單
- [ ] 版本號與 manifest（讀稿、粵拼、秒數、替換原因）
- [ ] 影片：影像串流 md5、ebur128（I／LRA／TP）、片長、檔案大小、逐句入點

## 12. 檔案導覽

| 路徑 | 內容 |
|---|---|
| `docs/01-principles.md` | 核心信念、三層診斷、機器與人耳的分工 |
| `docs/02-lexicon.md` | 詞庫分層、加詞流程、讀音案例 |
| `docs/03-production.md` | MiniMax／Edge 出音、參數、成本、中英夾雜 |
| `docs/04-verification.md` | CER、F0、時長、ASR 限制、驗收表 |
| `docs/05-gate.md` | 固定清單、PENDING、ground truth 規則 |
| `docs/06-mixing.md` | 影片混音、響度、影像 md5 |
| `docs/07-pitfalls.md` | 37 條實測陷阱與反例 |
| `docs/08-benchmarks.md` | 所有引擎／聲線／參數的實測數字 |
| `tests/` | 53 條固定 GATE（`gate-cases.csv`，單一真相源）、30 句固定清單、急口令、中英夾雜 3 句 |
| `scripts/` | lookup、g2p、minimax_say、edge_say、cer、asr_verify、measure、to_wav、apply_prosody、doc_sync_check |

## 13. 禁止

- 不可用 `words_auto` 當 ground truth。
- 不可用單次 CER、byte hash、或短句 F0 判優劣。
- 不可未經人耳就簽收「好聽／似香港人」。
- 不可為了一個音節擅自改畫面文字或改稿；改詞要由內容方決定。
- 不可刪除詞庫、記錄或已上線檔案（除非明確批准）。
- 不可把 API key 寫入檔案、log 或對話。
- 不可把本套件的詞庫當成「已驗證所有讀音」——它只是一份可維護的清單，自動層仍可能存在未收錄的錯讀。

## 14. 版本

v1.1.2（2026-12-20）：① 依 MiniMax `HostF` 10 段耳聽對照與用戶簽收，3 字全數以原字（plain）定案修正：`卵`/`卵圓窗` → `leon2`（禁用罕用字「稐」）、`呢個` → `ni1 go3`（修復 v1.0 誤標 `nei4`）、`磁通匝鏈數` → `ci4 tung1 zaap3 lin4 sou3`（毋須「砸鏈」），新增陷阱 `#36`，`GATE` 增至 **53/53**（`PENDING 0`）；② 26 段跨引擎實測證實 MiniMax 純中文句孤立 `u`（4/4）與 `U`（3/3）均誤讀「於（jyu1）」，`字母 U` 仍偶發（1/3），**用戶人耳確認改寫 `you`（0/3）非常準確**；含英文公式句（5/5）與 Edge（0/8）正常，新增 `overrides.csv` 條目與 `#37`。
v1.1.1（2026-12-19）：修正 `卵`/`內`/`葉`/`聽`（文白分層，保護口語 `teng1`）/`千克` 首讀並補齊 23+ DSE 聽覺詞；`GATE` 改由 `tests/gate-cases.csv` 單一真相源讀取（52/52，`PENDING 0`）；新增 `VERSION` 與 `scripts/doc_sync_check.py` 防止文件脫節；移除本機個人路徑；修正「A 餐」成功配方、CER 與 `cer.py` 一致性、`機器過` 規則、跨段獨立核與 `> 1.5 dB` 響度差閘門。
v1.1（2026-12-19）：補齊 2025 DSE 拋體運動導覽與 ≤40s 雙人 Podcast 實測修正；`重複` 升入 `GATE`（38/38，`PENDING 0`）；新增陷阱 #26–#33、Final MP3 覆核、Whisper `net force→Netflix` 盲點與雙人 Podcast 基準。
v1.0（2026-12-08）：首次打包。詞庫 GATE 24/24、PENDING 1（重複）。基準數字截至 2026-12-06。
