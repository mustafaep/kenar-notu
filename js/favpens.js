'use strict';
/* =========================================================
   Favori kalemler ve araç çubuğu ayarları (3.6)
   Favoriler çubukta gerçek kalemler gibi bir tepside durur: gövde rengi = mürekkep, gövdedeki çizgi = kalınlık,
   uç = kalem türü. Seçili kalem yukarı kalkar. Bir favori kalemin bütün ayarını taşır (kalınlık, opaklık, renk,
   çizgi biçimi, uç keskinliği, basınç, stabilizasyon).
   S.fav içinde adı olanlar kalem stilleridir (styles.js); burada yalnız adsız olanlar vardır.
   ========================================================= */
const FAV_MAX = 12;
const lumOf = c => { const m = /^#?([0-9a-f]{6})/i.exec(c || ''); if (!m) return 0; const n = parseInt(m[1], 16); return (.299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255)) / 255; };

/* ucu yukarı bakan kalem çizimi (32 × 54) */
function penGlyph(fv) {
  const c = fv.color || '#1a2033', t = fv.type, mark = lumOf(c) > .62 ? 'rgba(26,32,51,.82)' : '#fff';
  const body = (x, w, y, r = 3) => `<path class="pb" d="M${x} 56V${y + r}a${r} ${r} 0 01${r}-${r}h${w - 2 * r}a${r} ${r} 0 01${r} ${r}V56z" fill="${c}"/><path d="M${x + 2.6} ${y + r + 1}V56" stroke="#fff" stroke-opacity=".32" stroke-width="1.7" stroke-linecap="round"/>`;
  const metal = '#E4E9F2', edge = '#8E9AB0';
  const th = clamp(t === 'hl' ? 1.6 + (fv.size || 14) * .16 : 1 + Math.log2(1 + (fv.size || 2)) * 1.25, 1, 7);
  const band = (x, w, y) => `<path d="M${x} ${y}h${w}" stroke="${mark}" stroke-width="${th.toFixed(1)}" stroke-linecap="round"${fv.d === 'dash' ? ' stroke-dasharray="3.4 3.4"' : fv.d === 'dot' ? ' stroke-dasharray=".1 3.6"' : ''}/>`;
  const k = {
    fountain: () => body(8, 16, 25) + `<rect x="10" y="21" width="12" height="4.4" rx="1" fill="#C8A24C"/><path d="M10.4 21C10 14.6 13 9 16 3c3 6 6 11.6 5.6 18z" fill="${metal}" stroke="${edge}" stroke-width=".9" stroke-linejoin="round"/><path d="M16 6v8.6" stroke="${edge}" stroke-width="1"/><circle cx="16" cy="16" r="1.5" fill="${edge}"/>` + band(12.5, 7, 37),
    ballpoint: () => body(9, 14, 22) + `<path d="M10 22l3.4-11.5h5.2L22 22z" fill="${metal}" stroke="${edge}" stroke-width=".9" stroke-linejoin="round"/><path d="M14.2 10.5L16 4.5l1.8 6z" fill="${c}" class="pb"/>` + band(13, 6, 37),
    pencil: () => `<path class="pb" d="M8 56V22h16v34z" fill="${c}"/><path d="M13 23v33M19 23v33" stroke="#000" stroke-opacity=".13" stroke-width="1"/><path d="M8 22.4L14 8h4l6 14.4c-1.7 1.5-3.5 1.3-5.3 0-1.7 1.5-3.7 1.5-5.4 0-1.8 1.3-3.6 1.5-5.3 0z" fill="#EDCFA0" stroke="#C39E66" stroke-width=".7" stroke-linejoin="round"/><path class="pb" d="M14 8l2-5 2 5z" fill="${c}"/>` + band(12.5, 7, 37),
    calli: () => body(8, 16, 25) + `<path d="M10 25l1.4-9L10.6 8.5 21.4 4l-.8 12L22 25z" fill="${metal}" stroke="${edge}" stroke-width=".9" stroke-linejoin="round"/><path d="M11.4 16h9.2" stroke="${edge}" stroke-width="1"/><path class="pb" d="M10.6 8.5L21.4 4l-.2 3.2-10.3 4.3z" fill="${c}"/>` + band(12.5, 7, 37),
    brush: () => body(9, 14, 28) + `<path d="M9.6 28l.8-7h11.2l.8 7z" fill="${metal}" stroke="${edge}" stroke-width=".9" stroke-linejoin="round"/><path class="pb" d="M10.4 21C8.6 14.4 14 11.4 15.4 3c5 5.4 8 11.6 6.2 18z" fill="${c}"/><path d="M14.4 19c-.8-4 1.6-6.6 2-10" stroke="#fff" stroke-opacity=".35" stroke-width="1.2" stroke-linecap="round" fill="none"/>` + band(13, 6, 39),
    hl: () => body(5, 22, 28, 4) + `<path d="M6.4 28l3.4-7.4h12.4l3.4 7.4z" fill="${metal}" stroke="${edge}" stroke-width=".9" stroke-linejoin="round"/><path class="pb" d="M11 20.6V11L21 5.4v15.2z" fill="${c}"/>` + band(10.5, 11, 40),
    shape: () => body(7, 18, 24) + `<path d="M9 24l4.2-12.5h5.6L23 24z" fill="${metal}" stroke="${edge}" stroke-width=".9" stroke-linejoin="round"/><path class="pb" d="M14.2 11.5L16 5l1.8 6.5z" fill="${c}"/><circle cx="13.9" cy="33.4" r="3.4" fill="none" stroke="${mark}" stroke-width="1.4"/><rect x="15" y="34.6" width="6" height="6" rx=".8" fill="none" stroke="${mark}" stroke-width="1.4"/>` + (fv.d ? `<path d="M11 45.5h10" stroke="${mark}" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="${fv.d === 'dot' ? '.1 3.3' : '3 3'}"/>` : '')
  };
  return `<svg class="pg" viewBox="0 0 32 54" aria-hidden="true">${(k[t] || k.ballpoint)()}</svg>`;
}
const penGlyphEl = (fv, cls = '') => { const s = h('span', { class: 'pgl ' + cls, 'aria-hidden': 'true' }); s.innerHTML = penGlyph(fv); return s; };

/* ---------- favori verisi ---------- */
const favPens = () => S.fav.map((f, i) => [f, i]).filter(([f]) => !f.name);
const curPenType = () => ed.tool === 'hl' ? 'hl' : S.pen.type;
function penSnap(type = curPenType()) {
  const c = penCfg(type), o = { type, size: c.size, color: c.color, o: c.o };
  for (const k of ['d', 'pr', 'st', 'tip']) if (c[k] != null && c[k] !== '') o[k] = c[k];
  return o;
}
const favSame = (a, b) => a.type === b.type && (a.color || '').toLowerCase() === (b.color || '').toLowerCase() && Math.abs((a.size || 0) - (b.size || 0)) < .01 && Math.abs((a.o || 1) - (b.o || 1)) < .011 && (a.d || '') === (b.d || '');
function favIsCurrent(fv) { return !fv.name && !S.hand.style && ed.tool === (fv.type === 'hl' ? 'hl' : 'pen') && favSame(fv, penSnap()); }
const favMeta = fv => String(+(+fv.size).toFixed(1)).replace('.', ',') + ' pt' + (fv.o < .995 ? ' · %' + Math.round(fv.o * 100) : '') + (fv.d === 'dash' ? ' · kesikli' : fv.d === 'dot' ? ' · noktalı' : '');
function setFavPens(list) { S.fav = [...list, ...S.fav.filter(f => f.name)]; saveSettings(); refreshToolbar(); }
function addFav(sn = penSnap()) {
  const l = favPens().map(x => x[0]);
  if (l.some(f => favSame(f, sn))) { toast('Bu kalem zaten favorilerde', 1500); return false; }
  if (l.length >= FAV_MAX) { toast('En çok ' + FAV_MAX + ' favori kalem olur. Önce birini kaldır.', 2400); return false; }
  setFavPens([...l, sn]);
  if (!tbCfg().favs) { const c = tbCfg(); c.favs = true; S.toolbar = c; saveSettings(); buildTools(); }
  toast((PEN_NAMES[sn.type] || 'Kalem') + ' favorilere eklendi', 1500); return true;
}
/* hiç favorisi olmayan için başlangıç takımı */
const FAV_STARTER = [{ type: 'fountain', size: 2, color: '#1a2033', o: 1 }, { type: 'ballpoint', size: 1.6, color: '#c92a2a', o: 1 }, { type: 'pencil', size: 1.8, color: '#5a6478', o: 1 }, { type: 'hl', size: 16, color: '#ffd43b', o: .45 }, { type: 'shape', size: 1.8, color: '#2f5bea', o: 1 }];

/* ---------- çubuktaki ve kenardaki tepsi ---------- */
function favChip(fv, i, cls = '') {
  const b = h('button', { class: 'fpen ' + cls, type: 'button', 'data-i': String(i), 'aria-label': 'Favori: ' + (PEN_NAMES[fv.type] || 'kalem') + ', ' + favMeta(fv), title: (PEN_NAMES[fv.type] || 'Kalem') + ' · ' + favMeta(fv) + ' (basılı tut: düzenle)' });
  b.innerHTML = penGlyph(fv);
  let lt = 0, long = false;
  b.addEventListener('pointerdown', () => { long = false; clearTimeout(lt); lt = setTimeout(() => { long = true; favMenu(b, i); }, 480); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => b.addEventListener(t, () => clearTimeout(lt)));
  b.addEventListener('contextmenu', e => { e.preventDefault(); clearTimeout(lt); if (!long) { long = true; favMenu(b, i); } });
  b.addEventListener('click', () => { if (!long) applyFav(fv); long = false; });
  return b;
}
function renderFavTray(box, cls = '') {
  const pens = favPens(), key = JSON.stringify(pens);
  if (box._k !== key) {   // aynı liste: düğmeler yerinde kalsın (kalkma hareketi ve açık menü bozulmasın)
    box._k = key; box.innerHTML = '';
    for (const [fv, i] of pens) box.append(favChip(fv, i, cls));
    box.append(pens.length ? h('button', { class: 'favadd', type: 'button', 'aria-label': 'Şu anki kalemi favorilere ekle', title: 'Şu anki kalemi favorilere ekle', onclick: () => addFav() }, icon(IC.plus))
      : h('button', { class: 'favadd first', type: 'button', title: 'Şu anki kalemi favorilere ekle', onclick: () => addFav() }, icon(IC.star), h('span', null, 'Favori ekle')));
  }
  let any = false;
  for (const b of box.querySelectorAll('.fpen')) { const on = favIsCurrent(S.fav[+b.dataset.i] || {}); any = any || on; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
  const add = box.querySelector('.favadd'); if (add && pens.length) add.classList.toggle('off', any || pens.length >= FAV_MAX);
}
function styleChip() {
  const st = S.hand.style, cur = st && S.fav.find(x => x.name === st.name);
  const chip = h('button', { class: 'stylechip' + (cur ? ' on' : ''), type: 'button', title: 'Kalem stilleri', 'aria-label': 'Kalem stili: ' + (cur ? cur.name : 'seçilmedi') },
    h('i', { class: 'dot', style: { background: cur ? cur.color : 'conic-gradient(#1f2f5c 0 25%,#1b6e3c 0 50%,#167a7a 0 75%,#6b3fa0 0)' } }), h('span', null, cur ? cur.name : 'Stiller'), h('i', { class: 'caret' }));
  chip.addEventListener('pointerdown', () => { if (popAnchor === chip) popAnchorTapped(chip); });
  chip.addEventListener('click', () => openPop(chip, stylePicker));
  return chip;
}
function setStylesOn(on) {
  const c = tbCfg(); c.styles = !!on; S.toolbar = c; if (!on) S.hand.style = null; saveSettings(); buildTools();
}

/* ---------- favori menüsü ve düzenleyicisi ---------- */
function favPenMenu(anchor, i) {
  const fv = S.fav[i]; if (!fv) return;
  openPop(anchor, () => h('div', { class: 'col favpop' },
    h('div', { class: 'favhd' }, penGlyphEl(fv), h('div', null, h('b', null, PEN_NAMES[fv.type] || 'Kalem'), h('small', null, favMeta(fv)))),
    menu([
      { label: 'Düzenle…', icon: IC.rename, onClick: () => openPop(favAnchor(), () => favEditor(i)) },
      favIsCurrent(fv) ? null : { label: 'Şu anki kalemle değiştir', icon: IC.sync, sub: PEN_NAMES[curPenType()] + ' · ' + favMeta(penSnap()), onClick: () => { S.fav[i] = penSnap(); saveSettings(); refreshToolbar(); toast('Favori güncellendi', 1300); } },
      { label: 'Favorileri düzenle…', icon: IC.star, onClick: () => openBarEditor('favs') },
      { label: 'Favorilerden kaldır', icon: IC.trash, danger: true, onClick: () => removeFav(i) }
    ])));
}
const favAnchor = () => { const f = $('#favs'); return f && f.offsetParent && f.getBoundingClientRect().bottom > 0 ? f : ($('#ui .edock .dfavs .fpen') || $('#moreBtn')); };
function removeFav(i) {
  const fv = S.fav[i]; if (!fv) return; S.fav.splice(i, 1); saveSettings(); refreshToolbar();
  const back = () => { S.fav.splice(Math.min(i, S.fav.length), 0, fv); saveSettings(); refreshToolbar(); };
  if (window.toastAction) toastAction('Favori kaldırıldı', 'Geri al', back); else toast('Favori kaldırıldı', 1300);
}
function favEditor(i, onDone) {
  const fv = S.fav[i], wrap = h('div', { class: 'col faved' }); if (!fv) return wrap;
  const live = favIsCurrent(fv);   // kullanılan kalemi düzenliyorsa kalem de birlikte değişsin
  const save = () => { saveSettings(); if (live) applyFav(fv, true); else refreshToolbar(); hd.querySelector('.pgl').innerHTML = penGlyph(fv); hd.querySelector('small').textContent = favMeta(fv); paint(); };
  const hd = h('div', { class: 'favhd' }, penGlyphEl(fv), h('div', null, h('b', null, PEN_NAMES[fv.type]), h('small', null, favMeta(fv))));
  const preview = h('canvas', { class: 'preview sm' }), paint = () => requestAnimationFrame(() => preview.isConnected && miniStroke(preview, fv.type, fv, true));
  const body = h('div', { class: 'col' });
  const render = () => {
    const isHl = fv.type === 'hl', f = feelOf(fv.type), pct = v => '%' + Math.round(v); body.innerHTML = '';
    body.append(
      rangeRow('fvSize', 'Kalınlık', isHl ? 4 : .4, isHl ? 40 : fv.type === 'brush' ? 30 : 16, isHl ? 1 : .1, fv.size, v => v.toFixed(1).replace('.', ',') + ' pt', v => { fv.size = v; save(); }),
      rangeRow('fvOp', 'Opaklık', 10, 100, 1, Math.round((fv.o || 1) * 100), pct, v => { fv.o = v / 100; save(); }),
      swatchGrid(fv.color, isHl ? HL_PALETTE : PALETTE.slice(0, 9), c => { fv.color = c; save(); }),
      ...(fv.type === 'shape' ? [segRow([['', 'Sürekli'], ['dash', 'Kesikli'], ['dot', 'Noktalı']], fv.d || '', v => { if (v) fv.d = v; else delete fv.d; save(); }, 'Çizgi biçimi')] : [
        fv.type === 'fountain' ? rangeRow('fvTip', 'Uç keskinliği', 0, 100, 1, (fv.tip ?? f.tip) * 100, pct, v => { fv.tip = v / 100; save(); }) : null,
        isHl ? null : rangeRow('fvPr', 'Basınç duyarlılığı', 0, 100, 1, (fv.pr ?? f.pr) * 100, pct, v => { fv.pr = v / 100; save(); }),
        rangeRow('fvSt', 'Çizgi stabilizasyonu', 0, 100, 1, (fv.st ?? f.st) * 100, v => v ? pct(v) : 'Kapalı', v => { fv.st = v / 100; save(); })].filter(Boolean)));
    paint();
  };
  const types = h('div', { class: 'ptypes t7' });
  for (const t of [...PEN_TYPES.map(x => [x.id, x.name]), ['hl', 'Fosforlu']]) {
    const b = h('button', { type: 'button', class: 'ptype pgt' + (t[0] === fv.type ? ' on' : ''), 'aria-pressed': String(t[0] === fv.type) }, penGlyphEl({ type: t[0], size: 2, color: '#5a6478' }), t[1]);
    b.addEventListener('click', () => {
      const wasHl = fv.type === 'hl', isHl = t[0] === 'hl'; fv.type = t[0]; delete fv.tip; delete fv.pr; delete fv.st; if (fv.type !== 'shape') delete fv.d;
      if (wasHl !== isHl) { fv.size = isHl ? 16 : 2; fv.o = isHl ? .45 : 1; }
      [...types.children].forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); hd.querySelector('b').textContent = PEN_NAMES[fv.type]; render(); save();
    });
    types.append(b);
  }
  wrap.append(hd, types, preview, body, h('div', { class: 'favft' },
    h('button', { class: 'btn small danger', type: 'button', onclick: () => { closePop(); removeFav(i); if (onDone) onDone(); } }, icon(IC.trash), 'Kaldır'),
    h('button', { class: 'btn small primary', type: 'button', onclick: () => { if (onDone) onDone(); else closePop(); } }, 'Bitti')));
  render(); return wrap;
}

/* ---------- sıralama: tutup sürükle ----------
   handle verilirse oradan hemen, verilmezse basılı tutunca (kalem ve farede sürükleyince) başlar. */
function sortable(box, sel, { handle, onEnd }) {
  let g = null, skip = 0;
  const begin = () => { g.on = true; g.el.classList.add('sorting'); box.classList.add('sorting-in'); try { g.el.setPointerCapture(g.id); } catch (e) { } try { navigator.vibrate && navigator.vibrate(10); } catch (e) { } };
  const put = e => { g.el.style.transform = ''; const r = g.el.getBoundingClientRect(); g.el.style.transform = `translate(${e.clientX - g.dx - r.left}px,${e.clientY - g.dy - r.top}px)`; };
  box.addEventListener('pointerdown', e => {
    const el = e.target.closest(sel); if (!el || e.button > 0 || (handle && !e.target.closest(handle))) return;
    const r = el.getBoundingClientRect(); g = { el, id: e.pointerId, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, on: false, order0: [...box.querySelectorAll(sel)] };
    if (handle) { e.preventDefault(); begin(); } else g.t = setTimeout(() => { if (g && !g.on) begin(); }, 260);
  });
  box.addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.id) return;
    if (!g.on) { if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 8) { if (e.pointerType === 'touch') { clearTimeout(g.t); g = null; return; } clearTimeout(g.t); begin(); } else return; }
    e.preventDefault();
    const it = [...box.querySelectorAll(sel)].find(q => { if (q === g.el) return false; const r = q.getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; });
    if (it) { const a = [...box.querySelectorAll(sel)]; if (a.indexOf(it) > a.indexOf(g.el)) it.after(g.el); else it.before(g.el); }
    put(e);
  });
  const up = () => { if (!g) return; clearTimeout(g.t); const q = g; g = null; if (!q.on) return; q.el.style.transform = ''; q.el.classList.remove('sorting'); box.classList.remove('sorting-in'); skip = now(); const o = [...box.querySelectorAll(sel)]; if (o.some((x, i) => x !== q.order0[i])) onEnd(o); };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  box.addEventListener('touchmove', e => { if (g && g.on && e.cancelable) e.preventDefault(); }, { passive: false });
  box.addEventListener('click', e => { if (now() - skip < 350) { e.preventDefault(); e.stopPropagation(); } }, true);
}

