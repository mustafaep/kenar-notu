'use strict';
/* =========================================================
   Arka planda PDF hazırlama (3.5). pdfio.js'teki aynı kod burada, ayrı iş parçacığında çalışır:
   kaydederken sayfa donmaz. İletiler: {id, op:'build', note, key, bytes?} → {id, out, info} · {id, op:'notes', bytes, pages} → {id, res}
   ========================================================= */
self.window = self;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
const DPR = () => 1, now = () => performance.now();
function hexRgb(hex) { const n = parseInt(String(hex).slice(1), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const safeName = n => n;
if (!OffscreenCanvas.prototype.toBlob) OffscreenCanvas.prototype.toBlob = function (cb, type, quality) { this.convertToBlob({ type, quality }).then(cb, () => cb(null)); };
self.document = { fonts: self.fonts || null, createElement: t => { if (t === 'canvas') return new OffscreenCanvas(1, 1); throw new Error('worker: ' + t); } };
importScripts('../vendor/pdf-lib.min.js', 'ink.js', 'covers.js', 'pdfio.js');

/* yazı tipleri: uygulamanın kendi fonts.css'inden */
let fontsReady = null;
{
  const base = loadFonts;
  loadFonts = () => fontsReady || (fontsReady = (async () => {
    if (!self.fonts) return;
    try {
      const url = new URL('../css/fonts.css', self.location.href), css = await (await fetch(url)).text();
      for (const m of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
        const g = k => { const q = new RegExp(k + '\\s*:\\s*([^;]+)').exec(m[1]); return q ? q[1].trim() : ''; };
        const src = /url\(([^)]+)\)/.exec(g('src')); if (!src) continue;
        self.fonts.add(new FontFace(g('font-family').replace(/['"]/g, ''), `url(${new URL(src[1].replace(/['"]/g, ''), url)})`, { style: g('font-style') || 'normal', weight: g('font-weight') || '400', unicodeRange: g('unicode-range') || undefined }));
      }
    } catch (e) { }
    await base();
  })());
}
/* resimler: Image yok, createImageBitmap var */
loadImg = async src => { try { const b = await createImageBitmap(await (await fetch(src)).blob()); return b; } catch (e) { return null; } };
/* şifreli/bozuk PDF onarımı */
loadQpdf = () => { if (!qpdfLoad) qpdfLoad = (async () => { if (!self.createQpdfModule) importScripts('../vendor/qpdf/qpdf.js'); })(); return qpdfLoad; };
{ const q = qpdfClean; qpdfClean = async b => { await loadQpdf(); const mk = self.createQpdfModule; self.createQpdfModule = o => mk({ ...o, locateFile: () => new URL('../vendor/qpdf/qpdf.wasm', self.location.href).href }); try { return await q(b); } finally { self.createQpdfModule = mk; } }; }

let src = { key: null, bytes: null }, chain = Promise.resolve();
self.onmessage = e => { const m = e.data; chain = chain.then(() => run(m)); };
async function run(m) {
  try {
    if (m.op === 'build') {
      if (m.bytes) src = { key: m.key, bytes: m.bytes }; if (m.key && src.key !== m.key) throw Object.assign(new Error('kaynak yok'), { code: 'worker' });
      let last = 0; const out = await buildPdfLocal(m.note, m.key ? src.bytes : null, f => { if (f - last > .02 || f >= 1) { last = f; self.postMessage({ id: m.id, prog: f }); } });
      const buf = out.byteOffset === 0 && out.byteLength === out.buffer.byteLength ? out.buffer : out.slice().buffer;
      self.postMessage({ id: m.id, out: buf, info: lastBuildInfo, srcHash: m.note.srcHash || null }, [buf]);
    } else if (m.op === 'notes') self.postMessage({ id: m.id, res: await readKnNotes(m.bytes, m.pages) });
    else if (m.op === 'ping') { await loadFonts(); self.postMessage({ id: m.id, ok: true }); }
  } catch (err) { self.postMessage({ id: m.id, err: (err && err.message) || String(err), code: err && err.code }); }
}
