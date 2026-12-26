'use strict';
/* =========================================================
   Mürekkep: kalem dinamiği, darbe geometrisi, şekil tanıma,
   sayfa arka planları, metin ve görsel çizimi
   ========================================================= */

/* Basınç, eğim, yön ve hızdan genişlik */
function penWidth(type, size, p, tilt, dir, speed) {
  const sens = feelOf(type).pr;
  let k = 1;
  switch (type) {
    case 'ballpoint': k = .8 + .35 * p; break;
    case 'fountain': k = .28 + 1.25 * Math.pow(p, .9); break;
    case 'pencil': k = .7 + .5 * p; break;
    case 'calli': k = .65 + .55 * p; break;
    case 'brush': k = .1 + 1.55 * Math.pow(p, 1.3); break;
    case 'hl': k = 1; break;
  }
  let w = size * (1 - sens + sens * k);
  if (type === 'fountain') w *= 1 - Math.min(.25, speed * .09);
  if (type === 'pencil' && S.feel.tilt) w *= 1 + 2.4 * tilt * tilt;
  if (type === 'calli') { const f = dir == null ? .55 : Math.abs(Math.sin(dir - Math.PI / 4)); w = w * (.14 + .86 * f) * 1.3; }
  return Math.max(.25, w);
}

/* Darbe: {id, t:tür, c:renk, o:opaklık, p:Float32Array [x,y,genişlik,...]} sayfa noktası (pt) cinsinden.
   Çizim: her nokta bir daire + ardışık noktalar arasında yamuk; sıfır-dışı doldurma ile tek parça, eşit opaklık. */
const pathCache = new WeakMap(), bbCache = new WeakMap(), uniCache = new WeakMap();
/* Darbe geometrisi (3.5): sınırlı sayıda dönüş noktası dışında tek bir dış hat (sol kenar gidiş, sağ kenar dönüş).
   Eskiden her noktaya bir daire + her aralığa bir yamuk çiziliyordu; 90 noktalı bir harf 180 parça ediyordu.
   Şimdi birkaç parça: ekranda çizim ve PDF çok daha hafif, görüntü aynı. K = { M(x,y), L(x,y), Z(), C(x,y,r) } */
