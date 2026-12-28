'use strict';
/* =========================================================
   Yazıyı düzgünleştirme ve şekil tanıma (3.5)
   1) Çizgi stabilizasyonu: kalem hareket ederken titreme ve küçük kancalar temizlenir, harfin biçimi korunur.
      Çizgi kalem ucundan geri kalmaz (son nokta her zaman kalemin ucudur); kalem kalkınca çizgi yerinden oynamaz.
   2) Şekil tanıma: düz çizgi, köşeli çizgi, ok, elips/daire (eğik de olabilir), üçgen, dikdörtgen, çokgen.
   Uzunluklar CSS pikseli olarak düşünülür, sayfa birimine (pt) yakınlaştırmaya bölünerek çevrilir:
   uzaktan da yakından da yazarken aynı his.
   ========================================================= */

/* ---------- kalem başına ayarlar ---------- */
const FEEL_DEF = { fountain: { st: .5, tip: .4 }, ballpoint: { st: .4 }, pencil: { st: .35 }, calli: { st: .4 }, brush: { st: .3 }, hl: { st: .4 }, shape: { st: .45 } };
/* pr: basınç duyarlılığı · st: çizgi stabilizasyonu · tip: uç keskinliği (yalnız dolma kalem). Ayarlanmamışsa genel değer. */
function feelOf(type) {
  const c = penCfg(type) || {}, d = FEEL_DEF[type] || {};
  return { pr: c.pr != null ? c.pr : S.feel.pressure, st: c.st != null ? c.st : d.st || 0, tip: type === 'fountain' ? (c.tip != null ? c.tip : d.tip) : 0 };
}

/* ---------- 1) canlı düzgünleştirme ----------
   Ham noktalar eşit aralıkla (h) yeniden örneklenir, "iki kez Gauss" (2G − G·G) süzgecinden geçer: titreme gider,
   harfin kıvrımı küçülmez. Köşelerde (dönüş > ~75°) süzgeç köşeyi aşmaz: i, u, m gibi harflerin sivri yerleri korunur.
   Kalemin gerisinde kalan kısım kesinleşir ve bir daha hesaplanmaz: uzun çizgide de her adımın maliyeti sabittir. */
