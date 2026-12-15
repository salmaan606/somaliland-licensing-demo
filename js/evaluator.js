// Somaliland e-Business & Licensing demo: the evaluator & inspector phone app.

const ev = { who: EVALUATORS[0], tab: 'todo', district: DISTRICTS[1] };

function renderEvaluator(arg) {
  view(`<section class="wrap ev-layout">
    <aside class="ev-side">
      <span class="eyebrow">Evaluator & inspector app</span>
      <h1>What the field team sees</h1>
      <p class="muted">Runs on an ordinary Android phone and works offline. Every evaluation is saved with the checklist, photos, GPS location, date and the evaluator's name.</p>
      <ul class="ticks">
        <li>The same grading as today, now recorded</li>
        <li>The checklist suggests a grade; the evaluator decides, and has to give a reason when changing it</li>
        <li>On monthly visits, inspectors scan the QR plate and see at once if the licence has expired</li>
      </ul>
      <label class="who">Signed in as
        <select id="who">${EVALUATORS.map(e => `<option ${e === ev.who ? 'selected' : ''}>${e}</option>`).join('')}</select>
      </label>
    </aside>
    <div class="phone"><div class="phone-notch"></div><div class="phone-screen" id="ps"></div></div>
  </section>`);
  $('#who').onchange = e => { ev.who = e.target.value; arg ? evDetail(decodeURIComponent(arg)) : evHome(); };
  arg ? evDetail(decodeURIComponent(arg)) : evHome();
}

function evHeader(title, back) {
  return `<div class="ps-head">${back ? `<a href="${back}" class="ps-back">‹</a>` : '<div class="ps-logo">SL</div>'}
    <div><small>${esc(ev.who)}</small><b>${title}</b></div><span class="ps-sync" title="Synced">● Synced</span></div>`;
}

function evHome() {
  const todo = S.biz.filter(b => b.status === 'submitted');
  $('#ps').innerHTML = evHeader('Field app') + `
    <div class="ps-tabs">
      <button data-t="todo" class="${ev.tab === 'todo' ? 'on' : ''}">To evaluate (${todo.length})</button>
      <button data-t="visit" class="${ev.tab === 'visit' ? 'on' : ''}">Monthly visits</button>
    </div><div class="ps-body" id="pb"></div>`;
  $$('.ps-tabs button').forEach(b => b.onclick = () => { ev.tab = b.dataset.t; evHome(); });

  const pb = $('#pb');
  if (ev.tab === 'todo') {
    pb.innerHTML = todo.length ? todo.map(b => `<a class="ps-item" href="#/evaluator/${b.id}">
        <div><b>${esc(b.name)}</b><small>${sectorName(b.sector)} · ${esc(b.district)}</small><small>${esc(b.address)}</small></div>
        <span class="ps-when">${ago(b.createdAt)}</span></a>`).join('')
      : `<div class="ps-empty">All done. New applications appear here automatically.</div>`;
    return;
  }
  evRoute(pb);
}

