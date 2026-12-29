// Somaliland e-Business & Licensing demo: helpers and router.

const BRAND = 'Somaliland e-Business & Licensing';
const SMS_FROM = 'SL e-Business';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + Math.round(n).toLocaleString('en-US');
const fmtDate = ts => { const d = new Date(ts); return `${d.getDate()} ${fmtMonth(d)} ${d.getFullYear()}`; };
const sum = (arr, f) => arr.reduce((a, x) => a + f(x), 0);

function view(html) { $('#view').innerHTML = html; }

function ago(ts) {
  const d = Math.round((Date.now() - ts) / DAY);
  if (d <= 0) { const h = Math.max(1, Math.round((Date.now() - ts) / 3600000)); return h + 'h ago'; }
  return d === 1 ? 'yesterday' : d + ' days ago';
}

const STATUS = {
  active: ['Valid', 'ok'], expiring: ['Expires soon', 'warn'], expired: ['Expired', 'bad'],
  submitted: ['Awaiting evaluation', 'info'], evaluated: ['Awaiting payment', 'gold'],
  suspended: ['Suspended', 'bad'], revoked: ['Revoked', 'bad'],
  returned: ['Sent back for corrections', 'warn'], rejected: ['Refused', 'bad'], closed: ['Closed', 'bad'],
};
function chip(st) { const [t, k] = STATUS[st] || [st, 'info']; return `<span class="chip ${k}"><i></i>${t}</span>`; }
function gradeTag(g) { return g ? `<span class="grade g-${g}">${g}</span>` : '<span class="muted">—</span>'; }

// Tiny inline sparkline from a series of numbers.
function spark(data, color = 'var(--accent)') {
  const w = 120, h = 34, max = Math.max(...data, 1), min = Math.min(...data, 0);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - 3 - ((v - min) / (max - min || 1)) * (h - 6)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

// Last 12 calendar months, oldest first.
function last12Months() {
  const m = [];
  for (let i = 11; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); m.push(d); }
  return m;
}
function sameMonth(ts, d) { const x = new Date(ts); return x.getMonth() === d.getMonth() && x.getFullYear() === d.getFullYear(); }

function toast(html) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = html;
  $('#toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), 3800);
  setTimeout(() => t.remove(), 4300);
}

// Simulated SMS, shown as a phone notification.
function sms(phone, text) {
  toast(`<div class="sms"><div class="sms-h">SMS · ${esc(phone)}</div><div>${esc(SMS_FROM + ': ' + text)}</div></div>`);
}

function modal(html) {
  const m = $('#modal');
  m.innerHTML = `<div class="modal-card">${html}</div>`;
  m.hidden = false;
  return m;
}
function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; $('#modal').classList.remove('wide'); }

function verifyUrl(no) { return location.origin + '/#/verify?q=' + encodeURIComponent(no); }
function makeQR(el, text, size) {
  if (window.QRCode) new QRCode(el, { text, width: size, height: size, colorDark: '#1b1a17', colorLight: '#f3eee2', correctLevel: QRCode.CorrectLevel.M });
  else el.innerHTML = '<div class="qr-missing">QR</div>';
}

// The cream licence card, used on the home page, the licence page and the phone.
function licenceCard(b, opts = {}) {
  const st = licStatus(b);
  const stamp = st === 'expired' ? ['Expired', 'bad'] : st === 'suspended' ? ['Suspended', 'bad'] : st === 'revoked' ? ['Revoked', 'bad'] : st === 'closed' ? ['Closed', 'bad'] : ['Approved', ''];
  return `<div class="lcard ${opts.big ? 'big' : ''}">
    <div class="lc-kicker">Business licence · ${new Date(b.issuedAt).getFullYear()}</div>
    <div class="lc-name">${esc(b.name)}</div>
    <div class="lc-sub">${b.licenceNo} · valid to ${fmtDate(b.expiresAt)}</div>
    <div class="lc-stamp ${stamp[1]}">${stamp[0]}</div>
    <dl class="lc-rows">
      <dt>Type</dt><dd>${sectorName(b.sector)}</dd>
      <dt>District</dt><dd>${esc(b.district)}</dd>
      <dt>Grade</dt><dd>${b.grade}</dd>
      ${opts.big ? `<dt>Owner</dt><dd>${esc(b.owner)}</dd><dt>Address</dt><dd>${esc(b.address)}</dd><dt>Valid from</dt><dd>${fmtDate(b.issuedAt)}</dd>` : ''}
      <dt>Fee</dt><dd>${st === 'expired' ? 'Unpaid' : 'Paid'}</dd>
    </dl>
    <div class="lc-qr" data-qr="${b.licenceNo}"></div>
    ${opts.big ? `<div class="lc-foot">Issued jointly by the Municipality and the Ministry · Demo, not a valid licence</div>` : ''}
  </div>`;
}
function fillQRs(size) { $$('[data-qr]').forEach(el => { if (!el.children.length) makeQR(el, verifyUrl(el.dataset.qr), size); }); }

