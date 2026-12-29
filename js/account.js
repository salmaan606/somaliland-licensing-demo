// Somaliland e-Business & Licensing demo: owner accounts.
// An owner signs in with their phone number and a one-time SMS code, then sees everything registered
// to that number on any device: names, applications, licences and receipts.

const DEMO_OWNER_PHONE = '063 400 0001';

function renderAccount() {
  if (isStaff()) {
    view(`<section class="wrap narrow"><div class="panel empty">Staff use their own app. <a href="#" id="asowner">Demo: view as a business owner →</a></div></section>`);
    $('#asowner').onclick = e => { e.preventDefault(); switchRole('owner', '/#/account'); };
    return;
  }
  ME.phone ? accountHome() : accountSignIn();
}

function accountSignIn() {
  view(`<section class="wrap">
    <div class="page-head"><span class="eyebrow">My account</span><h1>Sign in with your phone</h1>
    <p class="muted">Use the phone number on your application. We send a 6-digit code by SMS. No password to remember.</p></div>
    <div class="form-layout">
      <form class="panel form" id="sf" autocomplete="off">
        <label>Phone number<input name="phone" id="ph" required placeholder="063 4xx xxxx" inputmode="tel"></label>
        <div id="codebox" hidden>
          <label>6-digit code<input name="code" id="code" inputmode="numeric" maxlength="6" placeholder="••••••" autocomplete="one-time-code"></label>
          <p class="muted small">The code works for 5 minutes. <a href="#" id="resend">Send a new code</a></p>
        </div>
        <button class="btn primary lg block" id="sbtn">Send code</button>
        ${S.demoMode ? `<div class="note">Demo: try the example owner <a href="#" id="demoowner" class="mono">${DEMO_OWNER_PHONE}</a>. They have a licence due for renewal, an application waiting for payment, one waiting for evaluation and a reserved name.</div>` : ''}
      </form>
      <aside class="guide panel"><div class="eyebrow">Why sign in</div><ol>
        <li class="now"><span>1</span>See all your names, applications and licences in one place</li>
        <li><span>2</span>Pay and renew from any phone or computer</li>
        <li><span>3</span>Get back your receipts at any time</li></ol>
        <p class="muted small">Applications made for you at the municipality desk appear here too, as long as they used your number.</p></aside>
    </div></section>`);
  let sent = false;
  const send = async () => {
    const r = await act(() => rpc('request_otp', { p_phone: $('#ph').value }));
    sent = true;
    $('#codebox').hidden = false; $('#sbtn').textContent = 'Sign in'; $('#code').focus();
    if (r.demo_code) sms(r.phone, `Your sign-in code is ${r.demo_code}. It works for 5 minutes. Never share it.`);
  };
  if ($('#demoowner')) $('#demoowner').onclick = e => { e.preventDefault(); $('#ph').value = DEMO_OWNER_PHONE; };
  $('#resend').onclick = e => { e.preventDefault(); send().catch(() => {}); };
  $('#sf').onsubmit = async e => {
    e.preventDefault();
    if (!sent) { send().catch(() => {}); return; }
    let r;
    try { r = await act(() => rpc('verify_otp', { p_phone: $('#ph').value, p_code: $('#code').value })); } catch (err) { return; }
    ME.phone = r.phone;
    await loadData();
    toast(`Signed in as ${r.phone}.`);
    accountHome();
  };
}

