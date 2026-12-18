/* Admin portal part 2: topic-wise question pool, plan, bulk upload */
const P = { a: null, qs: [], mode: 'even', filter: '', bulk: [] };

PAGE_HOOKS.pool = async () => { if (!G.assessments.length) { await loadAssessments(); fillAssessSelects(); } if ($('#poolSel').value) loadPool(); };
$('#poolSel').onchange = loadPool;

async function loadPool() {
  const id = $('#poolSel').value;
  if (!id) { $('#poolBody').innerHTML = '<div class="empty">Choose an assessment to manage its question pool.</div>'; return; }
  $('#poolBody').innerHTML = '<div class="empty"><span class="spinner"></span> Loading…</div>';
  try {
    const [a, qs] = await Promise.all([api('adminGetAssessment', T, id), api('adminListQuestions', T, id)]);
    if (!a.success) throw new Error(a.message);
    P.a = a.assessment; P.qs = qs; P.mode = Object.keys(P.a.quota || {}).length ? 'exact' : 'even'; P.bulk = [];
    renderPool();
  } catch (e) { $('#poolBody').innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }
}

function renderPool() {
  const a = P.a, topics = a.topics;
  $('#poolBody').innerHTML = `
  <div class="card"><h3>🎯 What each student receives</h3>
    <p class="muted small mb">Questions are drawn <b>randomly per student</b> from every topic's pool, so no two students get the same paper.</p>
    <div class="tabs"><div class="t ${P.mode === 'even' ? 'active' : ''}" data-act="planMode" data-m="even">Even split across topics</div><div class="t ${P.mode === 'exact' ? 'active' : ''}" data-act="planMode" data-m="exact">Exact count per topic</div></div>
    <div id="planEven" class="${P.mode === 'even' ? '' : 'hidden'}"><div class="field" style="max-width:300px"><label>Total questions per student (0 = whole pool)</label><input type="number" id="planTotal" min="0" value="${a.perStudent}"></div></div>
    <div class="table-wrap"><table class="compact"><thead><tr><th>Topic</th><th>In pool</th><th class="planExactCol ${P.mode === 'exact' ? '' : 'hidden'}">Per student</th><th>Topic actions</th></tr></thead><tbody>` +
    (topics.length ? topics.map(t => `<tr><td><b>${esc(t.topic)}</b></td><td>${t.count}</td><td class="planExactCol ${P.mode === 'exact' ? '' : 'hidden'}"><input type="number" class="planQ" data-topic="${esc(t.topic)}" min="0" max="${t.count}" value="${(a.quota || {})[t.topic] || ''}" style="width:90px" placeholder="0"></td>
      <td class="nowrap"><button class="btn small ghost" data-act="renameTopic" data-t="${esc(t.topic)}">Rename</button> <button class="btn small danger" data-act="delTopic" data-t="${esc(t.topic)}">Delete topic</button></td></tr>`).join('') : '<tr><td colspan="4" class="empty">No questions yet — add some below.</td></tr>') +
    `</tbody></table></div>
    <div class="msg info mt" id="planPreview"></div>
    <button class="btn" id="planSave">💾 Save plan</button></div>

  <div class="card"><div class="flex-between"><h3 style="margin:0" id="qFormHead">➕ Add a question</h3><button class="btn small ghost" data-act="qFormClear">Clear form</button></div>
    <input type="hidden" id="q-id">
    <div class="form-grid mt">
      <div class="field"><label>Topic *</label><input id="q-topic" list="dlTopic" placeholder="e.g. Aptitude"><datalist id="dlTopic">${topics.map(t => `<option>${esc(t.topic)}</option>`).join('')}</datalist></div>
      <div class="field"><label>Marks</label><input type="number" id="q-marks" value="1" min="0.25" step="0.25"></div>
      <div class="field"><label>Difficulty</label><select id="q-diff"><option>EASY</option><option selected>MEDIUM</option><option>HARD</option></select></div>
      <div class="field"><label>Correct option *</label><select id="q-correct"><option>A</option><option>B</option><option>C</option><option>D</option></select></div>
    </div>
    <div class="field"><label>Question * <span class="muted">(supports $LaTeX$ and | table | rows |)</span></label><textarea id="q-text" rows="3"></textarea></div>
    <div class="form-grid"><div class="field"><label>Option A *</label><input id="q-a"></div><div class="field"><label>Option B *</label><input id="q-b"></div><div class="field"><label>Option C</label><input id="q-c"></div><div class="field"><label>Option D</label><input id="q-d"></div></div>
    <div class="form-grid"><div class="field"><label>Explanation (shown with answer key)</label><input id="q-exp"></div>
      <div class="field"><label>Image URL</label><input id="q-img" placeholder="https://…"><input type="file" id="q-file" accept="image/*" style="margin-top:6px"><div class="hint">Or upload (max 2 MB) — stored in your Google Drive.</div></div></div>
    <div class="flex flex-wrap"><button class="btn" id="qSave">Save question</button><button class="btn outline" data-act="qPreview">👁 Preview</button></div>
    <div id="qPrev" class="impact-card mt hidden"></div>
  </div>

  <div class="card"><h3>📥 Bulk upload (topic-wise)</h3>
    <p class="muted small mb">Upload a CSV / Excel file or paste rows. Columns: <b>Topic, Question, OptionA, OptionB, OptionC, OptionD, Correct, Marks, Difficulty, Explanation, ImageURL</b>. Put <b>every topic's questions in the same file</b> — the Topic column groups them into pools.</p>
    <div class="flex flex-wrap mb"><button class="btn outline small" data-act="tplCsv">⬇ Download template</button></div>
    <input type="file" id="bFile" accept=".csv,.txt,.xlsx,.xls"><textarea id="bPaste" rows="4" class="mt" placeholder="Paste rows copied from Excel / Sheets here…"></textarea>
    <div class="flex flex-wrap mt"><button class="btn ghost" id="bParse">🔎 Preview</button><button class="btn success hidden" id="bImport">⬆ Import</button></div>
    <div id="bPrev" class="mt"></div></div>

  <div class="card"><div class="flex-between mb"><h3 style="margin:0">📚 Questions <span class="muted small">(${P.qs.length})</span></h3>
    <div class="flex flex-wrap"><select id="qfTopic" style="width:auto"><option value="">All topics</option>${topics.map(t => `<option ${P.filter === t.topic ? 'selected' : ''}>${esc(t.topic)}</option>`).join('')}</select>
    <button class="btn small outline" data-act="copyFrom">⧉ Copy questions from another assessment</button></div></div>
    <div id="qList"></div></div>`;
  renderQList(); updatePlanPreview();
  $('#qfTopic').onchange = e => { P.filter = e.target.value; renderQList(); };
  $('#planSave').onclick = savePlan;
  $('#qSave').onclick = saveQuestion;
  $('#bFile').onchange = async e => { try { const rows = await readFileRows(e.target.files[0]); P.bulk = rows; previewBulk(); } catch (err) { toast(err.message, 'error'); } };
  $('#bParse').onclick = () => { if ($('#bPaste').value.trim()) P.bulk = parseCsv($('#bPaste').value); previewBulk(); };
  $('#bImport').onclick = importBulk;
  $('#q-file').onchange = uploadImage;
  $('#planTotal') && ($('#planTotal').oninput = updatePlanPreview);
  $$('.planQ').forEach(i => i.oninput = updatePlanPreview);
  typeset($('#poolBody'));
}

