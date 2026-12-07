# AI 即時翻譯工作台

即時把會議、影片、簡報的語音辨識成文字並翻譯成其他語言，字幕浮在畫面最上層。預設「英文 → 繁體中文」、預設介面是「工作台」。

## 線上網頁版（Cloudflare Pages）

網址：https://ai-live-translator.pages.dev/ （建議用 Chrome 或 Edge）

部署方式：Cloudflare 後台 → Workers & Pages → Create → Pages → Connect to Git → 選 `ai-live-translator` →
Framework preset 選 **None**、Build command 留空、Build output directory 填 **/** → Save and Deploy。
之後每次推到 `main` 都會自動更新。`_headers` 已設定資安標頭（CSP 等）。用 Chrome 或 Edge 開啟。

## 兩種用法

### 桌面版（建議：字幕真的浮在所有視窗最上層）
1. 安裝 [Node.js](https://nodejs.org)（LTS 版）。
2. 在這個資料夾開終端機，執行：
   ```
   npm install
   npm start
   ```
3. 字幕視窗會永遠在最上層、滑鼠可以穿透，可設定在螢幕最上方或最下方、字體大小。
4. 選「B 極簡工具列」時，主視窗會縮成一列並浮在最上層。

### 網頁版（不用安裝）
1. Windows 雙擊 `start-web.bat`；Mac 雙擊 `start-web.command`（需要 Python 或 Node.js 其中一個）。
2. 用 Chrome 或 Edge 開 http://localhost:8080
3. 浮動字幕用瀏覽器的「子母畫面」視窗，一樣會在最上層，可拖到螢幕上方或下方。

## 不用 API Key 也能用
開啟後預設就是「免費・免 Key」模式：語音辨識（Whisper）與翻譯（Chrome 內建翻譯／NLLB）都在你的電腦上跑，摘要用 Chrome 內建 AI。第一次使用會下載模型，之後可離線。電腦沒有獨立顯卡時，建議在設定把語音模型改成 small。

## 最簡單的用法
打開網頁 → 按「● 開始」→ 允許麥克風 → 說話。英文會即時翻成繁體中文。
- 按「開始」時會同時跳出**浮動字幕視窗**（永遠在最上層），把它拖到螢幕最下方，再打開 PPT 或 PDF 簡報即可，字幕會浮在簡報上面。
- **一打開網頁就會在背景下載最準的本機模型**（語音 Whisper large-v3 約 2 GB＋翻譯 NLLB 約 870 MB，只需下載一次，之後可離線）。
- **自動選最準的模型**：一開始先用 Chrome 即時辨識（免下載，馬上能用），同時在背景下載最準的 Whisper；下載好會自動切換，不用重新開始。之後再用就直接是最準的模型。
- 演講用途最穩定的是**桌面版**（見下方）：字幕會自動貼齊螢幕最下方、滑鼠可穿透，連 PowerPoint 全螢幕放映也蓋得過去。

## 三步驟開始
1. 預設就是「免費・免 Key」，不用設定。想用線上 AI 才到「設定 → 進階」貼上 API Key，按「檢查可用模型」（會自動選最準的模型）與「測試連線」。
2. 按「● 開始」，選擇要翻譯的畫面（Google Meet、PDF、Word、PPT 視窗），記得勾選「分享音訊」。
3. 字幕會即時出現；結束後按「存成 .txt」或「產生摘要」。

## 三種介面（右上角「介面」切換）
- **工作台（預設）**：左邊可切換「簡報（PDF／PPT，Page Up／Page Down 翻頁、縮放）」「螢幕擷取」「上傳文件翻譯」；右邊即時翻譯、逐字稿、AI 摘要；中間分隔線可拖曳。
- **簡易**：只剩一條工具列，字幕在浮動視窗、永遠在所有程式最上方（桌面版會縮成一列浮動工具列）。
- **控制中心**：左邊是分享的畫面（YouTube、Meet 分頁），翻譯字幕在畫面正下方；右邊是逐字稿與摘要。連線與模型收在「連線與模型」折疊區。

所有介面都用同一條工具列，由左到右就是操作順序：

1. 選語言（⇄ 對調）
2. 選來源：🎤 麥克風／🖥 分享的畫面或分頁／兩者
3. 按「● 開始」（再按一次停止）
4. 字幕位置（下方、上方、左邊直式、右邊直式）與「↗ 浮動字幕」

字幕在每種介面只顯示在一個地方：工作台在右邊、控制中心在分享畫面正下方、簡易模式在浮動視窗。開啟浮動字幕時，頁面內的字幕會自動隱藏；浮動視窗右上角也有「開始／停止」和關閉按鈕。字體大小、顯示原文等放在「設定 → 浮動字幕」。

## 最快最準：即時同步口譯（像 Gemini Live）
設定 → 進階 → 「即時同步口譯」：
- **Gemini 4 Live Translate（推薦，2026-12 最新）**：Google 專門做即時口譯的模型，邊說邊出原文和譯文。到 [Google AI Studio](https://aistudio.google.com/apikey) 免費申請 API Key，貼上後按「測試即時口譯連線」，再按「開始」。程式每天自動檢查，Google 推出更新的 Live Translate 模型會自動換上；也可在「Gemini 模型」手動選（含通用的 Gemini 4 Live）。免費額度內不收費；付費約每分鐘 US$0.037（輸入 0.0053 + 輸出 0.0315，見 [Gemini API 價格](https://ai.google.dev/pricing)）。
- **OpenAI Realtime**：gpt-live-transcribe 串流辨識（US$0.017／分鐘）＋ GPT 翻譯，使用下方 OpenAI API Key。

## 引擎
| 模式 | 語音辨識 | 翻譯 | 摘要 |
|---|---|---|---|
| 線上 AI | 自動選最準的可用模型（gpt-4o-transcribe → whisper-large-v3 → …） | gpt-4.1 / gpt-4o 等 | 同翻譯模型 |
| 即時同步口譯 | Gemini Live Translate 或 OpenAI gpt-live-transcribe（串流） | 同一個模型／GPT | 同線上 AI |
| 本機離線 | Whisper large-v3（有 GPU）或 small（無 GPU），瀏覽器內執行 | NLLB-200（顯示卡加速，翻簡體再轉台灣繁體用語） | 可接本機 Ollama，或用線上模型 |

- 支援 OpenAI、Groq（有 Whisper 免費額度）、Ollama（本機 LLM）或任何 OpenAI 相容服務。
- 本機模式第一次會下載模型（數百 MB 至約 1.5 GB），之後可離線使用。
- 「專有名詞提示」填入人名、術語可以提高辨識準確度。

## 文件翻譯
「上傳 PPT／PDF」分頁支援 .pptx 與 .pdf，逐頁原文／譯文對照，可存成 .txt。
「翻譯目前畫面上的文字」會截取分享的畫面：線上用 AI 視覺模型，本機用 OCR＋NLLB。

## 隱私與安全
- 本網站是純靜態網頁，沒有伺服器，不收集任何資料。
- 免費模式的「即時辨識」使用 Chrome 內建語音辨識，語音會由 Google 的服務處理（同 Chrome 語音輸入）。重視隱私或要離線，請改用「Whisper 本機」：語音、畫面、文件都只在你的電腦上處理。
- 線上模式：語音片段、截圖或文件文字會送到**你自己設定**的 API 服務（即時口譯模式會把麥克風聲音即時串流給 Google 或 OpenAI）。
- API Key 只存在你的瀏覽器（localStorage），不會進到 GitHub。在公用電腦使用後，請到「設定 → 進階」按「從這台電腦刪除 API Key」。
- 網頁設有內容安全政策（CSP），只允許從 jsDelivr 載入固定版本的程式庫。

## 授權
本專案程式碼為作者個人使用，保留所有權利。第三方程式庫與 AI 模型的授權見 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
**注意：NLLB-200 翻譯模型僅限非商業用途**；商業用途請在設定改選 M2M100（MIT），或使用 Chrome 內建翻譯／線上 API。
