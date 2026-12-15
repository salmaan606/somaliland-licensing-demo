// Somaliland e-Business & Licensing demo: helpers and router.

const BRAND = 'Somaliland e-Business & Licensing';
const SMS_FROM = 'SL e-Business';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + Math.round(n).toLocaleString('en-US');
const fmtDate = ts => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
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
function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; }

function verifyUrl(no) { return location.href.split('#')[0] + '#/verify?q=' + encodeURIComponent(no); }
function makeQR(el, text, size) {
  if (window.QRCode) new QRCode(el, { text, width: size, height: size, colorDark: '#1b1a17', colorLight: '#f3eee2', correctLevel: QRCode.CorrectLevel.M });
  else el.innerHTML = '<div class="qr-missing">QR</div>';
}

// The cream licence card, used on the home page, the licence page and the phone.
function licenceCard(b, opts = {}) {
  const st = licStatus(b);
  const stamp = st === 'expired' ? ['Expired', 'bad'] : ['Approved', ''];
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

const routes = {
  '': renderHome, apply: renderApply, track: renderTrack, licence: renderLicence,
  verify: renderVerify, evaluator: renderEvaluator, admin: renderAdmin,
};

function route() {
  clearCharts();
  closeModal();
  const { name, arg, params } = parseHash();
  document.body.dataset.page = name || 'home';
  (routes[name] || renderHome)(arg, params);
  $$('.nav a').forEach(a => a.classList.toggle('active', a.dataset.r === name));
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
document.addEventListener('DOMContentLoaded', () => {
  load();
  route();
  $('#theme').onclick = () => {
    const t = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('sl-theme', t); } catch (e) {}
    $('meta[name="theme-color"]').content = t === 'light' ? '#ffffff' : '#0b0e0c';
    const y = window.scrollY; route(); window.scrollTo(0, y);
  };
  if (document.documentElement.dataset.theme === 'light') $('meta[name="theme-color"]').content = '#ffffff';
  $('#reset').onclick = () => {
    if (confirm('Reset all demo data to the starting point?')) { resetDemo(); route(); toast('Demo data reset.'); }
  };
});
