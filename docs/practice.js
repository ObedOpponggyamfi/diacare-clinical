'use strict';
/* Made-up patients for trying the app. Marked "Practice", numbered TEST-01 onward, and removable in one step. */
const Practice = {
  load() {
    let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, j = (a, b) => a + Math.round(R() * (b - a)), T = today(), by = 'Practice data', Y = +T.slice(0, 4);
    const P = [
      { name: 'Practice Akosua Boateng', sex: 'F', dob: `${Y - 56}-03-14`, dm: 't2', dmYear: Y - 9, ht: 'yes', htYear: Y - 11, allergy: 'Penicillin, rash', history: 'Cataract surgery', family: 'Mother had diabetes', sickle: 'AA', smoke: 'no', phone: '0240000001', s: [168, 134], d: [98, 80], g: [12.5, 7.2], a: [9.8, 7.6], kg: 82, cm: 161, cr: 88, m: [['Metformin', '1 g', '1 tablet', 'Twice daily'], ['Amlodipine', '10 mg', '1 tablet', 'Once daily'], ['Losartan', '50 mg', '1 tablet', 'Once daily']], appt: 0, foot: 1, eye: 14 },
      { name: 'Practice Kwame Mensah', sex: 'M', dob: `${Y - 63}-08-02`, dm: 't2', dmYear: Y - 15, ht: 'yes', htYear: Y - 12, nka: true, family: 'Father had a stroke', sickle: 'AS', smoke: 'ex', phone: '0240000002', s: [152, 186], d: [92, 112], g: [9.0, 11.8], a: [8.1, 9.2], kg: 91, cm: 172, cr: 148, m: [['Metformin', '500 mg', '1 tablet', 'Twice daily'], ['Nifedipine, slow release', '30 mg', '1 tablet', 'Once daily']], appt: 0, urgent: 'bp' },
      { name: 'Practice Efua Asante', sex: 'F', dob: `${Y - 34}-11-20`, dm: 't1', dmYear: Y - 18, ht: 'no', nka: true, sickle: 'AA', smoke: 'no', phone: '0240000003', s: [118, 116], d: [74, 72], g: [9.5, 7.5], a: [8.4, 7.3], kg: 61, cm: 164, cr: 62, m: [['Insulin, premixed 30/70', '100 units/mL', 'As charted', 'Twice daily']], appt: 14, urgent: 'low', foot: 3, eye: 5 },
      { name: 'Practice Yaw Owusu', sex: 'M', dob: `${Y - 48}-01-09`, dm: 'none', ht: 'yes', htYear: Y - 3, nka: true, smoke: 'no', phone: '0240000004', s: [158, 132], d: [100, 84], kg: 78, cm: 175, cr: 94, m: [['Amlodipine', '5 mg', '1 tablet', 'Once daily']], appt: 0 },
      { name: 'Practice Abena Sarpong', sex: 'F', dob: `${Y - 71}-06-30`, dm: 't2', dmYear: Y - 20, ht: 'yes', htYear: Y - 22, allergy: 'Sulfa medicines', smoke: 'no', phone: '0240000005', s: [149, 146], d: [84, 82], g: [8.4, 8.9], a: [7.9, 8.0], kg: 69, cm: 158, cr: 121, m: [['Gliclazide', '80 mg', '1 tablet', 'Once daily'], ['Lisinopril', '10 mg', '1 tablet', 'Once daily']], appt: -12, tg: { sys: 140, dia: 90, a1c: 8 }, stop: 3 },
      { name: 'Practice Kofi Adjei', sex: 'M', dob: `${Y - 52}-04-17`, dm: 't2', dmYear: Y - 2, ht: 'eval', nka: true, smoke: 'yes', phone: '0240000006', s: [138, 127], d: [87, 78], g: [10.2, 6.4], a: [8.8, 6.6], kg: 88, cm: 178, cr: 80, m: [['Metformin', '500 mg', '1 tablet', 'Twice daily']], appt: 30, foot: 6 },
      { name: 'Practice Ama Darko', sex: 'F', dob: `${Y - 31}-09-05`, dm: 'gdm', dmYear: Y, ht: 'no', preg: true, nka: true, smoke: 'no', phone: '0240000007', s: [116, 121], d: [70, 76], g: [6.1, 5.4], kg: 74, cm: 166, m: [], appt: 7, months: 4 },
      { name: 'Practice Esi Appiah', sex: 'F', dob: `${Y - 78}-02-11`, dm: 't2', dmYear: Y - 17, ht: 'yes', htYear: Y - 25, htKind: 'Isolated systolic', lowbp: 'ortho', cond: ['nerve', 'ckd'], nka: true, smoke: 'no', phone: '0240000008', s: [162, 144], d: [78, 70], g: [8.8, 6.7], a: [8.2, 7.4], kg: 63, cm: 155, cr: 104, m: [['Amlodipine', '5 mg', '1 tablet', 'Once daily']], appt: 21, stand: [146, 74, 118, 64, 124, 66] },
      { name: 'Practice Kojo Tetteh', sex: 'M', dob: `${Y - 66}-10-25`, dm: 'pre', ht: 'yes', htYear: Y - 8, cond: ['heart', 'chol'], nka: true, smoke: 'ex', phone: '0240000009', s: [128, 86], d: [80, 54], kg: 70, cm: 170, cr: 98, m: [['Lisinopril', '20 mg', '1 tablet', 'Once daily'], ['Furosemide', '40 mg', '1 tablet', 'In the morning']], appt: 0, low: 1 },
      { name: 'Practice Adwoa Frimpong', sex: 'F', dob: `${Y - 42}-07-19`, dm: 'pre', dmYear: Y, ht: 'pre', cond: ['obese'], nka: true, family: 'Both parents have hypertension', smoke: 'no', phone: '0240000010', s: [136, 128], d: [87, 82], g: [6.6, 6.1], a: [6.2, 5.9], kg: 84, cm: 160, cr: 70, m: [], appt: 60 }
    ];
    const rows = [], users = []; let no = Math.max(0, ...Store.all.patient.filter(p => p.demo).map(p => p.no));
    for (const x of P) {
      const M = x.months || 11, p = { demo: true, no: ++no, status: 'active', reg: addMonths(T, -M), consent: true, by }; for (const k of ['name', 'sex', 'dob', 'dm', 'dmYear', 'ht', 'htYear', 'htKind', 'lowbp', 'cond', 'allergy', 'nka', 'history', 'family', 'sickle', 'smoke', 'phone', 'preg', 'tg']) p[k] = x[k]; Store.write([['patient', p]]);
      const base = { p: p.id, demo: true, by }, add = (t, o) => rows.push([t, { ...base, saved: o.at, ...o }]), mix = (a, f) => a[0] + (a[1] - a[0]) * f;
      for (let i = 0; i <= M; i++) {
        const late = x.stop && i > M - x.stop; if (late) break; const f = i / M, last = i === M, on = last ? T : addDays(addMonths(T, i - M), j(-4, 4)), at = last ? now() : `${on}T${pad(j(8, 11))}:${pad(j(0, 5) * 10)}`;
        const S = Math.round(mix(x.s, f)) + (last ? 0 : j(-7, 7)), Dd = Math.round(mix(x.d, f)) + (last ? 0 : j(-4, 4)), hr = j(66, 88), rd = [{ s: S + 6, d: Dd + 2, hr }, { s: S + 1, d: Dd, hr }, { s: S - 1, d: Dd, hr: hr - 1 }], m = Clin.bpMean(rd), b = { at, rd, s: m.s, d: m.d, hr: m.hr, how: m.how, place: 'clinic', arm: 'Left', pos: 'Sitting' };
        if (Clin.bp(b, p).level === 'urgent') { b.urgent = true; if (!last) b.rv = { by, at, note: 'Repeated after rest, no symptoms. Seen by the doctor.' }; } add('bp', b);
        if (x.g) for (const c of last ? ['fasting'] : ['fasting', 'after']) { const v = x.urgent === 'low' && last ? 3.4 : r1(Math.max(4.2, mix(x.g, f) + (c === 'after' ? 2.1 : 0) + (last ? 0 : j(-10, 10) / 10))), g = { at: c === 'after' ? at.slice(0, 11) + '13:00' : at, v, unit: 'mmol/L', mmol: v, ctx: c, src: c === 'after' ? 'home' : 'clinic' }; if (Clin.glucose(g, p).level === 'urgent') { g.urgent = true; if (!last) g.rv = { by, at, note: 'Ketones negative. Seen by the doctor.' }; } add('glucose', g); }
        if (i % 3 === 0 || last) add('body', { at, kg: r1(x.kg - f * 3), ...(i === 0 ? { cm: x.cm } : {}) });
        if (x.a && (i % 4 === 0 || i === M - 1)) add('lab', { at: on, a1c: r1(mix(x.a, f)), ...(i === 4 ? { creat: x.cr, tc: 5.2, ldl: 3.1, hdl: 1.2, tg: 1.8, acr: 2.4 } : {}) });
        if (i === 0) add('visit', { at, why: 'First visit', notes: 'Registered at the clinic. Medicines explained.', plan: 'Review in one month.' });
        if (i && i < M) add('appt', { on, time: '09:00', why: 'Review', state: 'attended', doneAt: at });
      }
      if (x.stand) { const [ls, ld, as, ad, bs, bd] = x.stand; add('stand', { at: addMonths(T, -1) + 'T09:30', ls, ld, as, ad, bs, bd, dizzy: true }); }
      if (!x.a && x.cr) add('lab', { at: addMonths(T, -5), creat: x.cr, tc: 4.9 });
      if (x.foot) add('foot', { at: addMonths(T, -x.foot), l: 'Normal', r: 'Normal', risk: 'Low' }); if (x.eye) add('eye', { at: addMonths(T, -x.eye), l: 'No retinopathy', r: 'Mild changes', how: 'Dilated eye examination', act: 'Repeat in 12 months' });
      x.m.forEach(([name, str, dose, freq]) => add('med', { at: p.reg, name, str, dose, freq, route: /^Insulin/.test(name) ? 'Injection under the skin' : 'By mouth', start: p.reg, by2: 'Practice doctor' })); if (x.m.length) add('adh', { at: addMonths(T, -1), how: x.urgent === 'bp' ? 'Missed 3 days or more' : 'Took them all', ...(x.urgent === 'bp' ? { why: 'Ran out' } : {}) });
      add('appt', { on: addDays(T, x.appt), time: ['08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30'][no % 7], why: 'Review', state: 'booked' });
    }
    Store.write(rows, 'Practice patients loaded', nOf(P.length, 'patient'));
  },
  remove() { const ids = new Set(Store.all.patient.filter(p => p.demo).map(p => p.id)), L = []; for (const t of Store.TYPES) for (const r of Store.all[t]) if (r.demo || ids.has(r.p)) L.push([t, r.id]); Store.chk(window.Native.remove(JSON.stringify(L))); Store.init(); const u = Auth.user; Auth.user = Store.all.user.find(x => x.id === u.id); Store.write([], 'Practice patients removed'); }
};
