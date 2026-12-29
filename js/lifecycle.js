// SEBR: the full life of a licence. Sending an application back for corrections, refusing it,
// changing address, transferring to a new owner, closing a business and extending a name.

const CHANGE_KIND = { address: 'Change of address', transfer: 'Transfer to a new owner' };
const canDesk = () => can('muni_clerk', 'muni_officer', 'muni_director');
const canDecide = () => can('muni_officer', 'muni_director');

// A small form in a modal that asks for a reason (or other fields) and runs fn with the values.
function askModal(title, hint, fields, okLabel, fn) {
  modal(`<h3>${title}</h3>${hint ? `<p class="muted small">${hint}</p>` : ''}
    <form id="askf">${fields}
      <div class="row2"><button class="btn primary">${okLabel}</button><button type="button" class="btn" onclick="closeModal()">Cancel</button></div></form>`);
  $('#askf').onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    const btn = $('#askf button.primary'); btn.disabled = true;
    try { await fn(v); } catch (err) { btn.disabled = false; return; }
    closeModal(); await refresh();
  };
}
const reasonField = (label = 'Reason (the owner sees this)', ph = '') =>
  `<label>${label}<textarea name="reason" rows="3" required minlength="10" placeholder="${ph}"></textarea></label>`;

function sendBack(id) {
  const b = findBiz(id);
  askModal(`Send ${esc(b ? b.name : id)} back to the owner`, 'The owner gets an SMS with your reason, corrects the application and sends it again. It keeps its number.',
    reasonField('What needs to be corrected (at least 10 characters)', 'e.g. The address is not clear. Add the street name.'), 'Send back',
    v => act(() => rpc('return_application', { p_id: id, p_reason: v.reason }), 'Sent back to the owner.').then(() => b && sms(b.phone, `${b.id}: please correct your application. ${v.reason}`)));
}
function refuse(id) {
  const b = findBiz(id);
  askModal(`Refuse ${esc(b ? b.name : id)}`, 'This ends the application. Use it only when the business can\'t be licensed. The reason is shown to the owner and kept in the audit log.',
    reasonField('Reason for refusing (at least 10 characters)'), 'Refuse application',
    v => act(() => rpc('reject_application', { p_id: id, p_reason: v.reason }), 'Application refused.'));
}
document.addEventListener('click', e => {
  const s = e.target.closest('[data-sendback]'), r = e.target.closest('[data-refuse]');
  if (s) { e.preventDefault(); sendBack(s.dataset.sendback); }
  if (r) { e.preventDefault(); refuse(r.dataset.refuse); }
});

