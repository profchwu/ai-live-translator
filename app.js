// AI 即時翻譯工作台：線上（OpenAI 相容 API）與本機離線（Transformers.js：Whisper + NLLB）兩種引擎
const CDN = {
  transformers: 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js',
  pdfjs: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.min.mjs',
  pdfWorker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.worker.min.mjs',
  jszip: 'https://cdn.jsdelivr.net/npm/jszip@3.10.2/+esm',
  tesseract: 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js',
  opencc: 'https://cdn.jsdelivr.net/npm/opencc-js@1.0.5/+esm'
};

// 語言表：介面名稱 / ISO-639-1（線上辨識）/ Whisper 名稱（本機）/ NLLB 代碼 / Tesseract OCR 代碼
const LANGS = [
  { id: 'auto', name: '自動偵測' },
  { id: 'zh-TW', name: '繁體中文', iso: 'zh', whisper: 'chinese', nllb: 'zho_Hant', ocr: 'chi_tra' },
  { id: 'zh-CN', name: '簡體中文', iso: 'zh', whisper: 'chinese', nllb: 'zho_Hans', ocr: 'chi_sim' },
  { id: 'en', name: '英文', iso: 'en', whisper: 'english', nllb: 'eng_Latn', ocr: 'eng' },
  { id: 'ja', name: '日文', iso: 'ja', whisper: 'japanese', nllb: 'jpn_Jpan', ocr: 'jpn' },
  { id: 'ko', name: '韓文', iso: 'ko', whisper: 'korean', nllb: 'kor_Hang', ocr: 'kor' },
  { id: 'fr', name: '法文', iso: 'fr', whisper: 'french', nllb: 'fra_Latn', ocr: 'fra' },
  { id: 'de', name: '德文', iso: 'de', whisper: 'german', nllb: 'deu_Latn', ocr: 'deu' },
  { id: 'es', name: '西班牙文', iso: 'es', whisper: 'spanish', nllb: 'spa_Latn', ocr: 'spa' },
  { id: 'it', name: '義大利文', iso: 'it', whisper: 'italian', nllb: 'ita_Latn', ocr: 'ita' },
  { id: 'pt', name: '葡萄牙文', iso: 'pt', whisper: 'portuguese', nllb: 'por_Latn', ocr: 'por' },
  { id: 'ru', name: '俄文', iso: 'ru', whisper: 'russian', nllb: 'rus_Cyrl', ocr: 'rus' },
  { id: 'vi', name: '越南文', iso: 'vi', whisper: 'vietnamese', nllb: 'vie_Latn', ocr: 'vie' },
  { id: 'th', name: '泰文', iso: 'th', whisper: 'thai', nllb: 'tha_Thai', ocr: 'tha' },
  { id: 'id', name: '印尼文', iso: 'id', whisper: 'indonesian', nllb: 'ind_Latn', ocr: 'ind' },
  { id: 'ms', name: '馬來文', iso: 'ms', whisper: 'malay', nllb: 'zsm_Latn', ocr: 'msa' },
  { id: 'ar', name: '阿拉伯文', iso: 'ar', whisper: 'arabic', nllb: 'arb_Arab', ocr: 'ara' },
  { id: 'hi', name: '印地文', iso: 'hi', whisper: 'hindi', nllb: 'hin_Deva', ocr: 'hin' }
];
const L = (id) => LANGS.find(l => l.id === id) || LANGS[0];

// 模型自動挑選：以「準確度優先」排序，挑第一個 API Key 能用的
const ASR_PREF = ['gpt-4o-transcribe', 'whisper-large-v3', 'gpt-4o-mini-transcribe', 'whisper-large-v3-turbo', 'whisper-1', 'distil-whisper-large-v3-en'];
const LLM_PREF = ['gpt-4.1', 'gpt-4o', 'gpt-5.1-chat-latest', 'gpt-5-chat-latest', 'gpt-4.1-mini', 'gpt-4o-mini', 'openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'qwen3', 'qwen2.5', 'gemma3', 'llama3.1'];
const VISION_PREF = ['gpt-4.1', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4o-mini', 'meta-llama/llama-4-maverick-17b-128e-instruct', 'meta-llama/llama-4-scout-17b-16e-instruct', 'qwen2.5vl', 'gemma3', 'llava'];
const NOT_LLM = /(audio|realtime|tts|transcribe|whisper|embed|image|dall|moderation|search|codex|sora|guard|computer-use|diariz)/i;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const desktop = window.desktop || null;

// ---------------- 設定存取 ----------------
const S = Object.assign({
  provider: 'https://api.openai.com/v1', baseUrl: '', apiKey: '',
  asrModel: '', llmModel: '', visionModel: '', models: [],
  engine: 'local', srcLang: 'en', dstLang: 'zh-TW', layout: 'v', leftW: 62, audioSrc: 'mic', asrMode: 'auto', v: 11,
  liveMode: 'gemini', geminiKey: '', geminiPick: '', geminiModels: [], geminiModelsAt: 0,
  localAsr: '', localMt: 'Xenova/nllb-200-distilled-600M', localSummaryOnline: true,
  maxSeg: 10, silenceMs: 600, vocab: '',
  subPos: 'bottom', subSize: 32, subShowSrc: true
}, JSON.parse(localStorage.getItem('aiTranslator') || '{}'));
if ((S.v || 1) < 5) { S.layout = 's'; }
if ((S.v || 1) < 4) { if ((S.v || 1) < 3) { S.audioSrc = 'mic'; S.asrMode = 'auto'; S.engine = 'local'; } S.localAsr = ''; }
if ((S.v || 1) < 6) { S.maxSeg = 6; S.silenceMs = 500; }
if ((S.v || 1) < 7) { S.maxSeg = 12; S.silenceMs = 600; }
if ((S.v || 1) < 8) { S.localAsr = 'onnx-community/whisper-small'; S.localMt = 'Xenova/nllb-200-distilled-600M'; }
if ((S.v || 1) < 9) { S.layout = 'v'; }
if ((S.v || 1) < 10) { S.maxSeg = Math.min(S.maxSeg || 10, 10); }
if ((S.v || 1) < 11) { S.layout = { b: 's', c: 'v' }[S.layout] || S.layout; }
S.v = Math.max(S.v || 1, 11);
S.apiKey = S.geminiKey = '';
function save() {
  const { apiKey, geminiKey, ...settings } = S;
  localStorage.setItem('aiTranslator', JSON.stringify(settings));
}
save(); // Remove credentials persisted by earlier versions.
function baseUrl() {
  const raw = (S.provider === 'custom' ? S.baseUrl : S.provider).replace(/\/+$/, '');
  try {
    const url = new URL(raw);
    const local = ['localhost', '127.0.0.1'].includes(url.hostname);
    if (url.username || url.password || url.search || url.hash) return '';
    if (url.protocol === 'https:' || (local && url.protocol === 'http:')) return raw;
  } catch {}
  return '';
}
function resetProvider() {
  S.apiKey = $('apiKey').value = '';
  S.models = [];
  save();
  renderModelSelects();
}

function status(msg, err = false) { const el = $('statusBar'); el.textContent = msg; el.classList.toggle('err', err); }
function fillSelect(sel, items, value) {
  sel.innerHTML = '';
  for (const it of items) { const o = document.createElement('option'); o.value = it.value; o.textContent = it.label; sel.appendChild(o); }
  if (value != null) sel.value = value;
}

// ---------------- 介面初始化 ----------------
fillSelect($('srcLang'), LANGS.map(l => ({ value: l.id, label: l.name })), S.srcLang);
fillSelect($('dstLang'), LANGS.filter(l => l.id !== 'auto').map(l => ({ value: l.id, label: l.name })), S.dstLang);
const vLangText = () => { const el = $('vLang'); if (el) el.textContent = `${L(S.srcLang).name} → ${L(S.dstLang).name}`; };
$('srcLang').onchange = e => { S.srcLang = e.target.value; save(); vLangText(); };
$('dstLang').onchange = e => { S.dstLang = e.target.value; save(); vLangText(); };
vLangText();
setTimeout(() => { if (S.srcLang === 'zh-TW' || S.dstLang === 'zh-TW' || S.srcLang === 'auto') loadOpenCC(); }, 0);
for (const id of ['srcLang', 'dstLang']) $(id).addEventListener('change', () => { if (S.srcLang === 'zh-TW' || S.dstLang === 'zh-TW' || S.srcLang === 'auto') loadOpenCC(); });
// ⇄ 原始語言與翻譯語言對調（原始是「自動偵測」時，翻譯語言改成英文）
async function swapLangs() {
  const src = S.srcLang, dst = S.dstLang;
  S.srcLang = dst; S.dstLang = src === 'auto' ? (dst === 'en' ? 'zh-TW' : 'en') : src; save();
  for (const [a, b] of [['srcLang', 'sSrc'], ['dstLang', 'sDst']]) { const v = a === 'srcLang' ? S.srcLang : S.dstLang; $(a).value = v; if ($(b)) $(b).value = v; }
  vLangText(); live = null; loadOpenCC();
  status(`已對調：${L(S.srcLang).name} → ${L(S.dstLang).name}` + (running ? '，重新開始收音…' : ''));
  if (running) { stop(); await new Promise(r => setTimeout(r, 300)); $('btnStart').click(); }
}
$('btnSwap').onclick = swapLangs;
$('audioSrc').value = $('tSrc').value = S.audioSrc;
$('audioSrc').onchange = e => { S.audioSrc = $('tSrc').value = e.target.value; save(); };
$('tSrc').onchange = e => { $('audioSrc').value = e.target.value; $('audioSrc').dispatchEvent(new Event('change')); status(S.audioSrc === 'mic' ? '來源：麥克風。按「● 開始」就會翻譯。' : '來源：分享的畫面／分頁' + (S.audioSrc === 'both' ? '＋麥克風' : '') + '。按「● 開始」時會請你選分頁，記得勾選「分享分頁音訊」。'); };

function setEngine(eng) {
  S.engine = eng; save(); if (typeof renderUsage === 'function') setTimeout(renderUsage, 0);
  $('engOnline').classList.toggle('on', eng === 'online');
  $('engLocal').classList.toggle('on', eng === 'local');
  if (typeof refreshA === 'function' && document.body.classList.contains('layout-a')) refreshA();
  status(eng === 'online' ? (S.liveMode === 'gemini' && S.geminiKey ? '線上 AI：Gemini 即時口譯（邊說邊翻）' : S.liveMode === 'openai' && S.apiKey ? '線上 AI：OpenAI 即時（邊說邊翻）' : `線上 AI 模式：${baseUrl()}`) : '免費模式（不需要 API Key）：語音辨識與翻譯都在這台電腦上執行，第一次會下載模型。');
}
$('engOnline').onclick = () => { setEngine('online'); if (!S.apiKey && !(S.liveMode === 'gemini' && S.geminiKey)) { $('advanced').open = true; dlg.showModal(); status('線上 AI 需要 API Key：請在「進階」輸入。不想用 Key 就按「免費・免 Key」。'); } };
$('engLocal').onclick = () => setEngine('local');

document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('active', x === b));
  document.querySelectorAll('.tabpane').forEach(p => p.classList.toggle('active', p.id === 'tab-' + b.dataset.tab));
});

// 設定對話框
const dlg = $('dlgSettings');
$('btnSettings').onclick = () => dlg.showModal();
$('provider').value = S.provider; $('baseUrl').value = S.baseUrl; $('apiKey').value = S.apiKey;
$('customUrlWrap').classList.toggle('hidden', S.provider !== 'custom');
$('provider').onchange = e => { S.provider = e.target.value; $('customUrlWrap').classList.toggle('hidden', S.provider !== 'custom'); resetProvider(); };
$('baseUrl').onchange = e => { S.baseUrl = e.target.value.trim(); resetProvider(); };
$('apiKey').onchange = e => { S.apiKey = e.target.value.trim(); save(); };
$('btnClearKey').onclick = () => { S.apiKey = ''; $('apiKey').value = ''; save(); $('connResult').textContent = '已從這台電腦刪除 API Key。'; };
// 即時同步口譯設定
$('liveMode').value = S.liveMode; $('geminiKey').value = S.geminiKey;
const syncLiveUi = () => { const g = S.liveMode === 'gemini'; $('gemKeyWrap').classList.toggle('hidden', !g); $('gemModelWrap').classList.toggle('hidden', !g); $('gemHelp').classList.toggle('hidden', !g); $('btnClearGemKey').classList.toggle('hidden', !g); };
syncLiveUi();
$('liveMode').onchange = e => { S.liveMode = e.target.value; save(); syncLiveUi(); };
$('geminiModel').onchange = e => { S.geminiPick = e.target.value; save(); };
setTimeout(() => fillGeminiPicker(), 0);
$('geminiKey').onchange = e => {
  S.geminiKey = e.target.value.trim(); S.geminiModels = []; S.geminiModelsAt = 0; save();
  if (S.geminiKey) { S.liveMode = 'gemini'; $('liveMode').value = 'gemini'; syncLiveUi(); setEngine('online'); $('liveResult').textContent = '已儲存。已切換成「線上 AI」，按「測試即時口譯連線」確認可用。'; }
};
$('btnClearGemKey').onclick = () => { S.geminiKey = ''; S.geminiModels = []; $('geminiKey').value = ''; save(); $('liveResult').textContent = '已從這台電腦刪除 Gemini Key。'; };
$('btnTestLive').onclick = async () => {
  const out = $('liveResult');
  if (S.liveMode === 'gemini' && !S.geminiKey) { out.innerHTML = '<span class="bad">請先貼上 Gemini API Key。</span>'; return; }
  if (S.liveMode === 'openai' && (!S.apiKey || !baseUrl() || new URL(baseUrl()).origin !== 'https://api.openai.com')) { out.innerHTML = '<span class="bad">請先在下方輸入 OpenAI API Key。</span>'; return; }
  if (S.liveMode === 'off') { out.textContent = '目前設定為不使用即時口譯。'; return; }
  out.textContent = '連線測試中…'; const t0 = performance.now();
  if (S.liveMode === 'gemini') { S.geminiModelsAt = 0; } // 測試時重新讀取最新模型清單
  const sess = S.liveMode === 'gemini' ? startGeminiLive() : startOpenAILive();
  try { await sess.start(); out.innerHTML = `<span class="ok">✓ 連線成功（${Math.round(performance.now() - t0)} ms），模型：${esc(sess.label())}。按「開始」就能用。</span>`; }
  catch (e) { out.innerHTML = `<span class="bad">✗ ${esc(e.message)}</span>`; }
  finally { sess.closed = true; try { sess.ws && sess.ws.close(); } catch {} }
};
for (const k of ['asrModel', 'llmModel', 'visionModel']) $(k).onchange = e => { S[k] = e.target.value; save(); };
$('localMt').value = S.localMt; $('localMt').onchange = e => { S.localMt = e.target.value; save(); };
$('localSummaryOnline').checked = S.localSummaryOnline; $('localSummaryOnline').onchange = e => { S.localSummaryOnline = e.target.checked; save(); };
for (const k of ['maxSeg', 'silenceMs']) { $(k).value = S[k]; $(k).onchange = e => { S[k] = Number(e.target.value); save(); }; }
$('vocab').value = S.vocab; $('vocab').onchange = e => { S.vocab = e.target.value; save(); };

// ---------------- 線上 API ----------------
async function api(path, opts = {}) {
  const headers = Object.assign({}, opts.headers || {});
  if (!baseUrl()) throw new Error('請填寫有效的 HTTPS 服務網址');
  if (S.apiKey) headers.Authorization = 'Bearer ' + S.apiKey;
  if (opts.json) { headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(opts.json); }
  const r = await fetch(baseUrl() + path, { redirect: 'error', method: opts.method || (opts.body ? 'POST' : 'GET'), headers, body: opts.body });
  if (!r.ok) {
    let detail = ''; try { const j = await r.json(); detail = j.error?.message || JSON.stringify(j); } catch { detail = await r.text().catch(() => ''); }
    throw new Error(`HTTP ${r.status}：${detail.slice(0, 200)}`);
  }
  return r;
}

function rank(ids, prefs, filter) {
  const cands = ids.filter(filter);
  const score = (id) => {
    const low = id.toLowerCase();
    let i = prefs.findIndex(p => low === p); if (i >= 0) return i;
    i = prefs.findIndex(p => low.startsWith(p) || low.endsWith('/' + p) || low.includes(p)); if (i >= 0) return i + 0.5;
    return 999;
  };
  return cands.sort((a, b) => score(a) - score(b) || a.localeCompare(b));
}
const isAsr = id => /transcribe|whisper/i.test(id) && !/diariz|tts/i.test(id);
const isLlm = id => !NOT_LLM.test(id);
const isVision = id => isLlm(id) && /(gpt-4o|gpt-4\.1|gpt-5|llama-4|vl|vision|llava|gemma3|pixtral|claude|gemini)/i.test(id);