function strokeGeom(p, n, K) {
  if (!n) return;
  const R = i => Math.max(.12, p[3 * i + 2] / 2);
  // üst üste binen noktaları atla
  const ix = [0]; for (let i = 1; i < n; i++) { const j = ix[ix.length - 1]; if (Math.hypot(p[3 * i] - p[3 * j], p[3 * i + 1] - p[3 * j + 1]) > .02 || i === n - 1) ix.push(i); }
  const m = ix.length; K.C(p[0], p[1], R(0));
  if (m < 2) return;
  const ux = new Float64Array(m - 1), uy = new Float64Array(m - 1), ln = new Float64Array(m - 1);
  for (let k = 0; k < m - 1; k++) { const i = ix[k], j = ix[k + 1], dx = p[3 * j] - p[3 * i], dy = p[3 * j + 1] - p[3 * i + 1], l = Math.hypot(dx, dy) || 1e-6; ux[k] = dx / l; uy[k] = dy / l; ln[k] = l; }
  let L = [], Q = [];
  const flush = () => { if (L.length >= 4) { K.M(L[0], L[1]); for (let k = 2; k < L.length; k += 2) K.L(L[k], L[k + 1]); for (let k = Q.length - 2; k >= 0; k -= 2) K.L(Q[k], Q[k + 1]); K.Z(); } L = []; Q = []; };
  const edge = (x, y, r, nx, ny) => { L.push(x + nx * r, y + ny * r); Q.push(x - nx * r, y - ny * r); };
  edge(p[0], p[1], R(0), -uy[0], ux[0]);
  for (let k = 1; k < m; k++) {
    const i = ix[k], x = p[3 * i], y = p[3 * i + 1], r = R(i);
    if (k === m - 1) { edge(x, y, r, -uy[k - 1], ux[k - 1]); break; }
    const dot = ux[k - 1] * ux[k] + uy[k - 1] * uy[k], cr = Math.abs(ux[k - 1] * uy[k] - uy[k - 1] * ux[k]);
    // keskin dönüş ya da kalınlığa göre çok dar kavis: parça biter, uca daire konur (içe katlanma olmasın)
    if (dot < .72 || r * cr > Math.min(ln[k - 1], ln[k]) * .85) { edge(x, y, r, -uy[k - 1], ux[k - 1]); flush(); K.C(x, y, r); edge(x, y, r, -uy[k], ux[k]); continue; }
    let nx = -(uy[k - 1] + uy[k]), ny = ux[k - 1] + ux[k]; const q = Math.hypot(nx, ny) || 1; edge(x, y, r, nx / q, ny / q);
  }
  flush(); K.C(p[3 * (n - 1)], p[3 * (n - 1) + 1], R(n - 1));
}
function buildPath(p, n, P) {
  P = P || new Path2D();
  // dış hattın yönü (sol → sağ) saat yönünde: daireler de aynı yönde olmalı ki sıfır-dışı doldurmada delik oluşmasın
  strokeGeom(p, n, { M: (x, y) => P.moveTo(x, y), L: (x, y) => P.lineTo(x, y), Z: () => P.closePath(), C: (x, y, r) => { P.moveTo(x + r, y); P.arc(x, y, r, 0, Math.PI * 2, true); } });
  return P;
}
function strokePath(s) { let P = pathCache.get(s); if (!P) { P = isLineStroke(s) ? centerPath(s.p, s.p.length / 3) : buildPath(s.p, s.p.length / 3); pathCache.set(s, P); } return P; }
/* Kalınlığı sabit darbeler (şekil kalemi, fosforlu, çizim) doğrudan "çizgi" olarak çizilir: en hızlısı ve kesikli/noktalı olabilir */
function uniformWidth(s) {
  let u = uniCache.get(s); if (u !== undefined) return u;
  const p = s.p, w = p[2]; u = p.length > 3 ? w : 0;
  for (let i = 5; i < p.length; i += 3) if (Math.abs(p[i] - w) > w * .015) { u = 0; break; }
  uniCache.set(s, u); return u;
}
const isLineStroke = s => !!s.d || uniformWidth(s) > 0;
function centerPath(p, n, P) {
  P = P || new Path2D(); P.moveTo(p[0], p[1]);
  for (let i = 1; i < n; i++) P.lineTo(p[3 * i], p[3 * i + 1]);
  const l = 3 * (n - 1); if (n > 3 && Math.hypot(p[l] - p[0], p[l + 1] - p[1]) < .05) P.closePath();
  return P;
}
/* çizgi biçimi: d = 'dash' (kesikli) | 'dot' (noktalı) */
function dashOf(d, w) { return d === 'dash' ? [w * 3.2 + 2, w * 2.2 + 2] : d === 'dot' ? [.01, w * 2.1 + 1] : []; }
const strokeW = s => uniformWidth(s) || s.p[2] || 1;
/* bir sayfanın içeriğinin kısa imzası: sayfa değişti mi? (tablete kayıt ve PDF önbelleği bunu kullanır) */
const hashStr = s => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length; };
function annSig(A) {
  const q = (A.s || []).map(s => { const p = s.p, n = p.length; return s.id + n + s.c + s.o + (s.d || '') + s.t + Math.round(((p[0] || 0) + (p[1] || 0) * 3 + (p[n - 3] || 0) * 5 + (p[n - 2] || 0) * 7 + (p[2] || 0) * 11) * 50); }).join();
  return hashStr(q + '#' + JSON.stringify(A.t || []) + '#' + (A.i || []).map(m => { const { src, ...r } = m; return JSON.stringify(r) + (src || '').length + (src || '').slice(-24); }).join('|') + '#' + JSON.stringify(A.n || []));
}
function strokeBB(s) {
  let b = bbCache.get(s); if (b) return b;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const p = s.p;
  for (let i = 0; i < p.length; i += 3) { const r = p[i + 2] / 2; if (p[i] - r < x0) x0 = p[i] - r; if (p[i] + r > x1) x1 = p[i] + r; if (p[i + 1] - r < y0) y0 = p[i + 1] - r; if (p[i + 1] + r > y1) y1 = p[i + 1] + r; }
  b = { x0, y0, x1, y1 }; bbCache.set(s, b); return b;
}
const patCache = new Map();
function pencilPattern(ctx, color) {
  let pat = patCache.get(color); if (pat) return pat;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const id = g.createImageData(64, 64); const [r, gg, b] = hexRgb(color);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 64 * 64; i++) { const a = rnd() < .72 ? .5 + .5 * rnd() : .08 * rnd(); id.data[4 * i] = r; id.data[4 * i + 1] = gg; id.data[4 * i + 2] = b; id.data[4 * i + 3] = a * 255; }
  g.putImageData(id, 0, 0);
  pat = ctx.createPattern(c, 'repeat'); try { pat.setTransform(new DOMMatrix().scale(.3)); } catch (e) { }
  patCache.set(color, pat); return pat;
}
function paintStroke(ctx, s, path) {
  ctx.globalAlpha = s.o;
  const col = s.t === 'pencil' ? pencilPattern(ctx, s.c) : s.c;
  if (!path && isLineStroke(s)) {
    const w = strokeW(s); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (s.d) ctx.setLineDash(dashOf(s.d, w));
    ctx.stroke(strokePath(s)); if (s.d) ctx.setLineDash([]);
  } else { ctx.fillStyle = col; ctx.fill(path || strokePath(s)); }
  ctx.globalAlpha = 1;
}
function transformStroke(s, m) {
  const k = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])); const p = s.p, q = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1]; q[i] = m[0] * x + m[2] * y + m[4]; q[i + 1] = m[1] * x + m[3] * y + m[5]; q[i + 2] = p[i + 2] * k; }
  return { ...s, id: uid(), p: q };
}
function simStroke(type, size, color, o, pts) {
  const out = []; let last = null;
  pts.forEach((q, i) => {
    let w = penWidth(type, size, q.p, q.tilt || .25, last ? Math.atan2(q.y - last.y, q.x - last.x) : null, 0.4);
    if (last) w = last.w + (w - last.w) * .5;
    if (type === 'brush' && i < 6) w *= .35 + .65 * i / 6;
    out.push(q.x, q.y, w); last = { x: q.x, y: q.y, w };
  });
  return { id: uid(), t: type, c: color, o, p: new Float32Array(out) };
}
function sCurve(x0, y0, w, hgt, n = 60) {
  const a = []; for (let i = 0; i <= n; i++) { const t = i / n; a.push({ x: x0 + w * t, y: y0 + Math.sin(t * Math.PI * 2) * hgt * .5, p: .25 + .75 * Math.pow(Math.sin(t * Math.PI), .7), tilt: .25 + .5 * t }); } return a;
}
function miniStroke(canvas, type, cfg, wide) {
  const d = DPR(), W = canvas.clientWidth || canvas.width, H = canvas.clientHeight || canvas.height;
  canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
  const ctx = canvas.getContext('2d'); ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, W, H);
  const size = wide ? cfg.size : Math.min(cfg.size, type === 'hl' ? 10 : 6) * (type === 'brush' || type === 'calli' ? .8 : 1);
  if (type === 'shape') { // şekil kalemi: daire + kare + çizgi
    const w = Math.min(size, wide ? 8 : 2.2), r = Math.min(H * .3, W * (wide ? .12 : .24)), y = H / 2, sh = wide ? [{ kind: 'ellipse', cx: W * .24, cy: y, rx: r * 1.25, ry: r }, { kind: 'poly', pts: [{ x: W * .42, y: y - r }, { x: W * .42 + r * 2, y: y - r }, { x: W * .42 + r * 2, y: y + r }, { x: W * .42, y: y + r }] }, { kind: 'arrow', pts: [{ x: W * .68, y: y + r * .7 }, { x: W * .9, y: y - r * .7 }, { x: W * .9 - r * .75, y: y - r * .62 }, { x: W * .9, y: y - r * .7 }, { x: W * .9 - r * .22, y: y - .02 * r }] }]
      : [{ kind: 'ellipse', cx: W * .42, cy: y - r * .15, rx: r, ry: r }, { kind: 'poly', pts: [{ x: W * .48, y: y }, { x: W * .48 + r * 1.5, y: y }, { x: W * .48 + r * 1.5, y: y + r * 1.4 }, { x: W * .48, y: y + r * 1.4 }] }];
    for (const q of sh) paintStroke(ctx, { t: 'ballpoint', c: cfg.color, o: cfg.o, d: cfg.d || '', p: new Float32Array(shapeOutline(q).flatMap(v => [v.x, v.y, w])) });
    return;
  }
  const s = simStroke(type, size, cfg.color, cfg.o, sCurve(10, H / 2, W - 20, wide ? H * .45 : H * .5, 50));
  { const tip = feelOf(type).tip; if (tip) { const p = s.p, n = p.length / 3, L = Math.max(1, Math.round(n * .3)); for (let i = 0; i < L; i++) { const t = i / L, e = t * (2 - t), k = 1 - .78 * tip * (1 - e); p[3 * i + 2] *= k; p[3 * (n - 1 - i) + 2] *= k; } } }
  if (type === 'hl') ctx.globalCompositeOperation = 'multiply';
  paintStroke(ctx, s);
}

