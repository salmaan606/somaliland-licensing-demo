// Somaliland e-Business & Licensing demo: staff dashboard for the Municipality and the Ministry.

const ADMIN_TABS = [
  ['overview', 'Overview'], ['applications', 'Applications'], ['names', 'Names'], ['renewals', 'Renewals'], ['payments', 'Payments'],
  ['grading', 'Grading'], ['businesses', 'Businesses'], ['audit', 'Audit log'], ['settings', 'Settings'], ['staff', 'Staff'],
];
// What each level sees in Management.
const TABS_FOR = {
  muni_clerk: ['applications', 'names', 'payments', 'businesses'],
  muni_officer: ['overview', 'applications', 'names', 'renewals', 'payments', 'grading', 'businesses'],
  muni_director: ['overview', 'applications', 'names', 'renewals', 'payments', 'grading', 'businesses', 'audit', 'settings'],
  ministry_officer: ['overview', 'names', 'payments', 'businesses'],
  ministry_director: ['overview', 'names', 'payments', 'businesses', 'audit', 'settings'],
  admin: ['overview', 'applications', 'names', 'renewals', 'payments', 'grading', 'businesses', 'audit', 'settings', 'staff'],
};
const isDesk = () => can('muni_clerk', 'muni_officer', 'muni_director');
const canRemind = () => can('muni_officer', 'muni_director', 'admin');
// Chart colours come from the active theme's CSS variables, read at render time.
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const C = {
  get gold() { return cssVar('--accent'); }, get green() { return cssVar('--green'); }, get grid() { return cssVar('--chart-grid'); },
  get text() { return cssVar('--muted'); }, get ink() { return cssVar('--text'); }, get dim() { return cssVar('--chart-dim'); },
  get soft() { return cssVar('--accent-soft'); }, get shades() { return [cssVar('--accent'), cssVar('--accent-2'), cssVar('--accent-3'), cssVar('--accent-4')]; },
};

function renderAdmin(arg) {
  clearCharts();
  const mine = TABS_FOR[ME.role] || [];
  const tab = mine.includes(arg) ? arg : mine[0];
  const d = adminData();
  view(`<section class="app-shell">
    <aside class="side">
      <div class="side-brand"><span class="logo">SL</span><b>e-Licensing</b></div>
      <nav>${ADMIN_TABS.filter(([id]) => mine.includes(id)).map(([id, label]) => `<a href="#/admin/${id}" class="${id === tab ? 'on' : ''}">${label}
        ${id === 'renewals' && d.chase.length ? `<span class="badge">${d.chase.length}</span>` : ''}
        ${id === 'applications' && d.pendingEval ? `<span class="badge">${d.pendingEval}</span>` : ''}</a>`).join('')}</nav>
      <div class="side-foot"><small>Signed in as</small><b>${esc(ME.name || ROLES[ME.role].label)}</b><span>${esc(ROLES[ME.role].label)}</span></div>
    </aside>
    <div class="app-main" id="am"></div>
  </section>`);
  ({ overview: adOverview, applications: adApplications, names: adNames, renewals: adRenewals, payments: adPayments,
     grading: adGrading, businesses: adBusinesses, audit: adAudit, settings: adSettings, staff: adStaff })[tab](d);
  wireSuspend();
}

function adminData() {
  const now = Date.now();
  const pays = [...S.biz.flatMap(b => b.payments.map(p => ({ ...p, b }))),
    ...(S.namePays || []).map(p => ({ ...p, b: { name: p.name ? p.name.name : '—' }, kind: 'name' }))].sort((a, b) => b.at - a.at);
  const last12 = pays.filter(p => p.at > now - 365 * DAY);
  const lic = S.biz.filter(b => b.status === 'licensed');
  const expired = lic.filter(b => licStatus(b) === 'expired');
  const expiring = lic.filter(b => licStatus(b) === 'expiring');
  const months = last12Months();
  return {
    now, pays, last12, lic, expired, expiring, months,
    collected: sum(last12, p => p.amount),
    active: lic.filter(b => !['expired', 'suspended', 'revoked'].includes(licStatus(b))),
    pendingEval: S.biz.filter(b => b.status === 'submitted').length,
    pendingPay: S.biz.filter(b => b.status === 'evaluated').length,
    chase: [...expired, ...expiring].sort((a, b) => a.expiresAt - b.expiresAt),
    monthly: months.map(m => sum(pays.filter(p => sameMonth(p.at, m)), p => p.amount)),
    apps: months.map(m => S.biz.filter(b => sameMonth(b.createdAt, m)).length),
    approved: months.map(m => S.biz.filter(b => b.grade && sameMonth(b.evaluatedAt, m)).length),
  };
}

