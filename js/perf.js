// SEBR: service performance for managers, and open statistics for the public.
// Working days skip Fridays (the Somaliland weekend). The target is 3 working days from
// application to evaluation, and 3 more from evaluation to licence.

const TARGET_DAYS = 3;
function workingDays(a, b) {
  if (!a || !b || b < a) return null;
  let n = 0; const d = new Date(a); d.setHours(12, 0, 0, 0);
  const end = new Date(b); end.setHours(12, 0, 0, 0);
  while (d < end) { d.setDate(d.getDate() + 1); if (d.getDay() !== 5) n++; }
  return n;
}
function median(xs) { const v = xs.filter(x => x != null).sort((a, b) => a - b); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; }
function pct(xs, p) { const v = xs.filter(x => x != null).sort((a, b) => a - b); return v.length ? v[Math.min(v.length - 1, Math.floor(p * v.length))] : null; }
const firstPay = b => (b.payments || []).length ? Math.min(...b.payments.map(p => p.at)) : null;
const fmtD = x => x == null ? '—' : (Math.round(x * 10) / 10) + ' days';
const isOverdue = b => b.status === 'submitted' && workingDays(b.resubmittedAt || b.createdAt, Date.now()) > TARGET_DAYS;

function perfData(list) {
  const since = Date.now() - 180 * DAY;
  const recent = list.filter(b => b.createdAt > since);
  const toEval = recent.map(b => workingDays(b.createdAt, b.evaluatedAt));
  const toLic = recent.map(b => workingDays(b.evaluatedAt, firstPay(b) || (b.status === 'licensed' ? b.issuedAt : null)));
  const total = recent.map(b => workingDays(b.createdAt, b.status === 'licensed' ? (firstPay(b) || b.issuedAt) : null));
  return { recent, toEval, toLic, total,
    onTime: (() => { const t = toEval.filter(x => x != null); return t.length ? Math.round(100 * t.filter(x => x <= TARGET_DAYS).length / t.length) : null; })() };
}

