// SEBR: real staff accounts. Email and password sign-in, access requests approved by the
// system admin, two-step sign-in with an authenticator app, and sign-out after 30 idle minutes.
// Demo visitors are anonymous accounts and keep one-click role switching.

const IDLE_MINUTES = 30;
const STAFF_LEVELS = ['evaluator', 'field_supervisor', 'muni_clerk', 'muni_officer', 'muni_director', 'ministry_officer', 'ministry_director'];
const OFFICES = ['Hargeisa Municipality', 'Ministry of Trade'];
const isReal = () => ME.anon === false;

// After sign-in: account details, and a pending request filed from the sign-up form.
async function loadAccount(session) {
  try {
    const a = await rpc('my_account');
    Object.assign(ME, { anon: a ? a.anonymous : true, staffStatus: a?.staff_status || null, aal2: !!a?.aal2, email: a?.email || session.user.email || null });
    if (!ME.anon && ME.role === 'owner' && !ME.staffStatus && session.user.user_metadata?.requested_role) {
      const p = await rpc('request_staff_access');
      ME.staffStatus = p?.staff_status || null;
    }
  } catch (e) { ME.anon = !!session.user.is_anonymous; }
}

// Header strip for real accounts in place of the demo role switcher.
function staffBar() {
  const bar = $('.demo-bar');
  if (!bar || $('#who-chip')) return;
  const el = document.createElement('span');
  el.id = 'who-chip';
  el.className = 'who-chip';
  const sec = APP !== 'registration' && isStaff() ? `<a href="#/security">Security</a>` : '';
  el.innerHTML = `Signed in as <b>${esc(ME.name || ME.email || '')}</b> · ${esc(ROLES[ME.role].label)} ${sec} <button type="button" id="signout">Sign out</button>`;
  bar.insertBefore(el, $('#reset'));
  $('#signout').onclick = staffSignOut;
  $('#reset')?.remove();
}

async function staffSignOut(reason) {
  await sb.auth.signOut().catch(() => {});
  location.href = '/login/' + (reason === 'idle' ? '#idle' : '');
}

// Real staff are signed out after 30 minutes without using the page.
function startIdleTimer() {
  if (!isReal() || !isStaff()) return;
  let last = Date.now();
  ['click', 'keydown', 'pointermove', 'scroll', 'touchstart'].forEach(ev => addEventListener(ev, () => { last = Date.now(); }, { passive: true }));
  setInterval(() => { if (Date.now() - last > IDLE_MINUTES * 60000) staffSignOut('idle'); }, 30000);
}

// What a real account sees in an app it may not use yet.
function accountGate() {
  const msg = {
    pending: ['Waiting for approval', 'Your request for staff access has been sent. The system admin will check it and set your level. You can close this page.'],
    declined: ['Request not approved', 'The system admin did not approve this request. Contact your office if you think this is a mistake.'],
    disabled: ['Account switched off', 'This staff account has been switched off by the system admin. Its history is kept.'],
  }[ME.staffStatus] || ['No staff access', 'This account has no staff level yet.'];
  return `<p class="muted">${msg[1]}</p><p class="small muted">${esc(ME.email || '')}</p>
    <div class="btns"><button class="btn" onclick="staffSignOut()">Sign out</button></div>`.replace('<p', `<h2>${msg[0]}</h2><p`);
}