/* Şekil tanıma: kalemi çizgi sonunda bekletince */
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = clamp(t, 0, 1);
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function rdp(pts, eps) {
  if (pts.length < 3) return pts.slice();
  let dmax = 0, idx = 0; const a = pts[0], b = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) { const d = segDist(pts[i].x, pts[i].y, a.x, a.y, b.x, b.y); if (d > dmax) { dmax = d; idx = i; } }
  if (dmax > eps) { const l = rdp(pts.slice(0, idx + 1), eps), r = rdp(pts.slice(idx), eps); return l.slice(0, -1).concat(r); }
  return [a, b];
}
/* tanıma ve şekil noktaları: stroke.js */
function shapePoints(sh) { return shapeOutline(sh); }

/* Boş sayfa arka planları */
const BG_NAMES = { plain: 'Boş', lined: 'Çizgili', grid: 'Kareli', dots: 'Noktalı' };
function drawBg(ctx, meta, s) {
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, meta.w * s, meta.h * s);
  const bg = meta.bg || 'plain'; if (bg === 'plain') return;
  ctx.save(); ctx.scale(s, s);
  if (bg === 'lined') {
    ctx.strokeStyle = '#c6d2e3'; ctx.lineWidth = .7;
    for (let y = 96; y < meta.h - 24; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(meta.w, y); ctx.stroke(); }
    ctx.strokeStyle = '#f1a99c'; ctx.beginPath(); ctx.moveTo(64, 0); ctx.lineTo(64, meta.h); ctx.stroke();
  } else if (bg === 'grid') {
    ctx.strokeStyle = '#dbe2ec'; ctx.lineWidth = .6;
    for (let x = 20; x < meta.w; x += 20) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, meta.h); ctx.stroke(); }
    for (let y = 20; y < meta.h; y += 20) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(meta.w, y); ctx.stroke(); }
  } else if (bg === 'dots') {
    ctx.fillStyle = '#b9c3d1';
    for (let x = 20; x < meta.w; x += 20) for (let y = 20; y < meta.h; y += 20) { ctx.beginPath(); ctx.arc(x, y, .9, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}

/* Metin kutuları */
const FONTS = { sans: 'Onest, system-ui, sans-serif', serif: 'Literata, Georgia, serif', hand: 'Caveat, "Segoe Print", cursive', kalam: 'Kalam, "Segoe Print", cursive', print: '"Patrick Hand", Kalam, "Segoe Print", cursive' };
const FONT_LABEL = { sans: 'Yalın', serif: 'Tırnaklı', hand: 'El yazısı', kalam: 'Kalam', print: 'Okunaklı' };
/* yazı tipi seçenekleri (seçim listelerinde bu sırayla) */
const FONT_OPTS = [['print', 'Okunaklı'], ['kalam', 'Kalam'], ['hand', 'El yazısı'], ['sans', 'Yalın'], ['serif', 'Tırnaklı']];
const tWeight = t => t.wt || (t.bold ? 700 : 400);
async function loadFonts() {
  try { if (!document.fonts) return; await Promise.race([Promise.all(['400 16px Onest', '700 16px Onest', '600 16px Literata', '700 16px Literata', '400 16px Caveat', '700 16px Caveat', '300 16px Kalam', '400 16px Kalam', '700 16px Kalam', '400 16px "Patrick Hand"', '400 16px Literata', 'italic 400 16px Literata', '700 16px Onest'].map(f => document.fonts.load(f, 'ğüşıöçİ'))), new Promise(r => setTimeout(r, 2500))]); } catch (e) { }
}
function wrapLines(ctx, text, maxW) {
  const out = [];
  for (const para of text.split('\n')) {
    if (!para) { out.push(''); continue; }
    let line = '';
    for (const word of para.split(/(\s+)/)) {
      const test = line + word;
      if (ctx.measureText(test).width > maxW && line.trim()) { out.push(line.trimEnd()); line = word.trimStart(); }
      else line = test;
      while (ctx.measureText(line).width > maxW && line.length > 1) { let i = line.length - 1; while (i > 1 && ctx.measureText(line.slice(0, i)).width > maxW) i--; out.push(line.slice(0, i)); line = line.slice(i); }
    }
    out.push(line);
  }
  return out;
}
function drawTextBox(ctx, t) {
  ctx.save();
  ctx.font = `${tWeight(t)} ${t.size}px ${FONTS[t.font] || FONTS.sans}`;
  ctx.fillStyle = t.color; ctx.textBaseline = 'top';
  const lh = t.size * 1.3, padX = 3, padY = 2;
  const maxW = t.w ? Math.max(10, t.w - padX * 2 + 1) : 1e5;
  wrapLines(ctx, t.text, maxW).forEach((ln, i) => ctx.fillText(ln, t.x + padX, t.y + padY + i * lh + (lh - t.size) / 2));
  ctx.restore();
}

/* Görseller: {id, x, y, w, h, src (data URL)} */
const imgCache = new Map();
function loadImg(src) {
  let p = imgCache.get(src);
  if (!p) { p = new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); imgCache.set(src, p); }
  return p;
}
async function fileToDataUrl(file, maxDim = 2200) {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, maxDim / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const png = /png|gif|webp/.test(file.type);
    return { src: c.toDataURL(png ? 'image/png' : 'image/jpeg', .9), w: c.width, h: c.height };
  } finally { URL.revokeObjectURL(url); }
}