function renderModelSelects() {
  const ids = S.models || [];
  const mk = (list, cur) => {
    const items = list.map((id, i) => ({ value: id, label: i === 0 ? `${id}（自動選用：最準）` : id }));
    if (!items.length) items.push({ value: '', label: '（尚未檢查，或此服務沒有）' });
    return { items, value: list.includes(cur) ? cur : (list[0] || '') };
  };
  const a = mk(rank(ids, ASR_PREF, isAsr), S.asrModel); fillSelect($('asrModel'), a.items, a.value); S.asrModel = a.value;
  const b = mk(rank(ids, LLM_PREF, isLlm), S.llmModel); fillSelect($('llmModel'), b.items, b.value); S.llmModel = b.value;
  const c = mk(rank(ids, VISION_PREF, isVision), S.visionModel); fillSelect($('visionModel'), c.items, c.value); S.visionModel = c.value;
  save();
}
renderModelSelects();

async function checkModels() {
  const out = $('connResult');
  out.textContent = '正在讀取模型清單…';
  try {
    const r = await api('/models'); const j = await r.json();
    S.models = (j.data || j.models || []).map(m => m.id || m.name).filter(Boolean);
    S.asrModel = S.llmModel = S.visionModel = ''; // 重新自動選
    renderModelSelects();
    const asrN = S.models.filter(isAsr).length;
    out.innerHTML = `<span class="ok">✓ 找到 ${S.models.length} 個模型，其中語音辨識模型 ${asrN} 個。</span> 已自動選用：語音 <b>${esc(S.asrModel || '無')}</b>、翻譯 <b>${esc(S.llmModel || '無')}</b>。`;
    if (!asrN) out.innerHTML += '<br><span class="bad">這個服務沒有語音辨識模型，請改用本機語音辨識（本機模式），翻譯與摘要可繼續用這個服務。</span>';
    return true;
  } catch (e) { out.innerHTML = `<span class="bad">✗ 無法讀取模型：${esc(e.message)}</span>`; return false; }
}
$('btnCheckModels').onclick = checkModels;

$('btnTestConn').onclick = async () => {
  const out = $('connResult');
  const t0 = performance.now();
  if (!S.models.length && !(await checkModels())) return;
  const lines = [`<span class="ok">✓ 連線成功（${Math.round(performance.now() - t0)} ms）</span>`];
  try {
    if (S.llmModel) {
      const t = await chat([{ role: 'user', content: 'Reply with the single word: OK' }], S.llmModel);
      lines.push(`<span class="ok">✓ 翻譯模型 ${esc(S.llmModel)} 回應：${esc(t.slice(0, 20))}</span>`);
    }
  } catch (e) { lines.push(`<span class="bad">✗ 翻譯模型測試失敗：${esc(e.message)}</span>`); }
  try {
    if (S.asrModel) {
      await transcribeOnline(new Float32Array(16000), 'auto');
      lines.push(`<span class="ok">✓ 語音模型 ${esc(S.asrModel)} 可以使用</span>`);
    }
  } catch (e) { lines.push(`<span class="bad">✗ 語音模型測試失敗：${esc(e.message)}</span>`); }
  out.innerHTML = lines.join('<br>');
};

async function chat(messages, model) {
  const body = { model, messages };
  if (/^gpt-5(?!.*chat)/i.test(model)) body.reasoning_effort = 'minimal';
  const r = await api('/chat/completions', { json: body });
  const j = await r.json();
  if (j.usage) usageAdd({ tokIn: j.usage.prompt_tokens || 0, tokOut: j.usage.completion_tokens || 0 }, 'chat');
  return (j.choices?.[0]?.message?.content || '').trim();
}

function wavBlob(samples, rate = 16000) {
  const buf = new ArrayBuffer(44 + samples.length * 2); const v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) { const s = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return new Blob([buf], { type: 'audio/wav' });
}

async function transcribeOnline(samples, srcId) {
  if (!S.asrModel) throw new Error('沒有可用的語音辨識模型，請到設定按「檢查可用模型」。');
  const fd = new FormData();
  fd.append('file', wavBlob(samples), 'audio.wav');
  fd.append('model', S.asrModel);
  const lang = L(srcId).iso; if (lang) fd.append('language', lang);
  const prompt = [S.vocab, lastSourceText()].filter(Boolean).join('。').slice(-400);
  if (prompt) fd.append('prompt', prompt);
  fd.append('response_format', 'json');
  const r = await api('/audio/transcriptions', { body: fd });
  usageAdd({ inSec: samples.length / 16000 }, 'openai');
  const j = await r.json();
  return (j.text || '').trim();
}

async function translateOnline(text, srcId, dstId) {
  const ctx = entries.slice(-3, -1).map(e => e.src).join('\n');
  const sys = `You are a professional real-time interpreter. Translate the user's text into ${L(dstId).name} (${dstId}). ` + (dstId === 'zh-TW' ? 'Use Traditional Chinese characters with Taiwan wording ONLY; never output Simplified Chinese. ' : '') +
    (srcId !== 'auto' ? `The source language is ${L(srcId).name}. ` : '') +
    'Output ONLY the translation, no notes, no quotes. Keep names and technical terms accurate.' +
    (S.vocab ? ` Glossary / proper nouns: ${S.vocab}.` : '') +
    (ctx ? `\nPrevious context (do not translate):\n${ctx}` : '');
  return twDst(await chat([{ role: 'system', content: sys }, { role: 'user', content: text }], S.llmModel));
}

// ---------------- 本機離線（Transformers.js） ----------------
let tf = null, localAsr = null, localMt = null, localAsrId = '';
async function hasWebGPU() { try { return !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch { return false; } }
(async () => {
  const gpu = await hasWebGPU();
  let f16 = false; try { f16 = gpu && (await navigator.gpu.requestAdapter()).features.has('shader-f16'); } catch {}
  // 準確度優先：顯示卡支援 fp16 → Whisper large-v3（最準）；有 GPU 但不支援 → large-v3-turbo；沒有 GPU → small
  // 預設：Whisper small（速度快、準確度足夠，約 250 MB）；要更準可在設定改成 large-v3
  if (!S.localAsr) { S.localAsr = 'onnx-community/whisper-small'; save(); }
  $('localAsr').value = S.localAsr;
  $('gpuInfo').textContent = gpu ? ' 偵測到 GPU 加速（WebGPU）。' : ' 沒有偵測到 WebGPU，將用 CPU 執行，建議選 small 或 base。';
})();
$('localAsr').onchange = e => { S.localAsr = e.target.value; save(); };
$('asrMode').value = S.asrMode; $('asrMode').onchange = e => { S.asrMode = e.target.value; save(); };

// 下載進度：彙總所有檔案，同時顯示在狀態列與設定頁
// 檢查模型是否已下載過（存在瀏覽器的 transformers-cache 裡）：有就直接從本機載入，不會重複下載
async function isModelCached(modelId, variant) {
  try {
    const c = await caches.open('transformers-cache');
    const keys = await c.keys();
    return keys.some(r => r.url.includes('/' + modelId + '/') && /\.onnx(_data)?$/.test(r.url) && (!variant || r.url.includes('_' + variant + '.onnx')));
  } catch { return false; }
}
const cachedModels = {};
function setModelRow(kind, { pct, desc, state, text }) {
  const row = $('mrow-' + kind); if (!row) return;
  if (desc != null) row.querySelector('.mdesc').textContent = desc;
  if (pct != null) { const v = Math.max(0, Math.min(100, Math.round(pct))); row.querySelector('.bar i').style.width = v + '%'; row.querySelector('.bar').setAttribute('aria-valuenow', v); }
  if (state) { row.className = 'mrow ' + state; const s = row.querySelector('.mstate'); s.className = 'mstate ' + state; s.textContent = text || ''; }
  const all = ['asr', 'mt'].every(k => $('mrow-' + k).classList.contains('ok'));
  $('modelPanel').classList.toggle('compact', all);
}
function progressReporter(label, kind, cached) {
  const files = {};
  const verb = cached ? '從本機載入' : '下載中';
  return (p) => {
    let l = 0, t = 0;
    if (p.status === 'progress_total' && p.total) { l = p.loaded; t = p.total; }
    else if (p.status === 'progress' && p.total) {
      files[p.file] = { loaded: p.loaded, total: p.total };
      for (const f of Object.values(files)) { l += f.loaded; t += f.total; }
    } else {
      if (p.status === 'ready') { status(`${label}載入完成，準備中…`); if (kind) setModelRow(kind, { pct: 100, state: 'load', text: '啟動中…' }); }
      return;
    }
    const pct = l / t * 100;
    const msg = cached ? `${label}已下載過，從本機載入中 ${Math.round(pct)}%（不會重複下載）` : `${label}下載中 ${Math.round(pct)}%（${Math.round(l / 1048576)} / ${Math.round(t / 1048576)} MB）。只有第一次需要下載，之後可離線使用。`;
    status(running ? `辨識中（即時辨識）｜背景${msg}` : msg); $('localResult').textContent = msg;
    if (kind) setModelRow(kind, { pct, state: 'load', text: cached ? `本機載入 ${Math.round(pct)}%` : `下載 ${Math.round(pct)}%・${Math.round(l / 1048576)}/${Math.round(t / 1048576)} MB` });
  };
}
async function loadTf() { tf = tf || await import(CDN.transformers); tf.env.allowLocalModels = false; }
async function loadAsr() {
  if (localAsr && localAsrId === S.localAsr) return;
  const asrCached = await isModelCached(S.localAsr);
  setModelRow('asr', { desc: S.localAsr.split('/')[1] + (asrCached ? '（已下載過）' : '（需下載）'), state: 'load', text: asrCached ? '本機載入中…' : '準備下載…', pct: 0 });
  status('載入語音辨識程式…'); await loadTf();
  const gpu = await hasWebGPU();
  const label = `語音模型（${S.localAsr.split('/')[1]}）`;
  try {
    let dtype = 'q8';
    if (gpu) {
      const ad = await navigator.gpu.requestAdapter();
      const f16 = ad.features.has('shader-f16');
      if (!f16 && /large-v3-ONNX/.test(S.localAsr)) { S.localAsr = 'onnx-community/whisper-large-v3-turbo'; $('localAsr').value = S.localAsr; save(); }
      dtype = { encoder_model: f16 ? 'fp16' : 'fp32', decoder_model_merged: 'q4' };
    }
    localAsr = await tf.pipeline('automatic-speech-recognition', S.localAsr, { device: gpu ? 'webgpu' : 'wasm', dtype, progress_callback: progressReporter(label, 'asr', asrCached) });
  } catch (e) {
    // GPU 載入失敗時，自動改用 CPU 版 small 模型
    console.warn(e); status('GPU 載入失敗，改用 CPU 版 Whisper small…');
    S.localAsr = 'onnx-community/whisper-small'; $('localAsr').value = S.localAsr; save();
    setModelRow('asr', { desc: 'whisper-small（CPU）', state: 'load', text: '改用 CPU…', pct: 0 });
    localAsr = await tf.pipeline('automatic-speech-recognition', S.localAsr, { device: 'wasm', dtype: 'q8', progress_callback: progressReporter('語音模型（whisper-small）', 'asr') });
  }
  localAsrId = S.localAsr;
  setModelRow('asr', { desc: S.localAsr.split('/')[1] + (gpu ? '（GPU，已存在本機）' : '（CPU，已存在本機）'), pct: 100, state: 'ok', text: '✓ 已就緒' });
}
// 翻譯模型跑在 Worker 裡（獨立記憶體）
let mtWorker = null, mtSeq = 0; const mtWait = {};
function mtCall(msg, onProgress) {
  if (!mtWorker) {
    mtWorker = new Worker('mt-worker.js', { type: 'module' });
    mtWorker.onmessage = (e) => {
      const d = e.data;
      if (d.type === 'progress') { mtWorker._progress && mtWorker._progress(d.p); return; }
      const w = mtWait[d.id]; if (!w) return; delete mtWait[d.id];
      d.ok ? w.resolve(d) : w.reject(new Error(d.error));
    };
  }
  if (onProgress) mtWorker._progress = onProgress;
  const id = ++mtSeq;
  return new Promise((resolve, reject) => {
    mtWait[id] = { resolve, reject }; mtWorker.postMessage({ ...msg, id });
    // 載入卡住（例如記憶體不足時 WebGPU 沒有回應）：90 秒後放棄，讓程式改用 CPU 版
    if (msg.type === 'load') setTimeout(() => { if (mtWait[id]) { delete mtWait[id]; reject(new Error('翻譯模型載入逾時')); } }, 90000);
  });
}
// 重新開一個乾淨的翻譯執行緒（前一次載入失敗後，舊的記憶體可能已經壞掉）
function mtReset() { try { mtWorker && mtWorker.terminate(); } catch {} mtWorker = null; for (const k in mtWait) { mtWait[k].reject(new Error('reset')); delete mtWait[k]; } }
let mtLoading = null;
let mtFast = false, mtNoGpu = false; // 翻譯模型在顯示卡上（夠快，可以邊說邊翻完整的子句）
async function loadMt() {
  if (localMt) return;
  if (mtLoading) return mtLoading;
  // 實測：NLLB 放在顯示卡（WebGPU fp16）每個子句約 0.3 秒，CPU 版要 1～2 秒，所以有支援 fp16 的顯示卡就用 GPU 版
  let mtGpu = false; try { mtGpu = !mtNoGpu && !!(navigator.gpu && (await navigator.gpu.requestAdapter())?.features.has('shader-f16')) && !/m2m100/i.test(S.localMt); } catch {}
  const mtCached = await isModelCached(S.localMt, mtGpu ? 'fp16' : 'quantized');
  setModelRow('mt', { desc: S.localMt.split('/')[1] + (mtCached ? '（已下載過）' : '（需下載）'), state: 'load', text: mtCached ? '本機載入中…' : '準備下載…', pct: 0 });
  mtLoading = (async () => {
    try {
      const gpuLoad = () => mtCall({ type: 'load', model: S.localMt, cdn: CDN.transformers, device: mtGpu ? 'webgpu' : 'wasm', dtype: mtGpu ? 'fp16' : 'q8' }, progressReporter('翻譯模型', 'mt', mtCached));
      // 實測：GPU 版第一次載入偶爾會記憶體配置失敗（bad_alloc），換一個新的執行緒再試一次通常就成功
      try { try { await gpuLoad(); } catch (e1) { if (!mtGpu) throw e1; console.warn('翻譯模型 GPU 載入失敗，重試一次', e1); mtReset(); await gpuLoad(); } mtFast = mtGpu; }
      catch (e) { mtReset(); if (!mtGpu) throw e; console.warn('GPU 翻譯模型載入失敗，改用 CPU 版', e); mtNoGpu = true; await mtCall({ type: 'load', model: S.localMt, cdn: CDN.transformers, device: 'wasm', dtype: 'q8' }, progressReporter('翻譯模型', 'mt', await isModelCached(S.localMt, 'quantized'))); }
      localMt = async (text, opts) => [{ translation_text: (await mtCall({ type: 'translate', text, opts })).text }];
      setModelRow('mt', { desc: S.localMt.split('/')[1] + '（已存在本機）', pct: 100, state: 'ok', text: '✓ 已就緒' });
    } catch (e) { mtReset(); setModelRow('mt', { state: 'err', text: '✗ 載入失敗' }); throw e; }
    finally { mtLoading = null; }
  })();
  return mtLoading;
}
async function needMt(src, dst) {
  if (localMt) return false; // 本機翻譯模型已載入，不用再等
  if (src === 'auto') return !('Translator' in self);
  if (L(src).nllb === L(dst).nllb) return false;
  const p = chromeTrPending[src + '>' + dst];
  if (p) { const t = await Promise.race([p, new Promise(r => setTimeout(() => r(null), 8000))]); if (t) return false; }
  return !(await chromeTranslator(src, dst));
}
async function loadLocal() {
  await loadAsr();
  if (await needMt(S.srcLang, S.dstLang)) await loadMt();
  $('localResult').innerHTML = '<span class="ok">✓ 本機模型已就緒，可離線使用。</span>';
}
$('btnLoadLocal').onclick = () => loadLocal().catch(e => { $('localResult').innerHTML = `<span class="bad">✗ ${esc(e.message)}</span>`; });

function guessLang(text) {
  if (/[぀-ヿ]/.test(text)) return 'ja';
  if (/[가-힯]/.test(text)) return 'ko';
  if (/[一-鿿]/.test(text)) return /[们这说来时个为]/.test(text) ? 'zh-CN' : 'zh-TW';
  if (/[฀-๿]/.test(text)) return 'th';
  if (/[Ѐ-ӿ]/.test(text)) return 'ru';
  if (/[؀-ۿ]/.test(text)) return 'ar';
  if (/[ऀ-ॿ]/.test(text)) return 'hi';
  return 'en';
}
async function transcribeLocal(samples, srcId) {
  if (!localAsr) await loadAsr();
  const opts = { task: 'transcribe' };
  if (L(srcId).whisper) opts.language = L(srcId).whisper;
  const r = await localAsr(samples, opts);
  return (r.text || '').trim();
}
const chromeTrPending = {};
function warmChromeTranslator() {
  if (!('Translator' in self) || S.srcLang === 'auto') return;
  const src = S.srcLang, dst = S.dstLang, key = src + '>' + dst;
  if (L(src).nllb === L(dst).nllb || chromeTrPending[key]) return;
  try {
    chromeTrPending[key] = Translator.create({ sourceLanguage: bcp(src), targetLanguage: bcp(dst),
      monitor(m) { m.addEventListener('downloadprogress', e => status(`下載 Chrome 內建翻譯模型 ${Math.round(e.loaded * 100)}%…`)); } })
      .then(t => { chromeTr[key] = t; return t; }).catch(() => null);
  } catch { chromeTrPending[key] = Promise.resolve(null); }
}
// Chrome 內建翻譯（Translator API）：免 Key、在本機執行、速度快；不支援時改用 NLLB
const chromeTr = {};
const bcp = (id) => id === 'zh-TW' ? 'zh-Hant' : id === 'zh-CN' ? 'zh' : id;
async function chromeTranslator(src, dst) {
  if (!('Translator' in self)) return null;
  const key = src + '>' + dst;
  if (key in chromeTr) return chromeTr[key];
  chromeTr[key] = null;
  const timeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r('timeout'), ms))]);
  try {
    const opts = { sourceLanguage: bcp(src), targetLanguage: bcp(dst) };
    const av = await timeout(Translator.availability(opts), 3000);
    if (av === 'available') {
      const t = await timeout(Translator.create(opts), 5000);
      if (t && t !== 'timeout') chromeTr[key] = t;
    } else if (av === 'downloadable' || av === 'downloading') {
      // 背景下載 Chrome 內建翻譯模型，下載好之前先用 NLLB，不會卡住
      Translator.create(opts).then(t => { chromeTr[key] = t; }).catch(() => {});
    }
  } catch { chromeTr[key] = null; }
  return chromeTr[key];
}
async function translateLocal(text, srcId, dstId) {
  const src = srcId === 'auto' ? guessLang(text) : srcId;
  if (L(src).nllb === L(dstId).nllb) return text;
  const ct = await chromeTranslator(src, dstId);
  if (ct) { try { const t = (await ct.translate(text)).trim(); return dstId === 'zh-TW' ? twFix(t) : t; } catch {} }
  if (!localMt) await loadMt();
  return nllbTranslate(text, src, dstId);
}
// NLLB 品質修正（實測）：
// 1. NLLB 直接翻繁體（zho_Hant）常常只翻半句；改翻簡體再用 OpenCC 轉成台灣繁體用語，完整度和用詞都好很多。
// 2. NLLB 遇到長句常在逗號後就停止；把句子切成「句」和「子句」逐段翻，再接起來，不會漏後半句。
let openccConv = null; // 由 loadOpenCC() 載入
async function toTaiwan(t) { await loadOpenCC(); return twFix(t); }
// 繁體中文保證：所有要顯示的中文（字幕、逐字稿、摘要、文件翻譯）最後都經過 OpenCC「簡體 → 台灣繁體用語」轉換，
// 不管來源是 Whisper（常常輸出簡體）、NLLB、Chrome 翻譯、Gemini 或 OpenAI，都不會出現簡體字
let ccLoading = null;
function loadOpenCC() { if (!ccLoading) ccLoading = import(CDN.opencc).then(oc => { openccConv = oc.Converter({ from: 'cn', to: 'twp' }); if (typeof renderSubs === 'function') try { renderSubs(); } catch {} }).catch(() => { ccLoading = null; }); return ccLoading; }
const twFix = (t) => (openccConv && t && /[\u3400-\u9fff]/.test(t)) ? openccConv(t).replace(/擴充套件/g, '擴展') : t;
const twDst = (t) => S.dstLang === 'zh-TW' ? twFix(t) : t;
const twSrc = (t) => (S.srcLang === 'zh-TW' || (S.srcLang === 'auto' && S.dstLang !== 'zh-CN')) ? twFix(t) : t;
function splitClauses(text) {
  const out = [];
  for (const sent of text.match(/[^.!?;。！？；]+[.!?;。！？；]*\s*/g) || [text]) {
    let buf = '';
    for (const part of sent.split(/(?<=[,，、:：])\s*/)) {
      buf = buf ? buf + ' ' + part : part;
      if (buf.trim().split(/\s+/).length >= 4) { out.push(buf.trim()); buf = ''; }
    }
    if (buf.trim()) { if (out.length && buf.trim().split(/\s+/).length < 3) out[out.length - 1] += ' ' + buf.trim(); else out.push(buf.trim()); }
  }
  // 沒有標點的長句（連續講話）：每 10 個字切一段，前面翻過的段落會直接用快取，不用重翻
  const res = [];
  for (const c of out.filter(Boolean)) {
    const w = c.split(/\s+/);
    if (w.length > 14) for (let i = 0; i < w.length; i += 10) res.push(w.slice(i, i + 10).join(' '));
    else if (!/\s/.test(c) && c.length > 30) for (let i = 0; i < c.length; i += 20) res.push(c.slice(i, i + 20));
    else res.push(c);
  }
  return res;
}
const mtCache = new Map(); // 已翻過的子句（邊說邊翻時翻過的，整句說完就不用再翻）
async function nllbTranslate(text, src, dstId) {
  const m2m = /m2m100/i.test(S.localMt);
  const zhT = dstId === 'zh-TW';
  const tgt = m2m ? L(dstId).iso : (zhT ? 'zho_Hans' : L(dstId).nllb);
  const parts = splitClauses(text);
  const outs = [];
  for (const p of parts) {
    const key = src + '>' + tgt + ':' + p;
    let t = mtCache.get(key);
    if (t === undefined) {
      const r = await localMt(p, { ...(m2m ? { src_lang: L(src).iso, tgt_lang: tgt } : { src_lang: L(src).nllb, tgt_lang: tgt }), num_beams: 1, max_new_tokens: 200 });
      t = (r[0]?.translation_text || '').trim();
      mtCache.set(key, t); if (mtCache.size > 400) mtCache.delete(mtCache.keys().next().value);
    }
    outs.push(t);
  }
  let out = outs.join(/^zh|^ja/.test(dstId) ? '' : ' ');
  if (/^zh|^ja/.test(dstId)) out = out.replace(/\.{2,}|…+/g, '…').replace(/,(?!\d)\s*/g, '，').replace(/\.(?=\s|$|[^\x00-\x7F])\s*/g, '。').replace(/\?\s*/g, '？').replace(/!\s*/g, '！').replace(/;\s*/g, '；').replace(/:\s+/g, '：').replace(/，(?=[。！？]|$)/g, '').replace(/…。/g, '…');
  return zhT ? toTaiwan(out) : out;
}

