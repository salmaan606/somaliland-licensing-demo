// SEBR: SMS message log. The database writes every text message itself, in Somali and English.
// Staff see all of them in Management > Messages; owners see their own in My account.

const SMS_KIND = {
  'application.received': 'Application received', 'application.graded': 'Grade and fee',
  'application.returned': 'Sent back for corrections', 'application.resubmitted': 'Corrected application received',
  'application.rejected': 'Application refused', 'licence.issued': 'Licence issued', 'licence.renewed': 'Licence renewed',
  'licence.reminder': 'Renewal reminder', 'licence.suspended': 'Licence suspended', 'licence.revoked': 'Licence revoked',
  'licence.closed': 'Business closed', 'licence.restored': 'Licence valid again', 'business.transferred': 'Ownership transferred',
  'name.reserved': 'Name reserved', 'name.extended': 'Reservation extended', 'signin.code': 'Sign-in code',
  'change.approved': 'Change approved', 'change.rejected': 'Change refused',
};
const SMS_STATUS = { demo: ['Recorded (demo)', 'info'], queued: ['Waiting to send', 'warn'], sent: ['Delivered', 'ok'], failed: ['Failed', 'bad'] };
const smsWhen = t => { const d = new Date(t); return `${fmtDate(d.getTime())} ${d.toTimeString().slice(0, 5)}`; };
const smsBody = m => `<div class="sms-body" data-no-tr><div>${esc(LANG === 'so' ? m.body_so : m.body_en)}</div>
  <small class="muted">${esc(LANG === 'so' ? m.body_en : m.body_so)}</small></div>`;
const smsChip = s => { const [t, k] = SMS_STATUS[s] || [s, 'info']; return `<span class="chip ${k}"><i></i>${t}</span>`; };

async function adMessages() {
  $('#am').innerHTML = adHead('Messages', 'Every SMS the system sends, written by the database in Somali and English. Sign-in codes are never stored.') +
    '<div id="smsx"><div class="panel muted">Loading…</div></div>';
  let r;
  try { r = await rpc('sms_log', { p_limit: 300 }); } catch (e) { $('#smsx').innerHTML = `<div class="panel">${esc(e.message)}</div>`; return; }
  const canSwitch = can('muni_director', 'admin');
  const live = r.mode === 'live';
  $('#smsx').innerHTML = `<div class="kpi-row four">
      <div class="panel kpi"><small>Sent today</small><b>${r.today}</b><span class="muted small">all message types</span></div>
      <div class="panel kpi"><small>This month</small><b>${r.month}</b><span class="muted small">about $${(r.month * 0.01).toFixed(2)} at 1¢ a message</span></div>
      <div class="panel kpi ${r.failed ? 'alert bad' : ''}"><small>Failed</small><b>${r.failed}</b><span class="muted small">to send again</span></div>
      <div class="panel kpi"><small>SMS gateway</small><b>${live ? 'Live' : 'Demo'}</b><span class="muted small">${live ? 'Messages are queued for the provider' : 'Recorded here, not sent to phones'}</span></div>
    </div>
    ${canSwitch ? `<div class="panel note-card"><b>Gateway switch.</b> In <b>Demo</b> messages are only recorded. In <b>Live</b> they are queued for the SMS provider (Telesom or Somtel, once a contract is signed).
      <div class="btns" style="margin-top:10px"><button class="btn ${live ? '' : 'primary'}" data-smsmode="demo">Demo</button><button class="btn ${live ? 'primary' : ''}" data-smsmode="live">Live</button></div></div>` : ''}
    <div class="panel"><div class="card-h"><h3>Latest messages</h3><input id="smsq" placeholder="Search phone, reference or text"></div>
    <div class="table-wrap scroll tall"><table class="tbl"><thead><tr><th>When</th><th>To</th><th>Type</th><th>Message</th><th>Status</th></tr></thead><tbody id="smsb"></tbody></table></div></div>`;
  const row = m => `<tr><td class="mono small">${smsWhen(m.created_at)}</td>
    <td class="mono small">${esc(m.phone)}<small>${esc(m.business_id || m.reservation_id || '')}</small></td>
    <td><b>${SMS_KIND[m.kind] || esc(m.kind)}</b></td><td class="small">${smsBody(m)}</td><td>${smsChip(m.status)}</td></tr>`;
  const draw = q => { $('#smsb').innerHTML = r.rows.filter(m => !q || norm(JSON.stringify(m) + (SMS_KIND[m.kind] || '')).includes(norm(q))).map(row).join('')
    || '<tr><td colspan="5" class="muted">Nothing here.</td></tr>'; };
  draw('');
  $('#smsq').oninput = e => draw(e.target.value);
  $$('[data-smsmode]').forEach(b => b.onclick = async () => {
    if (b.dataset.smsmode === r.mode) return;
    await act(() => rpc('set_sms_mode', { p_mode: b.dataset.smsmode }), b.dataset.smsmode === 'live' ? 'Gateway set to Live.' : 'Gateway set to Demo.');
    adMessages();
  });
}

// Owner: messages sent to my phone (RLS returns only mine).
async function ownerMessages(el) {
  if (!el) return;
  const { data, error } = await sb.from('sms_outbox').select('created_at, kind, body_so, body_en, status, business_id, reservation_id')
    .order('created_at', { ascending: false }).limit(30);
  if (error) { el.innerHTML = `<p class="muted">${esc(error.message)}</p>`; return; }
  el.innerHTML = data.length ? `<div class="sms-list">${data.map(m => `<div class="sms-item"><div class="sms-meta"><b>${SMS_KIND[m.kind] || esc(m.kind)}</b>
      <small class="mono">${smsWhen(m.created_at)}</small></div>${smsBody(m)}</div>`).join('')}</div>`
    : '<p class="muted">No messages yet.</p>';
}