function evRoute(pb) {
  const route = S.biz.filter(b => b.status === 'licensed' && b.district === ev.district);
  pb.innerHTML = `
    <label class="ps-label">Today's route
      <select id="dist">${DISTRICTS.map(d => `<option ${d === ev.district ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
    <button class="btn primary block scan-btn" id="scan">Scan licence QR</button>
    <div class="ps-sub">${route.length} licensed businesses in ${esc(ev.district)}</div>
    ${route.map(b => {
      const visited = b.visits.some(v => Date.now() - v.at < 30 * DAY);
      return `<button class="ps-item" data-id="${b.id}"><div><b>${esc(b.name)}</b><small>${esc(b.address)}</small></div>
        <span class="ps-when">${visited ? '✓ visited' : 'tap to check'}</span></button>`;
    }).join('')}`;
  $('#dist').onchange = e => { ev.district = e.target.value; evRoute(pb); };
  $('#scan').onclick = () => {
    if (!route.length) { toast('No licensed businesses on this route.'); return; }
    // Simulates the camera: picks a business on today's route, preferring an expired one to show the alert.
    const pickFrom = route.filter(b => licStatus(b) === 'expired');
    const b = (pickFrom.length ? pickFrom : route)[Math.floor(Math.random() * (pickFrom.length || route.length))];
    pb.innerHTML = `<div class="scanning"><div class="scan-frame"></div><p>Scanning…</p></div>`;
    setTimeout(() => evCheck(b), 900);
  };
  $$('.ps-item[data-id]', pb).forEach(el => el.onclick = () => evCheck(findBiz(el.dataset.id)));
}

function evCheck(b) {
  const st = licStatus(b);
  const bad = st === 'expired';
  const pb = $('#pb');
  pb.innerHTML = `
    <div class="check ${bad ? 'bad' : st === 'expiring' ? 'warn' : 'ok'}">
      <div class="check-ic">${bad ? '✕' : '✓'}</div>
      <b>${bad ? 'LICENCE EXPIRED' : st === 'expiring' ? 'VALID · EXPIRES SOON' : 'LICENCE VALID'}</b>
      <small>${bad ? 'Expired on' : 'Valid until'} ${fmtDate(b.expiresAt)}</small>
    </div>
    <div class="ps-card"><b>${esc(b.name)}</b><small>${b.licenceNo} · Grade ${b.grade} · ${sectorName(b.sector)}</small>
      <small>Owner: ${esc(b.owner)} · ${esc(b.phone)}</small>
      ${bad ? `<small class="warn-text">Unpaid annual fee: <b>${money(feeFor(b))}</b></small>` : ''}</div>
    ${bad ? `<button class="btn primary block" id="notice">Send payment notice by SMS</button>` : ''}
    <button class="btn ghost block" id="rec">Record visit</button>
    <button class="btn link block" id="back">‹ Back to route</button>`;
  const record = () => { b.visits.push({ at: Date.now(), by: ev.who, result: bad ? 'expired' : 'ok' }); save(); };
  if (bad) $('#notice').onclick = () => {
    record();
    sms(b.phone, `Your licence ${b.licenceNo} expired on ${fmtDate(b.expiresAt)}. Pay ${money(feeFor(b))} with Zaad or eDahab using ref ${b.id}.`);
    $('#back').click();
  };
  $('#rec').onclick = () => { record(); toast('Visit recorded with time, GPS location and inspector name.'); $('#back').click(); };
  $('#back').onclick = () => evRoute(pb);
}

function evDetail(id) {
  const b = findBiz(id);
  const ps = $('#ps');
  if (!b) { ps.innerHTML = evHeader('Not found', '#/evaluator') + `<div class="ps-body"><div class="ps-empty">No application ${esc(id)}.</div></div>`; return; }
  if (b.status !== 'submitted') {
    ps.innerHTML = evHeader('Evaluation', '#/evaluator') + `<div class="ps-body"><div class="ps-card"><b>${esc(b.name)}</b>
      <small>Already evaluated by ${esc(b.evaluator)} on ${fmtDate(b.evaluatedAt)}: grade ${b.grade}.</small></div>
      <a class="btn ghost block" href="#/track/${b.id}">See it as the owner →</a></div>`;
    return;
  }

  const ans = {};
  let finalGrade = null, suggested = null;
  ps.innerHTML = evHeader('Evaluate business', '#/evaluator') + `<div class="ps-body">
    <div class="ps-card"><b>${esc(b.name)}</b><small>${sectorName(b.sector)} · ${esc(b.district)}</small>
      <small>${esc(b.address)}</small><small>Owner: ${esc(b.owner)} · ${esc(b.phone)}</small>
      ${b.selfGrade ? `<small class="self">Owner's own estimate: grade ${b.selfGrade}</small>` : ''}</div>
    ${CHECKLIST.map(c => `<div class="q"><div class="q-t">${c.q}</div>
      <div class="seg" data-q="${c.id}">${c.opts.map((o, i) => `<button type="button" data-v="${i + 1}">${o}</button>`).join('')}</div></div>`).join('')}
    <div class="q"><div class="q-t">Photos of the premises</div>
      <label class="photo-btn"><input type="file" accept="image/*" capture="environment" id="ph" multiple hidden>+ Add photo</label>
      <div class="phs" id="phs"></div></div>
    <div class="gps">GPS recorded · 9.5624° N, 44.0650° E</div>
    <div class="suggest" id="sg">Answer all 4 questions to see the suggested grade.</div>
    <div class="q" id="ovr" hidden><div class="q-t">Final grade</div>
      <div class="seg grades" id="fg">${GRADES.map(g => `<button type="button" data-v="${g}">${g}</button>`).join('')}</div>
      <input id="why" placeholder="Reason for changing the suggested grade" hidden></div>
    <button class="btn primary block" id="sub" disabled>Submit evaluation</button></div>`;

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
    $('#sub').disabled = !done || (finalGrade !== suggested && !$('#why').value.trim());
  };
  $$('.seg[data-q]').forEach(seg => seg.onclick = e => {
    const btn = e.target.closest('button'); if (!btn) return;
    ans[seg.dataset.q] = +btn.dataset.v;
    $$('button', seg).forEach(x => x.classList.toggle('on', x === btn));
    update();
  });
  $('#fg').onclick = e => { const btn = e.target.closest('button'); if (!btn) return; finalGrade = btn.dataset.v; update(); };
  $('#why').oninput = update;
  $('#ph').onchange = e => {
    [...e.target.files].forEach(f => { const img = document.createElement('img'); img.src = URL.createObjectURL(f); $('#phs').appendChild(img); });
  };

  $('#sub').onclick = () => {
    Object.assign(b, {
      answers: { ...ans }, score: sum(Object.values(ans), x => x), suggested, grade: finalGrade,
      overrideReason: finalGrade !== suggested ? $('#why').value.trim() : null,
      evaluator: ev.who, evaluatedAt: Date.now(), status: 'evaluated', photos: $$('#phs img').length,
    });
    save();
    sms(b.phone, `"${b.name}" has been graded ${b.grade}. Annual licence fee: ${money(feeFor(b))}. Pay with Zaad or eDahab using ref ${b.id}.`);
    ps.innerHTML = evHeader('Evaluation submitted', '#/evaluator') + `<div class="ps-body">
      <div class="check ok"><div class="check-ic">✓</div><b>SUBMITTED</b><small>Grade ${b.grade} · owner notified by SMS</small></div>
      <a class="btn primary block" href="#/track/${b.id}">See it as the owner (pay) →</a>
      <a class="btn ghost block" href="#/evaluator">Back to list</a></div>`;
  };
}
