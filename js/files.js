// SEBR: documents on an application. Photos are shrunk on the phone before upload (to about
// 200–400 KB) so they go through on slow mobile data. Files are private: they open through
// links that stop working after 5 minutes.

const DOC_KIND = { id_card: 'ID card', premises: 'Premises photo', evaluation: 'Evaluation photo', other: 'Other document' };

function shrinkImage(file, max = 1600, quality = 0.8) {
  if (!/^image\//.test(file.type) || file.type === 'image/gif') return Promise.resolve(file);
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(b => resolve(b && b.size < file.size ? new File([b], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file), 'image/jpeg', quality);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => resolve(file);
    img.src = URL.createObjectURL(file);
  });
}

async function uploadDoc(bizId, kind, file) {
  if (file.size > 15 * 1024 * 1024) throw new Error('File is too large (15 MB at most)');
  const f = await shrinkImage(file);
  if (f.size > 5 * 1024 * 1024) throw new Error('File is too large after shrinking (5 MB at most)');
  const ext = f.type === 'application/pdf' ? 'pdf' : f.type === 'image/png' ? 'png' : f.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${ME.id}/${bizId}/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const up = await sb.storage.from('documents').upload(path, f, { contentType: f.type, upsert: false });
  if (up.error) throw new Error(up.error.message);
  return rpc('attach_document', { p_business: bizId, p_kind: kind, p_path: path, p_name: file.name, p_size: f.size, p_mime: f.type });
}

// Upload several files; returns how many went through and the first error.
async function uploadDocs(bizId, items) {
  let ok = 0, err = null;
  for (const [kind, file] of items) {
    try { await uploadDoc(bizId, kind, file); ok++; } catch (e) { err = err || e; }
  }
  return { ok, err };
}

// Thumbnails of an application's documents, for staff and the owner.
async function docsPanel(el, bizId, opts = {}) {
  if (!el) return;
  el.innerHTML = `<div class="muted small">Loading documents…</div>`;
  const { data, error } = await sb.from('documents').select('*').eq('business_id', bizId).order('created_at');
  if (error) { el.innerHTML = `<div class="muted small">${esc(error.message)}</div>`; return; }
  if (!data.length) { el.innerHTML = opts.quiet ? '' : `<div class="muted small">No documents attached yet.</div>`; return; }
  const signed = await sb.storage.from('documents').createSignedUrls(data.map(d => d.path), 300);
  const url = {}; (signed.data || []).forEach(s => { if (s.signedUrl) url[s.path] = s.signedUrl; });
  el.innerHTML = `<div class="docs">${data.map(d => {
    const u = url[d.path];
    const thumb = d.mime === 'application/pdf' ? `<span class="doc-pdf">PDF</span>` : u ? `<img src="${u}" alt="" loading="lazy">` : `<span class="doc-pdf">—</span>`;
    return `<a class="doc" ${u ? `href="${u}" target="_blank" rel="noopener"` : ''}>${thumb}<b>${DOC_KIND[d.kind] || d.kind}</b>
      <small>${esc(d.uploaded_name || ROLES[d.uploaded_role]?.label || '')} · ${fmtDate(ms(d.created_at))}</small></a>`;
  }).join('')}</div><p class="hint">Links open for 5 minutes. Only staff and the business owner can see these files.</p>`;
}

function openDocs(bizId) {
  const b = findBiz(bizId);
  modal(`<div class="card-h"><div><h3>Documents</h3><p class="muted small">${esc(b ? b.name : bizId)} · <span class="mono">${esc(bizId)}</span></p></div>
    <button class="btn sm" onclick="closeModal()">Close</button></div><div id="mdocs"></div>`);
  docsPanel($('#mdocs'), bizId);
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-docs]');
  if (!t) return;
  e.preventDefault();
  openDocs(t.dataset.docs);
});