// ---------- Management: Performance tab ----------
function adPerformance() {
  const p = perfData(S.biz);
  const overdue = S.biz.filter(isOverdue).sort((a, b) => a.createdAt - b.createdAt);
  const waitingOwner = S.biz.filter(b => b.status === 'returned');
  const evs = {};
  S.biz.forEach(b => {
    if (b.evaluator && b.evaluatedAt > Date.now() - 90 * DAY) {
      const e = evs[b.evaluator] ||= { name: b.evaluator, done: 0, changed: 0, days: [], grades: { A: 0, B: 0, C: 0, D: 0 } };
      e.done++; if (b.suggested && b.grade !== b.suggested) e.changed++; e.days.push(workingDays(b.createdAt, b.evaluatedAt)); if (b.grade) e.grades[b.grade]++;
    }
  });
  const open = S.biz.filter(b => b.status === 'submitted');
  $('#am').innerHTML = adHead('Service performance', `How quickly applications move, measured in working days (Friday off). Target: ${TARGET_DAYS} working days from application to evaluation.`) + `
    <div class="kpi-row four">
      <div class="panel kpi"><small>Application → evaluation</small><b>${fmtD(median(p.toEval))}</b><span class="muted small">median · 90% within ${fmtD(pct(p.toEval, 0.9))}</span></div>
      <div class="panel kpi"><small>Evaluation → licence</small><b>${fmtD(median(p.toLic))}</b><span class="muted small">median, includes the owner paying</span></div>
      <div class="panel kpi"><small>Evaluated on time</small><b>${p.onTime == null ? '—' : p.onTime + '%'}</b><span class="muted small">within ${TARGET_DAYS} working days</span></div>
      <div class="panel kpi ${overdue.length ? 'alert bad' : ''}"><small>Overdue now</small><b>${overdue.length}</b><span class="muted small">waiting over ${TARGET_DAYS} working days</span></div>
    </div>
    <div class="grid-2-1">
      <div class="panel"><div class="card-h"><h3>Days to evaluation, by month applied</h3></div><div class="chart-box"><canvas id="pc"></canvas></div></div>
      <div class="panel"><div class="card-h"><h3>Waiting now</h3></div>
        <dl class="mini-stats"><dt>Awaiting evaluation</dt><dd>${open.length}</dd><dt>Of these overdue</dt><dd>${overdue.length}</dd>
          <dt>Sent back, waiting for the owner</dt><dd>${waitingOwner.length}</dd><dt>Awaiting payment</dt><dd>${S.biz.filter(b => b.status === 'evaluated').length}</dd></dl></div>
    </div>
    <div class="panel"><div class="card-h"><h3>Overdue applications</h3></div>
      ${overdue.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Business</th><th>District</th><th>Assigned to</th><th class="r">Working days waiting</th><th></th></tr></thead><tbody>
        ${overdue.map(b => `<tr><td class="mono">${b.id}</td><td><b>${esc(b.name)}</b></td><td>${esc(b.district)}</td><td>${esc(b.assignedTo || 'Unassigned')}</td>
          <td class="r mono"><b>${workingDays(b.resubmittedAt || b.createdAt, Date.now())}</b></td><td class="r"><button class="btn sm" data-docs="${b.id}">Files</button></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">Nothing overdue. Every application is within the target.</p>'}</div>
    <div class="panel"><div class="card-h"><h3>Evaluators, last 90 days</h3></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Evaluator</th><th class="r">Evaluated</th><th class="r">Median days</th><th class="r">Grade changed</th><th>Grades given</th></tr></thead><tbody>
      ${Object.values(evs).sort((a, b) => b.done - a.done).map(e => `<tr><td><b>${esc(e.name)}</b></td><td class="r mono">${e.done}</td><td class="r mono">${fmtD(median(e.days))}</td>
        <td class="r mono ${e.changed / e.done > 0.25 ? 'bad-text' : ''}">${Math.round(100 * e.changed / e.done)}%</td>
        <td class="mono small">A ${e.grades.A} · B ${e.grades.B} · C ${e.grades.C} · D ${e.grades.D}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No evaluations in the last 90 days.</td></tr>'}
      </tbody></table></div><p class="hint">An evaluator who changes the checklist grade often (over 25%) is shown in red, so a supervisor can look at why.</p></div>`;
  const months = last12Months().slice(-6);
  chart($('#pc'), { type: 'bar', data: { labels: months.map(m => fmtMonth(m)), datasets: [{ data: months.map(m => median(S.biz.filter(b => sameMonth(b.createdAt, m)).map(b => workingDays(b.createdAt, b.evaluatedAt))) || 0),
    backgroundColor: C.gold, borderRadius: 6 }] }, options: { ...chartBase(false), plugins: { legend: { display: false } } } });
}

// ---------- Public: open statistics ----------
function renderStats() {
  const lic = S.biz.filter(b => b.licenceNo);
  const active = lic.filter(b => ['active', 'expiring'].includes(licStatus(b)));
  const by = (xs, f) => xs.reduce((o, x) => (o[f(x)] = (o[f(x)] || 0) + 1, o), {});
  const bySector = by(active, b => b.sector), byDistrict = by(active, b => b.district);
  const months = last12Months();
  const issued = months.map(m => lic.filter(b => sameMonth(b.issuedAt, m)).length);
  const p = perfData(lic);
  view(`<section class="wrap">
    <div class="page-head"><span class="eyebrow">Open data</span><h1>Business licensing in numbers</h1>
      <p class="muted">Updated live from the register. Counts only: no names, phone numbers or payments of any person are shown.</p></div>
    <div class="kpi-row four">
      <div class="panel kpi"><small>Valid licences</small><b>${active.length}</b></div>
      <div class="panel kpi"><small>Issued in the last 12 months</small><b>${sum(issued, x => x)}</b></div>
      <div class="panel kpi"><small>Typical time to licence</small><b>${fmtD(median(p.total))}</b><span class="muted small">working days, median</span></div>
      <div class="panel kpi"><small>Fees collected, 12 months</small><b>${money(S.stats.collected12)}</b></div>
    </div>
    <div class="grid-2">
      <div class="panel"><div class="card-h"><h3>Licences issued per month</h3></div><div class="chart-box"><canvas id="sc1"></canvas></div></div>
      <div class="panel"><div class="card-h"><h3>Fees collected per month</h3></div><div class="chart-box"><canvas id="sc2"></canvas></div></div>
    </div>
    <div class="grid-2">
      <div class="panel"><div class="card-h"><h3>Valid licences by type</h3></div><table class="tbl"><tbody>
        ${SECTORS.map(s => `<tr><td>${s.name}</td><td class="r mono"><b>${bySector[s.id] || 0}</b></td></tr>`).join('')}</tbody></table></div>
      <div class="panel"><div class="card-h"><h3>Valid licences by district</h3></div><table class="tbl"><tbody>
        ${DISTRICTS.map(x => `<tr><td>${x}</td><td class="r mono"><b>${byDistrict[x] || 0}</b></td></tr>`).join('')}</tbody></table></div>
    </div>
    <div class="btns"><button class="btn" id="statcsv">Download as CSV</button></div>
  </section>`);
  chart($('#sc1'), { type: 'bar', data: { labels: months.map(m => fmtMonth(m)), datasets: [{ data: issued, backgroundColor: C.gold, borderRadius: 6 }] }, options: chartBase(false) });
  chart($('#sc2'), { type: 'line', data: { labels: months.map(m => fmtMonth(m)), datasets: [{ data: S.stats.monthly, borderColor: C.gold, backgroundColor: C.soft, fill: true, tension: .35 }] }, options: chartBase(true) });
  $('#statcsv').onclick = () => csvDownload('sebr-open-statistics.csv', [['Measure', 'Group', 'Value'],
    ...SECTORS.map(s => ['Valid licences by type', s.name, bySector[s.id] || 0]),
    ...DISTRICTS.map(x => ['Valid licences by district', x, byDistrict[x] || 0]),
    ...months.map((m, i) => ['Licences issued', `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`, issued[i]]),
    ...months.map((m, i) => ['Fees collected (USD)', `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`, S.stats.monthly[i]])]);
}
