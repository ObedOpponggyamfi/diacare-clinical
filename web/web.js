'use strict';
/* Browser stand-in for the Android side, for trying the app. Same calls as android/.../Bridge.java.
   Records are sealed with AES-256-GCM and kept in this browser's IndexedDB; the key cannot be exported. */
(() => {
  const mem = new Map(), copies = {}; let next = 1, idb, key, chain = Promise.resolve();
  const rq = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const done = t => new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error || new Error('Storage failed')); });
  const seal = async s => { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv, c: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(s)) }; };
  const unseal = async b => new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.iv }, key, b.c));
  // Writes are queued so they land in the order they were made.
  const queue = f => { Web.waiting++; chain = chain.then(f).catch(e => { console.warn(e); App.toast('This browser could not save. Do not close the page.'); }).finally(() => Web.waiting--); };
  const w = f => { try { return f(); } catch (e) { return JSON.stringify({ error: e.message }); } };
  const store = (rows, clear) => queue(async () => { const S = []; for (const [id, t, d] of rows) S.push([id, { t, b: await seal(d) }]); const x = idb.transaction('rec', 'readwrite'), o = x.objectStore('rec'); if (clear) o.clear(); S.forEach(([id, v]) => o.put(v, id)); await done(x); });
  const put = a => a.map(([t, id, d]) => { const i = id || next++; next = Math.max(next, i + 1); mem.set(i, [t, d]); return [i, t, d]; });
  const download = (name, b64) => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u])); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  window.Web = {
    waiting: 0, settled: () => chain,
    async boot() {
      const o = indexedDB.open('diacare-web', 1); o.onupgradeneeded = () => ['rec', 'key', 'copy'].forEach(n => o.result.createObjectStore(n)); idb = await rq(o);
      key = await rq(idb.transaction('key').objectStore('key').get('k'));
      if (!key) { key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); const x = idb.transaction('key', 'readwrite'); x.objectStore('key').put(key, 'k'); await done(x); }
      const s = idb.transaction('rec').objectStore('rec'), [K, V] = await Promise.all([rq(s.getAllKeys()), rq(s.getAll())]);
      const T = await Promise.all(V.map(v => unseal(v.b))); K.forEach((k, i) => { mem.set(k, [V[i].t, T[i]]); next = Math.max(next, k + 1); });
      const c = idb.transaction('copy').objectStore('copy'), [N, C] = await Promise.all([rq(c.getAllKeys()), rq(c.getAll())]); for (let i = 0; i < N.length; i++) copies[N[i]] = await unseal(C[i]);
    }
  };
  window.Native = {
    open: () => '{}', secure() { }, reset: () => '{"error":"Clear this site’s data in the browser settings to start again."}',
    load: (t, after, limit, desc) => { const L = []; for (const [i, r] of mem) if (r[0] === t && i > after) L.push([i, r[1]]); L.sort((a, b) => desc ? b[0] - a[0] : a[0] - b[0]); return `{"rows":[${L.slice(0, limit).map(([i, d]) => `[${i},${d}]`).join(',')}]}`; },
    put: s => w(() => { const r = put(JSON.parse(s)); store(r); return JSON.stringify({ ids: r.map(x => x[0]) }); }),
    replaceAll: s => w(() => { const a = JSON.parse(s); mem.clear(); store(put(a), true); return '{}'; }),
    remove: s => w(() => { const ids = JSON.parse(s).map(x => x[1]); ids.forEach(i => mem.delete(i)); queue(async () => { const x = idb.transaction('rec', 'readwrite'); ids.forEach(i => x.objectStore('rec').delete(i)); await done(x); }); return '{}'; }),
    copies: () => JSON.stringify(Object.keys(copies).sort().reverse()), copyRead: n => JSON.stringify({ text: copies[n] }),
    copyWrite: (n, t) => { copies[n] = t; const old = Object.keys(copies).sort().slice(0, -7); old.forEach(k => delete copies[k]); queue(async () => { const b = await seal(t), x = idb.transaction('copy', 'readwrite'); x.objectStore('copy').put(b, n); old.forEach(k => x.objectStore('copy').delete(k)); await done(x); }); return '{}'; },
    saveFile: (n, b) => { download(n, b); setTimeout(() => App.onSaved(true)); }, shareFile: (n, b) => { download(n, b); return '{}'; },
    sms: (n, t) => { location.href = `sms:${encodeURIComponent(n)}?body=${encodeURIComponent(t)}`; }, dial: n => { location.href = 'tel:' + encodeURIComponent(n); }
  };
  window.addEventListener('beforeunload', e => { if (Web.waiting) e.preventDefault(); });
  // The browser's Back button moves back inside the app, like the Android one.
  window.addEventListener('load', () => { history.pushState(1, ''); window.addEventListener('popstate', () => { if (App.back()) history.pushState(1, ''); else history.back(); }); });
})();