/* ---------- plan ---------- */
function planQuota() { const q = {}; $$('.planQ').forEach(i => { const n = Math.floor(Number(i.value) || 0); if (n > 0) q[i.dataset.topic] = n; }); return q; }
function updatePlanPreview() {
  const t = P.a.topics, box = $('#planPreview'); if (!box) return;
  if (!t.length) { box.textContent = 'Add questions to see how many each student will get.'; return; }
  const pool = t.reduce((s, x) => s + x.count, 0);
  if (P.mode === 'exact') {
    const q = planQuota(), tot = t.reduce((s, x) => s + Math.min(q[x.topic] || 0, x.count), 0);
    const over = t.filter(x => (q[x.topic] || 0) > x.count).map(x => x.topic);
    box.innerHTML = Object.keys(q).length ? `Each student gets <b>${tot}</b> questions: ` + t.filter(x => q[x.topic]).map(x => `<b>${Math.min(q[x.topic], x.count)}</b> × ${esc(x.topic)}`).join(', ') + '.' + (over.length ? ` <span style="color:var(--err)">Pool is smaller than the count for: ${over.map(esc).join(', ')} (all will be used).</span>` : '') : 'Enter a count for at least one topic (topics left blank are not asked).';
  } else {
    const n = Math.min(Number($('#planTotal').value) || 0, pool) || pool, base = Math.floor(n / t.length), extra = n % t.length;
    box.innerHTML = `Each student gets <b>${n}</b> of ${pool} questions — about <b>${base}${extra ? '–' + (base + 1) : ''}</b> from each of the ${t.length} topics, chosen randomly (a topic never gives more than it has).`;
  }
}
ACTIONS.planMode = d => { P.mode = d.m; renderPool(); };
async function savePlan() {
  const a = Object.assign({}, P.a);
  if (P.mode === 'exact') { a.quota = planQuota(); a.perStudent = 0; if (!Object.keys(a.quota).length) return toast('Enter at least one topic count', 'error'); }
  else { a.quota = {}; a.perStudent = Math.max(0, Math.floor(Number($('#planTotal').value) || 0)); }
  guard($('#planSave'), async () => { const r = await api('adminSaveAssessment', T, a); if (r.success) { toast('Plan saved'); await loadAssessments(); loadPool(); } else toast(r.message, 'error'); });
}
ACTIONS.renameTopic = async d => { const n = prompt('New name for topic "' + d.t + '":', d.t); if (!n || n === d.t) return; try { const r = await api('adminRenameTopic', T, P.a.id, d.t, n); toast(r.success ? r.changed + ' questions updated' : r.message, r.success ? 'success' : 'error'); loadPool(); } catch (e) { toast(e.message, 'error'); } };
ACTIONS.delTopic = async d => { if (!await confirmBox('Delete topic', `Delete topic <b>${esc(d.t)}</b> and all its questions?`, 'Delete')) return; try { const r = await api('adminDeleteTopic', T, P.a.id, d.t); toast(r.deleted + ' questions deleted'); loadPool(); } catch (e) { toast(e.message, 'error'); } };
ACTIONS.copyFrom = async () => {
  const others = G.assessments.filter(x => x.id !== P.a.id && x.poolSize);
  if (!others.length) return toast('No other assessment has questions to copy.', 'error');
  const list = others.map((x, i) => `${i + 1}. ${x.date} ${x.title} (${x.poolSize} questions)`).join('\n');
  const n = Number(prompt('Copy ALL questions from which assessment? Enter a number:\n\n' + list)); if (!n || !others[n - 1]) return;
  try { const r = await api('adminCopyQuestions', T, others[n - 1].id, P.a.id); toast(r.success ? r.copied + ' questions copied' : r.message, r.success ? 'success' : 'error'); await loadAssessments(); loadPool(); } catch (e) { toast(e.message, 'error'); }
};