class InkSmoother {
  constructor({ z, st, tip, size, taper }) {
    this.px = 1 / z; this.h = Math.max(.22, 1.15 * this.px); this.st = st; this.size = size;
    const sp = Math.pow(st, 1.1) * 7.4, sig = sp * this.px / this.h;   // örnek sayısı cinsinden
    this.k = InkSmoother.kernel(sig); this.R = this.k.length - 1; this.arm = Math.max(2, Math.round(Math.max(3.4, sp * 1.35) * this.px / this.h));   // titreme köşe sanılmasın
    this.tip = tip || 0; this.taperLen = this.tip ? size * (1.6 + 5 * this.tip) : 0; this.brush = taper === 'brush';
    this.x = []; this.y = []; this.w = []; this.corner = [0]; this.done = 0; this.out = []; this.raw = []; this.len = 0; this.lx = this.ly = this.lw = 0; this.rest = 0; this.chk = 1;
  }
  static kernel(sig) {
    if (sig < .3) return [1];
    const r = Math.min(40, Math.ceil(sig * 2.6)), g = []; let s = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * sig * sig)); g.push(v); s += v; } for (let i = 0; i < g.length; i++) g[i] /= s;
    const R = 2 * r, k = new Array(R + 1).fill(0);
    for (let d = 0; d <= R; d++) { let c = 0; for (let i = -r; i <= r; i++) { const j = d - i; if (j >= -r && j <= r) c += g[i + r] * g[j + r]; } k[d] = (d <= r ? 2 * g[d + r] : 0) - c; }
    while (k.length > 2 && Math.abs(k[k.length - 1]) < .002) k.pop();
    let t = k[0]; for (let i = 1; i < k.length; i++) t += 2 * k[i]; return k.map(v => v / t);
  }
  /* ham nokta ekle */
  add(x, y, w) {
    if (!this.raw.length) { this.raw.push({ x, y, w }); this.x.push(x); this.y.push(y); this.w.push(w); this.lx = x; this.ly = y; this.lw = w; return; }
    const d = Math.hypot(x - this.lx, y - this.ly); if (d < .06 * this.px) { this.lw = Math.max(this.lw, w); return; }
    this.raw.push({ x, y, w }); let t = this.h - this.rest;
    while (t <= d) { const f = t / d; this.x.push(this.lx + (x - this.lx) * f); this.y.push(this.ly + (y - this.ly) * f); this.w.push(this.lw + (w - this.lw) * f); t += this.h; }
    this.rest = d - (t - this.h); this.len += d; this.lx = x; this.ly = y; this.lw = w;
  }
  turn(i, a, b) { const X = this.x, Y = this.y, ux = X[i] - X[a], uy = Y[i] - Y[a], vx = X[b] - X[i], vy = Y[b] - Y[i], l = Math.hypot(ux, uy) * Math.hypot(vx, vy); return l ? Math.acos(clamp((ux * vx + uy * vy) / l, -1, 1)) : 0; }
  /* kesinleşmiş köşeleri bul (iki yanında kol uzunluğu kadar örnek olan yerler) */
  corners(final) {
    const n = this.x.length, c = this.arm;
    for (; this.chk < n - (final ? c : 2 * c); this.chk++) {
      const i = this.chk; if (i < c) continue; const t = this.turn(i, i - c, i + c); if (t < 1.42) continue;
      let best = true; for (let j = Math.max(c, i - c); j <= Math.min(n - c - 1, i + c); j++) if (j !== i && this.turn(j, j - c, j + c) > t + (j < i ? -1e-6 : 0)) { best = false; break; }
      if (best && i - this.corner[this.corner.length - 1] > 1) this.corner.push(i);
    }
  }
  /* [a,b] parçası içinde i. örneğin düzgün hâli; uçlarda aynalanır (uç noktalar yerinde kalır) */
  at(i, a, b, V) {
    const k = this.k, get = j => { if (j < a) { let m = 2 * a - j; if (m > b) m = b; return 2 * V[a] - V[m]; } if (j > b) { let m = 2 * b - j; if (m < a) m = a; return 2 * V[b] - V[m]; } return V[j]; };
    let s = k[0] * V[i]; for (let d = 1; d < k.length; d++) s += k[d] * (get(i - d) + get(i + d)); return s;
  }
  avg(V, i, r) { let s = 0, c = 0; for (let j = Math.max(0, i - r); j <= Math.min(V.length - 1, i + r); j++) { s += V[j]; c++; } return s / c; }
  widthAt(i) { let w = this.avg(this.w, i, 2); const d = i * this.h; if (this.taperLen && d < this.taperLen) w *= this.taperK(d); if (this.brush) { const L = this.size * .9; if (d < L) w *= .35 + .65 * d / L; } return Math.max(.2, w); }
  taperK(d) { const t = clamp(d / this.taperLen, 0, 1), e = t * (2 - t); return 1 - .78 * this.tip * (1 - e); }
  /* çizilecek noktalar: [x,y,w,...] */
  points() {
    const n = this.x.length; this.corners(false);
    const lock = Math.max(this.done, n - 2 - this.R - 2 * this.arm);
    this.out.length = this.done * 3;
    this.fill(this.done, lock); this.done = lock; const keep = this.out.length;
    this.fill(lock, n);
    this.tailAt = keep; return this.tail(this.out);
  }
  fill(from, to) {
    const n = this.x.length, C = this.corner; if (from >= to) return; let c = C.length - 1; while (c > 0 && C[c] > from) c--;
    for (let i = from; i < to; i++) {
      while (c < C.length - 1 && C[c + 1] <= i) c++;
      const a = C[c], b = c < C.length - 1 ? C[c + 1] : n - 1;
      if (i === a || i === b) this.out.push(this.x[i], this.y[i], this.widthAt(i)); else this.out.push(this.at(i, a, b, this.x), this.at(i, a, b, this.y), this.widthAt(i));
    }
  }
  /* kalemin gerçek ucu */
  tail(o) { const n = o.length; if (this.raw.length > 1 && n && Math.hypot(o[n - 3] - this.lx, o[n - 2] - this.ly) > .12 * this.px) o.push(this.lx, this.ly, o[n - 1]); return o; }
  /* kalem kalktı: baştaki/sondaki küçük kancaları at, uçları incelt */
  finish() {
    if (this.st >= .2 && this.len > 16 * this.px) this.trim();
    if (this.len < this.size * 1.5) this.taperLen = 0, this.brush = false;   // nokta (i, ü, …): inceltme yok
    this.corners(true); this.done = 0; this.out = []; this.fill(0, this.x.length);
    const o = this.tail(this.out), n = o.length / 3;
    if (this.taperLen || this.brush) {
      const T = Math.min(this.taperLen || this.size * .9, this.len * .35); let d = 0;
      for (let i = n - 1; i >= 0; i--) { if (i < n - 1) d += Math.hypot(o[3 * i] - o[3 * i + 3], o[3 * i + 1] - o[3 * i + 4]); if (d >= T) break; const t = d / T, e = t * (2 - t); o[3 * i + 2] = Math.max(.2, o[3 * i + 2] * (this.taperLen ? 1 - .78 * this.tip * (1 - e) : .4 + .6 * e)); }
    }
    return o;
  }
  trim() {
    const lim = Math.round(4.2 * this.px / this.h), look = Math.round(5 * this.px / this.h), X = this.x, Y = this.y, n = X.length;
    if (n < lim * 2 + look) return;
    const find = (at, dir) => { let bi = 0, bt = 1.15; for (let k = 1; k <= lim; k++) { const i = at + dir * k, j = i + dir * look, ux = X[i] - X[at], uy = Y[i] - Y[at], vx = X[j] - X[i], vy = Y[j] - Y[i], l = Math.hypot(ux, uy) * Math.hypot(vx, vy); const t = l ? Math.acos(clamp((ux * vx + uy * vy) / l, -1, 1)) : 0; if (t > bt) { bt = t; bi = k; } } return bi; };
    const a = find(0, 1), b = find(n - 1, -1);
    if (b) { X.length = Y.length = this.w.length = n - b; this.lx = X[X.length - 1]; this.ly = Y[Y.length - 1]; }
    if (a) { X.splice(0, a); Y.splice(0, a); this.w.splice(0, a); }
    if (a || b) { this.corner = [0]; this.chk = 1; }
  }
}

