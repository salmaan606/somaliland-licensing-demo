// Demo helpers: one-click role switching across the three apps. Remove this file for production.

const ROLE_INFO = {
  owner: 'Apply, track, pay and print your licence',
  evaluator: 'Grade new businesses with the checklist',
  inspector: 'Monthly visits and QR licence checks',
  field_supervisor: 'Assign work and review grade changes',
  muni_clerk: 'Desk: enter applications, take cash',
  muni_officer: 'Applications, renewals, reminders',
  muni_director: 'Everything, plus fee settings',
  ministry_officer: 'Read-only figures and register',
  ministry_director: 'Figures, plus the revenue split',
  admin: 'Adds staff and sets their level',
};
const APP_INFO = {
  registration: ['Registration', 'For the public and business owners'],
  field: ['Field App', 'For evaluators and inspectors, on a phone'],
  manage: ['Management', 'For the municipality and the ministry'],
};

// Role tiles grouped by app. Clicking one switches role and opens that app.
function roleTiles(onlyApp) {
  const apps = onlyApp ? [onlyApp] : ['registration', 'field', 'manage'];
  return `<div class="role-groups">${apps.map(app => `<div class="role-group">
    <div class="rg-h"><b>${APP_INFO[app][0]}</b><small>${APP_INFO[app][1]}</small></div>
    <div class="role-tiles">${Object.entries(ROLES).filter(([, r]) => r.app === app).map(([id, r]) =>
      `<button type="button" class="role-tile ${id === ME.role ? 'on' : ''}" data-switch="${id}">
        <b>${r.label}</b><small>${ROLE_INFO[id]}</small>${id === ME.role ? '<i>Current</i>' : ''}</button>`).join('')}</div></div>`).join('')}</div>`;
}

function openSwitcher() {
  modal(`<div class="switcher"><div class="card-h"><div><h3>Switch role</h3>
    <p class="muted small">Demo accounts: one click signs in as that role and opens its app. No passwords.</p></div>
    <button class="btn sm" onclick="closeModal()">Close</button></div>${roleTiles()}
    <p class="hint">Real staff accounts sign in at <a href="/login/">the sign-in page</a>.</p></div>`);
  $('#modal').classList.add('wide');
}

// Adds "Viewing as …  Switch role" to the yellow demo bar.
function demoBar() {
  const bar = $('.demo-bar');
  if (!bar || $('#who-chip')) return;
  const el = document.createElement('span');
  el.id = 'who-chip';
  el.className = 'who-chip';
  el.innerHTML = `Viewing as <b>${esc(ROLES[ME.role].label)}</b>${ME.name ? ` · ${esc(ME.name)}` : ''} <button type="button" id="switch">Switch role</button>`;
  bar.insertBefore(el, $('#reset'));
  $('#switch').onclick = openSwitcher;
}

// Any element with data-switch="role" (and optional data-to="url") switches role on click.
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-switch]');
  if (!t) return;
  e.preventDefault();
  t.disabled = true;
  try { await switchRole(t.dataset.switch, t.dataset.to); }
  catch (err) { toast(`<b>Couldn't switch.</b> ${esc(err.message)}`); t.disabled = false; }
});
