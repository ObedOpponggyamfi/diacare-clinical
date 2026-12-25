'use strict';
/* DiaCare core: storage, sign-in, clinical rules. Every record is JSON, encrypted by the Android side before it is written.
   Clinical readings are never changed or deleted; a wrong one is marked "entered in error" with a reason. */
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => dstr(new Date());
const now = () => { const d = new Date(); return `${dstr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const addDays = (s, n) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return dstr(new Date(y, m - 1, d + n)); };
const addMonths = (s, n) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number), last = new Date(y, m - 1 + n + 1, 0).getDate(); return dstr(new Date(y, m - 1 + n, Math.min(d, last))); };
const daysBetween = (a, b) => Math.round((new Date(b.slice(0, 10) + 'T12:00') - new Date(a.slice(0, 10) + 'T12:00')) / 864e5);
const fail = m => { throw new Error(m); };
const r1 = n => Math.round((n + Number.EPSILON) * 10) / 10;

const Store = {
  TYPES: ['setting', 'user', 'patient', 'glucose', 'bp', 'body', 'lab', 'foot', 'eye', 'visit', 'med', 'adh', 'appt', 'stand'],
  all: {}, byP: new Map(),
  chk(s) { const r = JSON.parse(s); if (r.error) fail(r.error); return r; },
  init() {
    Store.all = {}; Store.byP = new Map();
    for (const t of Store.TYPES) {
      const a = Store.all[t] = []; let after = 0;
      for (;;) { const { rows } = Store.chk(window.Native.load(t, after, 4000, false)); for (const [id, d] of rows) { d.id = id; a.push(d); after = id; Store.index(t, d); } if (rows.length < 4000) break; }
    }
  },
  index(t, r) { if (!r.p) return; let m = Store.byP.get(r.p); if (!m) Store.byP.set(r.p, m = {}); (m[t] = m[t] || []).push(r); },
  // ops: [type, record, changes]. All of them, and the audit line, are written together or not at all.
  write(ops, action, detail, p) {
    const out = ops.map(([t, r, ch]) => { const o = { ...r, ...ch }; delete o.id; for (const k in o) if (o[k] === null || o[k] === undefined || o[k] === '') delete o[k]; return [t, r.id || null, JSON.stringify(o)]; });
    if (action) out.push(['audit', null, JSON.stringify({ at: new Date().toISOString(), u: Auth.user?.name || 'System', action, detail: detail || '', p: p || undefined })]);
    const { ids } = Store.chk(window.Native.put(JSON.stringify(out)));
    ops.forEach(([t, r, ch], i) => {
      for (const k of Object.keys(ch || {})) if (ch[k] === null || ch[k] === undefined || ch[k] === '') delete r[k]; else r[k] = ch[k];
      for (const k of Object.keys(r)) if (r[k] === null || r[k] === undefined || r[k] === '') delete r[k]; // memory matches what was stored
      if (!r.id) { r.id = ids[i]; Store.all[t].push(r); Store.index(t, r); }
    });
    return ops[0]?.[1];
  },
  of: (p, t) => (Store.byP.get(p)?.[t] || []).filter(r => !r.void),
  withVoid: (p, t) => Store.byP.get(p)?.[t] || [],
  sorted: a => [...a].sort((x, y) => x.at < y.at ? 1 : x.at > y.at ? -1 : y.id - x.id),
  recent: (p, t) => Store.sorted(Store.of(p, t)),
  last(p, t, f) { let b = null; for (const r of Store.of(p, t)) if ((!f || f(r)) && (!b || r.at > b.at || (r.at === b.at && r.id > b.id))) b = r; return b; },
  patient: id => Store.all.patient.find(p => p.id === +id),
  audit: () => Store.chk(window.Native.load('audit', 0, 400, true)).rows.map(x => x[1]),
  dump() {
    const o = { app: 'DiaCare', v: 1, made: new Date().toISOString(), rows: [] };
    for (const t of Store.TYPES) for (const { id, ...d } of Store.all[t]) o.rows.push([t, id, JSON.stringify(d)]);
    let after = 0; for (;;) { const { rows } = Store.chk(window.Native.load('audit', after, 4000, false)); for (const [id, d] of rows) { o.rows.push(['audit', id, JSON.stringify(d)]); after = id; } if (rows.length < 4000) break; }
    return JSON.stringify(o);
  },
  restore(text) {
    let o; try { o = JSON.parse(text); } catch (e) { fail('This is not a DiaCare backup.'); }
    if (o.app !== 'DiaCare' || !Array.isArray(o.rows) || !o.rows.some(r => r[0] === 'user')) fail('This is not a DiaCare backup.');
    if (o.v > 1) fail('This backup was made by a newer version of DiaCare. Update the app first.');
    Store.chk(window.Native.replaceAll(JSON.stringify(o.rows))); Store.init();
  }
};

// ---- settings ----
const REF = { fast: 7.0, post: 10.0, hypo: 3.9, hypo2: 3.0, vhigh: 13.9, a1c: 7.0, dmS: 130, dmD: 80, htS: 140, htD: 90, sevS: 180, sevD: 110, lowS: 90, lowD: 60, preS: 120, preD: 80, preF: 5.6, preA: 5.7, mPre: 12, mA1c: 6, mA1cHigh: 3, mFoot: 12, mEye: 12, mKidney: 12, mLipid: 12, quiet: 90 };
const Cfg = {
  get rec() { return Store.all.setting[0] || {}; },
  get: k => Cfg.rec[k] ?? { unit: 'mmol/L', lock: 5, block: false, prefix: 'DIA' }[k],
  ref: k => Cfg.rec.ref?.[k] ?? REF[k],
  REFV: 3, // raised when limits are added, so a clinician confirms the new ones
  get refOk() { const o = Cfg.rec.refOk; return o && o.v === Cfg.REFV ? o : null; },
  set(ch, action, detail) { const r = Store.all.setting[0] || {}; Store.write([['setting', r, ch]], action, detail); }
};

// ---- people and permissions ----
const ROLES = {
  admin: { name: 'Administrator', can: ['*'] },
  doctor: { name: 'Doctor or prescriber', can: ['refs', 'patient', 'clinical', 'record', 'med', 'target', 'review', 'void', 'appt', 'report'] },
  nurse: { name: 'Nurse', can: ['patient', 'clinical', 'record', 'review', 'void', 'appt', 'report'] },
  educator: { name: 'Diabetes educator', can: ['clinical', 'record', 'appt'] },
  records: { name: 'Records officer', can: ['patient', 'appt'] }
};
const Auth = {
  user: null,
  can: k => !!Auth.user && (ROLES[Auth.user.role].can.includes('*') || ROLES[Auth.user.role].can.includes(k)),
  need(k) { if (!Auth.can(k)) fail(`${ROLES[Auth.user?.role]?.name || 'This role'} accounts cannot do this. Ask an administrator.`); },
  hex: b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''),
  salt: () => Auth.hex(crypto.getRandomValues(new Uint8Array(16))),
  async hash(pin, salt) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    return Auth.hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 150000 }, k, 256));
  },
  checkPin(p, p2) { if (!/^\d{4,6}$/.test(p)) fail('Choose a PIN of 4 to 6 digits.'); if (/^(\d)\1+$/.test(p) || '0123456789'.includes(p) || '9876543210'.includes(p)) fail('That PIN is too easy to guess. Avoid repeats and runs such as 1234.'); if (p !== p2) fail('The two PINs are different.'); },
  code: () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', b = crypto.getRandomValues(new Uint8Array(12)); return [...b].map((x, i) => A[x % A.length] + (i % 4 === 3 && i < 11 ? '-' : '')).join(''); },
  norm: s => s.toUpperCase().replace(/[^A-Z0-9]/g, ''),
  async setup(o) {
    if (!o.clinic) fail('Enter the clinic name.'); if (!o.name) fail('Enter your name.'); Auth.checkPin(o.pin, o.pin2);
    const salt = Auth.salt(), hash = await Auth.hash(o.pin, salt), code = Auth.code(), cs = Auth.salt(), ch = await Auth.hash(Auth.norm(code), cs);
    const u = { name: o.name, role: 'admin', title: o.title, salt, hash, active: true };
    Store.write([['setting', {}, { clinic: o.clinic, phone: o.phone, address: o.address, unit: o.unit || 'mmol/L', recSalt: cs, recHash: ch, nextNo: 1 }], ['user', u]], 'Clinic set up', o.clinic);
    Auth.user = u; return code;
  },
  async signIn(u, pin) {
    const L = Cfg.rec.locks?.[u.id] || { n: 0, until: 0 };
    if (L.until > Date.now()) fail(`Too many wrong PINs. Try again in ${Math.ceil((L.until - Date.now()) / 60000)} min.`);
    if (await Auth.hash(pin, u.salt) !== u.hash) {
      const n = L.n + 1, locks = { ...Cfg.rec.locks, [u.id]: { n: n >= 5 ? 0 : n, until: n >= 5 ? Date.now() + 5 * 60000 : 0 } };
      Store.write([['setting', Store.all.setting[0], { locks }]], n >= 5 ? 'Sign-in blocked for 5 minutes' : null, u.name);
      fail(n >= 5 ? 'Too many wrong PINs. Try again in 5 min.' : 'Wrong PIN.');
    }
    if (L.n) { const locks = { ...Cfg.rec.locks }; delete locks[u.id]; Store.write([['setting', Store.all.setting[0], { locks }]]); }
    Auth.user = u; Store.write([], 'Signed in', u.name);
  },
  async recover(code, pin, pin2) {
    if (await Auth.hash(Auth.norm(code), Cfg.rec.recSalt) !== Cfg.rec.recHash) fail('That recovery code is not right.');
    Auth.checkPin(pin, pin2); const u = Store.all.user.find(x => x.role === 'admin' && x.active), salt = Auth.salt();
    Store.write([['user', u, { salt, hash: await Auth.hash(pin, salt) }]], 'PIN reset with recovery code', u.name); return u;
  },
  async saveUser(u, o) {
    Auth.need('users'); if (!o.name) fail('Enter a name.');
    if (Store.all.user.some(x => x !== u && x.name.toLowerCase() === o.name.toLowerCase())) fail('Someone already has that name.');
    if (u.role === 'admin' && u.active && (o.role !== 'admin' || o.active === false) && Store.all.user.filter(x => x.role === 'admin' && x.active).length < 2) fail('The clinic needs at least one active administrator.');
    const ch = { name: o.name, title: o.title, role: o.role, active: o.active };
    if (!u.id || o.pin) { Auth.checkPin(o.pin || '', o.pin2 || ''); ch.salt = Auth.salt(); ch.hash = await Auth.hash(o.pin, ch.salt); }
    Store.write([['user', u, ch]], u.id ? 'Staff account changed' : 'Staff account added', `${o.name}, ${ROLES[o.role].name}`);
  }
};

// ---- clinical rules ----
const CTX = [['fasting', 'Fasting'], ['before', 'Before meal'], ['after', 'After meal'], ['random', 'Random']], ctxName = c => (CTX.find(x => x[0] === c) || [0, ''])[1];
const DM = [['none', 'No diabetes'], ['pre', 'Prediabetes'], ['t1', 'Type 1'], ['t2', 'Type 2'], ['gdm', 'Gestational'], ['other', 'Other type'], ['unclear', 'Type not yet classified']];
const HT = [['no', 'No hypertension'], ['pre', 'Prehypertension'], ['yes', 'Hypertension'], ['eval', 'Being checked for hypertension']];
const HTK = ['Primary', 'Secondary', 'Resistant', 'Isolated systolic', 'White-coat', 'Masked', 'Chronic, now pregnant', 'Gestational', 'Pre-eclampsia'];
const LOWBP = [['no', 'No low blood pressure'], ['low', 'Hypotension'], ['ortho', 'Postural hypotension'], ['meal', 'Hypotension after meals']];
const RELATED = [['stroke', 'Stroke or TIA'], ['heart', 'Heart failure'], ['chd', 'Coronary heart disease'], ['af', 'Atrial fibrillation'], ['ckd', 'Chronic kidney disease'], ['chol', 'High cholesterol'], ['eyes', 'Retinopathy'], ['nerve', 'Neuropathy'], ['pad', 'Peripheral artery disease'], ['obese', 'Obesity']];
const Clin = {
  G: 18.0182,
  toMmol: (v, unit) => unit === 'mg/dL' ? r1(v / Clin.G) : r1(v), // one decimal, so 126 mg/dL is 7.0 and 70 mg/dL is 3.9
  show: (mmol, unit = Cfg.get('unit')) => unit === 'mg/dL' ? String(Math.round(mmol * Clin.G)) : mmol.toFixed(1),
  // Published limits in both units, so 100 mg/dL counts as 5.6 even though it converts to 5.5
  LIM: { 5.6: 100, 6.1: 110, 7: 126, 7.8: 140, 10: 180, 11.1: 200 },
  lim(v) { const u = Cfg.get('unit'); return `${u === 'mg/dL' && Clin.LIM[v] ? Clin.LIM[v] : Clin.show(v)} ${u}`; },
  from: (r, v) => r.unit === 'mg/dL' && r.v && Clin.LIM[v] ? r.v >= Clin.LIM[v] : r.mmol >= v,
  gval(r) { if (r.meter === 'hi') return 'HI'; if (r.meter === 'lo') return 'LO'; const u = Cfg.get('unit'); return r.unit === u ? (u === 'mg/dL' ? String(Math.round(r.v)) : r1(r.v).toFixed(1)) : Clin.show(r.mmol, u); },
  age(p, on = today()) { if (!p.dob) return null; const [y, m, d] = p.dob.split('-').map(Number), [Y, M, D] = on.slice(0, 10).split('-').map(Number); return p.dobEst ? Y - y : Y - y - (M < m || (M === m && D < d) ? 1 : 0); },
  hasDm: p => !!p.dm && p.dm !== 'none' && p.dm !== 'pre',
  htn: p => p.ht === 'yes',
  hasLow: p => !!p.lowbp && p.lowbp !== 'no',
  // Targets: the patient's own first, then the clinic's. None are assumed in pregnancy or under 18.
  targets(p) {
    const t = p.tg || {}, minor = (Clin.age(p) ?? 99) < 18, special = p.preg ? 'pregnancy' : minor ? 'under 18' : '', own = k => t[k] !== undefined && t[k] !== null;
    const dm = Clin.hasDm(p), ht = Clin.htn(p), base = special ? {} : { sys: Cfg.ref(dm ? 'dmS' : ht ? 'htS' : 'preS'), dia: Cfg.ref(dm ? 'dmD' : ht ? 'htD' : 'preD'), fast: Cfg.ref(dm ? 'fast' : 'preF'), post: dm ? Cfg.ref('post') : 7.8, a1c: Cfg.ref(dm ? 'a1c' : 'preA') };
    const o = { special, dm, own: Object.keys(base).concat(special ? ['sys', 'dia', 'fast', 'post', 'a1c'] : []).some(own) };
    for (const k of ['sys', 'dia', 'fast', 'post', 'a1c']) o[k] = own(k) ? t[k] : base[k] ?? null;
    o.bpOwn = own('sys') || own('dia'); o.fastOwn = own('fast'); o.postOwn = own('post'); o.a1cOwn = own('a1c'); return o;
  },
  // level: urgent (act now), warn (outside target), watch (prehypertension or prediabetes range), ok, none
  glucose(r, p) {
    const T = Clin.targets(p), v = r.meter === 'hi' ? 99 : r.meter === 'lo' ? 0 : r.mmol, U = Cfg.get('unit'), f = x => `${Clin.show(x)} ${U}`;
    if (v < Cfg.ref('hypo2')) return { level: 'urgent', label: 'Very low', why: `Below ${f(Cfg.ref('hypo2'))}`, kind: 'low', name: 'Hypoglycaemia, level 2', topic: 'hypo' };
    if (v <= Cfg.ref('hypo')) return { level: 'urgent', label: 'Low', why: `${f(Cfg.ref('hypo'))} or below`, kind: 'low', name: 'Hypoglycaemia', topic: 'hypo' };
    if (v >= Cfg.ref('vhigh')) return { level: 'urgent', label: 'Very high', why: `${f(Cfg.ref('vhigh'))} or above`, kind: 'high', name: 'Severe hyperglycaemia', topic: 'hyper' };
    const k = r.ctx === 'fasting' || r.ctx === 'before' ? 'fast' : 'post', max = T[k];
    if (max === null) return { level: 'none', label: 'No target set', why: T.special ? `Adult targets are not used in ${T.special === 'pregnancy' ? 'pregnancy' : 'patients under 18'}. Set this patient's own.` : '' };
    if (!T.dm && !T[k + 'Own']) { // no diabetes recorded: compare with normal, not with a treatment target
      const ask = p.dm ? '' : '. If this patient has diabetes, record it under Details', fasting = r.ctx === 'fasting';
      if ((fasting && Clin.from(r, 7)) || Clin.from(r, 11.1)) return { level: 'warn', label: 'Diabetes range', why: `${Clin.lim(fasting ? 7 : 11.1)} or above, to be confirmed by a laboratory test${ask}`, name: 'Hyperglycaemia', topic: 'dm' };
      if (!Clin.from(r, max)) return { level: 'ok', label: 'Normal range', why: `Below ${Clin.lim(max)} (${ctxName(r.ctx).toLowerCase()})` };
      return fasting ? { level: 'watch', label: 'Prediabetes range', why: `Normal fasting glucose is below ${Clin.lim(max)}${ask}`, topic: 'pre' } : { level: 'watch', label: 'Above normal', why: `Normal is below ${Clin.lim(max)} (${ctxName(r.ctx).toLowerCase()})${ask}`, topic: 'pre' };
    }
    return v < max ? { level: 'ok', label: 'In target', why: `Below ${f(max)} (${ctxName(r.ctx).toLowerCase()})` } : { level: 'warn', label: 'Above target', why: `Target is below ${f(max)} (${ctxName(r.ctx).toLowerCase()})`, name: 'Hyperglycaemia', topic: 'hyper' };
  },
  // ISH protocol: three readings one minute apart, use the mean of the last two.
  bpMean(rd) { const u = rd.length > 2 ? rd.slice(-2) : rd, m = k => { const a = u.map(x => x[k]).filter(x => x); return a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length) : null; }; return { s: m('s'), d: m('d'), hr: m('hr'), how: rd.length > 2 ? `Average of the last 2 of ${rd.length} readings` : rd.length === 2 ? 'Average of 2 readings' : 'Single reading' }; },
  // Names the range a reading falls in. It does not diagnose: that takes repeated readings and a clinician.
  bpRange(s, d, home, known) {
    if (s < Cfg.ref('lowS')) return 'Hypotension range';
    if (s >= Cfg.ref('sevS') || d >= Cfg.ref('sevD')) return 'Severe hypertension range';
    if (home) return s >= 135 || d >= 85 ? 'Hypertension range for a home reading' : d < Cfg.ref('lowD') ? 'Lower number in the hypotension range' : 'Normal range for a home reading';
    const iso = s >= 140 && d < 90 ? ', isolated systolic' : '';
    return s >= 160 || d >= 100 ? 'Grade 2 hypertension range' + iso : s >= 140 || d >= 90 ? 'Grade 1 hypertension range' + iso : d < Cfg.ref('lowD') ? 'Lower number in the hypotension range' : !known && (s >= Cfg.ref('preS') || d >= Cfg.ref('preD')) ? 'Prehypertension range' : s >= 130 || d >= 85 ? 'High-normal range' : 'Normal range';
  },
  bp(r, p) {
    const T = Clin.targets(p), S = Cfg.ref('sevS'), D = Cfg.ref('sevD'), L = Cfg.ref('lowS'), adult = T.special !== 'under 18', range = adult && !p.preg ? Clin.bpRange(r.s, r.d, r.place === 'home', Clin.htn(p)) : '', topic = !range ? undefined : /isolated/.test(range) ? 'ish' : /^(Grade|Hypertension)/.test(range) ? 'htn' : /hypotension/i.test(range) ? 'low' : /^Prehyp/.test(range) ? 'preht' : undefined;
    if (p.preg && (r.s >= 160 || r.d >= 110)) return { level: 'urgent', label: 'Severe in pregnancy', why: '160/110 or above', kind: 'preg', range, topic: 'preg' };
    if (r.s >= S || r.d >= D) return { level: 'urgent', label: 'Severely raised', why: `${S}/${D} or above`, kind: 'high', range, topic: 'crisis' };
    if (p.preg && (r.s >= 140 || r.d >= 90)) return { level: 'urgent', label: 'Raised in pregnancy', why: '140/90 or above', kind: 'preg', range, topic: 'preg' };
    if (r.s < L && adult) return { level: 'urgent', label: 'Low', why: `Upper number below ${L}`, kind: 'low', range, topic: 'low' };
    let ts = T.sys, td = T.dia;
    if (ts === null || td === null) return { level: 'none', label: 'No target set', why: T.special ? `Adult targets are not used in ${T.special === 'pregnancy' ? 'pregnancy' : 'patients under 18'}. Set this patient's own.` : '', range };
    if (!T.dm && !Clin.htn(p) && !T.bpOwn) { // no hypertension recorded: name the range instead of judging against a target
      const home = r.place === 'home', S1 = home ? 135 : 140, D1 = home ? 85 : 90;
      if (r.s >= S1 || r.d >= D1) return { level: 'warn', label: 'Hypertension range', why: `${S1}/${D1} or above, to be confirmed on another day`, range, topic };
      if (r.d < Cfg.ref('lowD')) return { level: 'warn', label: 'Lower number low', why: `Lower number below ${Cfg.ref('lowD')}. Ask about dizziness and falls`, kind: 'low', range, topic: 'low' };
      if (!home && (r.s >= ts || r.d >= td)) return { level: 'watch', label: 'Prehypertension', why: `Normal is below ${ts}/${td}`, range, topic: 'preht' };
      return { level: 'ok', label: 'Normal range', why: home ? 'Below 135/85 at home' : `Below ${ts}/${td}`, range };
    }
    if (r.place === 'home' && !T.dm && !T.bpOwn) { ts = Math.min(ts, 135); td = Math.min(td, 85); }
    if (r.s >= ts || r.d >= td) return { level: 'warn', label: 'Above target', why: `Target is below ${ts}/${td}`, range, topic };
    if (r.d < Cfg.ref('lowD')) return { level: 'warn', label: 'Lower number low', why: `Lower number below ${Cfg.ref('lowD')}. Ask about dizziness and falls`, kind: 'low', range, topic: 'low' };
    return { level: 'ok', label: 'In target', why: `Below ${ts}/${td}`, range };
  },
  // Lying, then standing at 1 and 3 minutes. A fall of 20 upper or 10 lower at either time meets the definition of postural hypotension.
  stand(r) {
    const A = [['1 minute', r.as, r.ad], ['3 minutes', r.bs, r.bd]].filter(x => x[1]), W = A.map(([w, s, d]) => ({ w, s: r.ls - s, d: r.ld - d })), m = W.filter(x => x.s >= 20 || x.d >= 10), worst = W.reduce((a, x) => x.s > a.s ? x : a);
    return m.length ? { level: 'warn', kind: 'low', label: 'Postural drop', why: `Fell by ${Math.max(0, m[0].s)}/${Math.max(0, m[0].d)} after ${m[0].w}`, topic: 'ortho', hit: true } : { level: 'ok', label: 'No postural drop', why: worst.s > 0 || worst.d > 0 ? `Largest fall ${Math.max(0, worst.s)}/${Math.max(0, worst.d)}` : 'Blood pressure did not fall', hit: false };
  },
  // Patterns a clinician may want to look into. Wording asks for assessment; nothing is added to the record.
  prompts(p) {
    const o = [], T = Clin.targets(p), from = addMonths(today(), -12); if (T.special) return o;
    const B = Store.recent(p.id, 'bp').filter(r => r.at >= from), days = f => new Set(B.filter(f).map(r => r.at.slice(0, 10))).size, hi = r => r.place === 'home' ? r.s >= 135 || r.d >= 85 : r.s >= 140 || r.d >= 90, lo = r => r.s < Cfg.ref('lowS');
    if (p.ht !== 'yes' && B[0] && hi(B[0]) && days(hi) > 1) o.push({ topic: 'htn', t: 'Assess for hypertension', s: `Blood pressure was in the hypertension range on ${days(hi)} separate days.` });
    const pr = r => r.place !== 'home' && !hi(r) && (r.s >= Cfg.ref('preS') || r.d >= Cfg.ref('preD'));
    if (!['yes', 'pre', 'eval'].includes(p.ht) && B[0] && pr(B[0]) && days(r => pr(r) || (r.place !== 'home' && hi(r))) > 1) o.push({ topic: 'preht', t: 'Assess for prehypertension', s: `Blood pressure was ${Cfg.ref('preS')}/${Cfg.ref('preD')} or above on ${days(r => pr(r) || (r.place !== 'home' && hi(r)))} separate days.` });
    if (!Clin.hasLow(p) && B[0] && lo(B[0]) && days(lo) > 1) o.push({ topic: 'low', t: 'Assess for hypotension', s: `The upper number was below ${Cfg.ref('lowS')} on ${days(lo)} separate days.` });
    const s = Store.last(p.id, 'stand'); if (s && p.lowbp !== 'ortho' && Clin.stand(s).hit) o.push({ topic: 'ortho', t: 'Assess for postural hypotension', s: `${Clin.stand(s).why} of standing on ${s.at.slice(8, 10)}/${s.at.slice(5, 7)}/${s.at.slice(0, 4)}.` });
    if (!Clin.hasDm(p)) {
      const a = Store.last(p.id, 'lab', r => r.a1c !== undefined && r.at >= from), f = Store.last(p.id, 'glucose', r => r.ctx === 'fasting' && r.mmol && r.at >= from), g = Store.last(p.id, 'glucose', r => r.ctx !== 'fasting' && r.mmol && r.at >= from), U = Cfg.get('unit');
      const dm = a?.a1c >= 6.5 ? `HbA1c ${a.a1c.toFixed(1)}%` : f && Clin.from(f, 7) ? `Fasting glucose ${Clin.gval(f)} ${U}` : g && Clin.from(g, 11.1) ? `Glucose ${Clin.gval(g)} ${U}` : '', pre = a?.a1c >= Cfg.ref('preA') ? `HbA1c ${a.a1c.toFixed(1)}%` : f && Clin.from(f, Cfg.ref('preF')) ? `Fasting glucose ${Clin.gval(f)} ${U}` : '';
      if (dm) o.push({ topic: 'dm', t: 'Assess for diabetes', s: `${dm} is in the diabetes range. A laboratory test is needed to confirm.` }); else if (pre && p.dm !== 'pre') o.push({ topic: 'pre', t: 'Assess for prediabetes', s: `${pre} is in the prediabetes range. A laboratory test is needed to confirm.` });
    }
    return o;
  },
  a1c(v, p) { const T = Clin.targets(p); if (T.a1c !== null && !T.dm && !T.a1cOwn) return v >= 6.5 ? { level: 'warn', label: 'Diabetes range', why: '6.5% or above', topic: 'dm' } : v >= T.a1c ? { level: 'watch', label: 'Prediabetes range', why: `${T.a1c}% to 6.4%`, topic: 'pre' } : { level: 'ok', label: 'Normal range', why: `Below ${T.a1c}%` }; return T.a1c === null ? { level: 'none', label: 'No target set', why: '' } : v < T.a1c ? { level: 'ok', label: 'In target', why: `Below ${T.a1c}%` } : { level: 'warn', label: 'Above target', why: `Target is below ${T.a1c}%` }; },
  a1cPct: ifcc => r1(0.09148 * ifcc + 2.152), a1cIfcc: pct => Math.round(10.93 * pct - 23.5),
  bmi: (kg, cm) => kg && cm ? r1(kg / (cm / 100) ** 2) : null,
  bmiName: b => b < 18.5 ? 'Underweight' : b < 25 ? 'Healthy weight' : b < 30 ? 'Overweight' : 'Obesity',
  // CKD-EPI 2021 creatinine equation, adults only
  egfr(umol, p, on) { const a = Clin.age(p, on); if (!umol || !p.sex || a === null || a < 18) return null; const f = p.sex === 'F', k = f ? .7 : .9, x = umol / 88.42 / k; return Math.round(142 * Math.min(x, 1) ** (f ? -.241 : -.302) * Math.max(x, 1) ** -1.2 * .9938 ** a * (f ? 1.012 : 1)); },
  egfrLevel: e => e < 30 ? { level: 'urgent', label: 'Below 30' } : e < 60 ? { level: 'warn', label: 'Below 60' } : { level: 'ok', label: '60 or above' },
  sickle: p => ['AS', 'SS', 'SC', 'AC', 'Other'].includes(p.sickle),
  height: p => Store.last(p.id, 'body', r => r.cm)?.cm || null,
  // Checks that fall due
  due(p) {
    const o = [], dm = Clin.hasDm(p), ht = Clin.htn(p), pd = p.dm === 'pre', ph = p.ht === 'pre'; if (!dm && !ht && !pd && !ph) return o;
    const add = (k, label, last, months, note = '') => { const d = last ? addMonths(last.at, months) : null; o.push({ k, label, last: last?.at || null, due: d, months, state: !last ? 'never' : d < today() ? 'over' : daysBetween(today(), d) <= 30 ? 'soon' : 'ok', note }); };
    const lab = k => Store.last(p.id, 'lab', r => r[k] !== undefined);
    if (dm) { const a = lab('a1c'), hi = a && Clin.a1c(a.a1c, p).level !== 'ok'; add('a1c', 'HbA1c', a, hi ? Cfg.ref('mA1cHigh') : Cfg.ref('mA1c')); add('foot', 'Foot check', Store.last(p.id, 'foot'), Cfg.ref('mFoot')); add('eye', 'Eye check', Store.last(p.id, 'eye'), Cfg.ref('mEye')); }
    if (pd) { const a = lab('a1c'), g = Store.last(p.id, 'glucose', r => r.ctx === 'fasting'); add('pre', 'Diabetes test (HbA1c or fasting glucose)', !a || (g && g.at > a.at) ? g : a, Cfg.ref('mPre')); }
    if (ph && !dm) add('bpre', 'Blood pressure check', Store.last(p.id, 'bp', r => r.place !== 'home'), Cfg.ref('mPre'));
    if (!dm && !ht) return o;
    add('kidney', 'Kidney function (creatinine)', lab('creat'), Cfg.ref('mKidney'));
    if (dm) add('acr', 'Urine albumin (ACR)', lab('acr'), Cfg.ref('mKidney'));
    add('lipid', 'Cholesterol', Store.last(p.id, 'lab', r => r.tc !== undefined || r.ldl !== undefined), Cfg.ref('mLipid'));
    return o;
  }
};