/* ---------- 2) şekil tanıma ---------- */
const V2 = { d: (a, b) => Math.hypot(a.x - b.x, a.y - b.y), ang: (a, b) => Math.atan2(b.y - a.y, b.x - a.x), mid: (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }) };
const angDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
const toAxis = t => { const q = Math.PI / 2, r = Math.round(t / q) * q; return t - r; };   // en yakın yatay/dikeye uzaklık
function resamplePts(pts, h) { const o = [{ x: pts[0].x, y: pts[0].y }]; let rest = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], d = V2.d(a, b); if (!d) continue; let t = h - rest; while (t <= d) { o.push({ x: a.x + (b.x - a.x) * t / d, y: a.y + (b.y - a.y) * t / d }); t += h; } rest = d - (t - h); } const l = pts[pts.length - 1]; if (V2.d(o[o.length - 1], l) > h * .3) o.push({ x: l.x, y: l.y }); return o; }
const turnAt = (P, i, a, b) => Math.abs(angDiff(V2.ang(P[a], P[i]), V2.ang(P[i], P[b])));
/* çizginin başındaki ve sonundaki kancayı at */
function trimHook(P, lim) {
  const one = Q => { const L = Math.min(lim, Math.floor(Q.length * .16)); let bi = 0, bt = 1; for (let k = 1; k <= L; k++) { const j = Math.min(Q.length - 1, k + Math.max(4, Math.round(lim * .8))); const t = turnAt(Q, k, 0, j); if (t > bt) { bt = t; bi = k; } } return bi ? Q.slice(bi) : Q; };
  return one(one(P).reverse()).reverse();
}
/* kapalı döngüyü sadeleştir → köşeler */
function loopVerts(P, eps) {
  const cx = P.reduce((s, q) => s + q.x, 0) / P.length, cy = P.reduce((s, q) => s + q.y, 0) / P.length;
  let s = 0, bd = -1; P.forEach((q, i) => { const d = Math.hypot(q.x - cx, q.y - cy); if (d > bd) { bd = d; s = i; } });
  const L = P.slice(s).concat(P.slice(0, s)); L.push(L[0]);
  let v = rdp(L, eps); v.pop(); return v;
}
function cleanVerts(v, minTurn, closed) {
  for (let pass = 0; pass < 4; pass++) {
    const n = v.length, w = v.filter((q, i) => { if (!closed && (i === 0 || i === n - 1)) return true; return Math.abs(angDiff(V2.ang(v[(i - 1 + n) % n], q), V2.ang(q, v[(i + 1) % n]))) > minTurn; });
    if (w.length === v.length) break; v = w; if (v.length < 3) break;
  }
  return v;
}
/* çok kısa kenarları (yuvarlatılmış köşe) tek köşede birleştir: komşu kenarların kesişimi */
function mergeShort(v, min, closed) {
  for (let g = 0; g < 6; g++) {
    const n = v.length; if (n < 4) break; let k = -1;
    for (let i = 0; i < (closed ? n : n - 1); i++) { const a = v[i], b = v[(i + 1) % n]; if (V2.d(a, b) < min && (closed || (i > 0 && i < n - 2))) { k = i; break; } }
    if (k < 0) break;
    const a = v[k], b = v[(k + 1) % n], p = v[(k - 1 + n) % n], q = v[(k + 2) % n], X = lineCross(p, a, b, q) || V2.mid(a, b), use = V2.d(X, a) < min * 1.6 ? X : V2.mid(a, b);
    const w = v.slice(); w[k] = use; w.splice((k + 1) % n, 1); v = w;
  }
  return v;
}
function lineCross(a, b, c, d) { const x1 = b.x - a.x, y1 = b.y - a.y, x2 = d.x - c.x, y2 = d.y - c.y, k = x1 * y2 - y1 * x2; if (Math.abs(k) < 1e-6) return null; const t = ((c.x - a.x) * y2 - (c.y - a.y) * x2) / k; return { x: a.x + x1 * t, y: a.y + y1 * t }; }
/* neredeyse yatay/dikey kenarları tam yatay/dikey yap (köşeler ortaklaşa oynar) */
function snapEdges(v, closed, tol = .14) {
  const n = v.length, gx = v.map((_, i) => i), gy = v.map((_, i) => i), f = (g, i) => { while (g[i] !== i) i = g[i]; return i; };
  for (let i = 0; i < (closed ? n : n - 1); i++) { const j = (i + 1) % n, t = V2.ang(v[i], v[j]), o = toAxis(t); if (Math.abs(o) > tol) continue; const hor = Math.abs(Math.cos(t)) > .7, g = hor ? gy : gx; g[f(g, i)] = f(g, j); }
  const mean = (g, k) => { const m = {}; v.forEach((q, i) => { const r = f(g, i); (m[r] = m[r] || []).push(q[k]); }); return v.map((_, i) => { const a = m[f(g, i)]; return a.reduce((s, x) => s + x, 0) / a.length; }); };
  const xs = mean(gx, 'x'), ys = mean(gy, 'y'); return v.map((_, i) => ({ x: xs[i], y: ys[i] }));
}
const polyErr = (P, v, closed) => { let s = 0; for (const q of P) { let m = 1e9; for (let i = 0; i < (closed ? v.length : v.length - 1); i++) { const a = v[i], b = v[(i + 1) % v.length]; m = Math.min(m, segDist(q.x, q.y, a.x, a.y, b.x, b.y)); } s += m; } return s / P.length; };
/* alan momentlerinden elips: eğik elipsler de bulunur */
function fitEllipse(P) {
  let A = 0, cx = 0, cy = 0; const n = P.length, ox = P[0].x, oy = P[0].y;
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], x0 = a.x - ox, y0 = a.y - oy, x1 = b.x - ox, y1 = b.y - oy, c = x0 * y1 - x1 * y0; A += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c; }
  if (Math.abs(A) < 1e-6) return null; cx /= 3 * A; cy /= 3 * A; let xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], x0 = a.x - ox - cx, y0 = a.y - oy - cy, x1 = b.x - ox - cx, y1 = b.y - oy - cy, c = x0 * y1 - x1 * y0; xx += (x0 * x0 + x0 * x1 + x1 * x1) * c; yy += (y0 * y0 + y0 * y1 + y1 * y1) * c; xy += (x0 * y1 + 2 * x0 * y0 + 2 * x1 * y1 + x1 * y0) * c; }
  xx /= 6 * A; yy /= 6 * A; xy /= 12 * A;
  const th = .5 * Math.atan2(2 * xy, xx - yy), m = (xx + yy) / 2, d = Math.hypot((xx - yy) / 2, xy);
  return { kind: 'ellipse', cx: cx + ox, cy: cy + oy, rx: 2 * Math.sqrt(Math.max(1e-6, m + d)), ry: 2 * Math.sqrt(Math.max(1e-6, m - d)), rot: th };
}
function ellipseErr(P, e) { const c = Math.cos(e.rot), s = Math.sin(e.rot); let t = 0; for (const q of P) { const x = q.x - e.cx, y = q.y - e.cy, u = x * c + y * s, v = -x * s + y * c, r = Math.hypot(u / e.rx, v / e.ry) || 1e-6; t += Math.abs(r - 1) * Math.hypot(u, v) / r; } return t / P.length; }