function adHead(title, sub, action = '') {
  return `<div class="am-head"><div><h1>${title}</h1><p class="muted">${sub}</p></div>${action}</div>`;
}
const newAppBtnHtml = () => isDesk() ? `<a class="btn primary" href="#/apply">+ Desk application</a>` : '';

function appRow(b) {
  return `<tr><td class="mono">${b.licenceNo || b.id}</td><td><b>${esc(b.name)}</b></td><td>${sectorName(b.sector)}</td>
    <td>${esc(b.district)}</td><td>${gradeTag(b.grade)}</td><td>${chip(licStatus(b))}</td>
    <td class="r">${canSuspend() && b.licenceNo ? (b.suspendedStatus ? `<button class="btn sm" data-reinstate="${b.id}">Reinstate</button> ` : `<button class="btn sm" data-suspend="${b.id}">Suspend</button> `) : ''}${b.status === 'submitted' ? `<button class="btn sm" data-switch="evaluator" data-to="/field/#/evaluator/${b.id}" title="Demo: opens the Field App as the evaluator">Evaluate</button>` : b.licenceNo ? `<a class="btn sm" href="#/licence/${b.id}">Open</a>` : `<a class="btn sm" href="#/track/${b.id}">Open</a>`}</td></tr>`;
}
const appHead = `<thead><tr><th>ID</th><th>Business</th><th>Type</th><th>District</th><th>Grade</th><th>Status</th><th></th></tr></thead>`;

function chartBase(money_ = true) {
  if (window.Chart) { Chart.defaults.font.family = "'JetBrains Mono', monospace"; Chart.defaults.font.size = 11; Chart.defaults.color = C.text; }
  return { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
    scales: { y: { ticks: { callback: v => money_ ? '$' + v.toLocaleString() : v }, grid: { color: C.grid }, border: { display: false } }, x: { grid: { display: false }, border: { display: false } } } };
}
function monthLabels(d) { return d.months.map(m => fmtMonth(m)); }

// ---------- Overview ----------
function adOverview(d) {
  const times = S.biz.filter(b => b.issuedAt && b.createdAt).map(b => Math.max(0.5, (b.payments[0].at - b.createdAt) / DAY));
  const avg = times.length ? sum(times, x => x) / times.length : 0;
  $('#am').innerHTML = adHead('Licence applications', `Hargeisa · as of ${fmtDate(d.now)}`, newAppBtnHtml()) + `
    <div class="kpi-row four">
      <div class="panel kpi"><small>Submitted · 12 months</small><b>${sum(d.apps, x => x)}</b>${spark(d.apps, C.text)}</div>
      <div class="panel kpi"><small>Approved · 12 months</small><b class="gold">${sum(d.approved, x => x)}</b>${spark(d.approved)}</div>
      <div class="panel kpi"><small>Avg. approval time</small><b>${avg.toFixed(1)} days</b>${spark([5, 4.6, 4.1, 3.9, 3.5, 3.4, 3.1, 2.9, 2.8, 2.6, 2.5, avg], C.text)}</div>
      <div class="panel kpi"><small>Fees collected</small><b>${money(d.collected)}</b>${spark(d.monthly)}</div>
    </div>
    <div class="alert-row">
      <a class="panel alert bad" href="#/admin/renewals"><small>Unpaid renewals</small><b>${money(sum(d.expired, feeFor))}</b><span>${d.expired.length} expired licences · chase now →</span></a>
      <a class="panel alert" href="#/admin/renewals"><small>Due in 30 days</small><b>${money(sum(d.expiring, feeFor))}</b><span>${d.expiring.length} licences</span></a>
      <a class="panel alert" href="#/admin/applications"><small>In progress</small><b>${d.pendingEval + d.pendingPay}</b><span>${d.pendingEval} awaiting evaluation · ${d.pendingPay} awaiting payment</span></a>
    </div>
    <div class="panel">
      <div class="card-h"><h3>Latest applications</h3><a class="small" href="#/admin/applications">View all →</a></div>
      <div class="table-wrap"><table class="tbl">${appHead}<tbody>${[...S.biz].sort((a, b) => b.createdAt - a.createdAt).slice(0, 8).map(appRow).join('')}</tbody></table></div>
    </div>
    <div class="grid-2-1">
      <div class="panel"><div class="card-h"><h3>Fees collected per month</h3></div><div class="chart-box"><canvas id="cm"></canvas></div></div>
      <div class="panel"><div class="card-h"><h3>Revenue split</h3></div><div class="chart-box sm"><canvas id="cs"></canvas></div><div class="split-legend" id="sl"></div></div>
    </div>`;
  chart($('#cm'), { type: 'bar', data: { labels: monthLabels(d), datasets: [{ data: d.monthly, backgroundColor: C.gold, borderRadius: 4, maxBarThickness: 28 }] }, options: chartBase() });
  splitChart(d, false);
}