// ---------- Security page: two-step sign-in ----------
async function renderSecurity() {
  if (!isReal()) {
    view(`<section class="wrap narrow"><div class="page-head"><span class="eyebrow">Security</span><h1>Two-step sign-in</h1></div>
      <div class="panel"><p class="muted">Demo visitors use a temporary account with no password, so there is nothing to protect here.</p>
      <p class="muted">Real staff sign in with email and password, then a 6-digit code from an authenticator app on their phone. Directors and the system admin can't suspend licences, change fees or change staff levels without it.</p>
      <a class="btn" href="/login/">Go to staff sign-in</a></div></section>`);
    return;
  }
  view(`<section class="wrap narrow"><div class="page-head"><span class="eyebrow">Security</span><h1>Two-step sign-in</h1>
    <p class="muted">After your password, you also enter a 6-digit code from an authenticator app (such as Google Authenticator or Microsoft Authenticator). Someone who learns your password still can't sign in.</p></div>
    <div class="panel" id="sec"><div class="spinner"></div></div></section>`);
  const { data, error } = await sb.auth.mfa.listFactors();
  if (error) { $('#sec').innerHTML = `<p>${esc(error.message)}</p>`; return; }
  const on = (data.totp || []).filter(f => f.status === 'verified');
  if (on.length) {
    $('#sec').innerHTML = `<p><span class="chip ok"><i></i>On</span> Two-step sign-in is on for <b>${esc(ME.email)}</b>.</p>
      <p class="muted small">Sensitive actions (suspending licences, changing fees, changing staff levels) are allowed only after signing in with your code.</p>
      <div class="btns"><button class="btn" id="mfaoff">Turn off</button></div>`;
    $('#mfaoff').onclick = async () => {
      if (!confirm('Turn off two-step sign-in? You will not be able to do sensitive actions until you turn it on again.')) return;
      const r = await sb.auth.mfa.unenroll({ factorId: on[0].id });
      if (r.error) { toast(`<b>Not saved.</b> ${esc(r.error.message)}`); return; }
      toast('Two-step sign-in is off.'); renderSecurity();
    };
    return;
  }
  $('#sec').innerHTML = `<p><span class="chip warn"><i></i>Off</span> Two-step sign-in is off.</p>
    <div class="btns"><button class="btn primary" id="mfaon">Turn on two-step sign-in</button></div>`;
  $('#mfaon').onclick = async () => {
    // Clear any half-finished setup first.
    for (const f of (data.all || []).filter(f => f.status !== 'verified')) await sb.auth.mfa.unenroll({ factorId: f.id }).catch(() => {});
    const r = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'SEBR ' + new Date().toISOString().slice(0, 16) });
    if (r.error) { toast(`<b>Not saved.</b> ${esc(r.error.message)}`); return; }
    $('#sec').innerHTML = `<ol class="steps-list">
        <li>Open your authenticator app and scan this code.</li></ol>
      <div class="mfa-qr"><img src="${r.data.totp.qr_code}" alt="QR code for the authenticator app" width="180" height="180"></div>
      <p class="muted small">Can't scan? Type this key in the app: <code class="mono">${esc(r.data.totp.secret)}</code></p>
      <ol class="steps-list" start="2"><li>Enter the 6-digit code the app shows.</li></ol>
      <label>6-digit code<input id="mfacode" inputmode="numeric" maxlength="6" autocomplete="one-time-code"></label>
      <div class="btns"><button class="btn primary" id="mfaver">Confirm</button></div>`;
    $('#mfaver').onclick = async () => {
      const v = await sb.auth.mfa.challengeAndVerify({ factorId: r.data.id, code: $('#mfacode').value.trim() });
      if (v.error) { toast(`<b>Not saved.</b> ${esc(v.error.message)}`); return; }
      toast('Two-step sign-in is on.'); ME.aal2 = true; renderSecurity();
    };
  };
}

// ---------- Sign-in page helpers ----------
// After the password: ask for the authenticator code if this account has one.
async function needsCode() {
  const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  return data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
}
async function verifyCode(code) {
  const { data, error } = await sb.auth.mfa.listFactors();
  if (error) throw error;
  const f = (data.totp || []).find(x => x.status === 'verified');
  if (!f) return;
  const v = await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code });
  if (v.error) throw v.error;
}

function requestAccessForm() {
  return `<form class="panel form login-form" id="rf" hidden>
    <span class="eyebrow">New staff</span><h1>Ask for staff access</h1>
    <p class="muted">Use your work email. After you confirm your email, the system admin checks your request and sets your level. Until then the account can't see anything.</p>
    <label>Full name<input name="full_name" required minlength="3" maxlength="80" autocomplete="name"></label>
    <label>Office<select name="office">${OFFICES.map(o => `<option>${o}</option>`).join('')}</select></label>
    <label>Your job<select name="requested_role">${STAFF_LEVELS.map(r => `<option value="${r}">${ROLES[r].label}</option>`).join('')}</select></label>
    <label>Work email<input type="email" name="email" required autocomplete="username"></label>
    <label>Password (at least 10 characters)<input type="password" name="password" required minlength="10" autocomplete="new-password"></label>
    <label>Password again<input type="password" name="password2" required minlength="10" autocomplete="new-password"></label>
    <button class="btn primary lg block">Send request</button>
    <p class="hint" id="rmsg"><a href="#" id="toLogin">I already have an account</a></p>
  </form>`;
}

