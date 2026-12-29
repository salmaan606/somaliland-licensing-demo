// Somaliland e-Business & Licensing demo: the evaluator's phone app.

// Field App: evaluators and field supervisors. Phone-first and works offline:
// changes made without signal are queued on the phone and sent when it reconnects.

const ev = { tab: null };
const FIELD_TABS = {
  evaluator: [['todo', 'To evaluate'], ['done', 'Done']],
  field_supervisor: [['todo', 'To evaluate'], ['review', 'Review'], ['done', 'Done']],
};
const who = () => ME.name || ROLES[ME.role].label;

// ---- Offline queue ----
const Q_KEY = 'sl-field-queue', CACHE_KEY = 'sl-field-cache';
const fieldQueue = () => { try { return JSON.parse(localStorage.getItem(Q_KEY)) || []; } catch (e) { return []; } };
const setQueue = q => localStorage.setItem(Q_KEY, JSON.stringify(q));
const isNetErr = e => !navigator.onLine || /fetch|network|load failed/i.test(e.message || '');
function cacheField() { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ S, ME, at: Date.now() })); } catch (e) {} }

// Sends now if online; otherwise keeps it on the phone. Returns { queued: true } when kept.
async function fieldSend(fn, args) {
  if (navigator.onLine) {
    try { return await rpc(fn, args); } catch (e) { if (!isNetErr(e)) throw e; }
  }
  setQueue([...fieldQueue(), { fn, args, at: Date.now() }]);
  syncBadge();
  return { queued: true };
}
async function flushQueue() {
  let q = fieldQueue();
  if (!q.length || !navigator.onLine) return;
  let sent = 0;
  while (q.length) {
    try { await rpc(q[0].fn, q[0].args); sent++; }
    catch (e) { if (isNetErr(e)) break; toast(`<b>One change was refused:</b> ${esc(e.message)}`); }
    q = q.slice(1); setQueue(q);
  }
  syncBadge();
  if (sent) { toast(`${sent} change${sent > 1 ? 's' : ''} synced.`); await loadData(); cacheField(); route(); }
}
function syncBadge() {
  const el = $('.ps-sync'); if (!el) return;
  const n = fieldQueue().length;
  el.className = 'ps-sync ' + (n ? 'wait' : navigator.onLine ? '' : 'off');
  el.textContent = n ? `● ${n} to sync` : navigator.onLine ? '● Synced' : '● Offline';
}
window.addEventListener('online', () => { syncBadge(); flushQueue(); });
window.addEventListener('offline', syncBadge);

function renderEvaluator(arg) {
  cacheField();
  const desc = {
    evaluator: 'Grade new businesses with the checklist. The checklist suggests a grade; you decide, and give a reason when you change it.',
    field_supervisor: 'Assign applications to evaluators and review every grade that differs from the checklist.',
  }[ME.role];
  view(`<section class="wrap ev-layout field-app">
    <aside class="ev-side">
      <span class="eyebrow">Field App · ${esc(ROLES[ME.role].label)}</span>
      <h1>${esc(who())}</h1>
      <p class="muted">${desc}</p>
      <ul class="ticks">
        <li>Works offline: changes are kept on the phone and sent when signal returns</li>
        <li>Every evaluation saves the checklist, photos, GPS, time and your name</li>
        <li>Install it: open this page on the phone and choose "Add to Home screen"</li>
      </ul>
    </aside>
    <div class="phone"><div class="phone-notch"></div><div class="phone-screen" id="ps"></div></div>
  </section>`);
  arg ? evDetail(decodeURIComponent(arg)) : evHome();
  syncBadge();
}

function evHeader(title, back) {
  return `<div class="ps-head">${back ? `<a href="${back}" class="ps-back">‹</a>` : '<div class="ps-logo">SL</div>'}
    <div><small>${esc(who())}</small><b>${title}</b></div><span class="ps-sync">● Synced</span></div>`;
}

