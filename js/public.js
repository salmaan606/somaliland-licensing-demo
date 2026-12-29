// Somaliland e-Business & Licensing demo: public pages for business owners and the public.

let draft = null; // answers carried from the fee estimator into the application

function renderHome() {
  const lic = S.biz.filter(b => b.status === 'licensed');
  const active = lic.filter(b => !['expired', 'suspended', 'revoked'].includes(licStatus(b)));
  const months = last12Months();
  const monthly = S.stats.monthly;
  const issued = months.map(d => lic.filter(b => sameMonth(b.issuedAt, d)).length);
  const collected = S.stats.collected12;
  const show = lic.find(b => licStatus(b) === 'active' && b.sector === 'pharmacy') || lic.find(b => licStatus(b) === 'active');
  const sampleBad = lic.find(b => licStatus(b) === 'expired');

  view(`
  <section class="hero wrap">
    <div class="hero-copy">
      <span class="eyebrow">Municipality × Ministry · one licensing service</span>
      <h1>Register and license your business <span class="hl">online.</span></h1>
      <p class="lead">Reserve your business name, apply for your licence from your phone, have your business graded by an evaluator, and pay with Zaad or eDahab.</p>
      <div class="btns"><a class="btn primary lg" href="#/apply">Apply for a licence <span>→</span></a><a class="btn lg" href="#/name">Reserve a name</a></div>
      <div class="before">
        <b>Before you start, you'll need</b>
        <ul><li>Your ID card</li><li>A phone number with Zaad or eDahab</li><li>Your business address or a nearby landmark</li></ul>
      </div>
    </div>
    <div class="hero-art">
      <div class="panel mini-dash">
        <div class="md-h"><b>Licence applications</b><span class="muted small">this month</span></div>
        <div class="md-kpis">
          <div><small>Active</small><b>${active.length}</b>${spark(issued)}</div>
          <div><small>Collected</small><b class="gold">${money(collected)}</b>${spark(monthly)}</div>
        </div>
        ${S.biz.slice(0, 4).map(b => `<div class="md-row"><span class="mono">${b.licenceNo || b.id}</span><span>${esc(b.name)}</span>${chip(licStatus(b))}</div>`).join('')}
      </div>
      <div class="phone hero-phone"><div class="phone-notch"></div><div class="phone-screen">
        <div class="ph-pad">${licenceCard(show)}
          <div class="qa-t">Quick actions</div>
          <div class="qa"><a href="#/track/${show.id}">Renew</a><a href="#/licence/${show.id}">Share</a><a href="#/verify?q=${show.licenceNo}">Verify</a></div>
        </div>
      </div></div>
    </div>
  </section>

  <section class="wrap kpi-row">
    <div class="panel kpi"><small>Active licences</small><b>${active.length}</b>${spark(issued)}</div>
    <div class="panel kpi"><small>Businesses on record</small><b>${S.biz.length}</b>${spark(issued.map((x, i) => x + i))}</div>
    <div class="panel kpi"><small>Collected · 12 months</small><b class="gold">${money(collected)}</b>${spark(monthly)}</div>
    <div class="panel kpi"><small>Average approval</small><b>2.4 days</b>${spark([5, 4.6, 4.1, 3.9, 3.5, 3.4, 3.1, 2.9, 2.8, 2.6, 2.5, 2.4], 'var(--green)')}</div>
  </section>

  <section class="wrap section">
    <div class="section-head"><span class="eyebrow">Services</span><h2>Two services, one place</h2></div>
    <div class="services">
      <a class="panel service" href="#/name"><span class="step-n">01</span><h3>Reserve a business name</h3>
        <p>Check that your name is free and hold it for 30 days while you prepare your application.</p>
        <div class="svc-foot"><b class="gold">${money(S.nameFee)}</b><span>Reserve a name →</span></div></a>
      <a class="panel service" href="#/apply"><span class="step-n">02</span><h3>Business licence</h3>
        <p>Apply, get graded by an evaluator, pay the yearly fee and receive a licence with a QR code. Renew every year.</p>
        <div class="svc-foot"><b class="gold">${money(Math.min(...Object.values(S.fees).flatMap(f => Object.values(f))))}+ a year</b><span>Apply for a licence →</span></div></a>
    </div>
  </section>

  <section class="wrap section">
    <div class="section-head"><span class="eyebrow">How it works</span><h2>Four steps. The same as today, now online.</h2></div>
    <ol class="steps">
      ${[
        ['Apply', 'Online or at the municipality desk, with a reserved name or a new one checked instantly.'],
        ['Evaluation', 'An evaluator visits and grades the business A–D with a recorded checklist.'],
        ['Pay', 'Zaad, eDahab or cash at the desk. Every payment gets an official receipt.'],
        ['Licence', 'A licence with a QR code, renewed every year with SMS reminders.'],
      ].map((s, i) => `<li class="panel step"><span class="step-n">0${i + 1}</span><h3>${s[0]}</h3><p>${s[1]}</p></li>`).join('')}
    </ol>
  </section>

  <section class="wrap section">
    <div class="est panel">
      <div class="est-copy">
        <span class="eyebrow">Fee estimator</span>
        <h2>Know your fee before you apply</h2>
        <p class="muted">Answer four questions to see your likely grade and yearly fee. The evaluator confirms the final grade when they visit.</p>
        <label>Business type<select id="es">${SECTORS.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}</select></label>
      </div>
      <div class="est-q">
        ${CHECKLIST.map(c => `<div class="q"><div class="q-t">${c.q}</div><div class="seg" data-q="${c.id}">${c.opts.map((o, i) => `<button type="button" data-v="${i + 1}">${o}</button>`).join('')}</div></div>`).join('')}
        <div class="est-out" id="eo"><span class="muted">Answer all four to see your estimate.</span></div>
      </div>
    </div>
  </section>

  <section class="wrap section">
    <div class="section-head"><span class="eyebrow">Annual fees</span><h2>Published fees, no surprises</h2>
    <p class="muted">Example fees for this demo. The government sets the real amounts in the dashboard.</p></div>
    <div class="panel table-wrap">${feeTable(false)}</div>
  </section>

  <section class="wrap section">
    <form class="panel verify-band" id="hv">
      <div><span class="eyebrow">Public check</span><h2>Is this business licensed?</h2>
      <p class="muted">Customers, banks, NGOs and suppliers can check any licence in seconds.${sampleBad ? ` Try <a href="#/verify?q=${show.licenceNo}">${show.licenceNo}</a> or an expired one, <a href="#/verify?q=${sampleBad.licenceNo}">${sampleBad.licenceNo}</a>.` : ''}</p></div>
      <div class="row"><input id="hvq" placeholder="Licence number or business name" required><button class="btn primary">Check</button></div>
    </form>
  </section>`);

  fillQRs(96);
  $('#hv').onsubmit = e => { e.preventDefault(); location.hash = '#/verify?q=' + encodeURIComponent($('#hvq').value.trim()); };

  const ans = {};
  const est = () => {
    if (Object.keys(ans).length < CHECKLIST.length) return;
    const score = sum(Object.values(ans), x => x), g = gradeFromScore(score), sector = $('#es').value;
    draft = { sector, answers: { ...ans }, grade: g };
    $('#eo').innerHTML = `<div><small>Likely grade</small>${gradeTag(g)}</div><div><small>Estimated yearly fee</small><b class="gold">${money(S.fees[sector][g])}</b></div>
      <a class="btn primary" href="#/apply">Apply with these answers →</a>`;
  };
  $$('.est .seg').forEach(seg => seg.onclick = e => {
    const btn = e.target.closest('button'); if (!btn) return;
    ans[seg.dataset.q] = +btn.dataset.v;
    $$('button', seg).forEach(x => x.classList.toggle('on', x === btn));
    est();
  });
  $('#es').onchange = est;
}