function splitChart(d, withSlider) {
  const legend = () => {
    const m = d.collected * S.split / 100;
    $('#sl').innerHTML = `<div><i style="background:${C.gold}"></i>Municipality · ${S.split}%<b>${money(m)}</b></div><div><i style="background:${C.dim}"></i>Ministry · ${100 - S.split}%<b>${money(d.collected - m)}</b></div>`;
    return [m, d.collected - m];
  };
  chart($('#cs'), { type: 'doughnut', data: { labels: ['Municipality', 'Ministry'], datasets: [{ data: legend(), backgroundColor: [C.gold, C.dim], borderWidth: 0 }] },
    options: { responsive: true, maintainAspectRatio: false, cutout: '72%', plugins: { legend: { display: false } } } });
  const cs = charts[charts.length - 1];
  if (withSlider && $('#sp')) {
    $('#sp').oninput = e => { S.split = +e.target.value; $('#spv').textContent = S.split + '%'; const v = legend(); if (cs) { cs.data.datasets[0].data = v; cs.update(); } };
    $('#sp').onchange = () => act(() => rpc('update_settings', { p_split: S.split }), `Split saved: ${S.split}% municipality, ${100 - S.split}% ministry.`);
  }
}

// ---------- Applications ----------
function adApplications() {
  const filters = [['all', 'All'], ['submitted', 'Awaiting evaluation'], ['evaluated', 'Awaiting payment'], ['active', 'Valid'], ['expired', 'Expired']];
  let f = 'all';
  $('#am').innerHTML = adHead('Applications', 'Every application, from submission to licence.', newAppBtnHtml()) +
    `<div class="filters">${filters.map(([k, l]) => `<button data-f="${k}" class="${k === f ? 'on' : ''}">${l}</button>`).join('')}</div>
     <div class="panel"><div class="table-wrap scroll tall"><table class="tbl">${appHead}<tbody id="at"></tbody></table></div></div>`;
  const draw = () => {
    const list = [...S.biz].sort((a, b) => b.createdAt - a.createdAt).filter(b => f === 'all' || licStatus(b) === f || (f === 'active' && licStatus(b) === 'expiring'));
    $('#at').innerHTML = list.map(appRow).join('') || '<tr><td colspan="7" class="muted">Nothing here.</td></tr>'; wireSuspend();
  };
  $$('.filters button').forEach(btn => btn.onclick = () => { f = btn.dataset.f; $$('.filters button').forEach(x => x.classList.toggle('on', x === btn)); draw(); });
  draw();
}