// ---------------- 擷取聲音並自動斷句 ----------------
let audioCtx = null, proc = null, streams = [], displayStream = null, running = false;
let segBuf = [], preRoll = [], voicedMs = 0, silentMs = 0, inSpeech = false, noise = 0.005;
const queue = []; let busy = false;

async function getDisplayStream() {
  if (displayStream && displayStream.active) return displayStream;
  const audio = desktop ? await pickDesktopSource() : true;
  displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio });
  $('screenVideo').srcObject = displayStream; $('screenVideo').classList.add('on'); $('stageHint').classList.add('hidden');
  $('aVideo').srcObject = displayStream; document.body.classList.add('shared');
  displayStream.getVideoTracks()[0].addEventListener('ended', () => { $('screenVideo').classList.remove('on'); $('stageHint').classList.remove('hidden'); $('aVideo').srcObject = null; document.body.classList.remove('shared'); displayStream = null; });
  return displayStream;
}
async function pickDesktopSource() {
  const list = await desktop.listSources();
  const selected = await new Promise(resolve => {
    let choice = null;
    $('shareAudio').checked = false;
    const box = $('sourceList'); box.innerHTML = '';
    for (const s of list) {
      const b = document.createElement('button'); b.type = 'button';
      b.innerHTML = `<img alt="" src="${esc(s.thumb)}"><span></span>`; b.querySelector('span').textContent = s.name;
      b.onclick = () => { choice = s.id; $('dlgSources').close(); };
      box.appendChild(b);
    }
    $('dlgSources').showModal();
    $('dlgSources').addEventListener('close', () => resolve(choice), { once: true });
  });
  if (!selected) throw new Error('已取消分享');
  await desktop.chooseSource(selected);
  return $('shareAudio').checked;
}
$('btnPickScreen').onclick = () => getDisplayStream().catch(e => status('無法擷取畫面：' + e.message, true));

// ---------------- 即時辨識（Chrome 內建 Web Speech）：不用下載，按下就能用麥克風 ----------------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const SPEECH_LANG = { 'zh-TW': 'zh-TW', 'zh-CN': 'zh-CN', en: 'en-US', ja: 'ja-JP', ko: 'ko-KR', fr: 'fr-FR', de: 'de-DE', es: 'es-ES', it: 'it-IT', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', th: 'th-TH', id: 'id-ID', ms: 'ms-MY', ar: 'ar-SA', hi: 'hi-IN' };
const useWebSpeech = () => S.engine === 'local' && S.audioSrc === 'mic' && !!SR && (S.asrMode === 'webspeech' || (S.asrMode === 'auto' && !(localAsr && localAsrId === S.localAsr)));
let rec = null, finalChain = Promise.resolve();
let gotResult = false, wsWatch = null;
function startWebSpeech() {
  rec = new SR();
  rec.lang = SPEECH_LANG[S.srcLang] || 'en-US';
  rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
  gotResult = false;
  rec.onstart = () => { liveNote('🎤 正在聽，請開始說話…'); };
  rec.onspeechstart = () => { liveNote('🎤 聽到聲音，辨識中…'); };
  rec.onresult = (e) => {
    gotResult = true;
    // 連續講話時 Chrome 會給好幾段「還沒定案」的結果，要全部接起來顯示與翻譯（只拿最後一段會讓翻譯看起來卡住）
    let interimTxt = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i], txt = r[0].transcript.trim();
      if (!txt) continue;
      if (r.isFinal) handleFinal(txt); else interimTxt += (interimTxt ? ' ' : '') + txt;
    }
    if (interimTxt) liveUpdate(interimTxt, wsSeg);
  };
  rec.onerror = (e) => {
    console.warn('SpeechRecognition error', e.error, e.message);
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { status('麥克風或語音辨識被封鎖：請點網址列左邊的圖示允許麥克風，然後再按「開始」。', true); stop(); }
    else if (e.error === 'network') { status('Chrome 即時辨識連不上 Google 語音服務，改用本機 Whisper…', true); switchToWhisperNow(); }
    else if (e.error === 'audio-capture') { status('抓不到麥克風：請確認麥克風有接上，且沒有被其他程式占用。', true); }
    else if (e.error !== 'no-speech' && e.error !== 'aborted') status('即時辨識錯誤：' + e.error + '，改用本機 Whisper…', true), switchToWhisperNow();
  };
  rec.onend = () => { if (running && rec) { try { rec.start(); } catch {} } }; // 自動續聽
  rec.start();
  // 監看：12 秒內有聲音卻沒有任何辨識結果，就改用本機 Whisper
  clearTimeout(wsWatch);
  wsWatch = setTimeout(() => { if (running && rec && !gotResult && peakLevel > 0.02) { status('Chrome 即時辨識沒有回應，改用本機 Whisper…', true); switchToWhisperNow(); } }, 12000);
}
async function switchToWhisperNow() {
  if (!rec) return;
  const r = rec; rec = null; try { r.stop(); } catch {}
  liveNote('切換到本機 Whisper，第一次需要下載模型，請看上方進度條…');
  try { await loadAsr(); if (running) { await startCapture(); liveNote('🎤 本機 Whisper 正在聽，請說話…'); } }
  catch (e) { status('本機 Whisper 載入失敗：' + e.message, true); }
}
// 麥克風音量條：確認有收到聲音
let meterCtx = null, meterTimer = null, peakLevel = 0;
async function startMeter() {
  try {
    const ms = await navigator.mediaDevices.getUserMedia({ audio: true });
    streams.push(ms);
    meterCtx = new AudioContext(); await meterCtx.resume();
    const an = meterCtx.createAnalyser(); an.fftSize = 1024; meterCtx.createMediaStreamSource(ms).connect(an);
    const buf = new Float32Array(an.fftSize);
    meterTimer = setInterval(() => {
      an.getFloatTimeDomainData(buf); let e = 0; for (const v of buf) e += v * v;
      const lvl = Math.min(1, Math.sqrt(e / buf.length) * 8); peakLevel = Math.max(peakLevel * 0.95, lvl);
      for (const el of [$('lvl'), $('tLvl'), pipWin && pipWin.document.getElementById('lvl')]) if (el) el.style.width = Math.round(lvl * 100) + '%';
    }, 100);
  } catch (e) { status('無法開啟麥克風：' + e.message, true); }
}
function stopMeter() { clearInterval(meterTimer); meterTimer = null; if (meterCtx) { meterCtx.close(); meterCtx = null; } for (const el of [$('lvl'), $('tLvl'), pipWin && pipWin.document.getElementById('lvl')]) if (el) el.style.width = '0'; }
function liveNote(msg) {
  for (const ps of [$('sSub'), $('pageSub'), $('vSub')]) { if (ps) { ps.querySelector('.s').textContent = msg; } }
  if (pipWin) { const s = pipWin.document.getElementById('s'); if (s) s.textContent = msg; }
}
let wsSeg = 1;
function handleFinal(src) {
  const entry = addEntry(new Date()); entry.src = src; entry.seg = wsSeg++; clearLive(entry.seg); renderEntry(entry); renderSubs();
  finalChain = finalChain.then(async () => {
    try {
      const srcGuess = S.srcLang === 'auto' ? guessLang(src) : S.srcLang;
      const dst = L(srcGuess).nllb === L(S.dstLang).nllb ? src : await translateLocal(src, S.srcLang, S.dstLang);
      entry.dst = dst; entry.pending = false; renderEntry(entry); renderSubs();
    } catch (e) { entry.dst = '（翻譯失敗：' + e.message + '）'; entry.pending = false; renderEntry(entry); renderSubs(); }
  });
}