// ---- records ----
const Rec = {
  stamp: () => ({ by: Auth.user.name, saved: now() }),
  when(at) { if (!at) fail('Enter the date and time.'); if (at.length === 10) at += 'T00:00'; if (at > addDays(today(), 0) + 'T23:59' || (at.slice(0, 10) === today() && at > now())) fail('The date and time cannot be in the future.'); if (at < '1950') fail('Check the date.'); return at; },
  no: p => p.demo ? 'TEST-' + pad(p.no) : `${Cfg.get('prefix')}-${String(p.no).padStart(6, '0')}`,
  dup(o, id) { const n = s => (s || '').toLowerCase().replace(/\s+/g, ' ').trim(), t = s => (s || '').replace(/\D/g, '').slice(-9); return Store.all.patient.filter(p => p.id !== id && ((n(p.name) === n(o.name) && (!o.dob || !p.dob || p.dob.slice(0, 4) === o.dob.slice(0, 4))) || (t(o.phone).length === 9 && t(p.phone) === t(o.phone) && n(p.name).split(' ').some(w => n(o.name).split(' ').includes(w))))); },
  patient(p, o) {
    Auth.need('patient'); if (!o.name) fail('Enter the patient’s name.'); if (!o.sex) fail('Choose the sex. It is needed for the kidney function estimate.');
    if (o.dob && (o.dob > today() || o.dob < '1900')) fail('Check the date of birth.');
    if (!o.dob) fail('Enter the date of birth or the age.');
    const isNew = !p.id;
    if (isNew) { const no = Cfg.rec.nextNo || 1; Store.write([['patient', p, { ...o, no, status: 'active', reg: today(), ...Rec.stamp() }], ['setting', Store.all.setting[0], { nextNo: no + 1 }]], 'Patient registered', `${o.name}, ${Cfg.get('prefix')}-${String(no).padStart(6, '0')}`); }
    else { const L = { name: 'name', sex: 'sex', dob: 'date of birth', phone: 'phone', address: 'address', nhis: 'NHIS number', kin: 'next of kin', kinPhone: 'next of kin phone', dm: 'diabetes type', dmYear: 'diabetes year', ht: 'hypertension', htYear: 'hypertension year', htKind: 'hypertension type', lowbp: 'low blood pressure', cond: 'related conditions', history: 'medical history', family: 'family history', allergy: 'allergies', sickle: 'sickle status', smoke: 'smoking', alcohol: 'alcohol', preg: 'pregnancy', consent: 'consent', status: 'status' }; const diff = Object.keys(o).filter(k => L[k] && String(o[k] || '') !== String(p[k] || '')).map(k => L[k]); Store.write([['patient', p, o]], 'Patient details changed', `${Rec.no(p)}: ${diff.join(', ') || 'no change'}`, p.id); }
    return p;
  },
  targets(p, tg) { Auth.need('target'); if ((tg.sys && !tg.dia) || (tg.dia && !tg.sys)) fail('Enter both blood pressure numbers, or leave both empty.'); if (tg.sys && tg.sys <= tg.dia) fail('The upper blood pressure number must be larger.'); const clean = Object.fromEntries(Object.entries(tg).filter(([, v]) => v !== null && v !== '')); Store.write([['patient', p, { tg: Object.keys(clean).length ? clean : null }]], 'Patient targets changed', `${Rec.no(p)}: ${Object.entries(clean).map(x => x.join(' ')).join(', ') || 'clinic targets'}`, p.id); },
  glucose(p, o) {
    Auth.need('record'); const at = Rec.when(o.at); let v = null, mmol = null;
    if (o.meter === 'num' || !o.meter) {
      if (o.v === null || o.v === undefined) fail('Enter the reading.'); v = o.v; mmol = Clin.toMmol(v, o.unit);
      if (mmol < .5 || mmol > 80) fail(`${v} ${o.unit} is not a possible reading. Check the number and the unit.`);
    }
    if (!CTX.some(c => c[0] === o.ctx)) fail('Choose when it was taken.');
    const r = { p: p.id, at, v, unit: v === null ? null : o.unit, mmol, meter: v === null ? o.meter : null, ctx: o.ctx, src: o.src, notes: o.notes, demo: p.demo, ...Rec.stamp() };
    if (Clin.glucose(r, p).level === 'urgent') r.urgent = true;
    return Store.write([['glucose', r]], 'Glucose recorded', `${Rec.no(p)}: ${v === null ? o.meter.toUpperCase() : v + ' ' + o.unit}, ${ctxName(o.ctx).toLowerCase()}`, p.id);
  },
  unitDoubt: (v, unit) => v === null ? '' : unit === 'mmol/L' && v > 33.3 ? 'mg/dL' : unit === 'mg/dL' && v < 20 ? 'mmol/L' : '',
  bp(p, o) {
    Auth.need('record'); const at = Rec.when(o.at), rd = [];
    [1, 2, 3].forEach(i => { const s = o['s' + i], d = o['d' + i], hr = o['h' + i]; if (!s && !d) { if (hr) fail(`Reading ${i}: enter the blood pressure as well as the pulse.`); return; } if (!s || !d) fail(`Reading ${i}: enter both numbers.`); if (s < 50 || s > 300 || d < 20 || d > 200) fail(`Reading ${i}: ${s}/${d} is not a possible reading.`); if (s <= d) fail(`Reading ${i}: the upper number must be larger than the lower.`); if (hr && (hr < 20 || hr > 250)) fail(`Reading ${i}: check the pulse.`); rd.push(hr ? { s, d, hr } : { s, d }); });
    if (!rd.length) fail('Enter at least one reading.');
    const m = Clin.bpMean(rd), r = { p: p.id, at, rd, s: m.s, d: m.d, hr: m.hr, how: m.how, place: o.place, arm: o.arm, pos: o.pos, notes: o.notes, demo: p.demo, ...Rec.stamp() };
    if (Clin.bp(r, p).level === 'urgent') r.urgent = true;
    return Store.write([['bp', r]], 'Blood pressure recorded', `${Rec.no(p)}: ${m.s}/${m.d}`, p.id);
  },
  stand(p, o) {
    const pair = (a, b, n, need) => { if (!o[a] && !o[b] && !need) return; if (!o[a] || !o[b]) fail(`${n}: enter both numbers.`); if (o[a] < 40 || o[a] > 300 || o[b] < 20 || o[b] > 200 || o[a] <= o[b]) fail(`${n}: ${o[a]}/${o[b]} is not a possible reading.`); };
    pair('ls', 'ld', 'Lying', true); pair('as', 'ad', 'Standing, 1 minute'); pair('bs', 'bd', 'Standing, 3 minutes'); if (!o.as && !o.bs) fail('Enter at least one standing reading.');
    return Rec.add('stand', p, o, 'Lying and standing test recorded', Clin.stand(o).label);
  },
  add(t, p, o, what, detail = '') { Auth.need(t === 'med' ? 'med' : 'record'); if (o.at) o.at = Rec.when(o.at); if (!Object.keys(o).some(k => k !== 'at' && o[k] !== null && o[k] !== '' && o[k] !== undefined)) fail('Nothing has been entered.'); return Store.write([[t, { p: p.id, ...o, demo: p.demo, ...Rec.stamp() }]], what, `${Rec.no(p)}${detail ? ': ' + detail : ''}`, p.id); },
  lab(p, o) {
    if (o.a1cIfcc && !o.a1c) o.a1c = Clin.a1cPct(o.a1cIfcc); delete o.a1cIfcc;
    const lim = { a1c: [3, 20, 'HbA1c'], creat: [15, 2500, 'Creatinine'], k: [1.5, 10, 'Potassium'], na: [90, 190, 'Sodium'], tc: [.5, 30, 'Total cholesterol'], ldl: [.1, 25, 'LDL'], hdl: [.1, 6, 'HDL'], tg: [.1, 100, 'Triglycerides'], acr: [0, 2000, 'Urine ACR'] };
    for (const [k, [a, b, n]] of Object.entries(lim)) if (o[k] !== null && o[k] !== undefined && (o[k] < a || o[k] > b)) fail(`${n}: ${o[k]} is outside the possible range (${a} to ${b}). Check the number and unit.`);
    if (Object.keys(lim).every(k => o[k] === null || o[k] === undefined) && !o.uprot && !o.uket) fail('Enter at least one result.');
    return Rec.add('lab', p, o, 'Laboratory results recorded');
  },
  body(p, o) { if (o.kg && (o.kg < 2 || o.kg > 350)) fail('Check the weight.'); if (o.cm && (o.cm < 40 || o.cm > 250)) fail('Check the height. It should be in centimetres.'); if (o.waist && (o.waist < 30 || o.waist > 250)) fail('Check the waist measurement.'); return Rec.add('body', p, o, 'Weight and height recorded'); },
  void(t, r, why) { Auth.need('void'); if (!why) fail('Give the reason.'); const p = Store.patient(r.p); Store.write([[t, r, { void: { by: Auth.user.name, at: now(), why } }]], 'Marked entered in error', `${Rec.no(p)}, ${t} of ${r.at || r.start || ''}: ${why}`, r.p); },
  review(t, r, note) { Auth.need('review'); if (!note) fail('Write what was done.'); Store.write([[t, r, { rv: { by: Auth.user.name, at: now(), note } }]], 'Urgent reading reviewed', `${Rec.no(Store.patient(r.p))}: ${note}`, r.p); },
  med(p, o) { if (!o.name) fail('Enter the medicine.'); if (!o.dose) fail('Enter the dose exactly as prescribed.'); if (!o.freq) fail('Enter how often it is taken.'); if (!o.start) fail('Enter the start date.'); if (o.end && o.end < o.start) fail('The end date is before the start date.'); return Rec.add('med', p, { ...o }, 'Medicine recorded', o.name); },
  medOn: m => !m.stop && (!m.end || m.end >= today()),
  // Same word, or same medicine family. A miss is not proof of safety, so the allergy line is always shown on the form too.
  FAMILY: [/cillin|amoxiclav|augmentin/, /pril\b/, /statin/, /sartan/, /dipine/, /sulf|sulph|trimoxazole|septrin/, /aspirin|ibuprofen|diclofenac|naproxen|nsaid/, /insulin/],
  allergyHit(p, name) { const a = (p.allergy || '').toLowerCase(), n = (name || '').toLowerCase(), W = s => s.split(/[^a-z]+/).filter(x => x.length > 4); return Rec.FAMILY.some(f => f.test(a) && f.test(n)) || W(a).some(x => n.includes(x)) || W(n).some(x => a.includes(x)); },
  stopMed(m, o) { Auth.need('med'); if (!o.why) fail('Give the reason.'); if (o.on < m.start) fail('That is before the medicine was started.'); Store.write([['med', m, { stop: { on: o.on, why: o.why, by: Auth.user.name } }]], 'Medicine stopped', `${Rec.no(Store.patient(m.p))}: ${m.name}, ${o.why}`, m.p); },
  appt(p, o, a = {}) { Auth.need('appt'); if (!o.on) fail('Choose the date.'); if (!a.id && o.on < today()) fail('That date has passed.'); return Store.write([['appt', a, { p: p.id, on: o.on, time: o.time, why: o.why, note: o.note, state: 'booked', demo: p.demo, ...Rec.stamp() }]], a.id ? 'Appointment changed' : 'Appointment booked', `${Rec.no(p)}: ${o.on} ${o.time || ''}`, p.id); },
  apptSet(a, state) { Auth.need('appt'); Store.write([['appt', a, { state, doneAt: now() }]], { attended: 'Appointment attended', missed: 'Appointment missed', cancelled: 'Appointment cancelled', booked: 'Appointment reopened' }[state], `${Rec.no(Store.patient(a.p))}: ${a.on}`, a.p); }
};

