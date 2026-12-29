// Somaliland e-Business & Licensing: connection to the shared Supabase database.
// The publishable key is safe in the browser: every table is protected by row level security,
// and every change goes through a database function that checks the user's role.

const SB_URL = 'https://djityemhodetrqhzcvuu.supabase.co';
const SB_KEY = 'sb_publishable_zKl_9l2G4iI2HfND5xnQUA_BlD918v-';
const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, storageKey: 'sl-auth' } });

// Roles, the app each one uses, and how they are shown.
const ROLES = {
  owner:             { app: 'registration', label: 'Business owner',        group: 'Registration' },
  evaluator:         { app: 'field',        label: 'Evaluator',             group: 'Field App' },
  field_supervisor:  { app: 'field',        label: 'Field supervisor',      group: 'Field App' },
  muni_clerk:        { app: 'manage',       label: 'Municipality clerk',    group: 'Management' },
  muni_officer:      { app: 'manage',       label: 'Municipality officer',  group: 'Management' },
  muni_director:     { app: 'manage',       label: 'Municipality director', group: 'Management' },
  ministry_officer:  { app: 'manage',       label: 'Ministry officer',      group: 'Management' },
  ministry_director: { app: 'manage',       label: 'Ministry director',     group: 'Management' },
  admin:             { app: 'manage',       label: 'System admin',          group: 'Management' },
};
const APP_PATH = { registration: '/', field: '/field/', manage: '/manage/' };
const ME = { id: null, role: 'owner', name: null, phone: null, anon: true, staffStatus: null, aal2: false, email: null };
const can = (...roles) => roles.includes(ME.role);
const isStaff = () => ME.role !== 'owner';

async function rpc(fn, args = {}) {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
}

// Everyone is signed in: real staff with email and password, demo visitors anonymously (no password).
async function ensureSession() {
  let { data: { session } } = await sb.auth.getSession();
  if (!session) {
    const r = await sb.auth.signInAnonymously();
    if (r.error) throw r.error;
    session = r.data.session;
  }
  ME.id = session.user.id;
  const { data } = await sb.from('profiles').select('role, full_name, phone, phone_verified_at').eq('id', ME.id).maybeSingle();
  if (!data) await rpc('set_demo_role', { r: 'owner' });
  ME.role = data?.role || 'owner';
  ME.name = data?.full_name || null;
  ME.phone = data?.phone_verified_at && ME.role === 'owner' ? data.phone : null;
  await loadAccount(session);
}

// Demo: switch role in one click and open that role's app.
async function switchRole(role, to) {
  await rpc('set_demo_role', { r: role });
  const url = new URL(to || APP_PATH[ROLES[role].app], location.href);
  if (url.pathname === location.pathname) { history.replaceState(null, '', url); location.reload(); }
  else location.href = url;
}

const ms = t => t ? new Date(t).getTime() : null;
const mapName = x => ({ id: x.id, name: x.name, owner: x.owner_name, phone: x.phone, status: x.status, createdAt: ms(x.created_at),
  paidAt: ms(x.paid_at), expiresAt: ms(x.expires_at), receipt: x.receipt, amount: x.amount == null ? null : +x.amount, method: x.method,
  businessId: x.business_id, byDesk: x.by_desk, extendedAt: ms(x.extended_at) });

// Loads everything this user may see into S, in the shape the screens use.
async function loadData() {
  if (isStaff()) {
    const [b, p, r, s, n] = await Promise.all([
      sb.from('businesses').select('*').order('created_at', { ascending: false }),
      sb.from('payments').select('*').order('paid_at'),
      sb.from('reminders').select('*'),
      sb.from('settings').select('*').single(),
      sb.from('name_reservations').select('*').order('created_at', { ascending: false }),
    ]);
    for (const x of [b, p, r, s, n]) if (x.error) throw new Error(x.error.message);
    const by = {};
    const biz = b.data.map(x => (by[x.id] = {
      id: x.id, name: x.name, owner: x.owner_name, phone: x.phone, sector: x.sector, district: x.district, address: x.address,
      status: x.status, createdAt: ms(x.created_at), answers: x.answers, score: x.score, suggested: x.suggested, grade: x.grade,
      overrideReason: x.override_reason, overrideStatus: x.override_status, overrideReviewedBy: x.override_reviewed_by,
      evaluator: x.evaluator, evaluatedAt: ms(x.evaluated_at), photos: x.photos, gps: x.gps, assignedTo: x.assigned_to,
      evaluatedBy: x.evaluated_by, evaluatedRole: x.evaluated_role, overrideReviewedBy: x.override_reviewed_by,
      suspendedStatus: x.suspended_status, suspendedReason: x.suspended_reason, suspendedAt: ms(x.suspended_at), suspendedBy: x.suspended_by,
      returnReason: x.return_reason, returnedAt: ms(x.returned_at), returnedBy: x.returned_by, resubmittedAt: ms(x.resubmitted_at),
      licenceNo: x.licence_no, issuedAt: ms(x.issued_at), expiresAt: ms(x.expires_at), payments: [], reminders: [],
    }));
    p.data.forEach(x => by[x.business_id]?.payments.push({ receipt: x.receipt, amount: +x.amount, at: ms(x.paid_at), method: x.method, split: x.split, takenBy: x.taken_by_name }));
    r.data.forEach(x => by[x.business_id]?.reminders.push(ms(x.sent_at)));
    const names = n.data.map(mapName);
    const nameById = Object.fromEntries(names.map(x => [x.id, x]));
    const namePays = p.data.filter(x => x.reservation_id).map(x => ({ receipt: x.receipt, amount: +x.amount, at: ms(x.paid_at), method: x.method, split: x.split, takenBy: x.taken_by_name, name: nameById[x.reservation_id] }));
    S = { biz, names, namePays, fees: s.data.fees, split: s.data.split, nameFee: +s.data.name_fee, demoMode: s.data.demo_mode };
    const pays = [...biz.flatMap(x => x.payments), ...namePays];
    S.stats = {
      monthly: last12Months().map(m => sum(pays.filter(q => sameMonth(q.at, m)), q => q.amount)),
      collected12: sum(pays.filter(q => q.at > Date.now() - 365 * DAY), q => q.amount),
    };
  } else {
    const snap = await rpc('registration_snapshot');
    S = {
      fees: snap.fees, split: snap.split, nameFee: +snap.nameFee, demoMode: snap.demoMode, names: (snap.names || []).map(mapName), namePays: [], stats: { monthly: snap.stats.monthly.map(Number), collected12: +snap.stats.collected12 },
      biz: snap.biz.map(x => ({ ...x, createdAt: ms(x.createdAt), evaluatedAt: ms(x.evaluatedAt), issuedAt: ms(x.issuedAt), expiresAt: ms(x.expiresAt),
        payments: x.payments.map(q => ({ ...q, amount: +q.amount, at: ms(q.at) })), reminders: [] })),
    };
  }
}

// Reset is a director-level action; in the demo anyone may trigger it, so we borrow that role for a moment.
async function resetDemo() {
  const prev = ME.role;
  await rpc('set_demo_role', { r: 'muni_director' });
  try { await rpc('reset_demo'); } finally { await rpc('set_demo_role', { r: prev }); }
}
