// Somaliland e-Business & Licensing demo: official documents and reports.
// A4 licence certificate, payment receipt, CSV exports and the monthly revenue statement.

// ---------- A4 licence certificate ----------
async function renderCertificate(arg) {
  const b = findBiz(decodeURIComponent(arg || ''));
  if (!b || b.status !== 'licensed') { view(`<section class="wrap narrow"><div class="panel empty">Licence not found.</div></section>`); return; }
  if (!b.owner) { const c = await rpc('licence_card', { q: b.id }).catch(() => null); if (c) Object.assign(b, { owner: c.owner, address: c.address }); }
  const p = (b.payments || [])[b.payments.length - 1];
  const st = licStatus(b);
  view(`<section class="doc-wrap">
    <div class="doc-tools no-print"><a class="btn" href="#/licence/${b.id}">‹ Back</a><button class="btn primary" onclick="window.print()">Print or save as PDF</button></div>
    <article class="paper cert" data-no-tr>
      <div class="watermark">DEMO · NOT VALID</div>
      <header class="cert-head">
        <div class="seal">SL</div>
        <div><div class="cert-gov">Republic of Somaliland · Jamhuuriyadda Somaliland</div>
          <div class="cert-issuers">Hargeisa Municipality × Ministry of Trade</div>
          <div class="cert-issuers so">Dawladda Hoose ee Hargeysa × Wasaaradda Ganacsiga</div></div>
        <div class="cert-qr" data-qr="${b.licenceNo}"></div>
      </header>
      <h1 class="cert-title">Business Licence<span>Liisanka Ganacsiga</span></h1>
      <div class="cert-no">${b.licenceNo}</div>
      <div class="cert-name">${esc(b.name)}</div>
      <dl class="cert-grid">
        <div><dt>Owner · Milkiilaha</dt><dd>${esc(b.owner || '—')}</dd></div>
        <div><dt>Business type · Nooca</dt><dd>${esc(sectorName(b.sector))}</dd></div>
        <div><dt>Grade · Darajada</dt><dd>${b.grade}</dd></div>
        <div><dt>District · Degmada</dt><dd>${esc(b.district)}</dd></div>
        <div class="wide"><dt>Address · Cinwaanka</dt><dd>${esc(b.address || '—')}</dd></div>
        <div><dt>Valid from · Laga bilaabo</dt><dd>${fmtDate(b.issuedAt)}</dd></div>
        <div><dt>Valid until · Ilaa</dt><dd>${fmtDate(b.expiresAt)}</dd></div>
        ${p ? `<div><dt>Fee paid · Khidmadda la bixiyey</dt><dd>${money(p.amount)}</dd></div>
        <div><dt>Receipt · Rasiidka</dt><dd class="mono">${p.receipt}</dd></div>` : ''}
      </dl>
      ${st === 'suspended' || st === 'revoked' ? `<div class="cert-alert">This licence is ${st}. ${esc(b.suspendedReason || '')}</div>` : ''}
      <p class="cert-note">Display this licence at the business premises. Scan the QR code, or enter the licence number at the public licence check, to confirm it is genuine and current.</p>
      <footer class="cert-sign">
        <div><span></span>Director, Hargeisa Municipality</div>
        <div><span></span>Director, Ministry of Trade</div>
      </footer>
      <div class="cert-foot">Concept demo by SomCivic. Not an official document. All names and records are fictional.</div>
    </article></section>`);
  fillQRs(110);
}

// ---------- Payment receipt ----------
async function renderReceipt(arg) {
  const q = decodeURIComponent(arg || '');
  view(`<section class="doc-wrap"><div class="panel empty">Loading…</div></section>`);
  const r = await rpc('check_receipt', { q }).catch(() => null);
  if (!r) { view(`<section class="wrap narrow"><div class="panel empty">Receipt not found.</div></section>`); return; }
  const own = [...S.biz.flatMap(b => (b.payments || []).map(p => ({ ...p, b }))), ...(S.namePays || [])].find(p => p.receipt === r.receipt);
  const split = own && own.split != null ? own.split : S.split;
  const amt = +r.amount;
  view(`<section class="doc-wrap">
    <div class="doc-tools no-print"><a class="btn" href="javascript:history.back()">‹ Back</a><button class="btn primary" onclick="window.print()">Print or save as PDF</button></div>
    <article class="paper receipt" data-no-tr>
      <div class="watermark">DEMO</div>
      <header class="cert-head"><div class="seal">SL</div>
        <div><div class="cert-gov">Official receipt · Rasiid rasmi ah</div>
        <div class="cert-issuers">Hargeisa Municipality × Ministry of Trade</div></div>
        <div class="cert-qr" id="rqr"></div></header>
      <div class="rc-no">${esc(r.receipt)}</div>
      <table class="rc-table"><tbody>
        <tr><th>Date · Taariikhda</th><td>${fmtDate(new Date(r.paid_at).getTime())} ${new Date(r.paid_at).toTimeString().slice(0, 5)}</td></tr>
        <tr><th>For · Loogu talagalay</th><td>${r.for === 'licence' ? 'Business licence fee' : 'Business name reservation'}</td></tr>
        <tr><th>Business · Ganacsiga</th><td><b>${esc(r.name)}</b></td></tr>
        <tr><th>Reference · Lambarka tixraaca</th><td class="mono">${esc(r.ref)}</td></tr>
        <tr><th>Paid by · Sida loo bixiyey</th><td>${esc(r.method)}</td></tr>
        <tr class="rc-total"><th>Amount · Lacagta</th><td>${money(amt)}</td></tr>
        <tr><th>Municipality share</th><td>${money(amt * split / 100)} (${split}%)</td></tr>
        <tr><th>Ministry share</th><td>${money(amt - amt * split / 100)} (${100 - split}%)</td></tr>
      </tbody></table>
      <p class="cert-note">Check this receipt at any time: scan the QR code or enter the receipt number at the public licence check.</p>
      <div class="cert-foot">Concept demo by SomCivic. Not an official document.</div>
    </article></section>`);
  makeQR($('#rqr'), location.origin + '/#/verify?q=' + encodeURIComponent(r.receipt), 96);
}