/* Ham noktalardan şekil. z: yakınlaştırma. Dönen: {kind:'line'|'polyline'|'arrow'|'poly'|'ellipse', ...} ya da null */
function recognizeShape(raw, z = 1) {
  const px = 1 / z; if (!raw || raw.length < 3) return null;
  let P = resamplePts(raw, 1.6 * px); if (P.length < 6) return null;
  P = trimHook(P, Math.round(10 / 1.6));
  // hafif düzgünleştir (titreme köşe sanılmasın)
  P = P.map((q, i) => { let x = 0, y = 0, c = 0; for (let j = -2; j <= 2; j++) { const p = P[clamp(i + j, 0, P.length - 1)], w = 3 - Math.abs(j); x += p.x * w; y += p.y * w; c += w; } return i < 1 || i > P.length - 2 ? q : { x: x / c, y: y / c }; });
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, len = 0; P.forEach((q, i) => { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); if (i) len += V2.d(q, P[i - 1]); });
  const diag = Math.hypot(x1 - x0, y1 - y0), n = P.length; if (diag < 9 * px) return null;
  const a = P[0], b = P[n - 1], gap = V2.d(a, b);
  // düz çizgi
  if (gap > len * .88) { let dev = 0; for (const q of P) dev = Math.max(dev, segDist(q.x, q.y, a.x, a.y, b.x, b.y)); if (dev < gap * .075 + 1.5 * px) return { kind: 'line', pts: snapLine(a, b) }; }
  // kapalı mı? uçlar birbirine yakınsa ya da çizgi başladığı yeri geçip biraz taştıysa fazlalık kesilir
  let loop = null;
  { let m = 1e9, bi = 0, bj = n - 1; const e = Math.floor(n * .28); for (let i = 0; i < e; i++) for (let j = n - 1; j > n - 1 - e; j--) { const d = V2.d(P[i], P[j]) + (i + (n - 1 - j)) * .02 * px; if (d < m) { m = d; bi = i; bj = j; } }
    if (m < Math.max(9 * px, diag * .1) && bj - bi > n * .6) loop = P.slice(bi, bj + 1); else if (gap < diag * .24) loop = P.slice(); }
  if (loop && loop.length > 8) {
    const el = fitEllipse(loop); let v = cleanVerts(loopVerts(loop, Math.max(3 * px, diag * .06)), .5, true); v = cleanVerts(mergeShort(v, diag * .13, true), .45, true);
    const ee = el ? ellipseErr(loop, el) / diag : 1, pe = v.length >= 3 ? polyErr(loop, v, true) / diag : 1, big = el && el.ry > el.rx * .06;
    const asEl = big && ee < .05 && (v.length < 3 || ee < pe * 1.05 || (v.length > 4 && ee < pe * 1.8) || ee < .013);
    if (asEl) return snapEllipse(el);
    if (v.length >= 3 && v.length <= 8 && pe < .035) return { kind: 'poly', pts: regularPoly(v) };
    if (big && ee < .07) return snapEllipse(el);
    return null;
  }
  // köşeli açık çizgi / ok
  const eps = Math.max(3 * px, Math.min(diag, len * .5) * .045); let v = cleanVerts(rdp(P, eps), .42, false); v = cleanVerts(mergeShort(v, Math.min(11 * px, diag * .1), false), .42, false);
  const ar = arrowOf(v); if (ar) return ar;
  { const hk = Math.min(12 * px, len * .13); if (v.length > 2 && V2.d(v[0], v[1]) < hk) v = v.slice(1); if (v.length > 2 && V2.d(v[v.length - 1], v[v.length - 2]) < hk) v = v.slice(0, -1); }   // uçtaki kanca köşe sayılmaz
  if (v.length === 2) { const [q0, q1] = v; let dev = 0; for (const q of P) dev = Math.max(dev, segDist(q.x, q.y, q0.x, q0.y, q1.x, q1.y)); return dev < V2.d(q0, q1) * .085 + 2 * px ? { kind: 'line', pts: snapLine(q0, q1) } : null; }
  if (v.length > 2 && v.length <= 9 && polyErr(P, v, false) < diag * .022 + .6 * px) {
    const w = Math.max(4, Math.round(Math.min(9 * px, len * .07) / (1.6 * px)));
    const sharp = v.slice(1, -1).every((q, k) => { let i = 0, m = 1e9; P.forEach((p, j) => { const d = V2.d(p, q); if (d < m) { m = d; i = j; } }); const full = Math.abs(angDiff(V2.ang(v[k], q), V2.ang(q, v[k + 2]))); let t = 0; for (let j = Math.max(w, i - 3); j <= Math.min(P.length - 1 - w, i + 3); j++) t = Math.max(t, turnAt(P, j, j - w, j + w)); return t > full * .62; });
    if (sharp) return { kind: 'polyline', pts: snapEdges(v, false, .13) };
  }
  return null;
}
function snapLine(a, b) {
  const t = V2.ang(a, b), o = toAxis(t), m = V2.mid(a, b), L = V2.d(a, b) / 2;
  if (Math.abs(o) < .13) return Math.abs(Math.cos(t)) > .7 ? [{ x: a.x, y: m.y }, { x: b.x, y: m.y }] : [{ x: m.x, y: a.y }, { x: m.x, y: b.y }];
  const d = toAxis(t - Math.PI / 4); if (Math.abs(d) < .06) { const q = t - d; return [{ x: m.x - Math.cos(q) * L, y: m.y - Math.sin(q) * L }, { x: m.x + Math.cos(q) * L, y: m.y + Math.sin(q) * L }]; }
  return [a, b];
}
function snapEllipse(e) {
  let { cx, cy, rx, ry, rot } = e; if (ry / rx > .87) { const r = Math.sqrt(rx * ry); return { kind: 'ellipse', cx, cy, rx: r, ry: r, rot: 0 }; }
  const o = toAxis(rot); if (Math.abs(o) < .1) { rot = Math.round((rot - o) / (Math.PI / 2)) % 2 ? Math.PI / 2 : 0; if (rot) { [rx, ry] = [ry, rx]; rot = 0; } }
  return { kind: 'ellipse', cx, cy, rx, ry, rot };
}
function regularPoly(v) {
  const n = v.length;
  if (n === 4) {
    const E = v.map((q, i) => ({ t: V2.ang(q, v[(i + 1) % 4]), l: V2.d(q, v[(i + 1) % 4]) })), right = E.every((e, i) => Math.abs(Math.abs(angDiff(E[(i + 1) % 4].t, e.t)) - Math.PI / 2) < .29);
    if (right) { // dikdörtgen: kenarların ortak yönü, eksene yakınsa tam yatay
      let sx = 0, sy = 0; for (const e of E) { sx += Math.cos(4 * e.t) * e.l; sy += Math.sin(4 * e.t) * e.l; } let th = Math.atan2(sy, sx) / 4; if (Math.abs(th) < .16) th = 0;
      const c = Math.cos(th), s = Math.sin(th), Q = v.map(q => ({ u: q.x * c + q.y * s, w: -q.x * s + q.y * c })), us = Q.map(q => q.u).sort((a, b) => a - b), ws = Q.map(q => q.w).sort((a, b) => a - b);
      let u0 = (us[0] + us[1]) / 2, u1 = (us[2] + us[3]) / 2, w0 = (ws[0] + ws[1]) / 2, w1 = (ws[2] + ws[3]) / 2; const W = u1 - u0, H = w1 - w0;
      if (Math.abs(W / H - 1) < .1) { const m = (W + H) / 4, cu = (u0 + u1) / 2, cw = (w0 + w1) / 2; u0 = cu - m; u1 = cu + m; w0 = cw - m; w1 = cw + m; }
      return [[u0, w0], [u1, w0], [u1, w1], [u0, w1]].map(([u, w]) => ({ x: u * c - w * s, y: u * s + w * c }));
    }
    const par = i => Math.abs(Math.abs(angDiff(E[i].t, E[i + 2].t)) - Math.PI) < .22; let w = snapEdges(v, true, .16);
    if (par(0) && par(1)) { const c = { x: (w[0].x + w[1].x + w[2].x + w[3].x) / 4, y: (w[0].y + w[1].y + w[2].y + w[3].y) / 4 }; w = w.map((q, i) => { const o = w[(i + 2) % 4]; return { x: c.x + (q.x - o.x) / 2, y: c.y + (q.y - o.y) / 2 }; }); w = snapEdges(w, true, .16); }
    return w;
  }
  let w = snapEdges(v, true, .15);
  if (n === 3) { // ikizkenar: taban yatay/dikeyse tepe tabanın ortasına
    for (let i = 0; i < 3; i++) { const a = w[i], b = w[(i + 1) % 3], c = w[(i + 2) % 3], l1 = V2.d(a, c), l2 = V2.d(b, c); if (Math.abs(l1 - l2) / Math.max(l1, l2) > .1) continue; const m = V2.mid(a, b); if (Math.abs(a.y - b.y) < 1e-6) w[(i + 2) % 3] = { x: m.x, y: c.y }; else if (Math.abs(a.x - b.x) < 1e-6) w[(i + 2) % 3] = { x: c.x, y: m.y }; else continue; break; }
  }
  return w;
}
/* tek seferde çizilen ok: gövde + uçta geri dönen iki kısa kanat */
function arrowOf(v) {
  if (v.length < 4 || v.length > 6) return null; const L = V2.d(v[0], v[1]), t = V2.ang(v[1], v[0]), tip = v[1];
  const wing = q => { const l = V2.d(tip, q), g = Math.abs(angDiff(V2.ang(tip, q), t)); return l > L * .06 && l < L * .6 && g > .2 && g < 1.25; };
  if (!wing(v[2])) return null; const side = q => Math.sign(angDiff(V2.ang(tip, q), t)), rest = v.slice(3), other = rest.find(q => wing(q) && side(q) !== side(v[2])); if (!other) return null;
  const [a, b] = snapLine(v[0], tip), th = V2.ang(b, a), wl = clamp((V2.d(tip, v[2]) + V2.d(tip, other)) / 2, L * .1, L * .4), g = .5;
  return { kind: 'arrow', pts: [a, b, { x: b.x + Math.cos(th + g) * wl, y: b.y + Math.sin(th + g) * wl }, b, { x: b.x + Math.cos(th - g) * wl, y: b.y + Math.sin(th - g) * wl }] };
}
/* şekil → noktalar (silgi ve seçim nokta nokta baktığı için aralıklı) */
function shapeOutline(sh, step = 2.5) {
  const out = [], seg = (a, b) => { const n = Math.max(1, Math.ceil(V2.d(a, b) / step)); for (let i = 0; i < n; i++) out.push({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }); };
  if (sh.kind === 'ellipse') { const c = Math.cos(sh.rot || 0), s = Math.sin(sh.rot || 0), per = Math.PI * (3 * (sh.rx + sh.ry) - Math.sqrt((3 * sh.rx + sh.ry) * (sh.rx + 3 * sh.ry))), n = Math.max(48, Math.ceil(per / 1.6)); for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2, u = sh.rx * Math.cos(t), v = sh.ry * Math.sin(t); out.push({ x: sh.cx + u * c - v * s, y: sh.cy + u * s + v * c }); } return out; }
  const v = sh.pts, closed = sh.kind === 'poly'; for (let i = 0; i < (closed ? v.length : v.length - 1); i++) seg(v[i], v[(i + 1) % v.length]); const e = closed ? v[0] : v[v.length - 1]; out.push({ x: e.x, y: e.y }); return out;
}
/* şekle uymayan çizgi (kavis, dalga): güçlü düzgünleştirilmiş eğri */
function smoothCurve(raw, z, size) { const k = new InkSmoother({ z, st: .95, size }); for (const q of raw) k.add(q.x, q.y, size); const o = k.finish(), r = []; for (let i = 0; i < o.length; i += 3) r.push({ x: o[i], y: o[i + 1] }); return r; }
window.recognizeShape = recognizeShape; window.shapeOutline = shapeOutline; window.InkSmoother = InkSmoother;