function feeTable(editable) {
  return `<table class="tbl fees"><thead><tr><th>Business type</th>${GRADES.map(g => `<th class="r">Grade ${g}</th>`).join('')}</tr></thead><tbody>
    ${SECTORS.map(s => `<tr><td>${s.name}</td>${GRADES.map(g => `<td class="r">${editable
      ? `<input type="number" min="0" step="5" data-s="${s.id}" data-g="${g}" value="${S.fees[s.id][g]}">`
      : `<span class="mono">${money(S.fees[s.id][g])}</span>`}</td>`).join('')}</tr>`).join('')}
  </tbody></table>`;
}

// Side guide shown next to forms (GOV.UK-style "step by step").
function stepGuide(current) {
  const s = ['Apply', 'Evaluation visit', 'Pay the fee', 'Get your licence'];
  return `<aside class="guide panel"><div class="eyebrow">Step by step</div><ol>${s.map((x, i) =>
    `<li class="${i < current ? 'done' : i === current ? 'now' : ''}"><span>${i + 1}</span>${x}</li>`).join('')}</ol>
    <p class="muted small">Usually 2–3 working days from application to licence.</p></aside>`;
}

// ---------- Apply ----------
function renderApply(arg, params) {
  const d = draft;
  const res = params && params.get('res') ? findName(params.get('res')) : null;
  const held = res && nameStatus(res) === 'reserved' ? res : null;
  view(`<section class="wrap">
    <div class="page-head"><span class="eyebrow">New licence</span><h1>Apply for a business licence</h1>
    <p class="muted">Takes about 3 minutes. We only ask for what the evaluator and the licence need.</p></div>
    <div class="form-layout">
      <form class="panel form" id="af" autocomplete="off">
        ${held ? `<label>Business name<input name="name" id="bn" value="${esc(held.name)}" readonly><span class="namecheck ok" id="nc">Reserved name · ${held.id}</span></label>`
          : `<label>Business name<input name="name" id="bn" required placeholder="e.g. Iftin Bakery"><span class="namecheck" id="nc"></span></label>`}
        <div class="grid2">
          <label>Owner's full name<input name="owner" required value="${held ? esc(held.owner || '') : ''}"></label>
          <label>Phone (Zaad / eDahab)<input name="phone" required placeholder="063 4xx xxxx" value="${held ? esc(held.phone || '') : !isStaff() && ME.phone ? esc(ME.phone) : ''}"></label>
        </div>
        <div class="grid2">
          <label>Business type<select name="sector">${SECTORS.map(s => `<option value="${s.id}" ${d && d.sector === s.id ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label>
          <label>District<select name="district">${DISTRICTS.map(x => `<option>${x}</option>`).join('')}</select></label>
        </div>
        <label>Address or landmark<input name="address" required placeholder="e.g. Near the main market"></label>
        <fieldset class="docs-in"><legend>Documents</legend>
          <p class="muted small">Recommended. Photos are made smaller on your phone before sending. You can also show them to the evaluator on the visit.</p>
          <div class="grid2">
            <label class="file-in">ID card of the owner<input type="file" name="id_card" accept="image/*,application/pdf"><small>Photo or PDF</small></label>
            <label class="file-in">Photo of the premises<input type="file" name="premises" accept="image/*" capture="environment"><small>The front of the shop or office</small></label>
          </div>
        </fieldset>
        ${d ? `<div class="note">${tf('estimate-note', { grade: d.grade, fee: money(S.fees[d.sector][d.grade]) })}</div>` : ''}
        ${held ? '' : `<div class="note">Want to secure the name first? <a href="#/name">Reserve it for 30 days</a> before you apply.</div>`}
        <button class="btn primary lg block">Submit application</button>
      </form>
      ${stepGuide(0)}
    </div></section>`);

  const bn = $('#bn'), nc = $('#nc');
  let timer, lastChk = null;
  if (!held) bn.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const r = lastChk = await checkName(bn.value);
      nc.className = 'namecheck ' + (!r ? '' : !r.ok ? 'bad' : r.warn ? 'warn' : 'ok');
      nc.textContent = r ? r.msg : '';
    }, 250);
  };

  $('#af').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const chk = held ? null : await checkName(f.name);
    if (chk && !chk.ok) { bn.focus(); return; }
    const btn = $('#af button.primary'); btn.disabled = true; btn.textContent = 'Submitting…';
    let id;
    try {
      id = await act(() => rpc('submit_application', { p_name: f.name, p_owner: f.owner, p_phone: f.phone,
        p_sector: f.sector, p_district: f.district, p_address: f.address, p_reservation: held ? held.id : null }));
    } catch (err) { btn.disabled = false; btn.textContent = 'Submit application'; return; }
    const files = [['id_card', $('#af [name=id_card]').files[0]], ['premises', $('#af [name=premises]').files[0]]].filter(x => x[1]);
    let upl = null;
    if (files.length) { btn.textContent = 'Sending documents…'; upl = await uploadDocs(id, files); }
    await loadData();
    const b = findBiz(id) || { id, name: f.name.trim(), phone: f.phone.trim() };
    draft = null;
    sms(f.phone.trim(), `Application ${b.id} received for "${b.name}". An evaluator will contact you within 2 working days.`);
    $('.form-layout').innerHTML = `<div class="panel done">
      <div class="done-ic">✓</div><h2>Application received</h2>
      <p class="muted">Your tracking number</p><div class="track-no">${b.id}</div>
      <p class="muted">Sent to the owner by SMS. Next, an evaluator visits the business and records its grade.</p>
      ${upl ? `<p class="small ${upl.err ? 'warn-text' : 'muted'}">${upl.err ? `${upl.ok} of ${files.length} documents sent. ${esc(upl.err.message)}` : `${upl.ok} documents attached.`}</p>` : ''}
      <div class="btns center">
        <button class="btn primary" data-switch="evaluator" data-to="/field/#/evaluator/${b.id}">Demo: continue as the evaluator →</button>
        <a class="btn" href="#/track/${b.id}">Track application</a>
      </div></div>${stepGuide(1)}`;
  };
}

// ---------- Track, pay, renew ----------
function renderTrack(arg) {
  const q = decodeURIComponent(arg || '');
  view(`<section class="wrap">
    <div class="page-head"><span class="eyebrow">For business owners</span><h1>Track, pay or renew</h1>
    <p class="muted">Enter your application number, licence number or name reservation number.</p></div>
    <div class="form-layout">
      <div>
        <form class="panel row" id="tf"><input id="tq" value="${esc(q)}" placeholder="e.g. APP-26101, HGL-2026-0105 or NAM-5001" required><button class="btn primary">Find</button></form>
        <div id="tr"></div>
      </div>
      <div id="tg">${stepGuide(0)}</div>
    </div></section>`);
  $('#tf').onsubmit = e => { e.preventDefault(); location.hash = '#/track/' + encodeURIComponent($('#tq').value.trim().toUpperCase()); };
  if (q) showTrack(q);
}

async function showTrack(q) {
  if (/^NAM-/i.test(q)) { location.hash = '#/name/' + encodeURIComponent(q.toUpperCase()); return; }
  let b = findBiz(q);
  const box = $('#tr');
  if (!b) {
    // Not one of this visitor's own: look it up by reference (status only, no personal details).
    const [x] = await rpc('track_application', { app_id: q }).catch(() => []);
    if (x) b = { id: x.id, name: x.name, sector: x.sector, district: x.district, status: x.status, grade: x.grade, licenceNo: x.licence_no,
      createdAt: ms(x.created_at), evaluatedAt: ms(x.evaluated_at), issuedAt: ms(x.issued_at), expiresAt: ms(x.expires_at),
      overrideStatus: x.override_status, suspendedStatus: x.suspended_status, payments: [], reminders: [], byRef: true };
  }
  if (!b) { box.innerHTML = `<div class="panel empty">No application or licence found for <b>${esc(q)}</b>.</div>`; return; }
  const st = licStatus(b);
  const lastPay = b.payments[b.payments.length - 1];
  const stepIdx = { submitted: 1, evaluated: 2 }[st] ?? 4;
  $('#tg').innerHTML = stepGuide(stepIdx);
  const steps = [
    ['Application submitted', b.createdAt, true],
    ['Evaluated and graded' + (b.grade ? ` · Grade ${b.grade}` : ''), b.evaluatedAt, !!b.grade],
    ['Fee paid' + (lastPay ? ` · ${money(lastPay.amount)}` : ''), lastPay ? lastPay.at : b.issuedAt, !!lastPay || b.status === 'licensed'],
    ['Licence issued' + (b.licenceNo ? ` · ${b.licenceNo}` : ''), b.issuedAt, b.status === 'licensed'],
  ];
  let action = lifecycleAction(b, st) || '';
  if (action) {}
  else if (st === 'suspended' || st === 'revoked') action = `<div class="panel note-card">This licence is ${st === 'revoked' ? 'revoked' : 'suspended'}${b.suspendedReason ? `: ${esc(b.suspendedReason)}` : ''}. Contact the municipality office.</div>`;
  else if (st === 'submitted') action = `<div class="panel note-card">Waiting for an evaluator to visit. <a href="#" data-switch="evaluator" data-to="/field/#/evaluator/${b.id}">Demo: open it in the Field App as the evaluator →</a></div>`;
  else if (b.overrideStatus === 'pending') action = `<div class="panel note-card">${tf('override-pending', { grade: b.grade })}
      <a href="#" data-switch="field_supervisor" data-to="/field/#/evaluator">Demo: review it as the supervisor →</a></div>`;
  else if (st === 'evaluated') action = payPanel(b, false);
  else if (st === 'expired' || st === 'expiring') action = payPanel(b, true) + `<div class="btns center"><a class="btn" href="#/licence/${b.id}">View current licence</a></div>`;
  else action = `<div class="panel note-card ok">${tf('valid-until-sms', { date: fmtDate(b.expiresAt) })}
      <div class="btns"><a class="btn primary" href="#/licence/${b.id}">View licence</a></div></div>`;

  box.innerHTML = `<div class="panel">
    <div class="card-h"><div><h3>${esc(b.name)}</h3><p class="muted small">${sectorName(b.sector)} · ${esc(b.district)} · <span class="mono">${b.id}</span></p></div>${chip(st)}</div>
    <ol class="timeline">${steps.map(s => `<li class="${s[2] ? 'done' : ''}"><b>${s[0]}</b>${s[2] && s[1] ? `<small>${fmtDate(s[1])}</small>` : ''}</li>`).join('')}</ol>
    ${b.byRef ? '' : `<div id="trdocs"></div>`}
  </div>${action}${ownerTools(b)}`;
  wireLifecycle(b);
  if (!b.byRef) docsPanel($('#trdocs'), b.id, { quiet: true });

  const btn = $('#paybtn');
  if (btn) btn.onclick = () => startPayment(b);
}

function payPanel(b, renew) {
  const fee = feeFor(b);
  const st = licStatus(b);
  return `<div class="panel pay">
    <h3>${renew ? 'Renew your licence' : 'Pay your licence fee'}</h3>
    ${st === 'expired' ? `<p class="warn-text">This licence expired on ${fmtDate(b.expiresAt)}.</p>` : ''}
    <div class="pay-sum">
      <div><small>Grade</small>${gradeTag(b.grade)}</div>
      <div><small>Business type</small><b>${sectorName(b.sector)}</b></div>
      <div class="amount"><small>Yearly fee</small><b>${money(fee)}</b></div>
    </div>
    <div class="methods">
      ${['Zaad', 'eDahab', ...(can('muni_clerk', 'muni_officer', 'muni_director') ? ['Cash at desk'] : [])].map((m, i) => `<label class="method"><input type="radio" name="pm" value="${m}" ${i === 0 ? 'checked' : ''}><span>${m}</span></label>`).join('')}
    </div>
    <label>Phone number<input id="pp" value="${esc(b.phone || '')}" placeholder="063 4xx xxxx"></label>
    <button class="btn primary lg block" id="paybtn">Pay ${money(fee)}</button>
    <p class="hint center">Demo only: no real payment is made.</p>
  </div>`;
}

function startPayment(b) {
  const method = ($('input[name=pm]:checked') || {}).value || 'Zaad';
  const phone = $('#pp').value.trim() || b.phone || '';
  const cash = method === 'Cash at desk';
  modal(`<div class="spinner"></div><h3>${cash ? 'Recording cash payment…' : 'Payment request sent'}</h3>
    <p class="muted">${cash ? 'The desk officer confirms the cash and the system issues a digital receipt.' : `Approve the ${money(feeFor(b))} payment on ${esc(phone)} (${method}).`}</p>`);
  setTimeout(async () => {
    let p;
    try { p = await rpc('pay_licence', { p_id: b.id, p_method: method }); }
    catch (err) { modal(`<h3>Payment not made</h3><p class="muted">${esc(err.message)}</p><button class="btn block" onclick="closeModal()">Close</button>`); return; }
    p = { ...p, amount: +p.amount };
    await loadData();
    b = findBiz(b.id);
    modal(`<div class="done-ic">✓</div><h3>Payment confirmed</h3>
      <p class="muted">Receipt <b class="mono">${p.receipt}</b> · ${money(p.amount)} via ${method}</p>
      <p class="muted small">Paid straight into the government account and split automatically: ${p.split}% municipality, ${100 - p.split}% ministry.</p>
      <a class="btn primary block" href="#/licence/${b.id}">View licence</a>
      <a class="btn block" href="#/receipt/${p.receipt}" onclick="closeModal()">Receipt</a>`);
    sms(phone || 'owner', tf('paid-sms', { amount: money(p.amount), receipt: p.receipt, no: b.licenceNo, date: fmtDate(b.expiresAt) }));
  }, 1400);
}

// ---------- Licence ----------
async function renderLicence(arg) {
  const b = findBiz(decodeURIComponent(arg || ''));
  if (!b || b.status !== 'licensed') { view(`<section class="wrap narrow"><div class="panel empty">Licence not found.</div></section>`); return; }
  if (!b.owner) { const c = await rpc('licence_card', { q: b.id }).catch(() => null); if (c) Object.assign(b, { owner: c.owner, address: c.address }); }
  const st = licStatus(b);
  const p = b.payments[b.payments.length - 1];
  view(`<section class="wrap licence-page">
    <div>${licenceCard(b, { big: true })}</div>
    <div class="panel lic-side">
      <span class="eyebrow">Your licence</span><h2>${esc(b.name)}</h2>
      ${chip(st)}
      <dl class="kv">
        <dt>Licence no.</dt><dd class="mono">${b.licenceNo}</dd>
        ${p ? `<dt>Last payment</dt><dd>${money(p.amount)} · ${p.method}</dd>
        <dt>Receipt</dt><dd class="mono">${p.receipt}</dd>` : ''}
        <dt>Next renewal</dt><dd>${fmtDate(b.expiresAt)}</dd>
      </dl>
      <p class="muted small">Display this licence at your premises. Anyone can scan the QR code to check it is genuine and current.</p>
      <div class="btns">
        ${['expired', 'expiring'].includes(st) ? `<a class="btn primary" href="#/track/${b.id}">Renew now</a>` : ''}
        <a class="btn" href="#/certificate/${b.id}">Print certificate</a>
        ${p ? `<a class="btn" href="#/receipt/${p.receipt}">Receipt</a>` : ''}
        <a class="btn" href="#/verify?q=${b.licenceNo}">Verification page</a>
      </div>
    </div></section>`);
  fillQRs(120);
}

// ---------- Public verification ----------
function renderVerify(arg, params) {
  const q = (params.get('q') || '').trim();
  view(`<section class="wrap narrow">
    <div class="page-head"><span class="eyebrow">Public check</span><h1>Is this business licensed?</h1>
    <p class="muted">Scanning the QR code on a licence opens this page. Owner phone numbers and payments are never shown.</p></div>
    <form class="panel row" id="vf"><input id="vq" value="${esc(q)}" placeholder="Licence number, business name or receipt number" required><button class="btn primary">Check</button></form>
    <div id="vr"></div>
    <p class="hint">Got a receipt? Enter its number (RC-…) to confirm the payment is real.</p></section>`);
  $('#vf').onsubmit = e => { e.preventDefault(); location.hash = '#/verify?q=' + encodeURIComponent($('#vq').value.trim()); };
  if (!q) return;
  if (/^RC-/i.test(q)) { verifyReceipt(q); return; }

  let res = S.biz.filter(b => b.licenceNo === q.toUpperCase());
  if (!res.length && norm(q).length >= 2) res = S.biz.filter(b => norm(b.name).includes(norm(q))).slice(0, 8);
  $('#vr').innerHTML = res.length ? res.map(b => {
    const st = licStatus(b);
    const k = (STATUS[st] || [])[1];
    const icon = st === 'active' ? '✓' : st === 'expiring' ? '!' : ['expired', 'suspended', 'revoked'].includes(st) ? '✕' : '…';
    return `<div class="panel vres v-${k}">
      <div class="vicon">${icon}</div>
      <div class="vbody"><h3>${esc(b.name)}</h3><p class="muted">${sectorName(b.sector)} · ${esc(b.district)}</p>
      ${b.licenceNo ? `<p class="small"><span class="mono">${b.licenceNo}</span> · Grade ${b.grade} · ${st === 'expired' ? 'expired' : 'valid until'} ${fmtDate(b.expiresAt)}</p>` : `<p class="small muted">Not licensed yet: application in progress.</p>`}
      ${b.suspendedStatus ? `<p class="small warn-text">${b.suspendedStatus === 'revoked' ? 'Licence revoked' : 'Licence suspended'}: ${esc(b.suspendedReason || '')}</p>` : ''}</div>
      ${chip(st)}</div>`;
  }).join('')
    : `<div class="panel empty">No business found for <b>${esc(q)}</b>. If a business shows a licence that isn't listed here, it may be fake.</div>`;
}

// Receipt check: confirms a receipt number is real and what it paid for.
async function verifyReceipt(q) {
  $('#vr').innerHTML = '<div class="panel empty">Loading…</div>';
  const r = await rpc('check_receipt', { q }).catch(() => null);
  $('#vr').innerHTML = r ? `<div class="panel vres v-ok"><div class="vicon">✓</div>
      <div class="vbody"><h3>Receipt ${esc(r.receipt)} is genuine</h3>
      <p class="muted">${money(+r.amount)} · ${esc(r.method)} · ${fmtDate(new Date(r.paid_at).getTime())}</p>
      <p class="small">${r.for === 'licence' ? 'Licence fee' : 'Name reservation'} for <b>${esc(r.name)}</b> · <span class="mono">${esc(r.ref)}</span></p></div></div>`
    : `<div class="panel vres v-bad"><div class="vicon">✕</div><div class="vbody"><h3>Receipt not found</h3>
      <p class="muted">No payment has this receipt number. If someone showed you this receipt, it may be fake.</p></div></div>`;
}

// Business name check against the whole register (exact match blocked, similar names flagged).
async function checkName(n) {
  if (norm(n).length < 3) return null;
  const [r] = await rpc('name_check', { n }).catch(() => [null]);
  if (r && r.exact) return { ok: false, msg: `"${r.exact}" is already registered or reserved. Please choose another name.` };
  if (r && r.similar) return { ok: true, warn: true, msg: `Available. A similar name exists: "${r.similar}".` };
  return { ok: true, msg: 'This name is available.' };
}
