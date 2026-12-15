// Somaliland e-Business & Licensing demo: staff dashboard for the Municipality and the Ministry.

const ADMIN_TABS = [
  ['overview', 'Overview'], ['applications', 'Applications'], ['renewals', 'Renewals'], ['payments', 'Payments'],
  ['inspections', 'Inspections'], ['businesses', 'Businesses'], ['settings', 'Settings'],
];
// Chart colours come from the active theme's CSS variables, read at render time.
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const C = {
  get gold() { return cssVar('--accent'); }, get green() { return cssVar('--green'); }, get grid() { return cssVar('--chart-grid'); },
  get text() { return cssVar('--muted'); }, get ink() { return cssVar('--text'); }, get dim() { return cssVar('--chart-dim'); },
  get soft() { return cssVar('--accent-soft'); }, get shades() { return [cssVar('--accent'), cssVar('--accent-2'), cssVar('--accent-3'), cssVar('--accent-4')]; },
};

function renderAdmin(arg) {
  clearCharts();
  const tab = ADMIN_TABS.some(t => t[0] === arg) ? arg : 'overview';
  const d = adminData();
  view(`<section class="app-shell">
    <aside class="side">
      <div class="side-brand"><span class="logo">SL</span><b>e-Licensing</b></div>
      <nav>${ADMIN_TABS.map(([id, label]) => `<a href="#/admin/${id}" class="${id === tab ? 'on' : ''}">${label}
        ${id === 'renewals' && d.chase.length ? `<span class="badge">${d.chase.length}</span>` : ''}
        ${id === 'applications' && d.pendingEval ? `<span class="badge">${d.pendingEval}</span>` : ''}</a>`).join('')}</nav>
      <div class="side-foot"><small>Signed in as</small><b>Licensing Office</b><span>Hargeisa</span></div>
    </aside>
    <div class="app-main" id="am"></div>
  </section>`);
  ({ overview: adOverview, applications: adApplications, renewals: adRenewals, payments: adPayments,
     inspections: adInspections, businesses: adBusinesses, settings: adSettings })[tab](d);
}