/* ---------- araç çubuğu ayarları ---------- */
const setBar = f => { const c = tbCfg(); f(c); S.toolbar = c; saveSettings(); buildTools(); };
function barPartsRows() {
  const cfg = tbCfg();
  return [
    toggleRow('tbColors', 'Son kullanılan renkler', cfg.colors, v => setBar(c => { c.colors = v; }), 'Dokununca kalem o renge geçer'),
    toggleRow('tbStyles', 'Stiller', cfg.styles, v => setStylesOn(v), 'Başlık, terim, anlam gibi hazır yazı stilleri düğmesi'),
    toggleRow('tbFavs', 'Favori kalemler', cfg.favs, v => setBar(c => { c.favs = v; }), 'Kalem tepsisi: dokun, o kalemle yaz')
  ];
}
const TB_SHORT = { hl: 'Fosforlu', lasso: 'Kement', aisel: 'Alanı çevrele', pagefix: 'Sayfa düzelt', draw: 'Çizim', capture: 'Ekran alıntısı', invert: 'Ters renk', dict: 'Sözlük', split: 'Yan yana', readonly: 'Okuma modu', shape: 'Şekil', pgrid: 'Tüm sayfalar' };
function barTiles() {
  const box = h('div', { class: 'tbtiles', role: 'group', 'aria-label': 'Araçlar' });
  const render = () => {
    const cfg = tbCfg(); box.innerHTML = '';
    for (const id of cfg.order) {
      if (id === 'split' && EMBED) continue;
      const it = TB_ITEMS[id], on = !cfg.hidden.includes(id);
      box.append(h('button', { type: 'button', class: 'tbtile' + (on ? ' on' : ''), 'data-id': id, 'aria-pressed': String(on), title: it.name, onclick: () => { setBar(c => { c.hidden = c.hidden.includes(id) ? c.hidden.filter(x => x !== id) : [...c.hidden, id]; }); render(); },
        onkeydown: e => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (!d || !e.altKey) return; e.preventDefault(); setBar(c => { const i = c.order.indexOf(id), j = i + d; if (j >= 0 && j < c.order.length) [c.order[i], c.order[j]] = [c.order[j], c.order[i]]; }); render(); const n = box.querySelector(`[data-id="${id}"]`); if (n) n.focus(); } },
        icon(it.ic), h('span', null, TB_SHORT[id] || it.name)));
    }
  };
  render(); box._render = render;
  sortable(box, '.tbtile', { onEnd: els => { setBar(c => { const o = els.map(x => x.dataset.id); c.order = [...o, ...c.order.filter(x => !o.includes(x))]; }); render(); } });
  return box;
}
function favList(editFav) {
  const wrap = h('div', { class: 'favlist' });
  const render = () => {
    const pens = favPens(); wrap.innerHTML = '';
    if (!pens.length) wrap.append(h('div', { class: 'favempty' },
      h('div', { class: 'favdemo', 'aria-hidden': 'true' }, ...FAV_STARTER.map(f => penGlyphEl(f))),
      h('p', { class: 'notice' }, 'Sık kullandığın kalemleri buraya koy; çubukta tek dokunuşla seçersin.'),
      h('button', { class: 'btn small primary', type: 'button', onclick: () => { setFavPens(FAV_STARTER.map(f => ({ ...f }))); render(); } }, icon(IC.star), 'Bu beş kalemle başla')));
    const rows = h('div', { class: 'favrows' });
    for (const [fv, i] of pens) rows.append(h('div', { class: 'favrow', 'data-i': String(i) },
      h('span', { class: 'fgrip', title: 'Sürükleyip sırala', 'aria-hidden': 'true' }, icon(IC.grip6)), penGlyphEl(fv, 'lay'),
      h('button', { class: 'favname', type: 'button', onclick: () => editFav(i, render) }, h('b', null, PEN_NAMES[fv.type] || 'Kalem'), h('small', null, favMeta(fv))),
      h('button', { class: 'ibtn', type: 'button', 'aria-label': 'Düzenle', title: 'Düzenle', onclick: () => editFav(i, render) }, icon(IC.rename)),
      h('button', { class: 'ibtn danger', type: 'button', 'aria-label': 'Kaldır', title: 'Kaldır', onclick: () => { removeFav(i); render(); } }, icon(IC.trash))));
    wrap.append(rows);
    if (pens.length > 1) sortable(rows, '.favrow', { handle: '.fgrip', onEnd: els => { const src = S.fav; setFavPens(els.map(x => src[+x.dataset.i])); render(); } });
    const sn = penSnap(), has = pens.some(([f]) => favSame(f, sn));
    if (ed.note || pens.length) wrap.append(h('button', { class: 'btn small favcur', type: 'button', disabled: has || pens.length >= FAV_MAX ? true : null, onclick: () => { addFav(sn); render(); } }, penGlyphEl(sn, 'lay'), h('span', null, has ? 'Şu anki kalem favorilerde' : 'Şu anki kalemi ekle'), h('small', null, PEN_NAMES[sn.type] + ' · ' + favMeta(sn))));
  };
  render(); return wrap;
}
let barTabSel = 'tools';
function openBarEditor(tab) { if (tab) barTabSel = tab; const a = $('#moreBtn'); openPop(typeof barIsUp === 'function' && barIsUp() ? ($('#ui .edock .tool') || a) : a, toolbarEditor); }
function toolbarEditor() {
  const wrap = h('div', { class: 'col bared' }), body = h('div', { class: 'col' });
  const show = () => {
    body.innerHTML = '';
    if (barTabSel === 'favs') body.append(favList((i, back) => openPop($('#moreBtn'), () => favEditor(i, () => openBarEditor('favs')))));
    else {
      const tiles = barTiles();
      body.append(h('div', { class: 'lbl' }, 'Çubukta görünsün'), h('div', { class: 'mtoggles' }, ...barPartsRows()),
        h('div', { class: 'lbl' }, 'Araçlar'), tiles, h('small', { class: 'hint' }, 'Dokun: göster ya da gizle · Basılı tutup sürükle: yerini değiştir'),
        h('div', { class: 'favft' }, h('button', { class: 'btn small', type: 'button', onclick: () => { S.toolbar = JSON.parse(JSON.stringify(TB_DEFAULT)); saveSettings(); buildTools(); show(); } }, icon(IC.sync), 'Varsayılana dön'),
          EMBED || typeof pinManager !== 'function' ? null : h('button', { class: 'btn small', type: 'button', onclick: () => { const a = $('#moreBtn'); openPop(barIsUp() ? ($('#ui .edock .tool') || a) : a, pinManager); } }, icon(IC.sliders), 'Kenar düğmeleri')));
    }
  };
  wrap.append(h('h3', null, 'Araç çubuğu'), segRow([['tools', 'Araçlar'], ['favs', 'Favori kalemler']], barTabSel, v => { barTabSel = v; show(); }, 'Araç çubuğu bölümü'), body);
  show(); return wrap;
}
/* Ayarlar → Araç çubuğu */
function barSettingsGroups() {
  const tiles = barTiles();
  const favBox = h('div', { class: 'favset' }); const showList = () => { favBox.innerHTML = ''; favBox.append(favList(i => { favBox.innerHTML = ''; favBox.append(favEditor(i, showList)); })); }; showList();
  return [
    sGroup('Çubukta görünsün', barPartsRows()),
    sGroup('Araçlar', [h('div', { class: 'srow stack' }, tiles)], 'Dokun: göster ya da gizle · Basılı tutup sürükle: yerini değiştir'),
    typeof pinManager === 'function' && ed.note ? sGroup('Kenar düğmeleri', [sRow('Çubuk gizliyken kenarda kalanlar', 'Kalem, silgi, favoriler gibi düğmelerin köşesi ve sırası', h('button', { class: 'btn small', type: 'button', onclick: () => { document.querySelectorAll('.setback').forEach(x => x._close && x._close()); openPop($('#ui .edock .tool') || $('#moreBtn'), pinManager); } }, 'Düzenle'))]) : null,
    sGroup('Favori kalemler', [favBox])
  ].filter(Boolean);
}
window.penGlyph = penGlyph; window.toolbarEditor = toolbarEditor; window.barSettingsGroups = barSettingsGroups;