// ---------- Renewals ----------
function adRenewals(d) {
  const remindedToday = b => b.reminders.some(t => d.now - t < DAY);
  $('#am').innerHTML = adHead('Renewals', 'Licences are paid every year. These are expired or expire within 30 days.',
    canRemind() ? `<button class="btn primary" id="remall" ${d.chase.length ? '' : 'disabled'}>Send SMS to all (${d.chase.length})</button>` : '') + `
    <div class="kpi-row three">
      <div class="panel kpi"><small>Unpaid · expired</small><b class="red">${money(sum(d.expired, feeFor))}</b><span class="muted small">${d.expired.length} licences</span></div>
      <div class="panel kpi"><small>Due in 30 days</small><b class="gold">${money(sum(d.expiring, feeFor))}</b><span class="muted small">${d.expiring.length} licences</span></div>
      <div class="panel kpi"><small>Reminded today</small><b>${d.chase.filter(remindedToday).length}</b><span class="muted small">owners can pay straight from the SMS</span></div>
    </div>
    <div class="panel"><div class="table-wrap scroll tall"><table class="tbl"><thead><tr><th>Licence</th><th>Business</th><th>District</th><th>Grade</th><th>Status</th><th>Expiry</th><th class="r">Owed</th><th></th></tr></thead><tbody>
      ${d.chase.map(b => `<tr><td class="mono">${b.licenceNo}</td><td><b>${esc(b.name)}</b><small>${esc(b.owner)}</small></td><td>${esc(b.district)}</td><td>${gradeTag(b.grade)}</td>
        <td>${chip(licStatus(b))}</td><td>${fmtDate(b.expiresAt)}</td><td class="r mono">${money(feeFor(b))}</td>
        <td class="r">${remindedToday(b) ? '<span class="muted small">Reminded ✓</span>' : canRemind() ? `<button class="btn sm" data-rem="${b.id}">Send SMS</button>` : ''}</td></tr>`).join('')
        || '<tr><td colspan="8" class="muted">Nothing to chase. Every licence is paid up.</td></tr>'}
    </tbody></table></div></div>
    <p class="hint">In the live system reminders go out automatically 30 days, 7 days and 1 day before expiry.</p>`;
  const remind = b => {
    b.reminders.push(Date.now());
    return tf('licence-status', { no: b.licenceNo, state: licStatus(b) === 'expired' ? tf('has-expired') : tf('expires-on', { date: fmtDate(b.expiresAt) }), fee: money(feeFor(b)), id: b.id });
  };
  $$('[data-rem]').forEach(btn => btn.onclick = async () => {
    const b = findBiz(btn.dataset.rem);
    await act(() => rpc('send_reminders', { p_ids: [b.id] }));
    sms(b.phone, remind(b)); btn.outerHTML = '<span class="muted small">Reminded ✓</span>';
  });
  if ($('#remall')) $('#remall').onclick = async () => {
    const list = d.chase.filter(b => !remindedToday(b));
    await act(() => rpc('send_reminders', { p_ids: list.map(b => b.id) }), `${list.length} SMS reminders sent.`);
    await refresh();
  };
}

// ---------- Payments ----------
function adPayments(d) {
  $('#am').innerHTML = adHead('Payments', 'Every payment goes straight to the government account, with a receipt and an automatic split.',
    `<button class="btn" id="pexp">Export CSV</button>`) + `
    <div class="grid-2-1">
      <div class="panel"><div class="card-h"><h3>Collected per month</h3><span class="mono gold">${money(d.collected)}</span></div><div class="chart-box"><canvas id="cm"></canvas></div></div>
      <div class="panel"><div class="card-h"><h3>Revenue split</h3></div><div class="chart-box sm"><canvas id="cs"></canvas></div>
        ${can('muni_director', 'ministry_director', 'admin') ? `<label class="split">Municipality share <b id="spv">${S.split}%</b><input type="range" min="0" max="100" step="5" id="sp" value="${S.split}"></label>`
          : `<p class="muted small">Agreed split: ${tf('split-line', { m: S.split, n: 100 - S.split })}. Only the directors can change it.</p>`}
        <div class="split-legend" id="sl"></div><p class="hint">The agreed share applies to every new payment automatically.</p></div>
    </div>
    <div class="panel"><div class="card-h"><h3>Recent payments</h3></div><div class="table-wrap scroll tall"><table class="tbl">
      <thead><tr><th>Receipt</th><th>Business</th><th>Method</th><th>Date</th><th class="r">Amount</th><th class="r">Municipality</th><th class="r">Ministry</th></tr></thead><tbody>
      ${d.pays.slice(0, 40).map(p => { const m = p.amount * (p.split ?? S.split) / 100;
        return `<tr><td class="mono"><a href="#/receipt/${p.receipt}">${p.receipt}</a></td><td>${esc(p.b.name)}${p.kind === 'name' ? '<small>Name reservation</small>' : ''}</td><td>${p.method}</td><td>${fmtDate(p.at)}</td>
          <td class="r mono"><b>${money(p.amount)}</b></td><td class="r mono">${money(m)}</td><td class="r mono">${money(p.amount - m)}</td></tr>`; }).join('')}
    </tbody></table></div></div>`;
  if (isDesk() || can('ministry_director', 'admin')) $('#am').insertAdjacentHTML('beforeend', cashUp(d));
  $('#am').insertAdjacentHTML('beforeend', statementPanel(d));
  wireStatement(d);
  $('#pexp').onclick = () => exportPayments(d);
  chart($('#cm'), { type: 'line', data: { labels: monthLabels(d), datasets: [{ data: d.monthly, borderColor: C.gold, backgroundColor: C.soft, fill: true, tension: .35, pointRadius: 0, borderWidth: 2 }] }, options: chartBase() });
  splitChart(d, true);
}