// ---- clinic-wide questions ----
const Q = {
  active: () => Store.all.patient.filter(p => p.status === 'active'),
  // a day that has passed without anyone marking attendance counts as missed
  missed: a => a.state === 'missed' || (a.state === 'booked' && a.on < today()),
  appts: f => Store.all.appt.filter(a => !a.void && f(a) && Store.patient(a.p)).sort((a, b) => (a.on + (a.time || '99')).localeCompare(b.on + (b.time || '99'))),
  urgent() { const o = []; for (const t of ['glucose', 'bp']) for (const r of Store.all[t]) if (r.urgent && !r.rv && !r.void) o.push({ t, r }); return o.sort((a, b) => a.r.at < b.r.at ? 1 : -1); },
  lastSeen(p) { let m = p.reg; for (const t of ['glucose', 'bp', 'body', 'lab', 'foot', 'eye', 'visit', 'stand']) for (const r of Store.of(p.id, t)) { if ((t === 'glucose' && r.src === 'home') || (t === 'bp' && r.place === 'home')) continue; if (r.at.slice(0, 10) > m) m = r.at.slice(0, 10); } for (const a of Store.of(p.id, 'appt')) if (a.state === 'attended' && a.on > m) m = a.on; return m; },
  // missed the latest appointment, or not seen for a while, with nothing booked ahead
  followUp() { return Q.active().map(p => { const A = Store.of(p.id, 'appt'); if (A.some(a => a.state === 'booked' && a.on >= today())) return null; const seen = Q.lastSeen(p), miss = A.filter(a => Q.missed(a) && a.on > seen).sort((a, b) => a.on < b.on ? 1 : -1)[0], gap = daysBetween(seen, today()); return miss ? { p, seen, why: `Missed ${miss.on}`, miss } : gap >= Cfg.ref('quiet') ? { p, seen, gap } : null; }).filter(Boolean).sort((a, b) => a.seen < b.seen ? -1 : 1); },
  // share of patients whose latest result in the past 12 months is in target
  control() {
    const from = addMonths(today(), -12), o = { bp: [0, 0, 0], a1c: [0, 0, 0], both: [0, 0, 0] }; // in target, measured, patients
    for (const p of Q.active()) {
      const dm = Clin.hasDm(p), ht = p.ht === 'yes', T = Clin.targets(p); if (!dm && !ht) continue;
      const b = Store.last(p.id, 'bp', r => r.at >= from), a = Store.last(p.id, 'lab', r => r.a1c !== undefined && r.at >= from), bs = b && T.sys !== null ? Clin.bp(b, p).level === 'ok' : null, as = a && T.a1c !== null ? Clin.a1c(a.a1c, p).level === 'ok' : null;
      o.bp[2]++; if (bs !== null) { o.bp[1]++; if (bs) o.bp[0]++; }
      if (dm) { o.a1c[2]++; if (as !== null) { o.a1c[1]++; if (as) o.a1c[0]++; } o.both[2]++; if (as !== null && bs !== null) { o.both[1]++; if (as && bs) o.both[0]++; } }
    }
    return o;
  }
};