// ---------- CSV export ----------
function csvDownload(filename, rows) {
  const cell = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const text = '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const isoDay = ts => ts ? new Date(ts).toISOString().slice(0, 10) : '';
const today = () => new Date().toISOString().slice(0, 10);

function exportRegister() {
  csvDownload(`business-register-${today()}.csv`, [
    ['Reference', 'Licence no', 'Business', 'Owner', 'Phone', 'Type', 'District', 'Address', 'Grade', 'Status', 'Applied', 'Evaluated', 'Evaluator', 'Valid from', 'Valid until', 'Suspension reason'],
    ...S.biz.map(b => [b.id, b.licenceNo, b.name, b.owner, b.phone, sectorName(b.sector), b.district, b.address, b.grade, (STATUS[licStatus(b)] || [licStatus(b)])[0],
      isoDay(b.createdAt), isoDay(b.evaluatedAt), b.evaluator, isoDay(b.issuedAt), isoDay(b.expiresAt), b.suspendedReason]),
  ]);
}
function exportPayments(d) {
  csvDownload(`payments-${today()}.csv`, [
    ['Receipt', 'Date', 'For', 'Business', 'Method', 'Taken by', 'Amount', 'Split %', 'Municipality', 'Ministry'],
    ...d.pays.map(p => { const m = p.amount * (p.split ?? S.split) / 100;
      return [p.receipt, isoDay(p.at), p.kind === 'name' ? 'Name reservation' : 'Licence fee', p.b.name, p.method, p.takenBy, p.amount.toFixed(2), p.split ?? S.split, m.toFixed(2), (p.amount - m).toFixed(2)]; }),
  ]);
}
function exportNames() {
  csvDownload(`name-reservations-${today()}.csv`, [
    ['Reference', 'Name', 'Owner', 'Phone', 'Status', 'Reserved', 'Paid', 'Held until', 'Amount', 'Method', 'Receipt', 'Application'],
    ...(S.names || []).map(r => [r.id, r.name, r.owner, r.phone, (NAME_STATUS[nameStatus(r)] || [r.status])[0], isoDay(r.createdAt), isoDay(r.paidAt), isoDay(r.expiresAt),
      r.amount, r.method, r.receipt, r.businessId]),
  ]);
}

// ---------- Monthly revenue statement ----------
function monthlyStatement(d) {
  const rows = d.months.map(m => {
    const ps = d.pays.filter(p => sameMonth(p.at, m));
    const lic = sum(ps.filter(p => p.kind !== 'name'), p => p.amount), nam = sum(ps.filter(p => p.kind === 'name'), p => p.amount);
    const muni = sum(ps, p => p.amount * (p.split ?? S.split) / 100);
    return { m, n: ps.length, lic, nam, total: lic + nam, muni, mini: lic + nam - muni };
  }).reverse();
  return rows;
}
function statementPanel(d) {
  const rows = monthlyStatement(d);
  const tot = k => sum(rows, r => r[k]);
  return `<div class="panel" id="stmt"><div class="card-h"><div><h3>Monthly revenue statement</h3><p class="muted small">What each office is owed, month by month, from every receipt. The split is the one in force when each payment was made.</p></div>
      <div class="btns no-print"><button class="btn sm" id="stcsv">Export CSV</button><button class="btn sm" id="stprint">Print</button></div></div>
    <div class="table-wrap"><table class="tbl"><thead><tr><th>Month</th><th class="r">Payments</th><th class="r">Licence fees</th><th class="r">Name fees</th><th class="r">Total</th><th class="r">Municipality</th><th class="r">Ministry</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${fmtMonth(r.m, true)} ${r.m.getFullYear()}</td><td class="r mono">${r.n}</td><td class="r mono">${money(r.lic)}</td><td class="r mono">${money(r.nam)}</td>
      <td class="r mono"><b>${money(r.total)}</b></td><td class="r mono">${money(r.muni)}</td><td class="r mono">${money(r.mini)}</td></tr>`).join('')}
    <tr class="tot"><td><b>12 months</b></td><td class="r mono">${tot('n')}</td><td class="r mono">${money(tot('lic'))}</td><td class="r mono">${money(tot('nam'))}</td>
      <td class="r mono"><b>${money(tot('total'))}</b></td><td class="r mono"><b>${money(tot('muni'))}</b></td><td class="r mono"><b>${money(tot('mini'))}</b></td></tr>
    </tbody></table></div></div>`;
}
function wireStatement(d) {
  if (!$('#stcsv')) return;
  $('#stcsv').onclick = () => csvDownload(`revenue-statement-${today()}.csv`, [
    ['Month', 'Payments', 'Licence fees', 'Name fees', 'Total', 'Municipality', 'Ministry'],
    ...monthlyStatement(d).map(r => [`${r.m.getFullYear()}-${String(r.m.getMonth() + 1).padStart(2, '0')}`, r.n, r.lic.toFixed(2), r.nam.toFixed(2), r.total.toFixed(2), r.muni.toFixed(2), r.mini.toFixed(2)]),
  ]);
  $('#stprint').onclick = () => { document.body.classList.add('print-stmt'); window.print(); setTimeout(() => document.body.classList.remove('print-stmt'), 500); };
}