function adminData() {
  const now = Date.now();
  const pays = S.biz.flatMap(b => b.payments.map(p => ({ ...p, b }))).sort((a, b) => b.at - a.at);
  const last12 = pays.filter(p => p.at > now - 365 * DAY);
  const lic = S.biz.filter(b => b.status === 'licensed');
  const expired = lic.filter(b => licStatus(b) === 'expired');
  const expiring = lic.filter(b => licStatus(b) === 'expiring');
  const months = last12Months();
  return {
    now, pays, last12, lic, expired, expiring, months,
    collected: sum(last12, p => p.amount),
    active: lic.filter(b => licStatus(b) !== 'expired'),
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
const newAppBtn = `<a class="btn primary" href="#/apply">+ New application</a>`;

function appRow(b) {
  return `<tr><td class="mono">${b.licenceNo || b.id}</td><td><b>${esc(b.name)}</b></td><td>${sectorName(b.sector)}</td>
    <td>${esc(b.district)}</td><td>${gradeTag(b.grade)}</td><td>${chip(licStatus(b))}</td>
    <td class="r">${b.status === 'submitted' ? `<a class="btn sm" href="#/evaluator/${b.id}">Evaluate</a>` : b.licenceNo ? `<a class="btn sm" href="#/licence/${b.id}">Open</a>` : `<a class="btn sm" href="#/track/${b.id}">Open</a>`}</td></tr>`;
}
const appHead = `<thead><tr><th>ID</th><th>Business</th><th>Type</th><th>District</th><th>Grade</th><th>Status</th><th></th></tr></thead>`;

function chartBase(money_ = true) {
  if (window.Chart) { Chart.defaults.font.family = "'JetBrains Mono', monospace"; Chart.defaults.font.size = 11; Chart.defaults.color = C.text; }
  return { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
    scales: { y: { ticks: { callback: v => money_ ? '$' + v.toLocaleString() : v }, grid: { color: C.grid }, border: { display: false } }, x: { grid: { display: false }, border: { display: false } } } };
}
function monthLabels(d) { return d.months.map(m => m.toLocaleDateString('en-GB', { month: 'short' })); }

// ---------- Overview ----------
function adOverview(d) {
  const times = S.biz.filter(b => b.issuedAt && b.createdAt).map(b => Math.max(0.5, (b.payments[0].at - b.createdAt) / DAY));
  const avg = times.length ? sum(times, x => x) / times.length : 0;
  $('#am').innerHTML = adHead('Licence applications', `Hargeisa · as of ${fmtDate(d.now)}`, newAppBtn) + `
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
  if (withSlider) $('#sp').oninput = e => { S.split = +e.target.value; save(); $('#spv').textContent = S.split + '%'; const v = legend(); if (cs) { cs.data.datasets[0].data = v; cs.update(); } };
}

// ---------- Applications ----------
function adApplications() {
  const filters = [['all', 'All'], ['submitted', 'Awaiting evaluation'], ['evaluated', 'Awaiting payment'], ['active', 'Valid'], ['expired', 'Expired']];
  let f = 'all';
  $('#am').innerHTML = adHead('Applications', 'Every application, from submission to licence.', newAppBtn) +
    `<div class="filters">${filters.map(([k, l]) => `<button data-f="${k}" class="${k === f ? 'on' : ''}">${l}</button>`).join('')}</div>
     <div class="panel"><div class="table-wrap scroll tall"><table class="tbl">${appHead}<tbody id="at"></tbody></table></div></div>`;
  const draw = () => {
    const list = [...S.biz].sort((a, b) => b.createdAt - a.createdAt).filter(b => f === 'all' || licStatus(b) === f || (f === 'active' && licStatus(b) === 'expiring'));
    $('#at').innerHTML = list.map(appRow).join('') || '<tr><td colspan="7" class="muted">Nothing here.</td></tr>';
  };
  $$('.filters button').forEach(btn => btn.onclick = () => { f = btn.dataset.f; $$('.filters button').forEach(x => x.classList.toggle('on', x === btn)); draw(); });
  draw();
}

// ---------- Renewals ----------
function adRenewals(d) {
  const remindedToday = b => b.reminders.some(t => d.now - t < DAY);
  $('#am').innerHTML = adHead('Renewals', 'Licences are paid every year. These are expired or expire within 30 days.',
    `<button class="btn primary" id="remall" ${d.chase.length ? '' : 'disabled'}>Send SMS to all (${d.chase.length})</button>`) + `
    <div class="kpi-row three">
      <div class="panel kpi"><small>Unpaid · expired</small><b class="red">${money(sum(d.expired, feeFor))}</b><span class="muted small">${d.expired.length} licences</span></div>
      <div class="panel kpi"><small>Due in 30 days</small><b class="gold">${money(sum(d.expiring, feeFor))}</b><span class="muted small">${d.expiring.length} licences</span></div>
      <div class="panel kpi"><small>Reminded today</small><b>${d.chase.filter(remindedToday).length}</b><span class="muted small">owners can pay straight from the SMS</span></div>
    </div>
    <div class="panel"><div class="table-wrap scroll tall"><table class="tbl"><thead><tr><th>Licence</th><th>Business</th><th>District</th><th>Grade</th><th>Status</th><th>Expiry</th><th class="r">Owed</th><th></th></tr></thead><tbody>
      ${d.chase.map(b => `<tr><td class="mono">${b.licenceNo}</td><td><b>${esc(b.name)}</b><small>${esc(b.owner)}</small></td><td>${esc(b.district)}</td><td>${gradeTag(b.grade)}</td>
        <td>${chip(licStatus(b))}</td><td>${fmtDate(b.expiresAt)}</td><td class="r mono">${money(feeFor(b))}</td>
        <td class="r">${remindedToday(b) ? '<span class="muted small">Reminded ✓</span>' : `<button class="btn sm" data-rem="${b.id}">Send SMS</button>`}</td></tr>`).join('')
        || '<tr><td colspan="8" class="muted">Nothing to chase. Every licence is paid up.</td></tr>'}
    </tbody></table></div></div>
    <p class="hint">In the live system reminders go out automatically 30 days, 7 days and 1 day before expiry, and inspectors see expired licences on their monthly visits.</p>`;
  const remind = b => {
    b.reminders.push(Date.now());
    return `Your licence ${b.licenceNo} ${licStatus(b) === 'expired' ? 'has expired' : 'expires on ' + fmtDate(b.expiresAt)}. Renew for ${money(feeFor(b))} with Zaad or eDahab, ref ${b.id}.`;
  };
  $$('[data-rem]').forEach(btn => btn.onclick = () => { const b = findBiz(btn.dataset.rem); sms(b.phone, remind(b)); save(); btn.outerHTML = '<span class="muted small">Reminded ✓</span>'; });
  $('#remall').onclick = () => { d.chase.forEach(b => { if (!remindedToday(b)) remind(b); }); save(); toast(`${d.chase.length} SMS reminders sent.`); renderAdmin('renewals'); };
}

// ---------- Payments ----------
function adPayments(d) {
  $('#am').innerHTML = adHead('Payments', 'Every payment goes straight to the government account, with a receipt and an automatic split.') + `
    <div class="grid-2-1">
      <div class="panel"><div class="card-h"><h3>Collected per month</h3><span class="mono gold">${money(d.collected)}</span></div><div class="chart-box"><canvas id="cm"></canvas></div></div>
      <div class="panel"><div class="card-h"><h3>Revenue split</h3></div><div class="chart-box sm"><canvas id="cs"></canvas></div>
        <label class="split">Municipality share <b id="spv">${S.split}%</b><input type="range" min="0" max="100" step="5" id="sp" value="${S.split}"></label>
        <div class="split-legend" id="sl"></div><p class="hint">The agreed share applies to every new payment automatically.</p></div>
    </div>
    <div class="panel"><div class="card-h"><h3>Recent payments</h3></div><div class="table-wrap scroll tall"><table class="tbl">
      <thead><tr><th>Receipt</th><th>Business</th><th>Method</th><th>Date</th><th class="r">Amount</th><th class="r">Municipality</th><th class="r">Ministry</th></tr></thead><tbody>
      ${d.pays.slice(0, 40).map(p => { const m = p.amount * (p.split ?? S.split) / 100;
        return `<tr><td class="mono">${p.receipt}</td><td>${esc(p.b.name)}</td><td>${p.method}</td><td>${fmtDate(p.at)}</td>
          <td class="r mono"><b>${money(p.amount)}</b></td><td class="r mono">${money(m)}</td><td class="r mono">${money(p.amount - m)}</td></tr>`; }).join('')}
    </tbody></table></div></div>`;
  chart($('#cm'), { type: 'line', data: { labels: monthLabels(d), datasets: [{ data: d.monthly, borderColor: C.gold, backgroundColor: C.soft, fill: true, tension: .35, pointRadius: 0, borderWidth: 2 }] }, options: chartBase() });
  splitChart(d, true);
}

// ---------- Inspections ----------
function adInspections(d) {
  const visits = S.biz.flatMap(b => b.visits.map(v => ({ ...v, b }))).sort((a, b) => b.at - a.at);
  $('#am').innerHTML = adHead('Inspections & grading', 'Every grade and visit is recorded with the checklist, photos, GPS and the evaluator\'s name.') + `
    <div class="panel"><div class="card-h"><div><h3>Grading by evaluator</h3><p class="muted small">Unusual patterns are easy to spot and check.</p></div></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Evaluator</th><th class="r">Evaluations</th>${GRADES.map(g => `<th class="r">${g}</th>`).join('')}<th class="r">Avg. score</th><th class="r">Changed suggested grade</th></tr></thead><tbody>
      ${EVALUATORS.map(e => {
        const mine = S.biz.filter(b => b.evaluator === e && b.grade);
        const changed = mine.filter(b => b.suggested && b.suggested !== b.grade).length;
        return `<tr><td><b>${e}</b></td><td class="r mono">${mine.length}</td>${GRADES.map(g => `<td class="r mono">${mine.filter(b => b.grade === g).length}</td>`).join('')}
          <td class="r mono">${mine.length ? (sum(mine, b => b.score) / mine.length).toFixed(1) : '—'}</td>
          <td class="r">${changed ? `<span class="chip warn"><i></i>${changed}</span>` : '<span class="mono">0</span>'}</td></tr>`;
      }).join('')}</tbody></table></div></div>
    <div class="panel"><div class="card-h"><h3>Recent monthly visits</h3><a class="small" href="#/evaluator">Open field app →</a></div>
      <div class="table-wrap scroll"><table class="tbl"><thead><tr><th>Date</th><th>Business</th><th>Inspector</th><th>Result</th></tr></thead><tbody>
      ${visits.slice(0, 30).map(v => `<tr><td>${fmtDate(v.at)}</td><td><b>${esc(v.b.name)}</b><small class="mono">${v.b.licenceNo}</small></td><td>${esc(v.by)}</td>
        <td>${v.result === 'expired' ? '<span class="chip bad"><i></i>Expired · notice sent</span>' : '<span class="chip ok"><i></i>Licence valid</span>'}</td></tr>`).join('')}
      </tbody></table></div></div>`;
}

// ---------- Businesses ----------
function adBusinesses(d) {
  $('#am').innerHTML = adHead('Business register', `${S.biz.length} businesses on record across ${DISTRICTS.length} districts.`) + `
    <div class="grid-2">
      <div class="panel"><h3>Revenue by grade</h3><div class="chart-box"><canvas id="cg"></canvas></div></div>
      <div class="panel"><h3>Revenue by district</h3><div class="chart-box"><canvas id="cd"></canvas></div></div>
    </div>
    <div class="panel"><div class="card-h"><h3>All businesses</h3><input id="bq" class="search" placeholder="Search name, district or licence"></div>
      <div class="table-wrap scroll tall"><table class="tbl">${appHead}<tbody id="bt"></tbody></table></div></div>`;
  const draw = () => { const q = norm($('#bq').value); $('#bt').innerHTML = S.biz.filter(b => !q || norm(b.name + b.district + (b.licenceNo || '')).includes(q)).map(appRow).join(''); };
  $('#bq').oninput = draw; draw();
  chart($('#cg'), { type: 'bar', data: { labels: GRADES.map(g => 'Grade ' + g), datasets: [{ data: GRADES.map(g => sum(d.last12.filter(p => p.b.grade === g), p => p.amount)), backgroundColor: C.shades, borderRadius: 4, maxBarThickness: 48 }] }, options: chartBase() });
  chart($('#cd'), { type: 'bar', data: { labels: DISTRICTS, datasets: [{ data: DISTRICTS.map(x => sum(d.last12.filter(p => p.b.district === x), p => p.amount)), backgroundColor: C.gold, borderRadius: 4, maxBarThickness: 18 }] },
    options: { ...chartBase(), indexAxis: 'y', scales: { x: { ticks: { callback: v => '$' + v.toLocaleString() }, grid: { color: C.grid }, border: { display: false } }, y: { grid: { display: false }, border: { display: false } } } } });
}

// ---------- Settings ----------
function adSettings() {
  $('#am').innerHTML = adHead('Settings', 'Set by the government. Changes apply to new evaluations and renewals.',
    `<button class="btn primary" id="savefees">Save fees</button>`) + `
    <div class="panel"><div class="card-h"><h3>Yearly licence fees</h3></div><div class="table-wrap">${feeTable(true)}</div></div>
    <div class="panel"><div class="card-h"><h3>Grading rule</h3></div>
      <p class="muted">The evaluator answers four questions (premises size, location, staff, stock and equipment), each scored 1–4. The total suggests a grade, and the evaluator must give a reason to change it.</p>
      <div class="rule-row"><div><b>A</b><span>13–16</span></div><div><b>B</b><span>10–12</span></div><div><b>C</b><span>7–9</span></div><div><b>D</b><span>4–6</span></div></div></div>`;
  $('#savefees').onclick = () => {
    $$('.fees input').forEach(i => { S.fees[i.dataset.s][i.dataset.g] = Math.max(0, +i.value || 0); });
    save();
    toast('Fee table saved.');
  };
}
