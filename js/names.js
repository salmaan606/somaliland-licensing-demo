// Somaliland e-Business & Licensing demo: business name reservation.
// An owner checks a name, reserves it, pays the reservation fee and the name is held for 30 days.
// Applying for a licence with the reference uses the name.

const NAME_STATUS = {
  unpaid: ['Awaiting payment', 'gold'], reserved: ['Reserved', 'ok'], used: ['Used for a licence', 'info'],
  expired: ['Expired', 'bad'], cancelled: ['Cancelled', 'bad'],
};
function nameStatus(r) { return r.status === 'reserved' && r.expiresAt && r.expiresAt < Date.now() ? 'expired' : r.status; }
function nameChip(r) { const [t, k] = NAME_STATUS[nameStatus(r)] || [r.status, 'info']; return `<span class="chip ${k}"><i></i>${t}</span>`; }
function findName(q) { q = (q || '').trim().toUpperCase(); return (S.names || []).find(r => r.id === q); }
const isDeskRole = () => can('muni_clerk', 'muni_officer', 'muni_director');

function nameGuide(current) {
  const s = ['Check the name', 'Reserve it', 'Pay the fee', 'Held for 30 days'];
  return `<aside class="guide panel"><div class="eyebrow">Step by step</div><ol>${s.map((x, i) =>
    `<li class="${i < current ? 'done' : i === current ? 'now' : ''}"><span>${i + 1}</span>${x}</li>`).join('')}</ol>
    <p class="muted small">Reservation fee: <b>${money(S.nameFee)}</b>. Use the name for your licence application within 30 days.</p></aside>`;
}

function renderName(arg) {
  const r = arg ? findName(decodeURIComponent(arg)) : null;
  if (arg && !r) { view(`<section class="wrap narrow"><div class="panel empty">No reservation found for <b>${esc(decodeURIComponent(arg))}</b>.</div></section>`); return; }
  if (r) { renderNameDetail(r); return; }
  const mine = (S.names || []).filter(x => isStaff() || x.mine !== false);
  view(`<section class="wrap">
    <div class="page-head"><span class="eyebrow">Business name</span><h1>Reserve a business name</h1>
    <p class="muted">Check that your name is free and hold it for 30 days while you prepare your licence application.</p></div>
    <div class="form-layout">
      <div>
        <form class="panel form" id="nf" autocomplete="off">
          <label>Business name<input name="name" id="bn" required placeholder="e.g. Iftin Bakery"><span class="namecheck" id="nc"></span></label>
          <div class="grid2">
            <label>Owner's full name<input name="owner" required></label>
            <label>Phone (Zaad / eDahab)<input name="phone" required placeholder="063 4xx xxxx" value="${!isStaff() && ME.phone ? esc(ME.phone) : ''}"></label>
          </div>
          <div class="note">The name check is free. Reserving costs <b>${money(S.nameFee)}</b>, and the name is held for 30 days once paid.</div>
          <button class="btn primary lg block">Reserve this name</button>
        </form>
        ${!isStaff() && mine.length ? `<div class="panel"><div class="card-h"><h3>Your reserved names</h3></div>
          <div class="table-wrap"><table class="tbl"><thead><tr><th>Reference</th><th>Name</th><th>Status</th><th>Held until</th><th></th></tr></thead><tbody>
          ${mine.map(x => `<tr><td class="mono">${x.id}</td><td><b>${esc(x.name)}</b></td><td>${nameChip(x)}</td><td>${x.expiresAt ? fmtDate(x.expiresAt) : '—'}</td>
            <td class="r"><a class="btn sm" href="#/name/${x.id}">Open</a></td></tr>`).join('')}
          </tbody></table></div></div>` : ''}
      </div>
      ${nameGuide(0)}
    </div></section>`);

  const bn = $('#bn'), nc = $('#nc');
  let timer;
  bn.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const c = await checkName(bn.value);
      nc.className = 'namecheck ' + (!c ? '' : !c.ok ? 'bad' : c.warn ? 'warn' : 'ok');
      nc.textContent = c ? c.msg : '';
    }, 250);
  };
  $('#nf').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const c = await checkName(f.name);
    if (c && !c.ok) { nc.className = 'namecheck bad'; nc.textContent = c.msg; bn.focus(); return; }
    const btn = $('#nf button.primary'); btn.disabled = true;
    let id;
    try { id = await act(() => rpc('reserve_name', { p_name: f.name, p_owner: f.owner, p_phone: f.phone })); }
    catch (err) { btn.disabled = false; return; }
    await loadData();
    location.hash = '#/name/' + id;
  };
}