/* Sayfa içeriğini bir tuvale çiz (küçük resimler, ekran görüntüleri) */
async function paintAnnotations(ctx, ann) {
  if (!ann) return;
  for (const im of ann.i || []) { const img = await loadImg(im.src); if (img) ctx.drawImage(img, im.x, im.y, im.w, im.h); }
  for (const t of ann.t) drawTextBox(ctx, t);
  ctx.globalCompositeOperation = 'multiply';
  for (const st of ann.s) if (st.t === 'hl') paintStroke(ctx, st);
  ctx.globalCompositeOperation = 'source-over';
  for (const st of ann.s) if (st.t !== 'hl') paintStroke(ctx, st);
  for (const n of ann.n || []) drawSticky(ctx, n);
}
/* Yapışkan not (dışa aktarma ve küçük resim için) */
function stickyBox(ctx, n) {
  const fs = 9, pad = 6, hdr = 14, lh = fs * 1.4;
  ctx.font = `400 ${fs}px ${FONTS.sans}`;
  const lines = wrapLines(ctx, n.text || '', Math.max(20, n.w - pad * 2));
  return { fs, pad, hdr, lh, lines, w: n.w, h: Math.max(n.h || 0, hdr + pad + lines.length * lh + pad) };
}
function drawSticky(ctx, n) {
  ctx.save();
  const col = n.color || '#FFE58A';
  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
  if (n.open === false) {
    rr(n.x, n.y, 18, 18, 3); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = .6; ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(n.x + 4.5, n.y + 7); ctx.lineTo(n.x + 13.5, n.y + 7); ctx.moveTo(n.x + 4.5, n.y + 11); ctx.lineTo(n.x + 10.5, n.y + 11); ctx.stroke();
    ctx.restore(); return;
  }
  const b = stickyBox(ctx, n);
  ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1.5;
  rr(n.x, n.y, b.w, b.h, 3); ctx.fillStyle = col; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = 'rgba(0,0,0,.06)'; ctx.fillRect(n.x, n.y + 3, b.w, b.hdr - 3);
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.font = `600 ${7}px ${FONTS.sans}`; ctx.textBaseline = 'middle';
  if (n.title) ctx.fillText(n.title, n.x + b.pad, n.y + b.hdr / 2 + 1);
  ctx.fillStyle = '#26241f'; ctx.font = `400 ${b.fs}px ${FONTS.sans}`; ctx.textBaseline = 'top';
  b.lines.forEach((ln, i) => ctx.fillText(ln, n.x + b.pad, n.y + b.hdr + b.pad * .6 + i * b.lh + (b.lh - b.fs) / 2));
  ctx.restore();
}