// ---------- On the owner's tracking page ----------
function lifecycleAction(b, st) {
  if (st === 'returned') return `<div class="panel note-card warn"><b>Sent back for corrections</b>
    ${b.returnReason ? `<p>“${esc(b.returnReason)}”</p>` : '<p class="muted">Sign in with your phone to see what needs to be corrected.</p>'}
    ${b.returnReason ? `<form class="form" id="fixf">
      <div class="grid2"><label>Owner's full name<input name="owner" required value="${esc(b.owner || '')}"></label>
        <label>Business type<select name="sector">${SECTORS.map(s => `<option value="${s.id}" ${s.id === b.sector ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label></div>
      <div class="grid2"><label>District<select name="district">${DISTRICTS.map(x => `<option ${x === b.district ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label>Address or landmark<input name="address" required value="${esc(b.address || '')}"></label></div>
      <label class="file-in">Add a document (optional)<input type="file" name="doc" accept="image/*,application/pdf"></label>
      <button class="btn primary">Send the corrected application</button></form>` : ''}</div>`;
  if (st === 'rejected') return `<div class="panel note-card"><b>Application refused</b>${b.returnReason ? `<p>“${esc(b.returnReason)}”</p>` : ''}
    <p class="muted small">Contact the municipality office if you want to discuss this decision.</p></div>`;
  if (st === 'closed') return `<div class="panel note-card"><b>Business closed</b>${b.suspendedReason ? `<p class="muted">${esc(b.suspendedReason)}</p>` : ''}</div>`;
  return null;
}

function ownerTools(b) {
  const st = licStatus(b);
  if (!b.licenceNo || b.byRef || !['active', 'expiring', 'expired'].includes(st) || (isStaff() && !canDesk())) return '';
  return `<div class="panel"><div class="card-h"><h3>Change this licence</h3></div><div id="chgnow"></div>
    <div class="btns"><button class="btn" data-chg="address">Change address</button><button class="btn" data-chg="transfer">Transfer to a new owner</button>
    <button class="btn link" id="closebiz">Close this business</button></div></div>`;
}

async function wireLifecycle(b) {
  if ($('#fixf')) $('#fixf').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const btn = $('#fixf button'); btn.disabled = true;
    try {
      await act(() => rpc('resubmit_application', { p_id: b.id, p_owner: f.owner, p_sector: f.sector, p_district: f.district, p_address: f.address }), 'Corrected application sent.');
      const file = $('#fixf [name=doc]').files[0];
      if (file) await uploadDocs(b.id, [['other', file]]);
    } catch (err) { btn.disabled = false; return; }
    await refresh();
  };
  if (!$('#chgnow')) return;
  const { data } = await sb.from('change_requests').select('*').eq('business_id', b.id).order('created_at', { ascending: false }).limit(3);
  const pend = (data || []).find(c => c.status === 'pending');
  $('#chgnow').innerHTML = (data || []).map(c => `<p class="small"><span class="chip ${c.status === 'approved' ? 'ok' : c.status === 'rejected' ? 'bad' : 'warn'}"><i></i>${{ pending: 'Waiting', approved: 'Approved', rejected: 'Not approved' }[c.status]}</span>
    ${CHANGE_KIND[c.kind]} · <span class="mono">${c.id}</span>${c.decision_note ? ` · ${esc(c.decision_note)}` : ''}</p>`).join('');
  $$('[data-chg]').forEach(x => { x.disabled = !!pend; x.onclick = () => {
    if (x.dataset.chg === 'address') askModal('Change of address', 'An officer checks and approves the new address. The licence number stays the same.',
      `<label>District<select name="district">${DISTRICTS.map(d => `<option ${d === b.district ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
       <label>New address or landmark<input name="address" required minlength="3"></label>`, 'Send request',
      v => act(() => rpc('request_change', { p_id: b.id, p_kind: 'address', p_values: v }), 'Change request sent.'));
    else askModal('Transfer to a new owner', 'The new owner then signs in with their own phone number. An officer approves the transfer.',
      `<label>New owner's full name<input name="owner_name" required minlength="3"></label>
       <label>New owner's phone<input name="phone" required placeholder="063 4xx xxxx"></label>`, 'Send request',
      v => act(() => rpc('request_change', { p_id: b.id, p_kind: 'transfer', p_values: v }), 'Change request sent.'));
  }; });
  $('#closebiz').onclick = () => askModal(`Close ${esc(b.name)}`, 'The licence ends today and the public check will show the business as closed. This can\'t be undone online.',
    `<label>Why are you closing? <input name="reason" required minlength="3" placeholder="e.g. Moving to Berbera"></label>`, 'Close business',
    v => act(() => rpc('close_business', { p_id: b.id, p_reason: v.reason }), 'Business closed.'));
}

// ---------- Management: change requests ----------
async function changesPanel(el) {
  if (!el) return;
  const { data, error } = await sb.from('change_requests').select('*').order('created_at', { ascending: false }).limit(30);
  if (error || !data.length) { el.innerHTML = ''; return; }
  const pend = data.filter(c => c.status === 'pending');
  const vals = (c, v) => c.kind === 'address' ? `${esc(v.address)}, ${esc(v.district)}` : `${esc(v.owner_name)} · ${esc(v.phone)}`;
  el.innerHTML = `<div class="panel"><div class="card-h"><h3>Change requests</h3><span class="muted small">${pend.length} waiting</span></div>
    <div class="table-wrap"><table class="tbl"><thead><tr><th>Ref</th><th>Business</th><th>Change</th><th>From</th><th>To</th><th>Status</th><th></th></tr></thead><tbody>
    ${data.slice(0, 12).map(c => { const b = findBiz(c.business_id); return `<tr><td class="mono">${c.id}</td><td><b>${esc(b ? b.name : c.business_id)}</b><small>${b?.licenceNo || ''}</small></td>
      <td>${CHANGE_KIND[c.kind]}</td><td class="small">${vals(c, c.old_values)}</td><td class="small"><b>${vals(c, c.new_values)}</b></td>
      <td><span class="chip ${c.status === 'approved' ? 'ok' : c.status === 'rejected' ? 'bad' : 'warn'}"><i></i>${{ pending: 'Waiting', approved: 'Approved', rejected: 'Not approved' }[c.status]}</span></td>
      <td class="r">${c.status === 'pending' && canDecide() ? `<button class="btn sm primary" data-chok="${c.id}">Approve</button> <button class="btn sm" data-chno="${c.id}">Reject</button>` : ''}</td></tr>`; }).join('')}
    </tbody></table></div></div>`;
  $$('[data-chok]').forEach(x => x.onclick = async () => { try { await act(() => rpc('decide_change', { p_req: x.dataset.chok, p_approve: true }), 'Change approved.'); } catch (e) { return; } await refresh(); });
  $$('[data-chno]').forEach(x => x.onclick = () => askModal('Reject this change', '', reasonField(), 'Reject',
    v => act(() => rpc('decide_change', { p_req: x.dataset.chno, p_approve: false, p_note: v.reason }), 'Change rejected.')));
}

// ---------- Name reservation: extend once ----------
function canExtend(r) {
  return nameStatus(r) === 'reserved' && !r.extendedAt && r.expiresAt - Date.now() < 10 * DAY;
}
async function extendName(r) {
  if (!confirm('Extend this reservation by 30 days? A name can be extended only once.')) return;
  try { await act(() => rpc('extend_reservation', { p_id: r.id }), 'Reservation extended by 30 days.'); } catch (e) { return; }
  await refresh();
}