function wireLoginPage() {
  const go = async () => {
    await ensureSession();
    if (isReal() && !isStaff()) { $('#lf').innerHTML = accountGate(); $('#lf').hidden = false; $('#rf').hidden = true; return; }
    location.href = APP_PATH[ROLES[ME.role].app];
  };
  if (location.hash === '#idle') $('#lmsg').textContent = 'You were signed out after 30 minutes without activity.';
  $('#lf').insertAdjacentHTML('afterend', requestAccessForm());
  $('#lmsg').insertAdjacentHTML('afterend', `<p class="hint"><a href="#" id="toReq">New staff? Ask for access</a></p>`);
  $('#toReq').onclick = e => { e.preventDefault(); $('#lf').hidden = true; $('#rf').hidden = false; };
  $('#toLogin').onclick = e => { e.preventDefault(); $('#rf').hidden = true; $('#lf').hidden = false; };

  $('#lf').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (f.code) {
      try { await verifyCode(f.code.trim()); } catch (err) { $('#lmsg').textContent = err.message; return; }
      return go();
    }
    $('#lmsg').textContent = 'Signing in…';
    const { error } = await sb.auth.signInWithPassword({ email: f.email, password: f.password });
    if (error) { $('#lmsg').textContent = error.message; return; }
    if (await needsCode()) {
      $('#lf').querySelectorAll('label').forEach(l => l.hidden = true);
      $('#lf button').insertAdjacentHTML('beforebegin', `<label>Code from your authenticator app<input name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" required></label>`);
      $('#lf [name=email]').required = false; $('#lf [name=password]').required = false;
      $('#lmsg').textContent = 'Enter the 6-digit code from your authenticator app.';
      $('#lf [name=code]').focus();
      return;
    }
    go();
  };

  $('#rf').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (f.password !== f.password2) { $('#rmsg').textContent = 'The two passwords are not the same.'; return; }
    $('#rmsg').textContent = 'Sending…';
    const { data, error } = await sb.auth.signUp({ email: f.email, password: f.password,
      options: { emailRedirectTo: location.origin + '/login/', data: { full_name: f.full_name, office: f.office, requested_role: f.requested_role } } });
    if (error) { $('#rmsg').textContent = error.message; return; }
    if (data.session) return go();
    $('#rf').innerHTML = `<span class="eyebrow">New staff</span><h1>Check your email</h1>
      <p class="muted">We sent a link to <b>${esc(f.email)}</b>. Open it to confirm your email, then sign in here. The system admin will then approve your access.</p>`;
  };
}

