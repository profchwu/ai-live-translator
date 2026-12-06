# 第三方元件與模型授權聲明

本程式不內含下列元件或模型的檔案，而是在使用者的瀏覽器執行時，從原發布處（jsDelivr CDN、Hugging Face）下載，版本已固定。各元件依其原授權條款使用。

## 程式庫
| 元件 | 用途 | 授權 |
|---|---|---|
| [Transformers.js](https://github.com/huggingface/transformers.js) 4.3.2 | 在瀏覽器內執行語音辨識與翻譯模型 | Apache-2.0 |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime)（由 Transformers.js 載入） | 模型推論 | MIT |
| [PDF.js](https://github.com/mozilla/pdf.js) 6.5.438 | 讀取 PDF 文字 | Apache-2.0 |
| [JSZip](https://github.com/Stuk/jszip) 3.10.2 | 讀取 .pptx | MIT（或 GPLv3，擇一；本專案採 MIT） |
| [Tesseract.js](https://github.com/naptha/tesseract.js) 7.0.0 | 畫面文字辨識（OCR） | Apache-2.0 |
| [Electron](https://github.com/electron/electron)（桌面版） | 桌面應用程式框架 | MIT |

## AI 模型
| 模型 | 用途 | 授權 | 注意 |
|---|---|---|---|
| [OpenAI Whisper](https://github.com/openai/whisper)（onnx-community 轉換版：tiny / base / small / large-v3-turbo） | 本機語音辨識 | MIT | 可商用 |
| [NLLB-200 distilled 600M](https://huggingface.co/facebook/nllb-200-distilled-600M)（Xenova 轉換版） | 本機翻譯（選項） | **CC-BY-NC 4.0** | **僅限非商業用途**。商業用途請改選 M2M100，或使用 Chrome 內建翻譯／線上 API |
| [M2M100 418M](https://huggingface.co/facebook/m2m100_418M)（Xenova 轉換版） | 本機翻譯（選項） | MIT | 可商用 |
| Tesseract 語言資料（tessdata） | OCR | Apache-2.0 | |
| opencc-js 1.0.5 | 簡體轉台灣繁體用語 | MIT | 從 jsDelivr 載入 |

## 瀏覽器內建 AI 與線上服務
- Chrome 內建翻譯（Translator API）與內建 AI 摘要（Summarizer API）由 Google Chrome 提供，使用時須遵守 Google 的服務條款與[生成式 AI 禁止使用政策](https://policies.google.com/terms/generative-ai/use-policy)。
- 線上模式呼叫的 API（Google Gemini Live、OpenAI、Groq、Ollama 等）由使用者自行提供金鑰，使用時須遵守各服務的條款；費用由金鑰持有人負擔。

## 商標
Google Meet、Microsoft Word、PowerPoint、PDF 等名稱僅用於說明相容性，屬於各自所有者的商標，本專案與其無關聯。