function evHome() {
  const tabs = FIELD_TABS[ME.role];
  if (!tabs.some(t => t[0] === ev.tab)) ev.tab = tabs[0][0];
  const todo = S.biz.filter(b => b.status === 'submitted')
    .sort((a, b) => (b.assignedTo === ME.name) - (a.assignedTo === ME.name) || a.createdAt - b.createdAt);
  const pending = S.biz.filter(b => b.overrideStatus === 'pending');
  const count = { todo: todo.length, review: pending.length };
  $('#ps').innerHTML = evHeader('Field App') + `
    <div class="ps-tabs">${tabs.map(([t, l]) => `<button data-t="${t}" class="${ev.tab === t ? 'on' : ''}">${l}${count[t] != null ? ` (${count[t]})` : ''}</button>`).join('')}</div>
    <div class="ps-body" id="pb"></div>`;
  $$('.ps-tabs button').forEach(b => b.onclick = () => { ev.tab = b.dataset.t; evHome(); syncBadge(); });
  syncBadge();

  const pb = $('#pb');
  if (ev.tab === 'todo') {
    pb.innerHTML = todo.length ? todo.map(b => `<a class="ps-item" href="#/evaluator/${b.id}">
        <div><b>${esc(b.name)}</b><small>${sectorName(b.sector)} · ${esc(b.district)}</small><small>${esc(b.address)}</small>
        ${b.assignedTo ? `<small class="${b.assignedTo === ME.name ? 'mine' : ''}">Assigned: ${esc(b.assignedTo)}</small>` : ''}</div>
        <span class="ps-when">${ago(b.createdAt)}</span></a>`).join('')
      : `<div class="ps-empty">All done. New applications appear here automatically.</div>`;
    return;
  }
  if (ev.tab === 'review') { evReview(pb, todo, pending); return; }
  evDone(pb);
}

// Supervisor: grade changes to review, and applications to assign.
function evReview(pb, todo, pending) {
  pb.innerHTML = `<div class="ps-sub">Grade changes to review (${pending.length})</div>
    ${pending.map(b => `<div class="ps-card"><b>${esc(b.name)}</b>
      <small>${tf('graded-suggested', { who: esc(b.evaluator), grade: b.grade, suggested: b.suggested, score: b.score })}</small>
      <small class="self">Reason: ${esc(b.overrideReason)}</small>
      ${b.evaluatedBy === ME.id && b.evaluatedRole === ME.role ? '<small class="warn-text">You graded this yourself, so another supervisor must review it.</small>'
        : `<div class="row2"><button class="btn sm primary" data-acc="${b.id}">Accept ${b.grade}</button><button class="btn sm" data-rej="${b.id}">Use ${b.suggested}</button></div>`}</div>`).join('')
      || '<div class="ps-empty">No grade changes waiting.</div>'}
    <div class="ps-sub">Assign applications (${todo.length})</div>
    ${todo.map(b => `<div class="ps-card"><b>${esc(b.name)}</b><small>${esc(b.district)} · ${esc(b.address)}</small>
      <select data-asg="${b.id}"><option value="">Unassigned</option>${EVALUATORS.map(e => `<option ${e === b.assignedTo ? 'selected' : ''}>${e}</option>`).join('')}</select></div>`).join('')
      || '<div class="ps-empty">Nothing to assign.</div>'}`;
  const review = async (id, accept) => {
    const r = await act(() => fieldSend('review_override', { p_id: id, p_accept: accept }), accept ? 'Grade accepted. Owner notified by SMS.' : 'Changed back to the suggested grade.');
    const b = findBiz(id);
    if (r.queued) { b.overrideStatus = accept ? 'accepted' : 'rejected'; if (!accept) b.grade = b.suggested; cacheField(); evHome(); }
    else { await loadData(); cacheField(); evHome(); }
  };
  $$('[data-acc]', pb).forEach(x => x.onclick = () => review(x.dataset.acc, true));
  $$('[data-rej]', pb).forEach(x => x.onclick = () => review(x.dataset.rej, false));
  $$('[data-asg]', pb).forEach(x => x.onchange = async () => {
    await act(() => fieldSend('assign_evaluation', { p_id: x.dataset.asg, p_evaluator: x.value || null }), x.value ? `Assigned to ${x.value}.` : 'Unassigned.');
    findBiz(x.dataset.asg).assignedTo = x.value || null; cacheField();
  });
}

