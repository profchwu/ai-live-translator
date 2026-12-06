// 翻譯模型（NLLB / M2M100）在獨立的 Worker 執行，避免和 Whisper 搶同一塊記憶體（瀏覽器 WASM 記憶體上限約 4 GB）
let tf = null, mt = null;
self.onmessage = async (e) => {
  const { id, type } = e.data;
  try {
    if (type === 'load') {
      tf = tf || await import(e.data.cdn);
      tf.env.allowLocalModels = false;
      mt = await tf.pipeline('translation', e.data.model, {
        device: e.data.device || 'wasm',
        dtype: e.data.dtype || 'q8',
        progress_callback: (p) => self.postMessage({ type: 'progress', p: { status: p.status, file: p.file, loaded: p.loaded, total: p.total } })
      });
      self.postMessage({ id, ok: true });
    } else if (type === 'translate') {
      const r = await mt(e.data.text, e.data.opts);
      self.postMessage({ id, ok: true, text: (r[0]?.translation_text || '').trim() });
    }
  } catch (err) { self.postMessage({ id, ok: false, error: String(err?.message || err) }); }
};