async function start() {
  if (S.engine === 'online' && !useLive() && !S.apiKey && !/localhost/.test(baseUrl())) { $('advanced').open = true; dlg.showModal(); status(S.liveMode === 'gemini' ? '請先在「進階」貼上 Gemini API Key（免費申請），或切換成「免費・免 Key」。' : '請先輸入 API Key，或切換成「免費・免 Key」。', true); return; }
  if (useWebSpeech()) {
    running = true; startedAt = new Date();
    startWebSpeech();
    startMeter();
    $('btnStart').textContent = '■ 停止'; $('btnStart').classList.add('rec');
    status(`請開始說話（即時辨識）… ${L(S.srcLang).name} → ${L(S.dstLang).name}`);
    if (S.asrMode === 'auto') upgradeToWhisper();
    return;
  }
  if (useLive()) {
    US = UZ(); renderUsage();
    status('正在連線即時口譯服務…');
    const sess = S.liveMode === 'gemini' ? startGeminiLive() : startOpenAILive();
    await sess.start();
    liveSession = sess; live = null;
    try { await startCapture(); } catch (e) { liveSession = null; sess.close(); throw e; }
    status(liveStatusText());
    return;
  }
  if (S.engine === 'local') { status(localAsr ? '準備模型中…' : '載入本機模型中（第一次會下載）…'); await loadLocal(); }
  status('模型就緒，正在開始收音…');
  await startCapture();
}
// 自動模式：先用即時辨識，同時在背景下載最準的 Whisper，下載好就無縫切換
let upgrading = false;
async function upgradeToWhisper() {
  if (upgrading) return; upgrading = true;
  try {
    await loadAsr();
    if (running && rec) {
      const r = rec; rec = null; try { r.stop(); } catch {}
      await startCapture();
      status(`已自動切換到最準的模型（${S.localAsr.split('/')[1]}）… ${L(S.srcLang).name} → ${L(S.dstLang).name}`);
    }
  } catch (e) { console.warn('Whisper 背景載入失敗，繼續使用即時辨識', e); }
  finally { upgrading = false; }
}
async function startCapture() {
  audioCtx = new AudioContext();
  await audioCtx.resume().catch(() => {});
  if (!meterTimer && S.audioSrc !== 'display') startMeter();
  liveNote('🎤 正在聽，請開始說話…');
  const dest = audioCtx.createGain();
  if (S.audioSrc !== 'mic') {
    const ds = await getDisplayStream();
    if (!ds.getAudioTracks().length) throw new Error('分享的畫面沒有聲音。PowerPoint、Word 等「視窗」無法帶聲音：請改選「Chrome 分頁」（例如 Google Meet）並勾選「同時分享分頁音訊」，或選「整個螢幕」並勾選「同時分享系統音訊」。現場演講請在設定把聲音來源改成「麥克風」。');
    audioCtx.createMediaStreamSource(new MediaStream(ds.getAudioTracks())).connect(dest);
  }
  if (S.audioSrc !== 'display') {
    const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    streams.push(mic); audioCtx.createMediaStreamSource(mic).connect(dest);
  }
  proc = audioCtx.createScriptProcessor(4096, 1, 1);
  dest.connect(proc); proc.connect(audioCtx.destination); // 輸出為靜音，不會回授
  proc.onaudioprocess = (ev) => { if (!audioCtx) return; onAudio(ev.inputBuffer.getChannelData(0), audioCtx.sampleRate); ev.outputBuffer.getChannelData(0).fill(0); };
  running = true; startedAt = new Date();
  $('btnStart').textContent = '■ 停止'; $('btnStart').classList.add('rec');
  if (!liveSession) status(`辨識中（${S.engine === 'online' ? '線上 ' + S.asrModel : '本機 ' + S.localAsr.split('/')[1]}）… ${L(S.srcLang).name} → ${L(S.dstLang).name}`);
}
function stop() {
  running = false;
  if (rec) { const r = rec; rec = null; try { r.stop(); } catch {} }
  clearTimeout(wsWatch); stopMeter();
  if (liveSession) { const ls = liveSession; liveSession = null; ls.close(); segBuf = []; inSpeech = false; }
  if (segBuf.length) flushSegment();
  try { proc && proc.disconnect(); } catch {}
  audioCtx && audioCtx.close(); audioCtx = null;
  streams.forEach(s => s.getTracks().forEach(t => t.stop())); streams = [];
  $('btnStart').textContent = '● 開始'; $('btnStart').classList.remove('rec');
  if (!$('statusBar').classList.contains('err')) status('已停止。可以存成 .txt 或產生 AI 摘要。');
}
let starting = false;
$('btnStart').onclick = async () => {
  if (running) return stop();
  if (starting) return;
  warmChromeTranslator(); // 在使用者按下按鈕的當下觸發 Chrome 內建翻譯模型下載（需要使用者操作）
  // 簡報翻譯介面已經在右邊顯示翻譯，不自動跳浮動視窗（需要時按「開啟浮動字幕」）
  if (S.autoFloat !== false && S.layout === 's' && !desktop && !pipWin && 'documentPictureInPicture' in window) openPip().catch(() => {});
  starting = true; $('btnStart').textContent = '準備中…'; $('btnStart').disabled = true;
  try { await start(); }
  catch (e) { status('無法開始：' + e.message, true); stop(); }
  finally { starting = false; $('btnStart').disabled = false; if (!running) $('btnStart').textContent = '● 開始'; }
};

function downsample(input, rate) {
  if (rate === 16000) return Float32Array.from(input);
  const ratio = rate / 16000, len = Math.floor(input.length / ratio), out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const a = Math.floor(i * ratio), b = Math.min(input.length, Math.floor((i + 1) * ratio)); let s = 0;
    for (let j = a; j < b; j++) s += input[j]; out[i] = s / Math.max(1, b - a);
  }
  return out;
}
function onAudio(raw, rate) {
  if (!running) return;
  const x = downsample(raw, rate);
  let e = 0; for (let i = 0; i < x.length; i++) e += x[i] * x[i];
  const rms = Math.sqrt(e / x.length), ms = x.length / 16;
  const thr = Math.max(0.008, noise * 3);
  const speech = rms > thr;
  if (!speech) noise = noise * 0.95 + rms * 0.05;
  if (speech) { if (!inSpeech) { inSpeech = true; segNo++; segBuf = preRoll.slice(); } voicedMs += ms; silentMs = 0; }
  else if (inSpeech) silentMs += ms;
  if (inSpeech) segBuf.push(x); else { preRoll.push(x); if (preRoll.length > 4) preRoll.shift(); }
  const segMs = segBuf.reduce((n, a) => n + a.length, 0) / 16;
  if (liveSession) {
    liveSession.audio(x);
    if (inSpeech && ((silentMs >= S.silenceMs && segMs > 1000) || (segMs > 4000 && silentMs >= 250) || segMs >= S.maxSeg * 1000)) {
      if (liveSession.commit && voicedMs >= 400) liveSession.commit();
      segBuf = []; voicedMs = 0; silentMs = 0; inSpeech = false;
    }
    return;
  }
  // 斷句：靜音夠久就斷；句子超過 6 秒時，只要有短暫停頓（0.25 秒）就斷，盡量在完整句子處切開；最長 maxSeg 秒強制切
  // 連續講話（幾乎沒有停頓）：超過 7 秒只要有 0.12 秒的小停頓就切，最長 maxSeg 秒強制切，翻譯不會一直等
  if (inSpeech && ((silentMs >= S.silenceMs && segMs > 1000) || (segMs > 4000 && silentMs >= 250) || (segMs > 7000 && silentMs >= 120) || segMs >= S.maxSeg * 1000)) flushSegment();
  else if (inSpeech && segMs > 900 && S.engine === 'local' && !busy && !interimBusy && Date.now() - lastInterim > 700) interim();
}
// 邊說邊出字：說話中每 0.7 秒用目前聽到的內容先辨識一次，先顯示原文字幕
let interimBusy = null, lastInterim = 0, interimSeq = 0, segNo = 0;
function interim() {
  lastInterim = Date.now();
  const total = segBuf.reduce((n, a) => n + a.length, 0);
  const all = new Float32Array(total); let o = 0; for (const a of segBuf) { all.set(a, o); o += a.length; }
  const my = ++interimSeq; const seg = segNo;
  interimBusy = (async () => {
    try {
      const txt = await transcribeLocal(all, S.srcLang);
      if (my === interimSeq && txt && !HALLU.some(r => r.test(txt))) liveUpdate(txt, seg);
    } catch {}
  })().finally(() => { interimBusy = null; });
}
// 說話中的那一行（還沒說完）：先顯示原文；有 Chrome 內建翻譯（快又準）時，邊說邊翻
// 本機 NLLB 翻「半句」品質很差（實測會亂翻、漏字），所以本機模型只翻完整句子
let live = null, qtBusy = false, qtPending = null;
function liveUpdate(src, seg) {
  if (live && live.seg === seg && live.src === src) return;
  const keepDst = live && live.seg === seg ? live.dst : '';
  live = { src, dst: keepDst, seg };
  renderSubs();
  quickTranslate(src, seg);
}
function clearLive(seg) { if (live && live.seg <= seg) live = null; }
async function quickTranslate(txt, seg) {
  if (S.engine !== 'local') return;
  const src = S.srcLang === 'auto' ? guessLang(txt) : S.srcLang;
  if (L(src).nllb === L(S.dstLang).nllb) { if (live && live.seg === seg) { live.dst = txt; renderSubs(); } return; }
  const ct = chromeTr[src + '>' + S.dstLang];
  // 沒有 Chrome 內建翻譯時：本機翻譯模型在顯示卡上夠快，只翻「已經說完的子句」（到最後一個逗號/句號為止），品質和整句翻一樣
  let part = txt;
  if (!ct) {
    if (!localMt || !mtFast) return;
    // 翻到最後一個標點為止；連續講話、沒有標點（例如 Chrome 即時辨識）或標點後面又講了很長一段時，
    // 就翻到「倒數兩個字之前」（最後兩個字常常還會被改），不用等停頓，翻譯才會一直跟著動
    const m = txt.match(/^[\s\S]*[,.?!;，。？！；](?=\s|$)/);
    const wc = (t) => /\s/.test(t.trim()) ? t.trim().split(/\s+/).length : Math.ceil(t.trim().length / 2);
    if (m && wc(m[0]) >= 3 && wc(txt) - wc(m[0]) < 8) part = m[0];
    else if (/\s/.test(txt.trim())) { const w = txt.trim().split(/\s+/); if (w.length < 5) return; part = w.slice(0, -2).join(' '); }
    else { if (txt.length < 8) return; part = txt.slice(0, -2); }
  }
  if (qtBusy) { qtPending = { txt, seg }; return; }
  qtBusy = true;
  try {
    const d = ct ? (await ct.translate(txt)).trim() : await nllbTranslate(part, src, S.dstLang);
    // 避免譯文忽長忽短閃動：同一句話，新的譯文明顯比較短就不換
    // （辨識結果中途被改寫時，前面幾個字可能不同；只要還是同一句就照樣更新，翻譯才不會卡住）
    if (d && live && live.seg === seg && !(live.dst && live.dst !== '…' && d.length < live.dst.length * 0.6)) { live.dst = d; renderSubs(); }
  } catch {}
  finally {
    qtBusy = false;
    // 翻譯期間又有新的辨識結果：馬上翻最新的那一版（不會漏掉）
    if (qtPending) { qtPending = null; if (live && live.src) quickTranslate(live.src, live.seg); }
  }
}
function flushSegment() {
  const total = segBuf.reduce((n, a) => n + a.length, 0);
  const keep = voicedMs >= 400;
  if (keep) { const all = new Float32Array(total); let o = 0; for (const a of segBuf) { all.set(a, o); o += a.length; } queue.push({ samples: all, at: new Date(), seg: segNo }); }
  else clearLive(segNo);
  segBuf = []; voicedMs = 0; silentMs = 0; inSpeech = false;
  pump();
}

// Whisper 在無聲時常見的幻覺句子
const HALLU = [/^(thank you|thanks) for watching/i, /字幕由.*提供/, /請不吝點贊|订阅|訂閱.*頻道/, /^\W*$/, /^(you|ok)\.?$/i, /ご視聴ありがとう/];
// 辨識與翻譯分開跑：辨識完立刻顯示原文，翻譯在背景（另一個執行緒）進行，不會擋住下一句的辨識
let mtChain = Promise.resolve();
async function pump() {
  if (busy) return; busy = true;
  while (queue.length) {
    if (interimBusy) await interimBusy;
    interimSeq++; // 取消還在跑的中途字幕
    if (queue.length > 3 && S.engine === 'local') status(`電腦處理不及（排隊 ${queue.length} 段），建議到設定把 Whisper 模型改成 large-v3-turbo。`, true);
    const item = queue.shift();
    const entry = addEntry(item.at); entry.seg = item.seg;
    try {
      const src = S.engine === 'online' ? await transcribeOnline(item.samples, S.srcLang) : await transcribeLocal(item.samples, S.srcLang);
      if (!src || HALLU.some(r => r.test(src))) { removeEntry(entry); clearLive(item.seg); renderSubs(); continue; }
      if (live && live.seg === item.seg && live.dst) entry.liveDst = live.dst;
      entry.src = src; clearLive(item.seg); renderEntry(entry); renderSubs();
      mtChain = mtChain.then(async () => {
        try {
          const srcGuess = S.srcLang === 'auto' ? guessLang(src) : S.srcLang;
          let dst;
          if (L(srcGuess).nllb === L(S.dstLang).nllb) dst = src;
          else if (S.engine === 'online') dst = await translateOnline(src, S.srcLang, S.dstLang);
          else dst = await translateLocal(src, S.srcLang, S.dstLang);
          entry.dst = dst; entry.pending = false; renderEntry(entry); renderSubs();
        } catch (e) { entry.dst = '（翻譯失敗：' + e.message + '）'; entry.pending = false; renderEntry(entry); renderSubs(); }
      });
    } catch (e) {
      entry.dst = '（錯誤：' + e.message + '）'; entry.pending = false; renderEntry(entry);
      status('辨識失敗：' + e.message, true);
    }
  }
  busy = false;
}

// ---------------- AI 用量與額度 ----------------
// API Key 沒辦法查詢帳戶剩餘額度（Google、OpenAI 都只在自己的主控台顯示），所以這裡用「實際送出／收到的聲音長度」自己累計，
// 依官方公告價格估算費用，並和你設定的每月預算比較。準確的帳單請看主控台（設定裡有連結）。
// 價格（2026-12）：Gemini Live Translate 輸入聲音 US$0.0053/分、輸出聲音 US$0.0315/分（https://ai.google.dev/pricing）；
// OpenAI gpt-live-transcribe US$0.017/分（https://developers.openai.com/api/docs/models/gpt-live-transcribe）。
const PRICE = { gemIn: 0.0053, gemOut: 0.0315, oaAsr: 0.017 };
const UZ = () => ({ inSec: 0, outSec: 0, cost: 0, tokIn: 0, tokOut: 0 });
let U = Object.assign({ day: '', month: '', d: UZ(), m: UZ(), budget: 0, free: true }, JSON.parse(localStorage.getItem('aiUsage') || '{}'));
let US = UZ(); // 這次（按開始到停止）
function usageAdd(x, provider) {
  const now = new Date(), day = now.toISOString().slice(0, 10), month = day.slice(0, 7);
  if (U.day !== day) { U.day = day; U.d = UZ(); }
  if (U.month !== month) { U.month = month; U.m = UZ(); }
  const c = provider === 'gemini' && U.free ? 0 : (x.cost || 0);
  for (const o of [US, U.d, U.m]) { o.inSec += x.inSec || 0; o.outSec += x.outSec || 0; o.cost += c; o.tokIn += x.tokIn || 0; o.tokOut += x.tokOut || 0; }
  clearTimeout(usageAdd.t); usageAdd.t = setTimeout(() => { localStorage.setItem('aiUsage', JSON.stringify(U)); renderUsage(); }, 500);
}
const fmtMin = (sec) => (sec / 60).toFixed(sec < 600 ? 1 : 0) + ' 分';
const fmtUsd = (v) => 'US$' + (v < 1 ? v.toFixed(3) : v.toFixed(2));
function renderUsage() {
  const chip = $('usageChip'); if (!chip) return;
  const on = S.engine === 'online';
  chip.classList.toggle('hidden', !on);
  if (!on) return;
  const left = U.budget > 0 ? U.budget - U.m.cost : null;
  const freeG = S.liveMode === 'gemini' && U.free;
  chip.textContent = `AI 用量：本次 ${fmtMin(US.inSec)}` + (freeG ? '（免費層）' : ` ≈ ${fmtUsd(US.cost)}`) + (left !== null && !freeG ? `｜本月剩 ${fmtUsd(Math.max(0, left))}` : '');
  chip.classList.toggle('warn', left !== null && left < U.budget * 0.1);
  const box = $('usageDetail'); if (!box) return;
  const row = (name, o) => `<tr><td>${name}</td><td>${fmtMin(o.inSec)}</td><td>${fmtMin(o.outSec)}</td><td>${o.tokIn || o.tokOut ? (o.tokIn + o.tokOut).toLocaleString() : '—'}</td><td>${freeG ? '免費' : fmtUsd(o.cost)}</td></tr>`;
  box.innerHTML = `<table class="utable"><tr><th></th><th>送出的聲音</th><th>AI 回傳的聲音</th><th>翻譯文字 token</th><th>估計費用</th></tr>${row('這次', US)}${row('今天', U.d)}${row('本月', U.m)}</table>` +
    (U.budget > 0 ? `<p class="small">每月預算 ${fmtUsd(U.budget)}，本月已用約 ${fmtUsd(U.m.cost)}，<b>剩約 ${fmtUsd(Math.max(0, U.budget - U.m.cost))}</b>${!freeG ? `（照這樣用，大約還能用 ${Math.max(0, Math.floor((U.budget - U.m.cost) / (U.m.inSec >= 60 ? U.m.cost / (U.m.inSec / 60) : (S.liveMode === 'openai' ? PRICE.oaAsr : PRICE.gemIn + PRICE.gemOut))))} 分鐘）` : ''}。</p>` : '<p class="small muted">設定每月預算後，會顯示還剩多少。</p>');
}