// ---------- Grading ----------
function adGrading(d) {
  const recent = S.biz.filter(b => b.evaluatedAt).sort((a, b) => b.evaluatedAt - a.evaluatedAt);
  $('#am').innerHTML = adHead('Grading', 'Every grade is recorded with the checklist, photos, GPS and the evaluator\'s name.') + `
    <div class="panel"><div class="card-h"><div><h3>Grading by evaluator</h3><p class="muted small">Unusual patterns are easy to spot and check.</p></div></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Evaluator</th><th class="r">Evaluations</th>${GRADES.map(g => `<th class="r">${g}</th>`).join('')}<th class="r">Avg. score</th><th class="r">Changed suggested grade</th></tr></thead><tbody>
      ${EVALUATORS.map(e => {
        const mine = S.biz.filter(b => b.evaluator === e && b.grade);
        const changed = mine.filter(b => b.suggested && b.suggested !== b.grade).length;
        return `<tr><td><b>${e}</b></td><td class="r mono">${mine.length}</td>${GRADES.map(g => `<td class="r mono">${mine.filter(b => b.grade === g).length}</td>`).join('')}
          <td class="r mono">${mine.length ? (sum(mine, b => b.score) / mine.length).toFixed(1) : '—'}</td>
          <td class="r">${changed ? `<span class="chip warn"><i></i>${changed}</span>` : '<span class="mono">0</span>'}</td></tr>`;
      }).join('')}</tbody></table></div></div>
    <div class="panel"><div class="card-h"><h3>Recent evaluations</h3><a class="small" href="#" data-switch="evaluator">Demo: open the Field App →</a></div>
      <div class="table-wrap scroll"><table class="tbl"><thead><tr><th>Date</th><th>Business</th><th>Evaluator</th><th class="r">Score</th><th>Suggested</th><th>Grade</th></tr></thead><tbody>
      ${recent.slice(0, 30).map(b => `<tr><td>${fmtDate(b.evaluatedAt)}</td><td><b>${esc(b.name)}</b><small>${esc(b.district)}</small></td><td>${esc(b.evaluator)}</td>
        <td class="r mono">${b.score ?? '—'}/16</td><td>${gradeTag(b.suggested)}</td><td>${gradeTag(b.grade)}${b.overrideStatus === 'pending' ? ' <span class="chip warn"><i></i>Review</span>' : ''}</td></tr>`).join('')}
      </tbody></table></div></div>`;
}

// ---------- Businesses ----------
function adBusinesses(d) {
  $('#am').innerHTML = adHead('Business register', `${S.biz.length} businesses on record across ${DISTRICTS.length} districts.`,
    `<button class="btn" id="bexp">Export CSV</button>`) + `
    <div class="grid-2">
      <div class="panel"><h3>Revenue by grade</h3><div class="chart-box"><canvas id="cg"></canvas></div></div>
      <div class="panel"><h3>Revenue by district</h3><div class="chart-box"><canvas id="cd"></canvas></div></div>
    </div>
    <div class="panel"><div class="card-h"><h3>All businesses</h3><input id="bq" class="search" placeholder="Search name, district or licence"></div>
      <div class="table-wrap scroll tall"><table class="tbl">${appHead}<tbody id="bt"></tbody></table></div></div>`;
  const draw = () => { const q = norm($('#bq').value); $('#bt').innerHTML = S.biz.filter(b => !q || norm(b.name + b.district + (b.licenceNo || '')).includes(q)).map(appRow).join(''); wireSuspend(); };
  $('#bq').oninput = draw; draw();
  $('#bexp').onclick = exportRegister;
  chart($('#cg'), { type: 'bar', data: { labels: GRADES.map(g => t('Grade ' + g)), datasets: [{ data: GRADES.map(g => sum(d.last12.filter(p => p.b.grade === g), p => p.amount)), backgroundColor: C.shades, borderRadius: 4, maxBarThickness: 48 }] }, options: chartBase() });
  chart($('#cd'), { type: 'bar', data: { labels: DISTRICTS, datasets: [{ data: DISTRICTS.map(x => sum(d.last12.filter(p => p.b.district === x), p => p.amount)), backgroundColor: C.gold, borderRadius: 4, maxBarThickness: 18 }] },
    options: { ...chartBase(), indexAxis: 'y', scales: { x: { ticks: { callback: v => '$' + v.toLocaleString() }, grid: { color: C.grid }, border: { display: false } }, y: { grid: { display: false }, border: { display: false } } } } });
}

