// Somaliland e-Business & Licensing demo: data model and storage.
// Everything lives in the browser (localStorage). No data is sent anywhere.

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

let S = { biz: [], names: [], namePays: [], nameFee: 25, fees: defaultFees(), split: 60, stats: { monthly: [], collected12: 0 } };

// ---- Queries and actions ----
function licStatus(b) {
  if (b.suspendedStatus) return b.suspendedStatus;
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

// Applying, grading, paying and name reservations are database functions now (see js/db.js and supabase/).
