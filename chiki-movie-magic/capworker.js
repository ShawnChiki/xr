// ChikiMovieMagic auto captions: speech to text on the headset itself (Whisper tiny, English).
// Downloaded once (about 40 MB), then kept in the browser, so it works with no internet.
const TX = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6/dist/transformers.min.js';
const MODEL = 'onnx-community/whisper-tiny.en';
let asrP = null;
function load(){
  if (asrP) return asrP;
  asrP = (async () => {
    const T = await import(TX);
    T.env.allowLocalModels = false; T.env.useBrowserCache = true;
    const seen = {};
    return T.pipeline('automatic-speech-recognition', MODEL, { dtype: 'q8', device: 'wasm',
      progress_callback: p => { if (p.status === 'progress' && p.total){ seen[p.file] = [p.loaded, p.total];
        let a = 0, b = 0; for (const k in seen){ a += seen[k][0]; b += seen[k][1]; } self.postMessage({ kind: 'progress', loaded: a, total: b }); } } });
  })();
  asrP.catch(() => { asrP = null; });
  return asrP;
}
// Whisper says things like [BLANK_AUDIO] or (music) for silence: leave those out
const clean = t => (t || '').replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, ' ').replace(/\s+/g, ' ').trim();
self.onmessage = async e => {
  const { id, kind, pcm } = e.data;
  try {
    const asr = await load();
    if (kind === 'warm'){ self.postMessage({ id, ok: true }); return; }
    // word timings when the model can give them, sentence timings if not, plain words as a last resort
    let r = null;
    for (const ts of ['word', true, false]){
      try { r = await asr(pcm, ts ? { chunk_length_s: 30, stride_length_s: 5, return_timestamps: ts } : { chunk_length_s: 30, stride_length_s: 5 }); break; }
      catch (e2){ if (ts === false) throw e2; } }
    const one = Array.isArray(r) ? r[0] : r, all = Array.isArray(r) ? r : [r];
    const chunks = [];
    for (const x of all) for (const c of (x.chunks || [])){ const t = clean(c.text); if (t && c.timestamp) chunks.push([c.timestamp[0], c.timestamp[1], t]); }
    self.postMessage({ id, ok: true, text: clean(all.map(x => x.text).join(' ')), chunks });
  } catch (err) { self.postMessage({ id, ok: false, err: String((err && err.message) || err) }); }
};
