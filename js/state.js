// Somaliland e-Business & Licensing demo: data model and storage.
// Everything lives in the browser (localStorage). No data is sent anywhere.

const STORE_KEY = 'eshati-demo-v1';
const DAY = 86400000;

const DISTRICTS = ['26 June', 'Ahmed Dhagah', 'Gacan Libaax', 'Ibrahim Koodbuur', 'Mohamed Mooge', 'Mohamoud Haybe', '31 May'];

const SECTORS = [
  { id: 'retail', name: 'Retail shop' },
  { id: 'food', name: 'Food & restaurant' },
  { id: 'services', name: 'Services' },
  { id: 'pharmacy', name: 'Pharmacy & health' },
  { id: 'wholesale', name: 'Wholesale & industry' },
];

const GRADES = ['A', 'B', 'C', 'D'];
const EVALUATORS = ['Abdi Warsame', 'Hodan Ali', 'Khadar Yusuf', 'Sahra Jama'];

// The evaluator's checklist. Each answer scores 1-4; the total suggests a grade.
const CHECKLIST = [
  { id: 'size', q: 'Size of the premises', opts: ['Small kiosk', 'One room', 'Several rooms', 'Large / multi-floor'] },
  { id: 'location', q: 'Location', opts: ['Side street', 'Neighbourhood road', 'Main road', 'Central market'] },
  { id: 'staff', q: 'Number of staff', opts: ['1–2', '3–5', '6–15', '16+'] },
  { id: 'stock', q: 'Stock & equipment', opts: ['Low', 'Medium', 'High', 'Very high'] },
];

function gradeFromScore(s) { return s >= 13 ? 'A' : s >= 10 ? 'B' : s >= 7 ? 'C' : 'D'; }

function defaultFees() {
  const base = { A: 400, B: 250, C: 120, D: 60 };
  const mult = { retail: 1, food: 1.2, services: 1, pharmacy: 1.3, wholesale: 1.5 };
  const f = {};
  SECTORS.forEach(s => {
    f[s.id] = {};
    GRADES.forEach(g => { f[s.id][g] = Math.round(base[g] * mult[s.id] / 5) * 5; });
  });
  return f;
}