let charts = [];
function chart(canvas, cfg) { if (window.Chart && canvas) charts.push(new Chart(canvas, cfg)); }
function clearCharts() { charts.forEach(c => c.destroy()); charts = []; }

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  const parts = path.split('/');
  return { name: parts[0] || '', arg: parts[1], params: new URLSearchParams(qs || '') };
}

// Each of the three apps has its own pages; they share one database and these helpers.
const APP = document.body.dataset.app || 'registration';
const ROUTES = {
  registration: { '': renderHome, stats: renderStats, account: renderAccount, name: renderName, apply: renderApply, track: renderTrack, licence: renderLicence, verify: renderVerify,
    certificate: renderCertificate, receipt: renderReceipt },
  field: { '': renderEvaluator, evaluator: renderEvaluator, security: renderSecurity },
  manage: { '': renderAdmin, admin: renderAdmin, name: renderName, apply: renderApply, track: renderTrack, licence: renderLicence,
    certificate: renderCertificate, receipt: renderReceipt, security: renderSecurity },
};
const routes = ROUTES[APP];

function route() {
  clearCharts();
  closeModal();
  const { name, arg, params } = parseHash();
  document.body.dataset.page = name || 'home';
  if (!allowedHere()) { renderWrongApp(); return; }
  (routes[name] || routes[''])(arg, params);
  $$('.nav a').forEach(a => a.classList.toggle('active', a.dataset.r === name));
  window.scrollTo(0, 0);
}

function allowedHere() { return APP === 'registration' || ROLES[ME.role].app === APP; }
function renderWrongApp() {
  if (isReal()) { view(`<section class="wrap narrow gate"><div class="panel">${accountGate()}</div></section>`); return; }
  const who = APP === 'field' ? 'field staff (evaluators and supervisors)' : 'municipality and ministry staff';
  view(`<section class="wrap narrow gate"><div class="panel">
    <span class="eyebrow">${APP === 'field' ? 'Field App' : 'Management'}</span>
    <h1>This app is for ${who}</h1>
    <p class="muted">You're signed in as <b>${ROLES[ME.role].label}</b>. Pick a staff role below, or <a href="/login/">sign in with a staff account</a>.</p>
    ${roleTiles(APP)}</div></section>`);
}

// Re-reads the database and redraws the current page.
async function refresh() { await loadData(); route(); }

// Runs a database action with a busy state and a readable error.
async function act(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
  catch (e) { toast(`<b>Not saved.</b> ${esc(e.message)}`); throw e; }
}

window.addEventListener('hashchange', () => { if (routes) route(); });
document.addEventListener('DOMContentLoaded', async () => {
  if (!routes) return; // sign-in page runs its own small script
  view(`<div class="loading"><div class="spinner"></div><p class="muted">Loading…</p></div>`);
  try { await ensureSession(); await loadData(); }
  catch (e) {
    // Field App without signal: open from what was saved on the phone last time.
    const c = APP === 'field' && JSON.parse(localStorage.getItem('sl-field-cache') || 'null');
    if (c) { S = c.S; Object.assign(ME, c.ME); demoBar(); route(); toast('Offline: showing the data saved on this phone.'); return; }
    view(`<section class="wrap narrow"><div class="panel empty">Couldn't reach the database. ${esc(e.message)} <button class="btn sm" onclick="location.reload()">Try again</button></div></section>`); return; }
  demoBar();
  route();
  startIdleTimer();
  if (APP === 'field') flushQueue();
  $('#theme').onclick = () => {
    const t = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('sl-theme', t); } catch (e) {}
    $('meta[name="theme-color"]').content = t === 'light' ? '#ffffff' : '#0b0e0c';
    const y = window.scrollY; route(); window.scrollTo(0, y);
  };
  if (document.documentElement.dataset.theme === 'light') $('meta[name="theme-color"]').content = '#ffffff';
  $('#reset').onclick = async () => {
    if (!confirm('Reset the shared demo data to the starting point? This affects everyone viewing the demo.')) return;
    await act(resetDemo, 'Demo data reset.'); await refresh();
  };
});