// ---------- Settings ----------
function adSettings(d) {
  const fees = can('muni_director', 'admin');
  $('#am').innerHTML = adHead('Settings', 'Set by the government. Changes apply to new evaluations and renewals.',
    fees ? `<button class="btn primary" id="savefees">Save fees</button>` : '') + `
    <div class="panel"><div class="card-h"><h3>Yearly licence fees</h3>${fees ? '' : '<span class="muted small">Set by the municipality director</span>'}</div><div class="table-wrap">${feeTable(fees)}</div></div>
    <div class="panel"><div class="card-h"><h3>Name reservation fee</h3>${fees ? '' : '<span class="muted small">Set by the municipality director</span>'}</div>
      <div class="name-fee">${fees ? `<label>Fee in US dollars<input type="number" min="0" step="1" id="nfee" value="${S.nameFee}"></label>` : `<b class="mono">${money(S.nameFee)}</b>`}
      <p class="muted small">Paid once when an owner reserves a business name. The name is then held for 30 days.</p></div></div>
    <div class="panel"><div class="card-h"><h3>Revenue split</h3></div><div class="chart-box sm"><canvas id="cs"></canvas></div>
      <label class="split">Municipality share <b id="spv">${S.split}%</b><input type="range" min="0" max="100" step="5" id="sp" value="${S.split}"></label>
      <div class="split-legend" id="sl"></div><p class="hint">Agreed between the two directors. Applies to every new payment.</p></div>
    <div class="panel"><div class="card-h"><h3>Grading rule</h3></div>
      <p class="muted">The evaluator answers four questions (premises size, location, staff, stock and equipment), each scored 1–4. The total suggests a grade, and the evaluator must give a reason to change it.</p>
      <div class="rule-row"><div><b>A</b><span>13–16</span></div><div><b>B</b><span>10–12</span></div><div><b>C</b><span>7–9</span></div><div><b>D</b><span>4–6</span></div></div></div>
    <div class="panel"><div class="card-h"><h3>Demo mode</h3>${S.demoMode ? '<span class="chip warn"><i></i>On</span>' : '<span class="chip ok"><i></i>Off</span>'}</div>
      <p class="muted small">${S.demoMode ? 'On for this demonstration: anyone can switch roles in one click and reset the data.' : 'Off: role switching and demo reset are refused by the database.'}
      In a real installation demo mode is off, so staff get their level only from the system admin, and every change is written to the audit log.</p></div>`;
  splitChart(d, true);
  if (fees) $('#savefees').onclick = async () => {
    const f = JSON.parse(JSON.stringify(S.fees));
    $$('.fees input').forEach(i => { f[i.dataset.s][i.dataset.g] = Math.max(0, +i.value || 0); });
    const nf = Math.max(0, +$('#nfee').value || 0);
    await act(() => rpc('update_settings', { p_fees: f, p_name_fee: nf }), 'Fees saved.');
    S.fees = f; S.nameFee = nf;
  };
}