function rng(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function addYear(ts) { const d = new Date(ts); d.setFullYear(d.getFullYear() + 1); return d.getTime(); }

function seedData(fees) {
  const r = rng(11);
  const pick = a => a[Math.floor(r() * a.length)];
  const first = ['Hodan', 'Barwaaqo', 'Nasiib', 'Daryeel', 'Ubax', 'Waaberi', 'Iftin', 'Sahan', 'Geeska', 'Horseed', 'Dalmar',
    'Midnimo', 'Liibaan', 'Ayaan', 'Qaran', 'Bilan', 'Ruwaydo', 'Samatalis', 'Najax', 'Guul', 'Farxad', 'Kaah', 'Hiigsi', 'Nabad'];
  const kinds = {
    retail: ['Supermarket', 'Cosmetics', 'Mobile Shop', 'Clothing', 'General Store'],
    food: ['Restaurant', 'Cafe', 'Bakery', 'Juice Bar'],
    services: ['Tailoring', 'Barber', 'Travel Agency', 'Printing', 'Electronics Repair'],
    pharmacy: ['Pharmacy', 'Clinic', 'Optical'],
    wholesale: ['Wholesale', 'Hardware', 'Building Materials', 'Water Factory'],
  };
  const fn = ['Abdirahman', 'Fadumo', 'Mohamed', 'Amina', 'Hassan', 'Sahra', 'Ahmed', 'Khadra', 'Yusuf', 'Hibo', 'Ismail', 'Nimco', 'Omar', 'Deeqa', 'Ali', 'Hamda'];
  const ln = ['Ahmed', 'Jama', 'Abdi', 'Warsame', 'Egal', 'Farah', 'Hussein', 'Osman', 'Duale', 'Aden', 'Ismail', 'Musa'];
  const landmarks = ['the main mosque', 'the market', 'the petrol station', 'the school', 'the hospital', 'the bus stop'];
  const methods = ['Zaad', 'Zaad', 'Zaad', 'eDahab', 'Cash at desk'];

  const now = Date.now();
  const used = new Set();
  const biz = [];
  let lic = 100;

  for (let i = 0; i < 72; i++) {
    const sector = pick(SECTORS).id;
    let name;
    do { name = pick(first) + ' ' + pick(kinds[sector]); } while (used.has(name));
    used.add(name);

    const b = {
      id: 'APP-' + (26001 + i), name, owner: pick(fn) + ' ' + pick(ln),
      phone: '063 4' + String(Math.floor(r() * 999999)).padStart(6, '0'),
      sector, district: pick(DISTRICTS), address: 'Near ' + pick(landmarks),
      status: 'submitted', createdAt: now - (i + 1) * 0.3 * DAY,
      payments: [], visits: [], reminders: [],
    };

    if (i >= 3) {
      // Evaluated: answers loosely correlated so grades look realistic.
      const lvl = 1 + Math.floor(r() * 4);
      const answers = {};
      CHECKLIST.forEach(c => { answers[c.id] = Math.max(1, Math.min(4, lvl + Math.floor(r() * 3) - 1)); });
      const score = Object.values(answers).reduce((a, x) => a + x, 0);
      const suggested = gradeFromScore(score);
      let grade = suggested;
      let overrideReason = null;
      if (r() < 0.08 && suggested !== 'D') {
        grade = GRADES[GRADES.indexOf(suggested) + 1];
        overrideReason = 'Business only open part of the year';
      }
      const daysAgo = i < 5 ? i - 2 : 3 + Math.floor(r() * 540);
      Object.assign(b, {
        answers, score, suggested, grade, overrideReason, evaluator: EVALUATORS[i % 4],
        evaluatedAt: now - daysAgo * DAY, createdAt: now - (daysAgo + 2) * DAY, status: 'evaluated', photos: 2,
      });

      if (i >= 5) {
        const fee = fees[sector][grade];
        let issued = b.evaluatedAt + DAY / 2;
        b.licenceNo = 'HGL-' + new Date(issued).getFullYear() + '-' + String(++lic).padStart(4, '0');
        b.payments.push({ receipt: 'RC-' + (480000 + i * 7), amount: fee, at: issued, method: pick(methods), split: 60 });
        let expires = addYear(issued);
        if (expires < now && r() < 0.5) {
          const renewAt = expires + Math.floor(r() * 20) * DAY;
          if (renewAt < now) {
            b.payments.push({ receipt: 'RC-' + (520000 + i * 7), amount: fee, at: renewAt, method: pick(methods), split: 60 });
            issued = expires; expires = addYear(expires);
          }
        }
        Object.assign(b, { status: 'licensed', issuedAt: issued, expiresAt: expires });
        if (r() < 0.6) b.visits.push({ at: now - Math.floor(r() * 30) * DAY, by: EVALUATORS[(i + 1) % 4], result: 'ok' });
      }
    }
    biz.push(b);
  }
  return biz;
}

let S;

function load() {
  try { S = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { S = null; }
  if (!S || !S.biz) {
    const fees = defaultFees();
    S = { biz: seedData(fees), fees, split: 60, seq: 26100, lic: 900 };
    save();
  }
}
function save() { localStorage.setItem(STORE_KEY, JSON.stringify(S)); }
function resetDemo() { localStorage.removeItem(STORE_KEY); load(); }

// ---- Queries and actions ----
function licStatus(b) {
  if (b.status !== 'licensed') return b.status;
  const now = Date.now();
  if (b.expiresAt < now) return 'expired';
  if (b.expiresAt - now < 30 * DAY) return 'expiring';
  return 'active';
}
function feeFor(b) { return S.fees[b.sector][b.grade]; }
function sectorName(id) { return (SECTORS.find(s => s.id === id) || {}).name || id; }
function findBiz(q) { q = (q || '').trim().toUpperCase(); return S.biz.find(b => b.id === q || b.licenceNo === q); }
function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

function checkName(n) {
  const k = norm(n);
  if (k.length < 3) return null;
  const exact = S.biz.find(b => norm(b.name) === k);
  if (exact) return { ok: false, msg: `"${exact.name}" is already registered. Please choose another name.` };
  const w = norm(n.trim().split(/\s+/)[0]);
  const sim = w.length > 3 && S.biz.find(b => norm(b.name).startsWith(w));
  if (sim) return { ok: true, warn: true, msg: `Available. A similar name exists: "${sim.name}".` };
  return { ok: true, msg: 'This name is available.' };
}

function newLicenceNo() { S.lic++; return 'HGL-' + new Date().getFullYear() + '-' + String(S.lic).padStart(4, '0'); }
function newReceipt() { return 'RC-' + Date.now().toString(36).toUpperCase().slice(-7); }

function payLicence(b, method) {
  const now = Date.now();
  const p = { receipt: newReceipt(), amount: feeFor(b), at: now, method, split: S.split };
  b.payments.push(p);
  const start = (b.status === 'licensed' && b.expiresAt > now) ? b.expiresAt : now;
  if (!b.licenceNo) b.licenceNo = newLicenceNo();
  b.issuedAt = start;
  b.expiresAt = addYear(start);
  b.status = 'licensed';
  save();
  return p;
}