// ---------- Staff tab (system admin) ----------
async function adStaff() {
  $('#am').innerHTML = adHead('Staff and levels', 'New staff ask for access at the sign-in page. The system admin approves each one and sets what they can see and do.') +
    `<div id="stfx"><div class="panel"><div class="spinner"></div></div></div>`;
  let d;
  try { d = await rpc('staff_directory'); } catch (e) { $('#stfx').innerHTML = `<div class="panel">${esc(e.message)}</div>`; return; }
  const staff = d.staff || [];
  const wait = staff.filter(s => s.staff_status === 'pending');
  const active = staff.filter(s => s.role !== 'owner');
  const off = staff.filter(s => s.staff_status === 'disabled');
  const lvl = (sel, cur) => `<select ${sel}>${Object.entries(ROLES).filter(([id]) => id !== 'owner').map(([id, r]) => `<option value="${id}" ${id === cur ? 'selected' : ''}>${r.label}</option>`).join('')}</select>`;
  const who = s => `<b>${esc(s.full_name || '—')}</b>${s.id === ME.id ? ' <span class="chip info"><i></i>You</span>' : ''}<small>${esc(s.email || '')}</small>`;
  $('#stfx').innerHTML = `
    <div class="kpi-row four">
      <div class="panel kpi"><small>Waiting for approval</small><b>${wait.length}</b></div>
      <div class="panel kpi"><small>Active staff</small><b>${active.length}</b></div>
      <div class="panel kpi"><small>With two-step sign-in</small><b>${active.filter(s => s.two_step).length} / ${active.length}</b></div>
      <div class="panel kpi"><small>Switched off</small><b>${off.length}</b></div>
    </div>
    <div class="panel"><div class="card-h"><h3>Waiting for approval</h3></div>
      ${wait.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Person</th><th>Office</th><th>Asked</th><th>Level to give</th><th></th></tr></thead><tbody>
        ${wait.map(s => `<tr><td>${who(s)}</td><td>${esc(s.office || '—')}</td><td>${ago(ms(s.requested_at))}</td>
          <td>${lvl(`data-lv="${s.id}"`, s.requested_role)}</td>
          <td class="r"><button class="btn sm primary" data-ok="${s.id}">Approve</button> <button class="btn sm" data-no="${s.id}">Decline</button></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">No requests waiting.</p>'}</div>
    <div class="panel"><div class="card-h"><h3>Staff accounts</h3></div>
      ${staff.filter(s => s.staff_status !== 'pending').length ? `<div class="table-wrap scroll tall"><table class="tbl"><thead><tr><th>Person</th><th>Office</th><th>Level</th><th>Two-step</th><th>Last sign-in</th><th></th></tr></thead><tbody>
        ${staff.filter(s => s.staff_status !== 'pending').map(s => `<tr><td>${who(s)}</td><td>${esc(s.office || '—')}</td>
          <td>${s.role === 'owner' ? `<span class="chip bad"><i></i>${s.staff_status === 'declined' ? 'Declined' : 'Switched off'}</span>` : lvl(`data-uid="${s.id}" ${s.id === ME.id ? 'disabled' : ''}`, s.role)}</td>
          <td>${s.two_step ? '<span class="chip ok"><i></i>On</span>' : '<span class="chip warn"><i></i>Off</span>'}</td>
          <td>${s.last_sign_in_at ? ago(ms(s.last_sign_in_at)) : '—'}</td>
          <td class="r">${s.id === ME.id ? '' : s.staff_status === 'disabled' ? `<button class="btn sm" data-on="${s.id}">Switch on</button>`
            : s.role !== 'owner' ? `<button class="btn sm" data-off="${s.id}">Switch off</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">No real staff accounts yet. Staff ask for access at the sign-in page.</p>'}</div>
    <p class="hint">${d.demo_visitors} demo visitors used a staff role in the last 30 days. They use temporary accounts that are not listed here and stop working when demo mode is off.</p>`;
  const done = async (p, msg) => { try { await act(p, msg); } catch (e) { return; } adStaff(); };
  $$('[data-ok]').forEach(b => b.onclick = () => done(() => rpc('decide_staff_request', { p_user: b.dataset.ok, p_role: $(`[data-lv="${b.dataset.ok}"]`).value }), 'Access approved.'));
  $$('[data-no]').forEach(b => b.onclick = () => done(() => rpc('decide_staff_request', { p_user: b.dataset.no, p_role: null }), 'Request declined.'));
  $$('[data-off]').forEach(b => b.onclick = () => { if (confirm('Switch off this staff account? It keeps its history but can no longer see or do anything.')) done(() => rpc('set_staff_active', { p_user: b.dataset.off, p_active: false }), 'Account switched off.'); });
  $$('[data-on]').forEach(b => b.onclick = () => done(() => rpc('set_staff_active', { p_user: b.dataset.on, p_active: true }), 'Account switched on.'));
  $$('[data-uid]').forEach(sel => sel.onchange = () => act(() => rpc('admin_set_role', { p_user: sel.dataset.uid, p_role: sel.value }), 'Level updated.'));
}