// ---------- Staff (system admin) ----------
async function adStaff() {
  $('#am').innerHTML = adHead('Staff and levels', 'The system admin adds staff and sets what each person can see and do.') +
    `<div class="panel"><div class="table-wrap scroll tall"><table class="tbl"><thead><tr><th>Name</th><th>Level</th><th>Since</th></tr></thead><tbody id="stf"><tr><td colspan="3" class="muted">Loading…</td></tr></tbody></table></div></div>
    <p class="hint">In this demo every visitor gets a temporary account. Real staff accounts are created by the admin and sign in with email and password.</p>`;
  const { data, error } = await sb.from('profiles').select('id, role, full_name, created_at').neq('role', 'owner').order('created_at', { ascending: false }).limit(50);
  if (error) { $('#stf').innerHTML = `<tr><td colspan="3">${esc(error.message)}</td></tr>`; return; }
  $('#stf').innerHTML = data.map(p => `<tr><td><b>${esc(p.full_name || '—')}</b>${p.id === ME.id ? ' <span class="chip info"><i></i>You</span>' : ''}</td>
    <td><select data-uid="${p.id}" ${p.id === ME.id ? 'disabled' : ''}>${Object.entries(ROLES).map(([id, r]) => `<option value="${id}" ${id === p.role ? 'selected' : ''}>${r.label}</option>`).join('')}</select></td>
    <td>${fmtDate(p.created_at)}</td></tr>`).join('');
  $$('[data-uid]').forEach(sel => sel.onchange = () => act(() => rpc('admin_set_role', { p_user: sel.dataset.uid, p_role: sel.value }), 'Level updated.'));
}

// ---------- Suspend / reinstate (directors) ----------
function canSuspend() { return can('muni_director', 'ministry_director', 'admin'); }
function wireSuspend() {
  $$('[data-suspend]').forEach(btn => btn.onclick = () => {
    const b = findBiz(btn.dataset.suspend);
    modal(`<h3>Suspend or revoke ${esc(b.name)}</h3>
      <p class="muted small">The public licence check will show this straight away, and the owner can't renew until it is lifted.</p>
      <div class="methods"><label class="method"><input type="radio" name="ss" value="suspended" checked><span>Suspend</span></label>
        <label class="method"><input type="radio" name="ss" value="revoked"><span>Revoke</span></label></div>
      <label>Reason (shown on the public check)<input id="sr" placeholder="e.g. Premises closed by court order"></label>
      <div class="row2"><button class="btn primary" id="sgo">Confirm</button><button class="btn" onclick="closeModal()">Cancel</button></div>`);
    $('#sgo').onclick = async () => {
      const st = $('input[name=ss]:checked').value;
      try { await act(() => rpc('set_licence_status', { p_id: b.id, p_status: st, p_reason: $('#sr').value }), st === 'revoked' ? 'Licence revoked.' : 'Licence suspended.'); }
      catch (e) { return; }
      closeModal(); await refresh();
    };
  });
  $$('[data-reinstate]').forEach(btn => btn.onclick = async () => {
    if (!confirm('Lift the suspension and reinstate this licence?')) return;
    await act(() => rpc('set_licence_status', { p_id: btn.dataset.reinstate, p_status: null }), 'Licence reinstated.');
    await refresh();
  });
}

// ---------- Daily cash-up: cash taken at the desk, per clerk per day ----------
function cashUp(d) {
  const cash = d.pays.filter(p => p.method === 'Cash at desk' && p.at > d.now - 14 * DAY);
  const rows = {};
  cash.forEach(p => {
    const k = new Date(p.at).toDateString() + '|' + (p.takenBy || '—');
    rows[k] = rows[k] || { at: p.at, by: p.takenBy || '—', n: 0, amt: 0 };
    rows[k].n++; rows[k].amt += p.amount;
  });
  const list = Object.values(rows).sort((a, b) => b.at - a.at);
  return `<div class="panel"><div class="card-h"><div><h3>Desk cash-up</h3><p class="muted small">Cash taken at the desk in the last 14 days, by the clerk who took it. Each line should match the cash handed to the cashier.</p></div></div>
    <div class="table-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Taken by</th><th class="r">Payments</th><th class="r">Cash</th></tr></thead><tbody>
    ${list.map(r => `<tr><td>${fmtDate(r.at)}</td><td>${esc(r.by)}</td><td class="r mono">${r.n}</td><td class="r mono"><b>${money(r.amt)}</b></td></tr>`).join('')
      || '<tr><td colspan="4" class="muted">No cash taken in the last 14 days.</td></tr>'}</tbody></table></div></div>`;
}