function renderNameDetail(r) {
  const st = nameStatus(r);
  let action = '';
  if (st === 'unpaid') action = `<div class="panel pay">
      <h3>Pay the reservation fee</h3>
      <div class="pay-sum"><div><small>Name</small><b>${esc(r.name)}</b></div><div class="amount"><small>Reservation fee</small><b>${money(S.nameFee)}</b></div></div>
      <div class="methods">${['Zaad', 'eDahab', ...(isDeskRole() ? ['Cash at desk'] : [])].map((m, i) =>
        `<label class="method"><input type="radio" name="pm" value="${m}" ${i === 0 ? 'checked' : ''}><span>${m}</span></label>`).join('')}</div>
      <label>Phone number<input id="pp" value="${esc(r.phone || '')}" placeholder="063 4xx xxxx"></label>
      <button class="btn primary lg block" id="paybtn">Pay ${money(S.nameFee)}</button>
      <p class="hint center">Demo only: no real payment is made.</p>
      <button class="btn link block" id="cancel">Cancel this reservation</button>
    </div>`;
  else if (st === 'reserved') action = `<div class="panel note-card ok">This name is held for you until <b>${fmtDate(r.expiresAt)}</b>. Nobody else can register or reserve it until then.
      <div class="btns"><a class="btn primary" href="#/apply?res=${r.id}">Apply for a licence with this name →</a></div>
      ${canExtend(r) ? `<button class="btn" id="extend">Extend by 30 days (once)</button>` : r.extendedAt ? `<p class="muted small">Extended once already.</p>` : ''}
      <button class="btn link" id="cancel">Cancel this reservation</button></div>`;
  else if (st === 'used') action = `<div class="panel note-card ok">This name was used for licence application <a class="mono" href="#/track/${r.businessId}">${r.businessId}</a>.</div>`;
  else if (st === 'expired') action = `<div class="panel note-card">The 30 days have passed and the name is free again. You can reserve it again if nobody else has.
      <div class="btns"><a class="btn" href="#/name">Reserve a name</a></div></div>`;
  else action = `<div class="panel note-card">This reservation was cancelled.</div>`;

  const steps = [
    ['Name reserved', r.createdAt, true],
    ['Fee paid' + (r.amount ? ` · ${money(r.amount)}` : ''), r.paidAt, !!r.paidAt],
    ['Held until' + (r.expiresAt ? ` ${fmtDate(r.expiresAt)}` : ''), null, !!r.paidAt],
    ['Used for a licence application', null, st === 'used'],
  ];
  view(`<section class="wrap">
    <div class="page-head"><span class="eyebrow">Business name</span><h1>${esc(r.name)}</h1>
    <p class="muted">Reference <span class="mono">${r.id}</span>${r.receipt ? ` · Receipt <span class="mono">${r.receipt}</span>` : ''}</p></div>
    <div class="form-layout">
      <div>
        <div class="panel"><div class="card-h"><div><h3>${esc(r.name)}</h3><p class="muted small">${esc(r.owner || '')}</p></div>${nameChip(r)}</div>
          <ol class="timeline">${steps.map(s => `<li class="${s[2] ? 'done' : ''}"><b>${s[0]}</b>${s[2] && s[1] ? `<small>${fmtDate(s[1])}</small>` : ''}</li>`).join('')}</ol></div>
        ${action}
      </div>
      ${nameGuide({ unpaid: 2, reserved: 3, used: 4 }[st] ?? 1)}
    </div></section>`);

  if ($('#paybtn')) $('#paybtn').onclick = () => payName(r);
  if ($('#extend')) $('#extend').onclick = () => extendName(r);
  if ($('#cancel')) $('#cancel').onclick = async () => {
    if (!confirm('Cancel this name reservation? The fee is not refunded.')) return;
    await act(() => rpc('cancel_reservation', { p_id: r.id }), 'Reservation cancelled.');
    await refresh();
  };
}