// Recent evaluations: your own, or everyone's for the supervisor.
function evDone(pb) {
  const mine = ME.role === 'evaluator';
  const done = S.biz.filter(b => b.evaluatedAt && (!mine || b.evaluator === ME.name)).sort((a, b) => b.evaluatedAt - a.evaluatedAt).slice(0, 40);
  pb.innerHTML = `<div class="ps-sub">${mine ? 'Your recent evaluations' : 'Recent evaluations'}</div>` + (done.map(b => `<div class="ps-item">
      <div><b>${esc(b.name)}</b><small>${sectorName(b.sector)} · ${esc(b.district)}</small>${mine ? '' : `<small>${esc(b.evaluator)}</small>`}</div>
      <span class="ps-when">${gradeTag(b.grade)} ${ago(b.evaluatedAt)}</span></div>`).join('')
    || '<div class="ps-empty">No evaluations yet.</div>');
}

function evDetail(id) {
  const b = findBiz(id);
  const ps = $('#ps');
  if (!b) { ps.innerHTML = evHeader('Not found', '#/evaluator') + `<div class="ps-body"><div class="ps-empty">No application ${esc(id)}.</div></div>`; return; }
  if (b.status !== 'submitted') {
    ps.innerHTML = evHeader('Evaluation', '#/evaluator') + `<div class="ps-body"><div class="ps-card"><b>${esc(b.name)}</b>
      <small>Already evaluated by ${esc(b.evaluator)} on ${fmtDate(b.evaluatedAt)}: grade ${b.grade}.</small></div>
      <button class="btn ghost block" data-switch="owner" data-to="/#/track/${b.id}">Demo: see it as the owner →</button></div>`;
    return;
  }

  const ans = {};
  let finalGrade = null, suggested = null;
  ps.innerHTML = evHeader('Evaluate business', '#/evaluator') + `<div class="ps-body">
    <div class="ps-card"><b>${esc(b.name)}</b><small>${sectorName(b.sector)} · ${esc(b.district)}</small>
      <small>${esc(b.address)}</small><small>Owner: ${esc(b.owner)} · ${esc(b.phone)}</small>
      <div id="evdocs"></div></div>
    ${CHECKLIST.map(c => `<div class="q"><div class="q-t">${c.q}</div>
      <div class="seg" data-q="${c.id}">${c.opts.map((o, i) => `<button type="button" data-v="${i + 1}">${o}</button>`).join('')}</div></div>`).join('')}
    <div class="q"><div class="q-t">Photos of the premises</div>
      <label class="photo-btn"><input type="file" accept="image/*" capture="environment" id="ph" multiple hidden>+ Add photo</label>
      <div class="phs" id="phs"></div></div>
    <div class="gps" id="gps">Getting GPS location…</div>
    <div class="suggest" id="sg">Answer all 4 questions to see the suggested grade.</div>
    <div class="q" id="ovr" hidden><div class="q-t">Final grade</div>
      <div class="seg grades" id="fg">${GRADES.map(g => `<button type="button" data-v="${g}">${g}</button>`).join('')}</div>
      <input id="why" placeholder="Reason for changing the suggested grade (at least 10 characters)" hidden></div>
    <button class="btn primary block" id="sub" disabled>Submit evaluation</button>
    <button class="btn ghost block" data-sendback="${b.id}">Send back to the owner for corrections</button></div>`;

  const update = () => {
    const done = Object.keys(ans).length === CHECKLIST.length;
    if (done) {
      const score = sum(Object.values(ans), x => x);
      suggested = gradeFromScore(score);
      if (!finalGrade) finalGrade = suggested;
      $('#sg').innerHTML = `Checklist score <b>${score}/16</b> → suggested grade ${gradeTag(suggested)} <span class="muted">· fee ${money(S.fees[b.sector][finalGrade])}/yr</span>`;
      $('#ovr').hidden = false;
      $$('#fg button').forEach(x => x.classList.toggle('on', x.dataset.v === finalGrade));
      $('#why').hidden = finalGrade === suggested;
    }
    $('#sub').disabled = !done || (finalGrade !== suggested && $('#why').value.trim().length < 10);
  };
  $$('.seg[data-q]').forEach(seg => seg.onclick = e => {
    const btn = e.target.closest('button'); if (!btn) return;
    ans[seg.dataset.q] = +btn.dataset.v;
    $$('button', seg).forEach(x => x.classList.toggle('on', x === btn));
    update();
  });
  $('#fg').onclick = e => { const btn = e.target.closest('button'); if (!btn) return; finalGrade = btn.dataset.v; update(); };
  $('#why').oninput = update;
  let gps = null;
  const fallback = () => { gps = { lat: 9.5624, lng: 44.065, approx: true }; $('#gps').textContent = 'GPS (demo location) · 9.5624° N, 44.0650° E'; };
  if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => {
    gps = { lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5), acc: Math.round(p.coords.accuracy) };
    $('#gps').textContent = `GPS recorded · ${gps.lat}, ${gps.lng} (±${gps.acc} m)`;
  }, fallback, { timeout: 6000 }); else fallback();
  const photos = [];
  if (navigator.onLine) docsPanel($('#evdocs'), b.id, { quiet: true });
  $('#ph').onchange = e => {
    [...e.target.files].forEach(f => { photos.push(f); const img = document.createElement('img'); img.src = URL.createObjectURL(f); $('#phs').appendChild(img); });
  };

  $('#sub').onclick = async () => {
    $('#sub').disabled = true;
    const changed = finalGrade !== suggested;
    const args = { p_id: b.id, p_answers: { ...ans }, p_grade: finalGrade, p_reason: changed ? $('#why').value.trim() : null,
      p_gps: gps, p_photos: $$('#phs img').length };
    let r;
    try { r = await act(() => fieldSend('record_evaluation', args)); } catch (e) { $('#sub').disabled = false; return; }
    if (!r.queued && photos.length) uploadDocs(b.id, photos.map(f => ['evaluation', f])).then(u => { if (u.err) toast(`<b>${u.ok} of ${photos.length} photos sent.</b> ${esc(u.err.message)}`); });
    Object.assign(b, { answers: args.p_answers, score: sum(Object.values(ans), x => x), suggested, grade: finalGrade,
      overrideReason: args.p_reason, overrideStatus: changed ? 'pending' : null, evaluator: who(), evaluatedAt: Date.now(), status: 'evaluated' });
    cacheField();
    if (!r.queued && !changed) sms(b.phone, `"${b.name}" has been graded ${b.grade}. Annual licence fee: ${money(feeFor(b))}. Pay with Zaad or eDahab using ref ${b.id}.`);
    ps.innerHTML = evHeader('Evaluation submitted', '#/evaluator') + `<div class="ps-body">
      <div class="check ${r.queued ? 'warn' : 'ok'}"><div class="check-ic">${r.queued ? '↻' : '✓'}</div><b>${r.queued ? 'SAVED ON PHONE' : 'SUBMITTED'}</b>
        <small>${r.queued ? 'Sends automatically when you are back online' : changed ? `Grade ${b.grade} · sent to the supervisor because it differs from ${suggested}` : `Grade ${b.grade} · owner notified by SMS`}</small></div>
      ${changed ? `<button class="btn primary block" data-switch="field_supervisor" data-to="/field/#/evaluator">Demo: review it as the supervisor →</button>`
        : `<button class="btn primary block" data-switch="owner" data-to="/#/track/${b.id}">Demo: see it as the owner (pay) →</button>`}
      <a class="btn ghost block" href="#/evaluator">Back to list</a></div>`;
    syncBadge();
  };
}