// ---------- Audit log (directors and admin) ----------
const AUDIT_LABEL = {
  'application.submitted': 'Application submitted', 'evaluation.recorded': 'Evaluation recorded', 'evaluation.assigned': 'Evaluation assigned',
  'grade_change.accepted': 'Grade change accepted', 'grade_change.rejected': 'Grade change rejected',
  'licence.issued': 'Licence issued', 'licence.renewed': 'Licence renewed', 'licence.suspended': 'Licence suspended',
  'licence.revoked': 'Licence revoked', 'licence.reinstated': 'Licence reinstated', 'payment.received': 'Payment received',
  'settings.fees_changed': 'Licence fees changed', 'settings.split_changed': 'Revenue split changed', 'settings.name_fee_changed': 'Name fee changed',
  'settings.demo_mode': 'Demo mode changed', 'name.reserved': 'Name reserved', 'name.paid': 'Name fee paid', 'name.used': 'Name used for a licence',
  'name.cancelled': 'Name reservation cancelled', 'role.changed': 'Staff level changed', 'demo.reset': 'Demo data reset', 'owner.signed_in': 'Owner signed in by phone code',
};
function auditDetail(a) {
  const x = a.details || {};
  switch (a.action) {
    case 'payment.received': return `${money(+x.amount)} · ${esc(x.method)}${x.taken_by && x.taken_by !== 'Online' ? ` · taken by ${esc(x.taken_by)}` : ''}`;
    case 'evaluation.recorded': return `${esc(x.name)}: score ${x.score}/16, suggested ${x.suggested}, graded <b>${x.grade}</b>${x.reason ? ` · “${esc(x.reason)}”` : ''}`;
    case 'grade_change.accepted': case 'grade_change.rejected': return `${esc(x.name)}: final grade <b>${x.final}</b> (evaluator ${esc(x.evaluator || '')})`;
    case 'settings.split_changed': return `Municipality share ${x.from}% → ${x.to}%`;
    case 'settings.name_fee_changed': return `${money(+x.from)} → ${money(+x.to)}`;
    case 'settings.fees_changed': return 'Fee table updated';
    case 'role.changed': return `${esc(x.name || '')}: ${esc(x.from || '')} → ${esc(x.to)}`;
    case 'licence.suspended': case 'licence.revoked': return `${esc(x.name)} · ${esc(x.reason || '')}`;
    default: return esc(x.name || x.licence_no || x.to || '');
  }
}
async function adAudit() {
  $('#am').innerHTML = adHead('Audit log', 'Every important action, with who did it and when. Entries are chained together, so nobody can edit or delete one without it showing.',
    `<button class="btn" id="averify">Check the chain</button>`) +
    `<div id="achain"></div><div class="panel"><div class="card-h"><h3>Latest entries</h3><input id="aq" placeholder="Search action, person or reference"></div>
    <div class="table-wrap scroll tall"><table class="tbl"><thead><tr><th>When</th><th>Action</th><th>Reference</th><th>Details</th><th>By</th></tr></thead><tbody id="ab"><tr><td colspan="5" class="muted">Loading…</td></tr></tbody></table></div></div>`;
  const { data, error } = await sb.from('audit_log').select('*').order('id', { ascending: false }).limit(300);
  if (error) { $('#ab').innerHTML = `<tr><td colspan="5">${esc(error.message)}</td></tr>`; return; }
  const row = a => `<tr><td class="mono small">${fmtDate(new Date(a.at).getTime())} ${new Date(a.at).toTimeString().slice(0, 5)}</td>
    <td><b>${AUDIT_LABEL[a.action] || esc(a.action)}</b></td><td class="mono small">${esc(a.entity_id || '')}</td>
    <td class="small">${auditDetail(a)}</td><td>${(() => { const r = a.actor_role ? (ROLES[a.actor_role] || {}).label || a.actor_role : ''; const n = a.actor_name || '';
      return esc(n || r) + (n && r && n !== r ? `<small>${esc(r)}</small>` : ''); })()}</td></tr>`;
  const draw = q => {
    $('#ab').innerHTML = data.filter(a => !q || norm(JSON.stringify(a) + (AUDIT_LABEL[a.action] || '')).includes(norm(q))).map(row).join('')
      || '<tr><td colspan="5" class="muted">Nothing here.</td></tr>';
  };
  draw('');
  $('#aq').oninput = e => draw(e.target.value);
  $('#averify').onclick = async () => {
    const r = await act(() => rpc('audit_verify'));
    $('#achain').innerHTML = r.ok ? `<div class="panel note-card ok">Chain intact: all ${r.checked} entries check out. Nothing has been altered or removed.</div>`
      : `<div class="panel note-card">The chain breaks at entry ${r.broken_at}. An entry has been altered or removed.</div>`;
  };
}