/* ---------- single question ---------- */
function readQ() { return { qid: $('#q-id').value || undefined, assessmentId: P.a.id, topic: $('#q-topic').value, question: $('#q-text').value, optionA: $('#q-a').value, optionB: $('#q-b').value, optionC: $('#q-c').value, optionD: $('#q-d').value, correct: $('#q-correct').value, marks: $('#q-marks').value, difficulty: $('#q-diff').value, explanation: $('#q-exp').value, imageUrl: $('#q-img').value }; }
async function saveQuestion() {
  guard($('#qSave'), async () => {
    const r = await api('adminSaveQuestion', T, readQ()); if (!r.success) return toast(r.message, 'error');
    toast('Question saved'); const keep = $('#q-topic').value; await loadAssessments(); await loadPool(); $('#q-topic').value = keep;
  });
}
ACTIONS.qFormClear = () => { ['q-id', 'q-text', 'q-a', 'q-b', 'q-c', 'q-d', 'q-exp', 'q-img'].forEach(i => $('#' + i).value = ''); $('#qFormHead').textContent = '➕ Add a question'; $('#qPrev').classList.add('hidden'); };
ACTIONS.qPreview = () => {
  const q = readQ(), box = $('#qPrev'); box.classList.remove('hidden');
  box.innerHTML = `<span class="chip">${esc(q.topic)}</span> ${q.imageUrl ? `<img class="q-img" src="${esc(imgUrl(q.imageUrl))}">` : ''}<div style="margin:8px 0">${renderContent(q.question)}</div>` + ['A', 'B', 'C', 'D'].filter(k => q['option' + k]).map(k => `<div class="opt ${q.correct === k ? 'sel' : ''}" style="cursor:default"><span class="k">${k}</span><div>${renderContent(q['option' + k])}</div></div>`).join(''); typeset(box);
};
async function uploadImage(e) {
  const f = e.target.files[0]; if (!f) return; if (f.size > 2 * 1024 * 1024) return toast('Image must be under 2 MB', 'error');
  const rd = new FileReader();
  rd.onload = async () => { try { toast('Uploading image…'); const r = await api('adminUploadImage', T, rd.result, f.type, f.name); if (r.success) { $('#q-img').value = r.url; toast('Image uploaded'); } else toast(r.message, 'error'); } catch (err) { toast(err.message, 'error'); } };
  rd.readAsDataURL(f);
}
function renderQList() {
  const list = P.qs.filter(q => !P.filter || q.topic === P.filter);
  $('#qList').innerHTML = list.length ? `<div class="table-wrap"><table class="compact"><thead><tr><th>#</th><th>Topic</th><th>Question</th><th>Ans</th><th>Marks</th><th>Level</th><th></th></tr></thead><tbody>` +
    list.map((q, i) => `<tr><td>${i + 1}</td><td><span class="chip">${esc(q.topic)}</span></td><td style="max-width:480px">${esc(q.question.slice(0, 140))}${q.question.length > 140 ? '…' : ''}${q.imageUrl ? ' 🖼' : ''}</td><td><b>${q.correct}</b></td><td>${q.marks}</td><td>${q.difficulty}</td>
      <td class="nowrap"><button class="btn small ghost" data-act="qEdit" data-id="${esc(q.qid)}">Edit</button> <button class="btn small danger" data-act="qDel" data-id="${esc(q.qid)}">✕</button></td></tr>`).join('') + '</tbody></table></div>' : '<div class="empty">No questions yet.</div>';
}
ACTIONS.qEdit = d => {
  const q = P.qs.find(x => x.qid === d.id); if (!q) return;
  $('#q-id').value = q.qid; $('#q-topic').value = q.topic; $('#q-text').value = q.question; $('#q-a').value = q.optionA; $('#q-b').value = q.optionB; $('#q-c').value = q.optionC; $('#q-d').value = q.optionD;
  $('#q-correct').value = q.correct; $('#q-marks').value = q.marks; $('#q-diff').value = q.difficulty; $('#q-exp').value = q.explanation; $('#q-img').value = q.imageUrl;
  $('#qFormHead').textContent = '✏️ Edit question'; $('#q-text').scrollIntoView({ behavior: 'smooth', block: 'center' });
};
ACTIONS.qDel = async d => { if (!await confirmBox('Delete question', 'Delete this question from the pool?', 'Delete')) return; try { const r = await api('adminDeleteQuestion', T, d.id); toast(r.success ? 'Deleted' : r.message, r.success ? 'success' : 'error'); await loadAssessments(); loadPool(); } catch (e) { toast(e.message, 'error'); } };