function payName(r) {
  const method = ($('input[name=pm]:checked') || {}).value || 'Zaad';
  const phone = $('#pp').value.trim() || r.phone || '';
  const cash = method === 'Cash at desk';
  modal(`<div class="spinner"></div><h3>${cash ? 'Recording cash payment…' : 'Payment request sent'}</h3>
    <p class="muted">${cash ? 'The desk officer confirms the cash and the system issues a digital receipt.' : `Approve the ${money(S.nameFee)} payment on ${esc(phone)} (${method}).`}</p>`);
  setTimeout(async () => {
    let p;
    try { p = await rpc('pay_reservation', { p_id: r.id, p_method: method }); }
    catch (err) { modal(`<h3>Payment not made</h3><p class="muted">${esc(err.message)}</p><button class="btn block" onclick="closeModal()">Close</button>`); return; }
    await loadData();
    const until = fmtDate(new Date(p.expires_at).getTime());
    modal(`<div class="done-ic">✓</div><h3>Name reserved</h3>
      <p class="muted">Receipt <b class="mono">${p.receipt}</b> · ${money(+p.amount)} via ${method}</p>
      <p class="muted small">"${esc(p.name)}" is held until ${until}.</p>
      <a class="btn primary block" href="#/apply?res=${p.id}" onclick="closeModal()">Apply for a licence with this name →</a>
      <a class="btn block" href="#/receipt/${p.receipt}" onclick="closeModal()">Receipt</a>
      <button class="btn block" onclick="closeModal(); route()">Close</button>`);
    sms(phone || 'owner', `"${p.name}" is reserved until ${until}. Ref ${p.id}, receipt ${p.receipt}.`);
  }, 1400);
}

// Management: every reservation.
function adNames(d) {
  const all = S.names || [];
  const by = s => all.filter(r => nameStatus(r) === s);
  const fees = sum(all.filter(r => r.amount), r => r.amount);
  $('#am').innerHTML = adHead('Names', 'Business names reserved before a licence application. A paid name is held for 30 days.',
    `<div class="btns"><button class="btn" id="nexp">Export CSV</button>${isDeskRole() ? `<a class="btn primary" href="#/name">+ Reserve for a walk-in</a>` : ''}</div>`) + `
    <div class="kpi-row four">
      <div class="panel kpi"><small>Reserved now</small><b>${by('reserved').length}</b><span class="muted small">held for 30 days</span></div>
      <div class="panel kpi"><small>Awaiting payment</small><b class="gold">${by('unpaid').length}</b><span class="muted small">not held until paid</span></div>
      <div class="panel kpi"><small>Used for a licence</small><b>${by('used').length}</b><span class="muted small">became applications</span></div>
      <div class="panel kpi"><small>Reservation fees</small><b class="gold">${money(fees)}</b><span class="muted small">${money(S.nameFee)} each</span></div>
    </div>
    <div class="panel"><div class="card-h"><h3>All reservations</h3><input id="nq" placeholder="Search name, owner or reference"></div>
      <div class="table-wrap scroll tall"><table class="tbl"><thead><tr><th>Reference</th><th>Name</th><th>Owner</th><th>Status</th><th>Paid</th><th>Held until</th><th></th></tr></thead><tbody id="nb"></tbody></table></div></div>`;
  const rows = q => all.filter(r => !q || norm(r.name + r.owner + r.id).includes(norm(q))).map(r => `<tr>
      <td class="mono">${r.id}</td><td><b>${esc(r.name)}</b>${r.byDesk ? '<small>At the desk</small>' : ''}</td><td>${esc(r.owner)}<small>${esc(r.phone)}</small></td>
      <td>${nameChip(r)}</td><td>${r.paidAt ? `${money(r.amount)} · ${r.method}` : '—'}</td><td>${r.expiresAt ? fmtDate(r.expiresAt) : '—'}</td>
      <td class="r">${r.businessId ? `<a class="btn sm" href="#/track/${r.businessId}">${r.businessId}</a>` : isDeskRole() && nameStatus(r) === 'unpaid' ? `<a class="btn sm" href="#/name/${r.id}">Take payment</a>` : ''}</td></tr>`).join('')
    || '<tr><td colspan="7" class="muted">Nothing here.</td></tr>';
  $('#nb').innerHTML = rows('');
  $('#nexp').onclick = exportNames;
  $('#nq').oninput = e => { $('#nb').innerHTML = rows(e.target.value); };
}
