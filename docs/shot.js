'use strict';
/* Screenshot tool. Redraws a copy of the current screen as a picture, so names can be hidden and a long page can be captured whole.
   Nothing leaves the phone until the person taps Share or Save. */
const Shot = {
  async css() {
    if (Shot.sheet) return Shot.sheet; let s = '';
    for (const l of $$('link[rel=stylesheet]')) s += await (await fetch(l.href)).text();
    for (const f of new Set([...s.matchAll(/url\((vendor\/[^)]+)\)/g)].map(m => m[1]))) s = s.replaceAll(`url(${f})`, `url(data:font/woff2;base64,${b64(await (await fetch(f)).arrayBuffer())})`);
    return Shot.sheet = s + '*{animation:none!important;transition:none!important;caret-color:transparent!important}body{background:var(--bg)!important}#app{padding-top:0!important;margin:0!important;max-width:none!important}.sheet{position:relative!important;inset:auto!important;top:0!important;margin:0!important;max-width:none!important}';
  },
  start() {
    if (Cfg.get('block')) fail('Screenshots are blocked in Clinic settings.');
    const top = App.sheet; document.activeElement?.blur();
    Shot.src = top ? top.el : $('#app'); Shot.title = $('h1', Shot.src).textContent; Shot.p = App.cur.v === 'patient' ? App.cur.p : undefined; Shot.png = null;
    const s = App.form('Screenshot', [['part', 'Capture', 'seg', { v: 'view', opts: [['view', 'This screen'], ['page', 'Whole page']] }], ['hide', 'Hide names, phone numbers and addresses', 'check', { v: true }]], () => false,
      { extra: { html: '<div class="shotbox" aria-live="polite">Making the picture</div>' }, live: o => { Shot.draw(o); return ''; } });
    s.noShot = true; s.foot = () => `<div class="btns">${btn('shotOut', 'Share', { v: 'share', c: 'alt' })}${btn('shotOut', 'Save', { v: 'save' })}</div>`; App.paint(s);
  },
  async draw(o) {
    const k = `${o.part}${o.hide}`; if (Shot.key === k && Shot.png) return; Shot.key = k; Shot.png = null; const box = $('.shotbox');
    try {
      const png = await Shot.make(o.part === 'page', o.hide); if (Shot.key !== k) return; Shot.png = png; Shot.hidden = o.hide;
      if (box) box.innerHTML = `<img alt="Picture of the screen" src="${png}">${o.hide ? '<p class="small muted">Check the picture before sharing. A name typed inside a note may still show.</p>' : '<p class="small red b">This picture shows patient details.</p>'}`;
    } catch (e) { console.warn(e); if (box) box.textContent = 'The picture could not be made. Use your phone’s own screenshot buttons instead.'; }
  },
  async make(whole, hide) {
    const src = Shot.src, W = src.offsetWidth, c = src.cloneNode(true), A = $$('input,select,textarea', src), B = $$('input,select,textarea', c);
    A.forEach((a, i) => { const b = B[i]; if (a.type === 'checkbox' || a.type === 'radio') b.toggleAttribute('checked', a.checked); else if (a.tagName === 'SELECT') [...b.options].forEach((x, j) => x.toggleAttribute('selected', j === a.selectedIndex)); else if (a.tagName === 'TEXTAREA') b.textContent = a.value; else b.setAttribute('value', a.type === 'password' ? '' : a.value); });
    // Sideways and downward scroll positions are carried over by shifting the contents.
    $$('.chips,.tbl', src).forEach((a, i) => { const b = $$('.chips,.tbl', c)[i]; b.style.overflow = 'hidden'; b.style.flexWrap = getComputedStyle(a).flexWrap; if (a.scrollLeft) [...b.children].forEach(x => { x.style.position = 'relative'; x.style.left = -a.scrollLeft + 'px'; }); });
    const m = $('main', src), n = $('main', c); let H = src.offsetHeight - (src.id === 'app' ? parseFloat(getComputedStyle(src).paddingTop) : 0);
    if (whole) H = Math.min(9000, H - m.clientHeight + m.scrollHeight);
    n.style.overflow = 'hidden'; if (!whole && m.scrollTop) [...n.children].forEach(x => { x.style.position = 'relative'; x.style.top = -m.scrollTop + 'px'; });
    c.style.height = H + 'px'; $$('[data-a="shot"]', c).forEach(x => x.remove()); if (hide) Shot.redact(c);
    const body = document.createElementNS('http://www.w3.org/1999/xhtml', 'body'); body.style.height = H + 'px'; body.append(c);
    const st = document.createElementNS('http://www.w3.org/1999/xhtml', 'style'); st.textContent = await Shot.css(); body.prepend(st);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="${W}" height="${H}">${new XMLSerializer().serializeToString(body)}</foreignObject></svg>`;
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode(); await new Promise(r => setTimeout(r, 120)); // lets the embedded font settle
    const k = Math.min(Math.max(2, devicePixelRatio || 1), 3, 16000 / H, Math.sqrt(24e6 / (W * H))), v = document.createElement('canvas'); v.width = Math.round(W * k); v.height = Math.round(H * k); const x = v.getContext('2d'); x.scale(k, k); x.drawImage(img, 0, 0, W, H);
    return v.toDataURL('image/png');
  },
  redact(root) {
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), own = Shot.p ? Store.patient(Shot.p) : null, L = [], all = root.textContent + ' ' + $$('input,textarea', root).map(i => i.getAttribute('value') || i.textContent).join(' '), low = all.toLowerCase(), has = s => s && low.includes(String(s).toLowerCase());
    for (const p of Store.all.patient) { const near = p === own || has(p.name); if (has(p.name)) L.push([p.name, 'Name hidden']); for (const k of ['phone', 'kinPhone']) if (has(p[k])) L.push([p[k], 'Number hidden']); if (near) { for (const k of ['address', 'kin', 'nhis']) if (has(p[k])) L.push([p[k], 'Hidden']); for (const w of p.name.split(/\s+/)) if (w.length > 2 && w !== 'Practice') L.push([w, 'Name hidden', true]); } }
    if (!L.length) return; L.sort((a, b) => b[0].length - a[0].length);
    const map = new Map(L.map(x => [x[0].toLowerCase(), x[1]])), re = new RegExp(L.map(([s, , word]) => word ? `(?<![\\p{L}])${esc(s)}(?![\\p{L}])` : esc(s)).join('|'), 'giu'), f = t => t.replace(re, x => map.get(x.toLowerCase()) || 'Hidden');
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); while (w.nextNode()) w.currentNode.nodeValue = f(w.currentNode.nodeValue);
    $$('input', root).forEach(i => i.type !== 'radio' && i.type !== 'checkbox' && i.setAttribute('value', f(i.getAttribute('value') || ''))); $$('[aria-label],[data-v],[href]', root).forEach(e => { e.removeAttribute('aria-label'); e.removeAttribute('data-v'); e.removeAttribute('href'); });
  },
  out(how) {
    if (!Shot.png) fail('The picture is not ready yet.'); const n = now(), name = `DiaCare screenshot ${n.slice(0, 10)} ${n.slice(11).replace(':', '')}.png`;
    App.output(how, name, Shot.png.split(',')[1]); Store.write([], how === 'share' ? 'Screenshot shared' : 'Screenshot saved', `${Shot.hidden ? 'Names hidden' : 'Names shown'}. ${Shot.p ? Rec.no(Store.patient(Shot.p)) : Shot.title}`, Shot.p); App.close();
  }
};