/* ---------- bulk ---------- */
const BULK_KEYS = { topic: 'topic', subject: 'topic', question: 'question', questiontext: 'question', optiona: 'optionA', a: 'optionA', optionb: 'optionB', b: 'optionB', optionc: 'optionC', c: 'optionC', optiond: 'optionD', d: 'optionD',
  correct: 'correct', answer: 'correct', correctoption: 'correct', marks: 'marks', mark: 'marks', difficulty: 'difficulty', level: 'difficulty', explanation: 'explanation', image: 'imageUrl', imageurl: 'imageUrl', imagelink: 'imageUrl' };
function bulkObjects(rows) {
  if (!rows.length) return [];
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
  let map, start = 0;
  if (rows[0].some(c => norm(c) === 'question' || norm(c) === 'questiontext')) { map = rows[0].map(c => BULK_KEYS[norm(c)] || null); start = 1; }
  else map = ['topic', 'question', 'optionA', 'optionB', 'optionC', 'optionD', 'correct', 'marks', 'difficulty', 'explanation', 'imageUrl'];
  return rows.slice(start).map((r, i) => { const o = { _line: i + start + 1 }; map.forEach((k, j) => { if (k) o[k] = String(r[j] === undefined ? '' : r[j]).trim(); }); return o; });
}
function localCheck(o) {
  if (!o.question) return 'Question empty'; if (!o.optionA || !o.optionB) return 'Options A & B required';
  const c = String(o.correct || '').toUpperCase().charAt(0); if (!'ABCD'.includes(c) || !c) return 'Correct must be A-D'; if (!o['option' + c]) return 'Correct option is blank'; return '';
}
function previewBulk() {
  const objs = bulkObjects(P.bulk); P.bulkObjs = objs;
  if (!objs.length) { $('#bPrev').innerHTML = '<div class="msg warn">No rows found.</div>'; $('#bImport').classList.add('hidden'); return; }
  const bad = objs.map(o => ({ o, e: localCheck(o) })).filter(x => x.e), topics = {};
  objs.forEach(o => { const t = o.topic || 'General'; topics[t] = (topics[t] || 0) + 1; });
  $('#bPrev').innerHTML = `<div class="msg ${bad.length ? 'warn' : 'ok'}"><b>${objs.length}</b> rows · <b>${objs.length - bad.length}</b> valid${bad.length ? ` · <b>${bad.length}</b> will be skipped` : ''}</div>
    <div class="chips mb">${Object.keys(topics).map(t => `<span class="chip">${esc(t)} · ${topics[t]}</span>`).join('')}</div>` +
    (bad.length ? `<div class="small" style="color:var(--err)">${bad.slice(0, 12).map(x => `Row ${x.o._line}: ${x.e}`).join(' · ')}${bad.length > 12 ? ' …' : ''}</div>` : '') +
    `<div class="table-wrap mt"><table class="compact"><thead><tr><th>Topic</th><th>Question</th><th>A</th><th>B</th><th>C</th><th>D</th><th>Ans</th><th>Marks</th></tr></thead><tbody>${objs.slice(0, 8).map(o => `<tr><td>${esc(o.topic)}</td><td>${esc((o.question || '').slice(0, 60))}</td><td>${esc((o.optionA || '').slice(0, 20))}</td><td>${esc((o.optionB || '').slice(0, 20))}</td><td>${esc((o.optionC || '').slice(0, 20))}</td><td>${esc((o.optionD || '').slice(0, 20))}</td><td>${esc(o.correct)}</td><td>${esc(o.marks)}</td></tr>`).join('')}</tbody></table></div>`;
  $('#bImport').classList.toggle('hidden', objs.length === bad.length);
}
async function importBulk() {
  const objs = P.bulkObjs || []; if (!objs.length) return;
  const btn = $('#bImport'); setBusy(btn, true, 'Importing'); let added = 0, errs = [];
  try {
    for (let i = 0; i < objs.length; i += 60) {
      btn.innerHTML = `<span class="spinner"></span> Importing ${Math.min(i + 60, objs.length)} / ${objs.length}`;
      const r = await api('adminBulkAddQuestions', T, P.a.id, objs.slice(i, i + 60));
      if (!r.success) throw new Error(r.message); added += r.added; errs = errs.concat(r.errors);
    }
    toast(`${added} questions imported` + (errs.length ? `, ${errs.length} skipped` : ''), errs.length ? 'error' : 'success');
    $('#bPaste').value = ''; P.bulk = []; await loadAssessments(); await loadPool();
  } catch (e) { toast(e.message, 'error'); }
  setBusy(btn, false);
}
ACTIONS.tplCsv = () => downloadCsv('question-template.csv', [
  ['Topic', 'Question', 'OptionA', 'OptionB', 'OptionC', 'OptionD', 'Correct', 'Marks', 'Difficulty', 'Explanation', 'ImageURL'],
  ['Aptitude', 'What is 15% of 200?', '20', '25', '30', '35', 'C', '1', 'EASY', '15/100 x 200 = 30', ''],
  ['Reasoning', 'Find the next number: 2, 4, 8, 16, ?', '24', '30', '32', '36', 'C', '1', 'EASY', 'Each term doubles', ''],
  ['Technical', 'Which data structure uses FIFO?', 'Stack', 'Queue', 'Tree', 'Graph', 'B', '2', 'MEDIUM', 'A queue is First-In-First-Out', '']]);