// 用量與額度設定
$('uBudget').value = U.budget || ''; $('uFree').checked = U.free;
$('uBudget').onchange = e => { U.budget = Math.max(0, Number(e.target.value) || 0); localStorage.setItem('aiUsage', JSON.stringify(U)); renderUsage(); };
$('uFree').onchange = e => { U.free = e.target.checked; localStorage.setItem('aiUsage', JSON.stringify(U)); renderUsage(); };
$('uReset').onclick = () => { if (!confirm('確定把今天和本月的用量紀錄歸零？（不影響實際帳單）')) return; U.d = UZ(); U.m = UZ(); US = UZ(); localStorage.setItem('aiUsage', JSON.stringify(U)); renderUsage(); };
$('usageChip').onclick = () => { $('advanced').open = true; dlg.showModal(); $('usageBox').scrollIntoView({ block: 'center' }); };
setTimeout(renderUsage, 0);

// ---------------- 線上即時口譯（像 Gemini Live）：邊說邊出原文與翻譯 ----------------
// Gemini 3.5 Live Translate：Google 專門做即時口譯的模型，聲音直接進模型，原文與譯文都是串流回來（有免費額度）
// OpenAI Realtime：gpt-live-transcribe 串流辨識 + GPT 翻譯
let liveSession = null;
const GEM_LANG = { 'zh-TW': 'zh-Hant', 'zh-CN': 'zh-Hans' };
const f32ToI16 = (f) => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const v = Math.max(-1, Math.min(1, f[i])); o[i] = v < 0 ? v * 0x8000 : v * 0x7fff; } return o; };
const b64 = (i16) => { const u8 = new Uint8Array(i16.buffer, i16.byteOffset, i16.byteLength); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const up24k = (x) => { const n = Math.floor(x.length * 1.5), o = new Float32Array(n); for (let i = 0; i < n; i++) { const p = i / 1.5, a = Math.floor(p), t = p - a; o[i] = (x[a] || 0) * (1 - t) + (x[Math.min(a + 1, x.length - 1)] || 0) * t; } return o; };
const wsText = async (d) => typeof d === 'string' ? d : await (d.text ? d.text() : new Response(d).text());
const GEMINI_WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

// Gemini 模型：預設「自動」＝用這把 Key 能用的最新 Live Translate 模型（每天重新檢查一次，Google 出新版會自動換上）
// 2026-12 最新：gemini-4-live-translate（Gemini 4 Live Translate，正式版）
const GEM_FALLBACK = ['gemini-4-live-translate', 'gemini-3.5-live-translate-preview'];
const gemVer = (id) => parseFloat((id.match(/gemini-(\d+(\.\d+)?)/) || [])[1] || 0);
const gemSort = (a, b) => (/translate/.test(b) - /translate/.test(a)) || (gemVer(b) - gemVer(a)) || (/preview|exp/.test(a) - /preview|exp/.test(b)) || a.localeCompare(b);
async function geminiListLive() {
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', { headers: { 'x-goog-api-key': S.geminiKey } });
  if (!r.ok) { const j = await r.json().catch(() => ({})); const e = new Error((r.status === 400 || r.status === 403 ? 'Gemini API Key 無效：' : 'Gemini 模型清單讀取失敗：') + (j.error?.message || r.status)); e.status = r.status; throw e; }
  const j = await r.json();
  return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('bidiGenerateContent') || /live/i.test(m.name))
    .map(m => m.name.replace(/^models\//, '')).filter(id => /live/i.test(id) && !/transcribe/i.test(id)).sort(gemSort);
}
async function geminiCandidates() {
  if (S.geminiPick) return [S.geminiPick];
  let list = [];
  if (S.geminiModels?.length && Date.now() - (S.geminiModelsAt || 0) < 864e5) list = S.geminiModels;
  else {
    try { list = await geminiListLive(); S.geminiModels = list; S.geminiModelsAt = Date.now(); save(); fillGeminiPicker(); }
    catch (e) { if (e.status === 400 || e.status === 403) throw e; }
  }
  const tr = list.filter(id => /translate/i.test(id));
  return [...new Set([...tr, ...GEM_FALLBACK])].sort(gemSort);
}
function fillGeminiPicker() {
  const sel = $('geminiModel'); if (!sel) return;
  const ids = [...new Set([...(S.geminiModels || []), ...GEM_FALLBACK, 'gemini-4-live'])].sort(gemSort);
  const name = (id) => id + (/translate/.test(id) ? '（即時口譯專用）' : '（通用 Live，用指令口譯）');
  sel.innerHTML = ''; const auto = document.createElement('option'); auto.value = ''; auto.textContent = '自動：用最新的 Live Translate 模型（建議）'; sel.appendChild(auto);
  for (const id of ids) { const o = document.createElement('option'); o.value = id; o.textContent = name(id); sel.appendChild(o); }
  sel.value = S.geminiPick || '';
}

// 一行一行的字幕：開始新的一行、更新、說完一句就存進逐字稿
function liveLineStore() {
  let cur = null, segBase = 1e6;
  const api = {
    get cur() { return cur; },
    begin() { cur = { seg: ++segBase, src: '', dst: '', at: new Date(), t: Date.now() }; return cur; },
    update() { if (cur) { cur.t = Date.now(); live = { src: cur.src.trim() || '…', dst: cur.dst.trim(), seg: cur.seg }; renderSubs(); } },
    finish() {
      if (!cur) return;
      const c = cur; cur = null;
      if (!c.src.trim() && !c.dst.trim()) { clearLive(c.seg); renderSubs(); return; }
      const e = addEntry(c.at); e.seg = c.seg; e.src = c.src.trim() || '（原文未提供）'; e.dst = c.dst.trim() || '…'; e.pending = false;
      clearLive(c.seg); renderEntry(e); renderSubs();
      return e;
    }
  };
  return api;
}

function startGeminiLive() {
  const lines = liveLineStore();
  const sess = { kind: 'gemini', ws: null, buf: [], bufLen: 0, closed: false, inside: !!S.gemInside, retries: 0, model: '', cands: [] };
  const setup = () => {
    const tl = GEM_LANG[S.dstLang] || L(S.dstLang).iso || 'en';
    const tr = { inputAudioTranscription: {}, outputAudioTranscription: {} };
    // 通用 Live 模型（例如 gemini-4-live）沒有 translationConfig，用系統指令要求只做同步口譯
    if (!/translate/i.test(sess.model)) return { setup: { model: 'models/' + sess.model, generationConfig: { responseModalities: ['AUDIO'] }, ...tr,
      systemInstruction: { parts: [{ text: `You are a professional simultaneous interpreter. Translate everything you hear into ${L(S.dstLang).name} (${S.dstLang}${S.dstLang === 'zh-TW' ? ', Traditional Chinese as used in Taiwan' : ''}). Speak ONLY the translation. Never answer questions, never add comments, never greet.` }] } } };
    const gen = { responseModalities: ['AUDIO'], translationConfig: { targetLanguageCode: tl, echoTargetLanguage: true } };
    // 實測（2026-12）：轉錄設定要放在 setup 最外層，translationConfig 放在 generationConfig 內。
    // 萬一 Google 之後改格式（回報 Unknown name），自動改用另一種寫法再試一次。
    return { setup: sess.inside ? { model: 'models/' + sess.model, generationConfig: { ...gen, ...tr } } : { model: 'models/' + sess.model, generationConfig: gen, ...tr } };
  };
  // 什麼時候算「一句結束」：模型回報 turnComplete、譯文出現句號且原文也停了，或 1.6 秒沒有新文字
  const endTimer = setInterval(() => {
    const c = lines.cur; if (!c) return;
    const idle = Date.now() - c.t;
    if (idle > 1600 || (idle > 500 && /[。！？.!?]\s*$/.test(c.dst) && c.dst.length > 8) || c.dst.length > 90) lines.finish();
  }, 200);
  const onMsg = (m) => {
    if (m.goAway) { reconnect(); return; }
    const sc = m.serverContent; if (!sc) return;
    // 計算 AI 回傳的聲音長度（24kHz、16-bit）＝ 輸出計費的依據
    for (const part of sc.modelTurn?.parts || []) { const d = part.inlineData?.data; if (d) { const sec = (d.length * 3 / 4) / 2 / 24000; usageAdd({ outSec: sec, cost: sec / 60 * PRICE.gemOut }, 'gemini'); } }
    const inT = sc.inputTranscription?.text, outT = sc.outputTranscription?.text;
    if (inT || outT) {
      const c = lines.cur || lines.begin();
      if (inT) c.src += inT;
      if (outT) c.dst += outT;
      lines.update();
    }
    if (sc.turnComplete) lines.finish();
  };
  const connect = () => new Promise((resolve, reject) => {
    const ws = new WebSocket(GEMINI_WS + '?key=' + encodeURIComponent(S.geminiKey));
    sess.ws = ws; let ready = false;
    const to = setTimeout(() => { if (!ready) { try { ws.close(); } catch {} reject(new Error('連不上 Gemini（逾時）')); } }, 15000);
    ws.onopen = () => ws.send(JSON.stringify(setup()));
    ws.onmessage = async (ev) => {
      let m; try { m = JSON.parse(await wsText(ev.data)); } catch { return; }
      if (m.setupComplete) { ready = true; clearTimeout(to); sess.retries = 0; resolve(); return; }
      onMsg(m);
    };
    ws.onclose = (ev) => {
      clearTimeout(to);
      if (!ready) {
        if (!sess.flipped && /unknown name|cannot find field/i.test(ev.reason)) { sess.flipped = true; sess.inside = !sess.inside; S.gemInside = sess.inside; save(); connect().then(resolve, reject); return; }
        // 這個模型不存在或這把 Key 不能用：自動改用下一個（較舊）的模型
        if (/not found|not supported|is not available|unsupported|invalid model|does not exist/i.test(ev.reason) && sess.cands.length) { sess.model = sess.cands.shift(); connect().then(resolve, reject); return; }
        reject(new Error(geminiErr(ev))); return;
      }
      if (!sess.closed && running) reconnect(ev);
    };
  });
  const reconnect = async (ev) => {
    if (sess.closed || sess.reconnecting) return;
    sess.reconnecting = true; lines.finish();
    try { if (sess.ws && sess.ws.readyState <= 1) sess.ws.close(); } catch {}
    while (!sess.closed && running && sess.retries < 5) {
      sess.retries++;
      try { await connect(); break; }
      catch (e) { status('Gemini 連線中斷，重新連線中…（' + e.message + '）', true); await new Promise(r => setTimeout(r, 800 * sess.retries)); }
    }
    sess.reconnecting = false;
    if (sess.retries >= 5 && running) status('Gemini 一直連不上：' + (ev ? geminiErr(ev) : ''), true);
    else if (running) status(liveStatusText());
  };
  sess.start = async () => { sess.cands = await geminiCandidates(); sess.model = sess.cands.shift(); await connect(); };
  sess.audio = (x) => {
    sess.buf.push(x); sess.bufLen += x.length;
    if (sess.bufLen < 1280) return; // 大約每 0.1 秒送一次
    const all = new Float32Array(sess.bufLen); let o = 0; for (const a of sess.buf) { all.set(a, o); o += a.length; }
    sess.buf = []; sess.bufLen = 0;
    if (sess.ws && sess.ws.readyState === 1) { sess.ws.send(JSON.stringify({ realtimeInput: { audio: { data: b64(f32ToI16(all)), mimeType: 'audio/pcm;rate=16000' } } })); const sec = all.length / 16000; usageAdd({ inSec: sec, cost: sec / 60 * PRICE.gemIn }, 'gemini'); }
  };
  sess.close = () => { sess.closed = true; clearInterval(endTimer); lines.finish(); try { sess.ws && sess.ws.close(); } catch {} };
  sess.label = () => 'Gemini 即時口譯（' + sess.model + '）';
  return sess;
}
function geminiErr(ev) {
  const r = ev.reason || '';
  if (/api key|API_KEY|permission|unauthenticated/i.test(r) || ev.code === 1008) return 'Gemini API Key 無效或沒有權限（' + r + '）';
  if (/not found|not supported/i.test(r)) return '這把 Key 不能使用即時口譯模型（' + r + '）';
  if (/quota|exhausted|rate/i.test(r)) return 'Gemini 額度用完或太頻繁，請稍後再試（' + r + '）';
  return 'Gemini 連線關閉（' + ev.code + (r ? '：' + r : '') + '）';
}

function startOpenAILive() {
  const sess = { kind: 'openai', ws: null, buf: [], bufLen: 0, closed: false, items: {}, order: [], models: [S.oaLiveModel || 'gpt-live-transcribe', 'gpt-realtime-whisper', 'gpt-4o-transcribe'], mi: 0 };
  let seg = 2e6;
  const item = (id) => sess.items[id] || (sess.items[id] = { seg: ++seg, src: '', at: new Date(), trBusy: false, trLen: 0, dst: '' });
  // 說話中：原文一出來就顯示；每多 4 個字以上就在背景翻一次（同一時間只翻一個），翻好就更新
  const liveTranslate = async (it) => {
    if (it.trBusy || it.done) return;
    const words = it.src.trim().split(/\s+/).length;
    if (words - it.trLen < 4 && !/[,.?!，。？！]\s*$/.test(it.src)) return;
    it.trBusy = true; it.trLen = words; const txt = it.src;
    try { const d = await translateOnline(txt, S.srcLang, S.dstLang); if (!it.done && live && live.seg === it.seg) { it.dst = d; live.dst = d; renderSubs(); } }
    catch {} finally { it.trBusy = false; if (!it.done && it.src !== txt) liveTranslate(it); }
  };
  const session = () => ({ type: 'session.update', session: { type: 'transcription', audio: { input: { format: { type: 'audio/pcm', rate: 24000 }, transcription: { model: sess.models[sess.mi], ...(L(S.srcLang).iso ? { languages: [L(S.srcLang).iso] } : {}), ...(sess.models[sess.mi] === 'gpt-live-transcribe' ? { delay: 'low' } : {}), ...(S.vocab ? { prompt: S.vocab } : {}) }, turn_detection: null } } } });
  const connect = () => new Promise((resolve, reject) => {
    if (!S.apiKey || !baseUrl() || new URL(baseUrl()).origin !== 'https://api.openai.com') {
      reject(new Error('請重新選擇 OpenAI 並輸入對應金鑰'));
      return;
    }
    const ws = new WebSocket('wss://api.openai.com/v1/realtime?intent=transcription', ['realtime', 'openai-insecure-api-key.' + S.apiKey]);
    sess.ws = ws; let ready = false;
    const to = setTimeout(() => { if (!ready) { try { ws.close(); } catch {} reject(new Error('連不上 OpenAI Realtime（逾時）')); } }, 15000);
    ws.onopen = () => ws.send(JSON.stringify(session()));
    ws.onmessage = async (ev) => {
      let m; try { m = JSON.parse(await wsText(ev.data)); } catch { return; }
      if (m.type === 'session.updated' || m.type === 'transcription_session.updated') { if (!ready) { ready = true; clearTimeout(to); resolve(); } return; }
      if (m.type === 'error') {
        const msg = m.error?.message || 'error';
        if (!ready && /model/i.test(msg) && sess.mi < sess.models.length - 1) { sess.mi++; ws.send(JSON.stringify(session())); return; }
        if (!ready) { clearTimeout(to); reject(new Error(msg)); try { ws.close(); } catch {} return; }
        status('OpenAI：' + msg, true); return;
      }
      if (m.type === 'conversation.item.input_audio_transcription.delta') {
        const it = item(m.item_id); it.src += m.delta || '';
        live = { src: it.src.trim(), dst: it.dst || '…', seg: it.seg }; renderSubs(); liveTranslate(it);
      } else if (m.type === 'conversation.item.input_audio_transcription.completed') {
        const it = item(m.item_id); it.done = true; const src = (m.transcript || it.src).trim();
        if (!src || HALLU.some(r => r.test(src))) { clearLive(it.seg); renderSubs(); return; }
        const e = addEntry(it.at); e.seg = it.seg; e.src = src; e.liveDst = it.dst; clearLive(it.seg); renderEntry(e); renderSubs();
        translateOnline(src, S.srcLang, S.dstLang).then(d => { e.dst = d; }).catch(err => { e.dst = '（翻譯失敗：' + err.message + '）'; }).finally(() => { e.pending = false; renderEntry(e); renderSubs(); });
      } else if (m.type === 'conversation.item.input_audio_transcription.failed') {
        console.warn('transcription failed', m);
      }
    };
    ws.onclose = (ev) => { clearTimeout(to); if (!ready) reject(new Error('OpenAI 拒絕連線（' + ev.code + (ev.reason ? '：' + ev.reason : '，請確認 API Key 正確') + '）')); else if (!sess.closed && running) { status('OpenAI 連線中斷，重新連線中…', true); setTimeout(() => connect().then(() => status(liveStatusText())).catch(e => status(e.message, true)), 800); } };
  });
  sess.start = async () => {
    if (!S.llmModel) { await checkModels(); }
    if (!S.llmModel) throw new Error('這把 Key 沒有可用的翻譯模型');
    await connect();
  };
  sess.audio = (x) => {
    sess.buf.push(x); sess.bufLen += x.length;
    if (sess.bufLen < 1280) return;
    const all = new Float32Array(sess.bufLen); let o = 0; for (const a of sess.buf) { all.set(a, o); o += a.length; }
    sess.buf = []; sess.bufLen = 0;
    if (sess.ws && sess.ws.readyState === 1) { sess.ws.send(JSON.stringify({ type: 'input_audio_buffer.append', audio: b64(f32ToI16(up24k(all))) })); const sec = all.length / 16000; usageAdd({ inSec: sec, cost: sec / 60 * PRICE.oaAsr }, 'openai'); }
  };
  sess.commit = () => { if (sess.ws && sess.ws.readyState === 1) { sess.audio(new Float32Array(1600)); sess.ws.send(JSON.stringify({ type: 'input_audio_buffer.commit' })); } };
  sess.close = () => { sess.closed = true; try { sess.commit(); } catch {} setTimeout(() => { try { sess.ws && sess.ws.close(); } catch {} }, 3000); };
  sess.label = () => 'OpenAI 即時（' + sess.models[sess.mi] + ' + ' + S.llmModel + '）';
  return sess;
}
const useLive = () => S.engine === 'online' && ((S.liveMode === 'gemini' && S.geminiKey) || (S.liveMode === 'openai' && S.apiKey && baseUrl() && new URL(baseUrl()).origin === 'https://api.openai.com'));
const liveStatusText = () => `即時口譯中：${liveSession ? liveSession.label() : ''}… ${L(S.srcLang).name} → ${L(S.dstLang).name}`;

// ---------------- 逐字稿 ----------------
let entries = []; let startedAt = null;
const lastSourceText = () => entries.filter(e => e.src).slice(-1)[0]?.src || '';
const fmtTime = d => d.toTimeString().slice(0, 8);
function addEntry(at) {
  const e = { at, src: '', dst: '辨識中…', pending: true, el: document.createElement('div') };
  e.el.className = 'seg-item'; entries.push(e); $('transcript').appendChild(e.el); renderEntry(e); return e;
}
function removeEntry(e) { e.el.remove(); entries = entries.filter(x => x !== e); }
function renderEntry(e) {
  e.el.innerHTML = '<span class="t"></span><span class="s"></span><span class="d"></span>';
  e.el.querySelector('.t').textContent = fmtTime(e.at);
  e.el.querySelector('.s').textContent = twSrc(e.src);
  const d = e.el.querySelector('.d'); d.textContent = twDst(e.dst); d.classList.toggle('pending', e.pending);
  const box = $('transcript'); box.scrollTop = box.scrollHeight;
}
$('btnClear').onclick = () => { if (confirmClear()) { entries = []; $('transcript').innerHTML = ''; } };
function confirmClear() { return entries.length === 0 || window.confirm('確定清除目前的逐字稿？'); }

function transcriptText() {
  const head = `AI 即時翻譯逐字稿\n日期：${(startedAt || new Date()).toLocaleString()}\n${L(S.srcLang).name} → ${L(S.dstLang).name}\n\n`;
  return head + entries.filter(e => e.src).map(e => `[${fmtTime(e.at)}]\n${twSrc(e.src)}\n${twDst(e.dst)}\n`).join('\n');
}
async function saveText(name, text) {
  if (desktop) { const p = await desktop.saveText(name, text); if (p) status('已儲存：' + p); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
$('btnSaveTxt').onclick = () => saveText(`逐字稿-${stamp()}.txt`, transcriptText());
$('btnSaveAll').onclick = () => saveText(`逐字稿與摘要-${stamp()}.txt`, transcriptText() + '\n\n==== AI 整理分析 ====\n' + $('summary').textContent);

// ---------------- AI 整理分析 ----------------
async function summarize() {
  const body = entries.filter(e => e.src).map(e => `[${fmtTime(e.at)}] ${e.src}`).join('\n');
  if (!body) { $('summary').textContent = '目前還沒有逐字稿內容。'; return; }
  const useLlm = S.llmModel && (S.apiKey || /localhost/.test(baseUrl())) && (S.engine === 'online' || S.localSummaryOnline);
  if (!useLlm) { await summarizeBuiltIn(body); return; }
  $('summary').textContent = 'AI 整理中…';
  const sys = `你是專業的會議記錄整理助理。請用${L(S.dstLang).name}整理以下逐字稿，格式：\n【主題】一句話\n【重點摘要】條列\n【決議事項】條列（沒有就寫「無」）\n【待辦事項】條列，含負責人與期限（逐字稿沒提到就寫「未提及」）\n【關鍵詞】\n不要編造逐字稿沒有的內容。`;
  try { $('summary').textContent = twDst(await chat([{ role: 'system', content: sys + (S.dstLang === 'zh-TW' ? '\n一律使用繁體中文（台灣用語），不可出現簡體字。' : '') }, { role: 'user', content: body.slice(-60000) }], S.llmModel)); $('summary').classList.remove('muted'); }
  catch (e) { $('summary').textContent = '摘要失敗：' + e.message; }
}
// 免 Key 摘要：Chrome 內建 AI（Summarizer API，Gemini Nano 在本機執行）
async function summarizeBuiltIn(body) {
  const out = $('summary');
  if (!('Summarizer' in self)) { out.textContent = '免 Key 摘要需要較新版的 Chrome（內建 AI 摘要功能）。也可以在設定裡接本機 Ollama 或輸入 API Key。'; return; }
  try {
    out.textContent = '使用 Chrome 內建 AI 整理中（第一次會下載模型）…';
    const sm = await Summarizer.create({ type: 'key-points', format: 'plain-text', length: 'long', outputLanguage: 'en',
      monitor(m) { m.addEventListener('downloadprogress', e => { out.textContent = `下載 Chrome 內建 AI 模型 ${Math.round(e.loaded * 100)}%…`; }); } });
    const textForSum = entries.filter(e => e.src).map(e => e.src).join('\n').slice(-12000);
    const en = await sm.summarize(textForSum, { context: 'Meeting or lecture transcript.' });
    out.textContent = '【重點摘要】（Chrome 內建 AI）\n' + twDst(S.dstLang === 'en' ? en : await translateLocal(en, 'en', S.dstLang).catch(() => en));
    out.classList.remove('muted');
  } catch (e) { out.textContent = '內建 AI 摘要失敗：' + e.message + '。可以在設定裡接本機 Ollama 或輸入 API Key。'; }
}
$('btnSummary').onclick = summarize;
setInterval(() => { if ($('autoSummary').checked && running) summarize(); }, 120000);

// ---------------- 字幕：頁面內、桌面浮動（Electron）、瀏覽器子母畫面 ----------------
let pipWin = null;
$('subPos').value = S.subPos; $('subSize').value = S.subSize; $('subSizeVal').textContent = S.subSize; $('subShowSrc').checked = S.subShowSrc;
function applySubCfg() {
  $('subSizeVal').textContent = S.subSize; save();
  for (const ps of [$('pageSub'), $('previewSubA')]) { ps.classList.toggle('top', S.subPos === 'top'); ps.querySelector('.d').style.fontSize = Math.round(S.subSize * 0.7) + 'px'; ps.querySelector('.s').style.display = S.subShowSrc ? '' : 'none'; }
  if (desktop) desktop.setOverlay({ position: S.subPos, fontSize: S.subSize, showSource: S.subShowSrc, visible: true });
  if (pipWin) stylePip();
}
const subVertical = () => S.subPos === 'left' || S.subPos === 'right';
const pipSize = () => subVertical() ? { width: Math.round(screen.availWidth * 0.25), height: Math.round(screen.availHeight * 0.9) } : { width: Math.round(screen.availWidth * 0.8), height: Math.round(S.subSize * 5.2 + 40) };
$('tSubPos').value = S.subPos;
$('tSubPos').onchange = e => { $('subPos').value = e.target.value; $('subPos').dispatchEvent(new Event('change')); };
$('subPos').addEventListener('change', () => { $('tSubPos').value = S.subPos; });
$('subPos').onchange = async e => {
  const wasV = subVertical(); S.subPos = e.target.value; applySubCfg();
  // 橫式 ↔ 直式：浮動視窗重新開一次（換成新的大小）
  if (pipWin && wasV !== subVertical()) { try { pipWin.close(); } catch {} pipWin = null; await openPip().catch(() => {}); }
  else if (pipWin) renderSubs();
};
$('subSize').oninput = e => { S.subSize = Number(e.target.value); applySubCfg(); };
$('subShowSrc').onchange = e => { S.subShowSrc = e.target.checked; applySubCfg(); };
applySubCfg();

// 字幕：最多兩行。上面一行是「上一句」（已翻好，留著讓人看完），下面一行是「現在這句」。
// 新的一句開始時，舊句子往上移，不會被直接清掉。
function subRows() {
  const rows = entries.filter(e => e.src).slice(-2).map(e => ({ src: e.src, dst: e.pending ? (e.liveDst || '…') : e.dst, pending: e.pending }));
  // 上一句如果還在翻譯，先顯示它的原文，不會只看到「…」
  rows.forEach((r, i) => { if (r.dst === '…' && (i < rows.length - 1 || (live && live.src))) r.dst = r.src; });
  if (live && live.src) rows.push({ src: live.src, dst: live.dst || '…', pending: true });
  return rows.slice(-2).map(r => ({ ...r, src: twSrc(r.src), dst: r.dst === r.src ? twSrc(r.dst) : twDst(r.dst) }));
}
// 直式（左／右）字幕：盡量列出之前的句子，最新的在最下面，舊的往上捲
function subHistory(n = 60) {
  const rows = entries.filter(e => e.src).slice(-n).map(e => ({ src: e.src, dst: e.pending ? (e.liveDst || e.src) : e.dst, live: false }));
  if (live && live.src) rows.push({ src: live.src, dst: live.dst || '…', live: true });
  return rows.map(r => ({ ...r, src: twSrc(r.src), dst: r.dst === r.src ? twSrc(r.dst) : twDst(r.dst) }));
}
function renderPipList() {
  const d = pipWin.document, list = d.getElementById('list'); if (!list) return;
  const rows = subHistory();
  const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  list.replaceChildren(...rows.map((r, i) => {
    const it = d.createElement('div'); it.className = 'it' + (r.live ? ' live' : '') + (i < rows.length - 2 ? ' old' : '');
    if (S.subShowSrc) { const a = d.createElement('div'); a.className = 'src'; a.textContent = r.src; it.appendChild(a); }
    const b = d.createElement('div'); b.className = 'dst'; b.textContent = r.dst; it.appendChild(b); return it;
  }));
  if (atBottom || !list.dataset.touched) list.scrollTop = list.scrollHeight;
}
function renderSubs() {
  const rows = subRows();
  const last = rows[rows.length - 1] || { src: '', dst: '' }, prev = rows.length > 1 ? rows[0] : null;
  for (const ps of [$('pageSub'), $('previewSubA'), $('sSub'), $('vSub'), $('vFsSub')]) {
    ps.style.display = /^(sSub|vSub|vFsSub)$/.test(ps.id) ? '' : 'block';
    let pv = ps.querySelector('.p');
    if (!pv) { pv = document.createElement('div'); pv.className = 'p'; ps.insertBefore(pv, ps.firstChild); }
    pv.textContent = prev ? prev.dst : '';
    ps.querySelector('.s').textContent = last.src; ps.querySelector('.d').textContent = last.dst;
  }
  if (desktop) desktop.sendSubtitle({ source: S.subShowSrc ? last.src : '', text: last.dst, previous: prev ? prev.dst : '', history: subVertical() ? subHistory(40).map(r => ({ src: S.subShowSrc ? r.src : '', dst: r.dst, live: r.live })) : null });
  if (pipWin && subVertical()) renderPipList();
  else if (pipWin) {
    const d = pipWin.document;
    d.getElementById('p').textContent = prev ? prev.dst : '';
    d.getElementById('ps').textContent = prev && S.subShowSrc ? prev.src : '';
    d.getElementById('s').textContent = S.subShowSrc ? last.src : '';
    d.getElementById('d').textContent = last.dst;
  }
}
function stylePip() {
  const d = pipWin.document;
  const st = d.getElementById('vst'); if (st) st.textContent = `.it .dst{font-size:${Math.round(S.subSize * 0.75)}px}.it .src{font-size:${Math.max(12, Math.round(S.subSize * 0.42))}px}`;
  if (subVertical()) return;
  d.getElementById('w').style.alignItems = S.subPos === 'top' ? 'flex-start' : 'flex-end';
  d.getElementById('d').style.fontSize = S.subSize + 'px';
  d.getElementById('p').style.fontSize = Math.round(S.subSize * 0.72) + 'px';
  for (const k of ['s', 'ps']) d.getElementById(k).style.fontSize = Math.max(12, Math.round(S.subSize * 0.45)) + 'px';
}
$('btnFloat').onclick = async () => {
  if (desktop) { desktop.setOverlay({ visible: true }); status('桌面浮動字幕已開啟（永遠在最上層、滑鼠可穿透）。'); return; }
  if (!('documentPictureInPicture' in window)) { status('這個瀏覽器不支援浮動視窗，請用 Chrome 或 Edge，或改用桌面版。', true); return; }
  await openPip();
};
// 浮動字幕視窗上的小工具列：開始／停止、關閉（不必切回主視窗）
function pipChrome() {
  const d = pipWin.document, bar = d.createElement('div');
  bar.id = 'pbar';
  bar.innerHTML = '<style>#pbar{position:fixed;top:4px;right:6px;display:flex;gap:4px;z-index:9;opacity:.35;transition:opacity .15s}#pbar:hover,#pbar.rec{opacity:1}#pbar button{font:600 12px Noto Sans TC,Microsoft JhengHei,sans-serif;border:0;border-radius:999px;padding:3px 10px;cursor:pointer;background:#4C8DFF;color:#0F1115}#pbar button.rec{background:#E5484D;color:#fff}#pbar button.x{background:#333;color:#ddd}</style><button id="pStart"></button><button class="x" id="pClose" title="關閉浮動字幕">✕</button>';
  d.body.appendChild(bar);
  const sync = () => { const b = d.getElementById('pStart'); if (!b) return; b.textContent = $('btnStart').textContent; const r = $('btnStart').classList.contains('rec'); b.classList.toggle('rec', r); bar.classList.toggle('rec', !r); b.disabled = $('btnStart').disabled; };
  sync(); const mo = new MutationObserver(sync); mo.observe($('btnStart'), { childList: true, characterData: true, subtree: true, attributes: true });
  d.getElementById('pStart').onclick = () => $('btnStart').click();
  d.getElementById('pClose').onclick = () => pipWin && pipWin.close();
  document.body.classList.add('pip-on');
  pipWin.addEventListener('pagehide', () => { pipWin = null; mo.disconnect(); document.body.classList.remove('pip-on'); });
}
async function openPip() {
  pipWin = await documentPictureInPicture.requestWindow(pipSize());
  if (subVertical()) {
    pipWin.document.body.innerHTML = '<style id="vst"></style><style>html,body{margin:0;height:100%;background:#111;font-family:Noto Sans TC,Microsoft JhengHei,PingFang TC,sans-serif}#list{position:fixed;inset:0 0 4px 0;overflow-y:auto;padding:10px 14px;box-sizing:border-box;display:flex;flex-direction:column;gap:12px}#list::before{content:"";flex:1 0 0}.it .src{color:#aeb4bb;line-height:1.35}.it .dst{color:#fff;font-weight:700;line-height:1.35}.it.old{opacity:.62}.it.live .dst{color:#FDE68A}</style><div id="list"><div class="it"><div class="dst">AI 即時翻譯字幕</div></div></div><div style="position:fixed;left:0;right:0;bottom:0;height:4px;background:#333"><div id="lvl" style="height:100%;width:0;background:#4ADE80;transition:width .1s"></div></div>';
    const list = pipWin.document.getElementById('list');
    list.addEventListener('wheel', () => { list.dataset.touched = '1'; }); // 使用者往上捲看舊句子時，不強制跳回最下面（捲回底部後恢復自動捲動）
    stylePip(); renderPipList();
    pipChrome();
    status(`直式浮動字幕已開啟：把它拖到螢幕${S.subPos === 'left' ? '左' : '右'}邊（約佔 25% 寬），會一直浮在所有程式上方，舊句子往上捲。`);
    return;
  }
  pipWin.document.body.innerHTML = '<div id="w" style="position:fixed;inset:0;display:flex;justify-content:center;background:#111;font-family:Noto Sans TC,Microsoft JhengHei,PingFang TC,sans-serif"><div style="text-align:center;padding:6px 16px 10px"><div id="ps" style="color:#cfd3d8;opacity:.6"></div><div id="p" style="color:#fff;opacity:.6;font-weight:600;line-height:1.3;margin-bottom:6px"></div><div id="s" style="color:#cfd3d8"></div><div id="d" style="color:#fff;font-weight:700;line-height:1.35">AI 即時翻譯字幕</div></div><div style="position:fixed;left:0;right:0;bottom:0;height:4px;background:#333"><div id="lvl" style="height:100%;width:0;background:#4ADE80;transition:width .1s"></div></div></div>';
  pipWin.document.body.style.margin = '0';
  stylePip(); pipChrome();
  status('浮動字幕已開啟，會一直浮在 PPT／PDF 上面；把它拖到螢幕最下方（或最上方）即可。');
}

// ---------------- 介面切換（三種：工作台 / 簡易 / 控制中心） ----------------
// 2026-12 整理：舊的「B 極簡工具列」併入「簡易」（桌面版的簡易模式會縮成一列浮動工具列），舊的「C 工作台」併入「工作台」
const LAYOUT_NAME = { v: '工作台', s: '簡易', a: '控制中心' };
const LAYOUT_ALIAS = { b: 's', c: 'v' };
let prevLayout = 'v';
function setLayout(k) {
  k = LAYOUT_ALIAS[k] || (LAYOUT_NAME[k] ? k : 'v');
  const wasMini = document.body.classList.contains('mini');
  if (S.layout !== 's') prevLayout = S.layout;
  S.layout = k; save();
  document.body.classList.toggle('layout-a', k === 'a');
  document.body.classList.toggle('layout-s', k === 's');
  document.body.classList.toggle('layout-v', k === 'v');
  if (k === 'v') document.querySelector('.tabs button[data-tab="view"]').click();
  const mini = k === 's' && !!desktop; // 桌面版簡易模式：主視窗縮成一列、永遠在最上層
  document.body.classList.toggle('mini', mini);
  $('btnLayout').textContent = '介面：' + LAYOUT_NAME[k];
  $('btnExpand').classList.toggle('hidden', !mini);
  document.querySelectorAll('.lay').forEach(b => b.classList.toggle('cur', b.dataset.layout === k));
  // 字幕設定：控制中心放在卡片裡，簡易模式放在簡易區，工作台放在左欄下方（字幕位置另外在最上方工具列，所有介面都看得到）
  if (desktop && mini !== wasMini) desktop.setMini(mini);
  if (k === 'a') refreshA();
  if (k === 's' && !running) status('簡易模式：選好語言按「● 開始」，字幕會出現在浮動視窗，永遠在所有程式最上方（可拖曳、可調大小）。');
}
$('btnLayout').onclick = () => $('dlgLayout').showModal();
$('btnExpand').onclick = () => setLayout(prevLayout === 's' ? 'v' : prevLayout);
document.querySelectorAll('.lay').forEach(b => b.onclick = () => { setLayout(b.dataset.layout); $('dlgLayout').close(); });

function refreshA() {
  $('aEngine').innerHTML = S.engine === 'online'
    ? `引擎：線上 AI（${esc(baseUrl())}）<br>語音模型：<b>${esc(S.asrModel || '尚未檢查')}</b><br>翻譯模型：<b>${esc(S.llmModel || '尚未檢查')}</b>`
    : `引擎：免費・免 Key<br>語音模型：<b>${esc((S.localAsr || '').split('/')[1] || '')}</b><br>翻譯模型：<b>Chrome 內建翻譯／${esc(S.localMt.split('/')[1])}</b>`;
}
$('aShare').onclick = async () => {
  try {
    if (displayStream && displayStream.active) { displayStream.getTracks().forEach(t => t.stop()); displayStream = null; }
    const ds = await getDisplayStream();
    const hasAudio = ds.getAudioTracks().length > 0;
    if (hasAudio && S.audioSrc === 'mic') { $('audioSrc').value = 'display'; $('audioSrc').dispatchEvent(new Event('change')); }
    $('aShareHint').textContent = hasAudio ? '✓ 已分享畫面與聲音。按「● 開始」就會翻譯，字幕在畫面正下方。' : '已分享畫面，但沒有聲音：要翻譯影片或會議，請重新分享並選「Chrome 分頁」，勾選「分享分頁音訊」。';
    $('aShare').textContent = '🖥 換一個畫面';
    ds.getVideoTracks()[0].addEventListener('ended', () => { $('aShare').textContent = '🖥 分享畫面／分頁'; });
  } catch (e) { status('無法分享畫面：' + e.message, true); }
};
$('aStart').onclick = () => $('btnStart').click();
new MutationObserver(() => { $('aStart').textContent = $('btnStart').textContent; $('aStart').classList.toggle('rec', $('btnStart').classList.contains('rec')); $('aStart').disabled = $('btnStart').disabled; })
  .observe($('btnStart'), { childList: true, characterData: true, subtree: true, attributes: true });
$('aCheck').onclick = async () => { await checkModels(); $('aResult').innerHTML = $('connResult').innerHTML; refreshA(); };
$('aTest').onclick = async () => { $('aResult').textContent = '測試中…'; await $('btnTestConn').onclick(); $('aResult').innerHTML = $('connResult').innerHTML; refreshA(); };
$('aOpen').onclick = () => { $('advanced').open = true; dlg.showModal(); };
dlg.addEventListener('close', refreshA);

// 簡易模式的控制項（和上方的語言選單同步）
fillSelect($('sSrc'), LANGS.map(l => ({ value: l.id, label: l.name })), S.srcLang);
fillSelect($('sDst'), LANGS.filter(l => l.id !== 'auto').map(l => ({ value: l.id, label: l.name })), S.dstLang);
$('sSrc').onchange = e => { S.srcLang = $('srcLang').value = e.target.value; save(); vLangText(); };
$('sDst').onchange = e => { S.dstLang = $('dstLang').value = e.target.value; save(); vLangText(); };
$('srcLang').addEventListener('change', e => { $('sSrc').value = e.target.value; });
$('dstLang').addEventListener('change', e => { $('sDst').value = e.target.value; });
$('sStart').onclick = () => $('btnStart').click();
new MutationObserver(() => { $('sStart').textContent = $('btnStart').textContent.replace('開始', '開始翻譯'); $('sStart').classList.toggle('rec', $('btnStart').classList.contains('rec')); $('sStart').disabled = $('btnStart').disabled; })
  .observe($('btnStart'), { childList: true, characterData: true, subtree: true, attributes: true });
$('sAdvanced').onclick = () => setLayout('v');
$('sSwap').onclick = swapLangs;
$('btnPip').onclick = () => $('btnFloat').click();

// ---------------- 左右大小拖曳 ----------------
const layoutEl = document.querySelector('.layout'), splitter = $('splitter');
function setLeftW(p) { S.leftW = Math.max(25, Math.min(80, p)); layoutEl.style.setProperty('--leftW', S.leftW + '%'); save(); }
setLeftW(S.leftW);
splitter.addEventListener('pointerdown', (e) => {
  splitter.setPointerCapture(e.pointerId); splitter.classList.add('drag'); document.body.classList.add('dragging');
  const move = (ev) => { const r = layoutEl.getBoundingClientRect(); setLeftW((ev.clientX - r.left - 20) / (r.width - 40) * 100); };
  const up = () => { splitter.classList.remove('drag'); document.body.classList.remove('dragging'); splitter.removeEventListener('pointermove', move); splitter.removeEventListener('pointerup', up); };
  splitter.addEventListener('pointermove', move); splitter.addEventListener('pointerup', up);
});
splitter.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') setLeftW(S.leftW - 3); if (e.key === 'ArrowRight') setLeftW(S.leftW + 3); });

// ---------------- 螢幕文字翻譯 ----------------
let tesseract = null;
$('btnOcr').onclick = async () => {
  const out = $('ocrOut'); out.classList.remove('hidden');
  try {
    const ds = await getDisplayStream(); const v = $('screenVideo');
    if (!v.videoWidth) await new Promise(r => v.onloadedmetadata = r);
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
    out.textContent = '辨識畫面文字中…';
    if (S.engine === 'online') {
      if (!S.visionModel) throw new Error('沒有可讀圖片的模型，請到設定檢查模型，或切換本機模式。');
      const text = await chat([{ role: 'user', content: [
        { type: 'text', text: `請讀出這張螢幕截圖中主要內容區的文字（忽略選單、工具列），並翻譯成${L(S.dstLang).name}。格式：每段先寫原文，下一行寫譯文。` },
        { type: 'image_url', image_url: { url: c.toDataURL('image/jpeg', 0.85) } }] }], S.visionModel);
      out.innerHTML = ''; const p = document.createElement('div'); p.style.whiteSpace = 'pre-wrap'; p.textContent = text; out.appendChild(p);
    } else {
      tesseract = tesseract || await import(CDN.tesseract);
      const T = tesseract.default || tesseract;
      const lang = S.srcLang === 'auto' ? 'eng+chi_tra+jpn' : L(S.srcLang).ocr;
      const r = await T.recognize(c, lang);
      const paras = r.data.text.split(/\n\s*\n/).map(s => s.replace(/\n/g, ' ').trim()).filter(Boolean);
      out.innerHTML = '';
      for (const para of paras) {
        const row = document.createElement('div'); row.className = 'docpage';
        row.innerHTML = '<div class="s"></div><div class="d">翻譯中…</div>'; row.querySelector('.s').textContent = para; out.appendChild(row);
        row.querySelector('.d').textContent = await translateLocal(para, S.srcLang, S.dstLang);
      }
    }
  } catch (e) { out.textContent = '失敗：' + e.message; }
};

// ---------------- 簡報檢視：左邊看 PDF／PPT（Page Up／Page Down 翻頁），右邊即時翻譯 ----------------
const V = { kind: '', pdf: null, slides: [], page: 1, n: 0, zoom: 1, w: 0, h: 0, token: 0 };
const EMU_W = 960; // PPT 投影片以 960px 寬排版，再縮放到視窗大小
async function vOpen(f) {
  if (!f) return;
  $('vName').textContent = f.name; $('vHint').classList.remove('hidden'); $('vHint').textContent = '開啟中…';
  try {
    const buf = await f.arrayBuffer();
    if (/\.pdf$/i.test(f.name)) {
      const pdfjs = await import(CDN.pdfjs); pdfjs.GlobalWorkerOptions.workerSrc = CDN.pdfWorker;
      V.pdf = await pdfjs.getDocument({ data: buf }).promise; V.kind = 'pdf'; V.n = V.pdf.numPages;
    } else if (/\.pptx$/i.test(f.name)) {
      V.slides.forEach(sl => sl.urls.forEach(u => URL.revokeObjectURL(u)));
      V.slides = await parsePptx(buf); V.kind = 'pptx'; V.n = V.slides.length; V.pdf = null;
    } else throw new Error('只支援 .pdf 和 .pptx（舊版 .ppt 請先在 PowerPoint 另存為 .pptx 或 PDF）');
    if (!V.n) throw new Error('檔案裡沒有頁面');
    V.page = 1; V.zoom = 1; $('vHint').classList.add('hidden');
    await vRender(); $('vStage').focus();
  } catch (e) { $('vHint').textContent = '開啟失敗：' + e.message; V.kind = ''; V.n = 0; vButtons(); }
}
function vButtons() {
  $('vPage').textContent = V.n ? `${V.page} / ${V.n}` : '— / —';
  $('vPrev').disabled = !V.n || V.page <= 1; $('vNext').disabled = !V.n || V.page >= V.n;
  $('vZoomVal').textContent = Math.round(V.zoom * 100) + '%';
}
// 「100%」＝整頁剛好塞進視窗（不裁切）；放大縮小以這個為基準，放大後可以捲動
function vFit(pw, ph) {
  const st = $('vStage'); const W = st.clientWidth - 16, H = st.clientHeight - 16;
  return Math.max(0.05, Math.min(W / pw, H / ph)) * V.zoom;
}
async function vRender() {
  vButtons(); if (!V.n) return;
  const my = ++V.token;
  if (V.kind === 'pdf') {
    const pg = await V.pdf.getPage(V.page); if (my !== V.token) return;
    const vp1 = pg.getViewport({ scale: 1 });
    const sc = vFit(vp1.width, vp1.height), dpr = window.devicePixelRatio || 1;
    const vp = pg.getViewport({ scale: sc * dpr });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    c.style.width = Math.round(vp1.width * sc) + 'px'; c.style.height = Math.round(vp1.height * sc) + 'px';
    await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; if (my !== V.token) return;
    c.id = 'vCanvas'; $('vCanvas').replaceWith(c); $('vSlide').classList.add('hidden');
    $('vInner').style.width = c.style.width; $('vInner').style.height = c.style.height;
  } else {
    const sl = V.slides[V.page - 1], box = $('vSlide');
    const sc = vFit(EMU_W, V.slideH);
    box.replaceChildren(sl.node.cloneNode(true)); box.style.width = EMU_W + 'px'; box.style.height = V.slideH + 'px';
    box.style.background = sl.bg || '#fff'; box.style.transform = `scale(${sc})`; box.classList.remove('hidden'); $('vCanvas').classList.add('hidden');
    $('vInner').style.width = Math.round(EMU_W * sc) + 'px'; $('vInner').style.height = Math.round(V.slideH * sc) + 'px';
  }
}
const vGo = (d) => { if (!V.n) return; const p = Math.min(V.n, Math.max(1, V.page + d)); if (p !== V.page) { V.page = p; vRender(); $('vStage').scrollTop = 0; } };
const vZoom = (z) => { V.zoom = Math.min(5, Math.max(0.25, z)); vRender(); };
$('vFile').onchange = e => vOpen(e.target.files[0]);
$('vPrev').onclick = () => vGo(-1); $('vNext').onclick = () => vGo(1);
$('vZoomIn').onclick = () => vZoom(V.zoom * 1.25); $('vZoomOut').onclick = () => vZoom(V.zoom / 1.25); $('vZoomFit').onclick = () => vZoom(1);
$('vFull').onclick = () => { const st = $('vStage'); if (document.fullscreenElement) document.exitFullscreen(); else st.requestFullscreen().then(() => setTimeout(vRender, 100)).catch(() => {}); };
document.addEventListener('fullscreenchange', () => setTimeout(vRender, 100));
$('vStage').addEventListener('wheel', e => { if (e.ctrlKey && V.n) { e.preventDefault(); vZoom(V.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); } }, { passive: false });
['dragenter', 'dragover'].forEach(t => $('vStage').addEventListener(t, e => { e.preventDefault(); $('vStage').classList.add('drag'); }));
['dragleave', 'drop'].forEach(t => $('vStage').addEventListener(t, e => { e.preventDefault(); $('vStage').classList.remove('drag'); }));
$('vStage').addEventListener('drop', e => vOpen(e.dataTransfer.files[0]));
// 鍵盤與簡報筆：Page Up／Page Down、方向鍵、空白鍵
document.addEventListener('keydown', e => {
  if (!V.n || !$('tab-view').classList.contains('active') || document.querySelector('dialog[open]')) return;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.target.isContentEditable || e.target.id === 'splitter') return;
  const k = e.key;
  if (k === 'PageDown' || k === 'ArrowRight' || k === 'ArrowDown' || (k === ' ' && !e.shiftKey)) { e.preventDefault(); vGo(1); }
  else if (k === 'PageUp' || k === 'ArrowLeft' || k === 'ArrowUp' || (k === ' ' && e.shiftKey)) { e.preventDefault(); vGo(-1); }
  else if (k === 'Home') { e.preventDefault(); vGo(-V.n); } else if (k === 'End') { e.preventDefault(); vGo(V.n); }
});
let vResizeT = null;
new ResizeObserver(() => { clearTimeout(vResizeT); vResizeT = setTimeout(() => { if (V.n) vRender(); }, 120); }).observe($('vStage'));

// PPTX 解析：依投影片順序，畫出文字方塊、圖片（位置大小跟原檔一樣；特殊效果、動畫、圖表只顯示近似）
async function parsePptx(buf) {
  const JSZip = (await import(CDN.jszip)).default; const zip = await JSZip.loadAsync(buf);
  const xml = async (n) => { const f = zip.file(n); return f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml') : null; };
  const kids = (el, name) => el ? [...el.children].filter(c => c.localName === name) : [];
  const kid = (el, name) => kids(el, name)[0] || null;
  const desc = (el, name) => el ? el.getElementsByTagNameNS('*', name)[0] || null : null;
  const relsOf = async (path) => {
    const d = path.substring(0, path.lastIndexOf('/')), b = path.substring(path.lastIndexOf('/') + 1);
    const r = await xml(`${d}/_rels/${b}.rels`); const m = {};
    if (r) for (const x of r.getElementsByTagNameNS('*', 'Relationship')) {
      let t = x.getAttribute('Target'); if (x.getAttribute('TargetMode') === 'External') continue;
      if (t.startsWith('/')) t = t.slice(1); else { const parts = (d + '/' + t).split('/'); const out = []; for (const p of parts) { if (p === '..') out.pop(); else if (p !== '.') out.push(p); } t = out.join('/'); }
      m[x.getAttribute('Id')] = { target: t, type: x.getAttribute('Type') || '' };
    }
    return m;
  };
  const pres = await xml('ppt/presentation.xml'); const presRels = await relsOf('ppt/presentation.xml');
  const sz = desc(pres, 'sldSz'); const cx = +sz?.getAttribute('cx') || 12192000, cy = +sz?.getAttribute('cy') || 6858000;
  V.slideH = Math.round(EMU_W * cy / cx);
  const k = EMU_W / cx; // EMU → px
  const ptPx = 12700 * k; // 1 pt → px
  const order = [...pres.getElementsByTagNameNS('*', 'sldId')].map(s => presRels[s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id')]?.target).filter(Boolean);
  const color = (el) => { const c = desc(el, 'srgbClr'); return c ? '#' + c.getAttribute('val') : null; };
  const xfrmOf = (el) => { const x = desc(kid(el, 'spPr') || kid(el, 'grpSpPr') || el, 'xfrm'); const off = kid(x, 'off'), ext = kid(x, 'ext'); return off && ext ? { x: +off.getAttribute('x'), y: +off.getAttribute('y'), w: +ext.getAttribute('cx'), h: +ext.getAttribute('cy') } : null; };
  const phKey = (el) => { const ph = desc(kid(el, 'nvSpPr') || el, 'ph'); return ph ? { type: ph.getAttribute('type') || 'body', idx: ph.getAttribute('idx') } : null; };
  const placeholders = (doc) => { const m = []; if (doc) for (const sp of doc.getElementsByTagNameNS('*', 'sp')) { const p = phKey(sp); const x = xfrmOf(sp); if (p && x) m.push({ ...p, x }); } return m; };
  const findPh = (lists, p) => { for (const l of lists) { const hit = l.find(q => p.idx && q.idx === p.idx) || l.find(q => q.type === p.type) || (/^(title|ctrTitle)$/.test(p.type) && l.find(q => /title/i.test(q.type))); if (hit) return hit.x; } return null; };
  const slides = [];
  for (const path of order) {
    const doc = await xml(path); if (!doc) continue;
    const rels = await relsOf(path);
    const layoutPath = Object.values(rels).find(r => /slideLayout/.test(r.type))?.target;
    const layout = layoutPath ? await xml(layoutPath) : null;
    const masterPath = layoutPath ? Object.values(await relsOf(layoutPath)).find(r => /slideMaster/.test(r.type))?.target : null;
    const master = masterPath ? await xml(masterPath) : null;
    const phLists = [placeholders(layout), placeholders(master)];
    // 母片的預設字級（標題／內文各層級），沒有指定字級的文字用這個
    const stySz = (name, lvl) => { const st = desc(desc(master, 'txStyles'), name); const l = desc(st, `lvl${lvl + 1}pPr`); const r = desc(l, 'defRPr'); return +(r?.getAttribute('sz') || 0) / 100 || 0; };
    const node = document.createElement('div'); const urls = [];
    let bg = color(desc(desc(doc, 'cSld'), 'bg'));
    const tree = desc(doc, 'spTree');
    const walk = async (parent) => {
      for (const el of parent.children) {
        const n = el.localName;
        if (n === 'grpSp') { await walk(el); continue; }
        if (n !== 'sp' && n !== 'pic') continue;
        const p = phKey(el);
        const x = xfrmOf(el) || (p ? findPh(phLists, p) : null); if (!x) continue;
        const pos = `left:${x.x * k}px;top:${x.y * k}px;width:${x.w * k}px;height:${x.h * k}px`;
        if (n === 'pic') {
          const id = desc(el, 'blip')?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
          const t = id && rels[id]?.target; if (!t || !/\.(png|jpe?g|gif|bmp|webp|svg)$/i.test(t) || !zip.file(t)) continue;
          const mime = /\.svg$/i.test(t) ? 'image/svg+xml' : 'image/' + t.split('.').pop().toLowerCase().replace('jpg', 'jpeg');
          const u = URL.createObjectURL(new Blob([await zip.file(t).async('arraybuffer')], { type: mime })); urls.push(u);
          const img = document.createElement('img'); img.src = u; img.alt = ''; img.style.cssText = pos; node.appendChild(img); continue;
        }
        const body = kid(el, 'txBody'); const fill = kid(el, 'spPr') && kid(kid(el, 'spPr'), 'solidFill');
        const box = document.createElement('div'); box.className = 'sh'; box.style.cssText = pos + (fill ? `;background:${color(fill)}` : '');
        const isTitle = p && /^(title|ctrTitle)$/.test(p.type);
        const anchor = desc(body, 'bodyPr')?.getAttribute('anchor'); box.style.justifyContent = anchor === 'ctr' ? 'center' : anchor === 'b' ? 'flex-end' : (isTitle ? 'center' : 'flex-start');
        let any = false;
        for (const para of kids(body, 'p')) {
          const pp = kid(para, 'pPr'); const pe = document.createElement('p');
          const algn = pp?.getAttribute('algn'); if (algn) pe.style.textAlign = { ctr: 'center', r: 'right', just: 'justify' }[algn] || 'left';
          else if (p && /ctrTitle|subTitle/.test(p.type)) pe.style.textAlign = 'center';
          const lvl = +(pp?.getAttribute('lvl') || 0);
          const bullet = p && p.type === 'body' && !desc(pp, 'buNone');
          let first = true;
          for (const r of para.children) {
            if (r.localName === 'br') { pe.appendChild(document.createElement('br')); continue; }
            if (r.localName !== 'r' && r.localName !== 'fld') continue;
            const t = kid(r, 't')?.textContent || ''; if (!t) continue;
            const rp = kid(r, 'rPr'); const span = document.createElement('span'); span.textContent = (first && bullet ? '• ' : '') + t; first = false;
            const szv = +(rp?.getAttribute('sz') || 0) / 100 || (isTitle ? (stySz('titleStyle', 0) || 44) : p && p.type !== 'subTitle' ? (stySz('bodyStyle', lvl) || [28, 24, 20][Math.min(lvl, 2)]) : p ? 24 : (stySz('otherStyle', lvl) || 18));
            span.style.fontSize = (szv * ptPx).toFixed(1) + 'px';
            if (rp?.getAttribute('b') === '1' || isTitle) span.style.fontWeight = '700';
            if (rp?.getAttribute('i') === '1') span.style.fontStyle = 'italic';
            const c = color(kid(rp, 'solidFill')); if (c) span.style.color = c;
            pe.appendChild(span); any = true;
          }
          if (lvl) pe.style.paddingLeft = (lvl * 28) + 'px';
          if (!pe.childNodes.length) pe.innerHTML = '&nbsp;';
          box.appendChild(pe);
        }
        if (any || fill) node.appendChild(box);
      }
    };
    if (tree) await walk(tree);
    slides.push({ node, urls, bg });
  }
  return slides;
}

// ---------------- PPT / PDF 文件翻譯 ----------------
let docPages = [], docResult = [];
$('docFile').onchange = async (ev) => {
  const f = ev.target.files[0]; if (!f) return;
  $('docOut').innerHTML = ''; $('docProgress').textContent = '讀取文件中…'; docPages = []; docResult = [];
  try {
    if (/\.pdf$/i.test(f.name)) {
      const pdfjs = await import(CDN.pdfjs); pdfjs.GlobalWorkerOptions.workerSrc = CDN.pdfWorker;
      const pdf = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise;
      for (let i = 1; i <= pdf.numPages; i++) {
        const pg = await pdf.getPage(i); const tc = await pg.getTextContent();
        let text = ''; for (const it of tc.items) text += it.str + (it.hasEOL ? '\n' : ' ');
        docPages.push({ title: `第 ${i} 頁`, text: text.replace(/[ \t]+/g, ' ').trim() });
      }
    } else if (/\.pptx$/i.test(f.name)) {
      const JSZip = (await import(CDN.jszip)).default; const zip = await JSZip.loadAsync(await f.arrayBuffer());
      const slides = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]));
      for (const [i, n] of slides.entries()) {
        const xml = new DOMParser().parseFromString(await zip.file(n).async('string'), 'application/xml');
        const paras = [...xml.getElementsByTagNameNS('*', 'p')].map(p => [...p.getElementsByTagNameNS('*', 't')].map(t => t.textContent).join('')).filter(s => s.trim());
        docPages.push({ title: `投影片 ${i + 1}`, text: paras.join('\n') });
      }
    } else throw new Error('只支援 .pdf 和 .pptx（舊版 .ppt 請先另存為 .pptx）');
    $('docProgress').textContent = `共 ${docPages.length} 頁，按「翻譯整份文件」開始。`;
    $('btnDocTranslate').disabled = false;
    for (const p of docPages) addDocRow(p, '');
  } catch (e) { $('docProgress').textContent = '讀取失敗：' + e.message; }
};
function addDocRow(p, dst) {
  const row = document.createElement('div'); row.className = 'docpage';
  row.innerHTML = '<h3></h3><div class="s"></div><div class="d"></div>';
  row.querySelector('h3').textContent = p.title; row.querySelector('.s').textContent = p.text || '（此頁沒有文字）'; row.querySelector('.d').textContent = dst;
  $('docOut').appendChild(row); p.row = row;
}
$('btnDocTranslate').onclick = async () => {
  $('btnDocTranslate').disabled = true; docResult = [];
  for (const [i, p] of docPages.entries()) {
    $('docProgress').textContent = `翻譯中 ${i + 1} / ${docPages.length}…`;
    const d = p.row.querySelector('.d'); d.textContent = '翻譯中…';
    try {
      let t = '';
      if (p.text) {
        if (S.engine === 'online') t = await translateOnline(p.text, S.srcLang, S.dstLang);
        else { const parts = []; for (const line of p.text.split('\n').filter(s => s.trim())) parts.push(await translateLocal(line, S.srcLang, S.dstLang)); t = parts.join('\n'); }
      }
      d.textContent = t; docResult.push(`## ${p.title}\n${p.text}\n\n${t}\n`);
    } catch (e) { d.textContent = '失敗：' + e.message; }
  }
  $('docProgress').textContent = '翻譯完成。'; $('btnDocTranslate').disabled = false; $('btnDocSave').disabled = false;
};
$('btnDocSave').onclick = () => saveText(`文件翻譯-${stamp()}.txt`, docResult.join('\n'));

setEngine(S.engine);
// 一打開就在背景預先下載最準的本機語音與翻譯模型（下載一次後會留在瀏覽器裡，之後可離線使用）
let preloadState = 'idle';
async function preloadLocalModels() {
  if (preloadState !== 'idle' || S.preload === false) return;
  preloadState = 'loading';
  try {
    if (navigator.storage?.persist) await navigator.storage.persist().catch(() => {});
    if (S.srcLang !== 'auto') chromeTranslator(S.srcLang, S.dstLang).catch(() => {}); // Chrome 內建翻譯若已可用就先準備好
    await new Promise(r => setTimeout(r, 800)); // 等 GPU 偵測完成
    await loadAsr();
    await loadMt();
    preloadState = 'done'; document.body.classList.add('models-ready');
    $('localResult').innerHTML = '<span class="ok">✓ 本機語音與翻譯模型已就緒，可離線使用。</span>';
    if (!running) status(`✓ 本機模型已就緒（語音 ${S.localAsr.split('/')[1]}、翻譯 ${S.localMt.split('/')[1]}），可離線使用。按「● 開始」說話。`);
    else if (rec && S.asrMode === 'auto') upgradeToWhisper();
  } catch (e) { preloadState = 'idle'; console.warn(e); for (const k of ['asr', 'mt']) if (!$('mrow-' + k).classList.contains('ok')) setModelRow(k, { state: 'err', text: '✗ 下載失敗' }); $('btnRetryModels').classList.remove('hidden'); if (!running) status('本機模型下載失敗：' + e.message + '。請確認網路後按「重新下載模型」。', true); }
}
$('btnRetryModels').onclick = () => { $('btnRetryModels').classList.add('hidden'); tf = null; preloadLocalModels(); };
function __noop() {
}
preloadLocalModels();

// 環境檢查
async function runChecks() {
  const chips = [];
  const add = (cls, text, title = '') => chips.push(`<span class="chip ${cls}" title="${esc(title)}">${esc(text)}</span>`);
  const isChrome = /Chrome\//.test(navigator.userAgent);
  add(isChrome ? 'ok' : 'warn', isChrome ? '✓ 瀏覽器 Chrome/Edge' : '! 建議用 Chrome 或 Edge');
  let gpu = false, f16 = false;
  try { const ad = navigator.gpu && await navigator.gpu.requestAdapter(); gpu = !!ad; f16 = !!ad && ad.features.has('shader-f16'); } catch {}
  add(gpu ? 'ok' : 'warn', gpu ? (f16 ? '✓ GPU 加速（支援 fp16）' : '✓ GPU 加速') : '! 沒有 GPU 加速（會用 CPU，較慢）');
  try {
    const p = await navigator.permissions.query({ name: 'microphone' });
    const show = () => { const m = { granted: ['ok', '✓ 麥克風已允許'], prompt: ['warn', '! 麥克風：按開始時會詢問'], denied: ['bad', '✗ 麥克風被封鎖（點網址列左邊圖示開啟）'] }[p.state]; return m; };
    add(...show()); p.onchange = runChecks;
  } catch { add('warn', '? 麥克風狀態未知'); }
  add(SR ? 'ok' : 'warn', SR ? '✓ 即時辨識可用' : '! 沒有即時辨識（會直接用 Whisper）');
  add('Translator' in self ? 'ok' : 'warn', 'Translator' in self ? '✓ Chrome 內建翻譯' : '! 沒有 Chrome 內建翻譯（用 NLLB）');
  add('documentPictureInPicture' in window || desktop ? 'ok' : 'bad', 'documentPictureInPicture' in window || desktop ? '✓ 浮動字幕可用' : '✗ 不支援浮動字幕（請用 Chrome/Edge）');
  try {
    const est = await navigator.storage.estimate(); const freeGB = (est.quota - est.usage) / 1073741824;
    const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    add(freeGB > 4 ? 'ok' : 'bad', `${freeGB > 4 ? '✓' : '✗'} 可用空間 ${freeGB.toFixed(0)} GB${persisted ? '（模型會保留）' : ''}`);
  } catch {}
  add(navigator.onLine ? 'ok' : 'warn', navigator.onLine ? '✓ 網路已連線' : '! 離線中（只能用已下載的本機模型）');
  $('checks').innerHTML = chips.join('');
}
runChecks();
window.addEventListener('online', runChecks); window.addEventListener('offline', runChecks);
setLayout(new URLSearchParams(location.search).get('layout') || S.layout || 'v');