function accountHome() {
  const biz = S.biz.filter(b => b.mine);
  const names = S.names || [];
  const owner = (biz.find(b => b.owner) || names.find(n => n.owner) || {}).owner || '';
  const lic = biz.filter(b => b.licenceNo);
  const apps = biz.filter(b => !b.licenceNo);
  const todo = [
    ...biz.filter(b => b.status === 'returned').map(b => ({ t: `Correct and send again: ${b.name}`, s: `${b.id} · ${b.returnReason || ''}`, h: `#/track/${b.id}`, k: 'bad' })),
    ...biz.filter(b => ['expired', 'expiring'].includes(licStatus(b))).map(b => ({ t: `Renew ${b.name}`, s: `${b.licenceNo} · ${licStatus(b) === 'expired' ? 'expired' : 'expires'} ${fmtDate(b.expiresAt)}`, h: `#/track/${b.id}`, k: 'bad' })),
    ...biz.filter(b => b.status === 'evaluated' && b.overrideStatus !== 'pending').map(b => ({ t: `Pay the licence fee for ${b.name}`, s: `Grade ${b.grade} · ${money(feeFor(b))}`, h: `#/track/${b.id}`, k: 'gold' })),
    ...names.filter(n => nameStatus(n) === 'unpaid').map(n => ({ t: `Pay to reserve ${n.name}`, s: `${n.id} · ${money(S.nameFee)}`, h: `#/name/${n.id}`, k: 'gold' })),
    ...names.filter(n => nameStatus(n) === 'reserved').map(n => ({ t: `Apply for a licence as ${n.name}`, s: `Name held until ${fmtDate(n.expiresAt)}`, h: `#/apply?res=${n.id}`, k: 'ok' })),
  ];
  const receipts = [
    ...biz.flatMap(b => (b.payments || []).map(p => ({ ...p, what: `Licence · ${b.name}` }))),
    ...names.filter(n => n.receipt).map(n => ({ receipt: n.receipt, amount: n.amount, at: n.paidAt, method: n.method, what: `Name reservation · ${n.name}` })),
  ].sort((a, b) => b.at - a.at);

  view(`<section class="wrap">
    <div class="page-head acct-head"><div><span class="eyebrow">My account</span><h1>${esc(owner || 'Welcome')}</h1>
      <p class="muted">Signed in with <b class="mono">${esc(ME.phone)}</b></p></div>
      <div class="btns"><a class="btn" href="#/name">Reserve a name</a><a class="btn primary" href="#/apply">Apply for a licence</a><button class="btn link" id="signout">Sign out</button></div></div>

    <div class="panel"><div class="card-h"><h3>To do</h3></div>
      ${todo.length ? `<div class="todo">${todo.map(x => `<a class="todo-item" href="${x.h}"><span class="chip ${x.k}"><i></i></span><div><b>${esc(x.t)}</b><small>${esc(x.s)}</small></div><span>→</span></a>`).join('')}</div>`
        : '<p class="muted">Nothing to do. Everything is paid up.</p>'}</div>

    <div class="grid-2">
      <div class="panel"><div class="card-h"><h3>Licences</h3></div>
        ${lic.length ? `<div class="table-wrap"><table class="tbl"><tbody>${lic.map(b => `<tr><td><b>${esc(b.name)}</b><small class="mono">${b.licenceNo}</small></td><td>${chip(licStatus(b))}</td>
          <td class="r"><a class="btn sm" href="#/licence/${b.id}">Open</a></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No licences yet.</p>'}</div>
      <div class="panel"><div class="card-h"><h3>Applications</h3></div>
        ${apps.length ? `<div class="table-wrap"><table class="tbl"><tbody>${apps.map(b => `<tr><td><b>${esc(b.name)}</b><small class="mono">${b.id}</small></td><td>${chip(licStatus(b))}</td>
          <td class="r"><a class="btn sm" href="#/track/${b.id}">Open</a></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No open applications.</p>'}</div>
    </div>

    <div class="grid-2">
      <div class="panel"><div class="card-h"><h3>Reserved names</h3></div>
        ${names.length ? `<div class="table-wrap"><table class="tbl"><tbody>${names.map(n => `<tr><td><b>${esc(n.name)}</b><small class="mono">${n.id}</small></td><td>${nameChip(n)}</td>
          <td class="r"><a class="btn sm" href="#/name/${n.id}">Open</a></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No reserved names.</p>'}</div>
      <div class="panel"><div class="card-h"><h3>Receipts</h3></div>
        ${receipts.length ? `<div class="table-wrap"><table class="tbl"><tbody>${receipts.map(p => `<tr><td class="mono"><a href="#/receipt/${p.receipt}">${p.receipt}</a></td><td>${esc(p.what)}<small>${fmtDate(p.at)} · ${esc(p.method || '')}</small></td>
          <td class="r mono"><b>${money(p.amount)}</b></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No payments yet.</p>'}</div>
    </div>
    <div class="panel"><div class="card-h"><h3>Messages sent to you</h3><small class="muted">SMS to ${esc(ME.phone)}</small></div><div id="acsms"><p class="muted">Loading…</p></div></div>
    </section>`);
  ownerMessages($('#acsms'));
  $('#signout').onclick = async () => {
    await act(() => rpc('owner_sign_out'));
    ME.phone = null; await loadData(); accountSignIn();
  };
}