/* =========================================================
   Karalayarak silme (3.6)
   El yazısı da ileri geri gider ("m", "w", "ıll", bitişik yazı); o yüzden yalnız biçime bakmak yetmez. Karalama sayılması için:
     1) en az 5 uzun, düze yakın ve aynı doğrultuda geçiş olmalı, yolun çoğu bu geçişlerden oluşmalı,
     2) geçişlerin çoğu var olan yazının İÇİNDEN geçmeli (uçları değmek yetmez: kutu içini taramak kutuyu silmez),
     3) altındaki yazı karalamanın altında kalmalı; aynı harfin üstünden yeniden gitmek karalama değildir.
   Ham noktalarla çalışır, sayfadan bağımsızdır. Dönen: null ya da { s: silinecek çizgiler, t: silinecek metin kutuları }.
   ========================================================= */
function scribblePasses(raw, z) {
  const px = 1 / z, P = []; let L = 0;
  for (const q of raw) { const l = P[P.length - 1]; if (l) { const d = Math.hypot(q.x - l.x, q.y - l.y); if (d < 1.2 * px) continue; L += d; } P.push({ x: q.x, y: q.y, l: L }); }
  const n = P.length; if (n < 10 || L < 70 * px) return null;
  let best = null;
  for (let k = 0; k < 12; k++) {
    const c = Math.cos(k * Math.PI / 12), s = Math.sin(k * Math.PI / 12), u = P.map(q => q.x * c + q.y * s);
    let lo = Infinity, hi = -Infinity; for (const v of u) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const h = Math.max(5 * px, (hi - lo) * .16), turn = [0]; let dir = 0, e = 0;
    for (let i = 1; i < n; i++) {
      const d = u[i] - u[e];
      if (!dir) { if (Math.abs(d) > h) { dir = d > 0 ? 1 : -1; e = i; } }
      else if (d * dir > 0) e = i; else if (-d * dir > h) { turn.push(e); dir = -dir; e = i; }
    }
    turn.push(n - 1);
    const all = []; for (let i = 1; i < turn.length; i++) { const a = turn[i - 1], b = turn[i]; if (b > a) all.push({ a, b, du: Math.abs(u[b] - u[a]), ch: Math.hypot(P[b].x - P[a].x, P[b].y - P[a].y), pl: P[b].l - P[a].l }); }
    if (all.length < 5) continue;
    const ref = all.map(q => q.du).sort((a, b) => a - b)[Math.floor(all.length * .75)]; if (ref < 11 * px) continue;
    const ps = all.filter(q => q.du >= ref * .5 && q.ch >= q.pl * .74 && q.du >= q.ch * .68); if (ps.length < 5) continue;
    const frac = ps.reduce((a, q) => a + q.pl, 0) / L; if (frac < .74) continue;
    let v0 = Infinity, v1 = -Infinity; for (const q of P) { const v = q.y * c - q.x * s; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    if ((v1 - v0) / (ps.length - 1) > ref * .62) continue;
    const score = ps.reduce((a, q) => a + q.du, 0) / L; if (!best || score > best.score) best = { score, ps, P, u, c, s, ref };
  }
  return best;
}
function scribbleHull(pts) {
  const P = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y); if (P.length < 3) return P;
  const cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x), lo = [], up = [];
  for (const q of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  up.pop(); lo.pop(); return lo.concat(up);
}
function inPoly(x, y, poly) { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) ins = !ins; } return ins; }
function scribbleTargets(raw, z, strokes, texts, hlToo) {
  const G = scribblePasses(raw, z); if (!G) return null;
  const px = 1 / z, { P, ps, u, c, s } = G, N = ps.length, hull0 = scribbleHull(P); if (hull0.length < 3) return null;
  // karalamanın kapladığı alan: çizgi kalınlığı kadar pay
  const hx = hull0.reduce((a, q) => a + q.x, 0) / hull0.length, hy = hull0.reduce((a, q) => a + q.y, 0) / hull0.length, grow = 2.5 * px;
  const wide = r => hull0.map(q => { const dx = q.x - hx, dy = q.y - hy, d = Math.hypot(dx, dy) || 1; return { x: q.x + dx / d * r, y: q.y + dy / d * r }; }), poly = wide(grow), rim = wide(6 * px);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of poly) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
  // bir çizginin içinden kaç ayrı geçiş geçiyor (geçişin uçları sayılmaz) ve ne kadarı alanın içinde
  const look = o => {
    const q = o.p, m = q.length / 3, hit = new Set(); let ins = 0;
    for (let i = 0; i < m; i++) if (inPoly(q[3 * i], q[3 * i + 1], poly)) ins++;
    if (!ins) return null;
    ps.forEach((g, gi) => {
      const ua = u[g.a], ub = u[g.b], w = ub - ua;
      for (let i = g.a; i < g.b && !hit.has(gi); i++) {
        const f = (u[i] - ua) / w; if (f < .1 || f > .9) continue;
        const a = P[i], b = P[i + 1], tol = 2.2 * px, ax0 = Math.min(a.x, b.x) - tol, ax1 = Math.max(a.x, b.x) + tol, ay0 = Math.min(a.y, b.y) - tol, ay1 = Math.max(a.y, b.y) + tol;
        for (let j = 1; j < m; j++) {
          const cx = q[3 * j - 3], cy = q[3 * j - 2], dx = q[3 * j], dy = q[3 * j + 1];
          if (Math.max(cx, dx) < ax0 || Math.min(cx, dx) > ax1 || Math.max(cy, dy) < ay0 || Math.min(cy, dy) > ay1) continue;
          if (segDist(a.x, a.y, cx, cy, dx, dy) < tol) { hit.add(gi); break; }
          const rx = b.x - a.x, ry = b.y - a.y, sx = dx - cx, sy = dy - cy, k = rx * sy - ry * sx; if (Math.abs(k) < 1e-9) continue;
          const t = ((cx - a.x) * sy - (cy - a.y) * sx) / k, v = ((cx - a.x) * ry - (cy - a.y) * rx) / k; if (t >= 0 && t <= 1 && v >= 0 && v <= 1) { hit.add(gi); break; }
        }
      }
    });
    return { o, hit, ins: ins / m };
  };
  const near = strokes.filter(o => { const b = strokeBB(o); return b.x1 >= x0 && b.x0 <= x1 && b.y1 >= y0 && b.y0 <= y1; });
  const ink = near.filter(o => o.t !== 'hl').map(look).filter(Boolean), hl = near.filter(o => o.t === 'hl').map(look).filter(Boolean);
  // metin kutuları: geçişlerin orta bölümü yazının üstünden geçmeli
  const tx = [];
  for (const t of texts || []) {
    const tw = t.w || 20, th = t.h || 20; if (t.x > x1 || t.x + tw < x0 || t.y > y1 || t.y + th < y0) continue;
    const hit = new Set(); ps.forEach((g, gi) => { let k = 0, all = 0; for (let i = g.a; i <= g.b; i++) { const f = (u[i] - u[g.a]) / (u[g.b] - u[g.a]); if (f < .15 || f > .85) continue; all++; if (P[i].x > t.x && P[i].x < t.x + tw && P[i].y > t.y && P[i].y < t.y + th) k++; } if (all ? k / all >= .4 : inPoly((P[g.a].x + P[g.b].x) / 2, (P[g.a].y + P[g.b].y) / 2, [{ x: t.x, y: t.y }, { x: t.x + tw, y: t.y }, { x: t.x + tw, y: t.y + th }, { x: t.x, y: t.y + th }])) hit.add(gi); });
    let k = 0; for (let i = 0; i < 12; i++) for (let j = 0; j < 5; j++) if (inPoly(t.x + tw * (i + .5) / 12, t.y + th * (j + .5) / 5, poly)) k++;
    tx.push({ o: t, hit, ins: k / 60 });
  }
  const need = Math.max(4, Math.ceil(N * .5)), through = new Set();
  for (const k of ink) for (const g of k.hit) through.add(g); for (const k of tx) for (const g of k.hit) through.add(g);
  let ok = through.size >= need && (ink.some(k => k.hit.size >= 3 && k.ins >= .6) || ink.filter(k => k.hit.size >= 1 && k.ins >= .6).length >= 2 || tx.some(k => k.hit.size >= 4 && k.ins >= .4));
  // geçişlere paralel duran çizgi (tire, alt çizgi): içinden az geçilir ama tamamı karalamanın altındadır
  const along = o => { const q = o.p; let a = Infinity, b = -Infinity; for (let i = 0; i < q.length; i += 3) { const v = q[i] * c + q[i + 1] * s; if (v < a) a = v; if (v > b) b = v; } return b - a; };
  if (!ok && N >= 6) ok = ink.some(k => k.ins >= .85 && k.hit.size >= 2 && along(k.o) >= G.ref * .4);
  if (ok && !tx.length) {
    // aynı harfin üstünden yeniden gitmek: karalamanın çoğu eski çizginin tam üstündeyse silme
    const segs = ink.filter(k => k.hit.size); let on = 0, tot = 0; const step = Math.max(1, Math.floor(P.length / 80));
    for (let i = 0; i < P.length; i += step) { tot++; const q = P[i]; if (segs.some(k => { const p = k.o.p, tol = Math.max(1.6 * px, p[2] * .6); for (let j = 3; j < p.length; j += 3) if (segDist(q.x, q.y, p[j - 3], p[j - 2], p[j], p[j + 1]) < tol) return true; return false; })) on++; }
    if (on / tot > .55) ok = false;
  }
  // yalnız fosforlu varsa: harf boyundaki yazı değil, şeridi boydan boya geçen belirgin bir karalama gerekir
  const hlHit = k => { const w = k.o.p[2] || 10; return ps.filter((g, gi) => k.hit.has(gi) && g.ch >= w * 1.25).length; };
  if (!ok) { if (!hlToo || N < 6 || !hl.some(k => hlHit(k) >= 5 && k.ins >= .4)) return null; }
  const S1 = new Set(), T1 = new Set();
  for (const k of ink) if (k.ins >= .45 || (k.hit.size >= 2 && k.ins >= .25)) S1.add(k.o);
  // kelimenin kenarda kalan noktası, çengeli: küçük ve hemen dibindeyse o da gider
  for (const o of near) if (o.t !== 'hl' && !S1.has(o)) { const b = strokeBB(o), q = o.p, m = q.length / 3; if (Math.max(b.x1 - b.x0, b.y1 - b.y0) > G.ref * .6) continue; let k = 0; for (let i = 0; i < m; i++) if (inPoly(q[3 * i], q[3 * i + 1], rim)) k++; if (k / m >= .6) S1.add(o); }
  for (const k of tx) if (k.hit.size >= 3 && k.ins >= .4) T1.add(k.o);
  if (hlToo) for (const k of hl) if (k.ins >= .5) S1.add(k.o);
  return S1.size || T1.size ? { s: S1, t: T1 } : null;
}
window.scribbleTargets = scribbleTargets;
