/* Student practice: un-scored revision from finished assessments, with bookmarks and notes */
const PR = { data: null, sel: {}, count: 10, set: [], i: 0, right: 0, answered: false };

async function loadPractice() {
  $('#prBody').innerHTML = '<div class="empty"><span class="spinner"></span> Loading…</div>';
  try { PR.data = await api('studentPracticeTopics', S.token); renderPracticeHome(); } catch (e) { $('#prBody').innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }
}
function renderPracticeHome() {
  const d = PR.data;
  if (!d.total) { $('#prBody').innerHTML = '<div class="card"><div class="empty">🎯 Practice opens once an assessment for your class is over. Come back after your first test!</div></div>'; return; }
  const tagCls = t => t === 'none' ? 'none' : t;
  $('#prBody').innerHTML = `
  <div class="hero"><h2>Practice zone 🎯</h2><p>No marks, no timer, no violations — just learn. Answers are explained right after you choose.</p></div>
  <div class="grid cols-3 mb">
    <div class="stat-card"><div class="num">${d.total}</div><div class="label">Questions to practise</div></div>
    <div class="stat-card"><div class="num">${d.mistakes}</div><div class="label">My past mistakes</div></div>
    <div class="stat-card"><div class="num">${d.bookmarks}</div><div class="label">⭐ Bookmarks</div></div></div>
  <div class="card"><h3>Quick start</h3><div class="flex flex-wrap">
    <button class="btn" data-act="prQuick" data-m="mistakes">🔁 Retry my mistakes</button>
    <button class="btn" data-act="prQuick" data-m="weak">💪 Focus on weak topics</button>
    <button class="btn outline" data-act="prQuick" data-m="bookmarks">⭐ My bookmarks</button>
    <button class="btn ghost" data-act="prNotes">📒 Bookmarks &amp; notes</button></div></div>
  <div class="card"><h3>Pick topics</h3><div class="table-wrap"><table class="compact"><thead><tr><th></th><th>Topic</th><th>Questions</th><th>Your exam accuracy</th><th>Practised</th></tr></thead><tbody>` +
    d.topics.map(t => `<tr><td><input type="checkbox" class="prT" value="${esc(t.topic)}" ${PR.sel[t.topic] ? 'checked' : ''}></td><td><b>${esc(t.topic)}</b></td><td>${t.count}</td>
      <td>${t.examAccuracy === null ? '<span class="tag none">not attempted</span>' : `<span class="tag ${tagCls(t.tag)}">${pct(t.examAccuracy)} · ${t.tag}</span>`}</td>
      <td>${t.practiced ? t.practiced + ' (' + pct(t.practiceAccuracy) + ' right)' : '–'}</td></tr>`).join('') + `</tbody></table></div>
    <div class="flex flex-wrap mt"><div class="field" style="margin:0"><label>Number of questions</label><select id="prCount">${[5, 10, 20, 30].map(n => `<option ${n === PR.count ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <button class="btn" id="prGo" style="align-self:flex-end">▶ Start practice</button></div></div>`;
  $$('.prT').forEach(c => c.onchange = () => PR.sel[c.value] = c.checked);
  $('#prCount').onchange = e => PR.count = Number(e.target.value);
  $('#prGo').onclick = () => startPractice('topics', Object.keys(PR.sel).filter(k => PR.sel[k]));
}
ACTIONS.prQuick = d => startPractice(d.m, []);
async function startPractice(mode, topics) {
  try {
    const r = await api('studentPracticeStart', S.token, mode, topics, PR.count);
    if (!r.success) return toast(r.message, 'error');
    PR.set = r.questions; PR.i = 0; PR.right = 0; PR.answered = false; renderPQ();
  } catch (e) { toast(e.message, 'error'); }
}
function renderPQ() {
  if (PR.i >= PR.set.length) {
    $('#prBody').innerHTML = `<div class="card" style="text-align:center"><h2>Practice complete 🎉</h2><div class="stat-card" style="display:inline-block;margin:14px"><div class="num">${PR.right} / ${PR.set.length}</div><div class="label">Correct</div></div>
      <div class="flex flex-wrap" style="justify-content:center"><button class="btn" data-act="prBack">Practise more</button></div></div>`; return;
  }
  const q = PR.set[PR.i]; PR.answered = false;
  $('#prBody').innerHTML = `<div class="card"><div class="flex-between mb"><span class="muted small">Question ${PR.i + 1} of ${PR.set.length} · <span class="chip">${esc(q.topic)}</span> · ${esc(q.difficulty)}</span>
    <button class="btn small ghost" data-act="prExit">✕ Exit</button></div>
    ${q.imageUrl ? `<img class="q-img" src="${esc(imgUrl(q.imageUrl))}">` : ''}<div style="margin:6px 0 12px;font-size:16px">${renderContent(q.question)}</div><div id="prOpts">` +
    ['A', 'B', 'C', 'D'].filter(k => q['option' + k]).map(k => `<div class="opt" data-act="prPick" data-k="${k}"><span class="k">${k}</span><div>${renderContent(q['option' + k])}</div></div>`).join('') +
    `</div><div id="prFb"></div></div>`;
  typeset($('#prBody'));
}
ACTIONS.prBack = () => loadPractice();
ACTIONS.prExit = () => loadPractice();
ACTIONS.prPick = async d => {
  if (PR.answered) return; PR.answered = true;
  const q = PR.set[PR.i];
  try {
    const r = await api('studentPracticeCheck', S.token, q.qid, d.k);
    if (!r.success) { PR.answered = false; return toast(r.message, 'error'); }
    if (r.correct) PR.right++;
    $$('#prOpts .opt').forEach(o => { o.style.cursor = 'default'; const k = o.dataset.k; if (k === r.answer) { o.style.borderColor = 'var(--ok)'; o.style.background = 'var(--ok-bg)'; } else if (k === d.k) { o.style.borderColor = 'var(--err)'; o.style.background = 'var(--err-bg)'; } });
    $('#prFb').innerHTML = `<div class="msg ${r.correct ? 'ok' : 'err'} mt">${r.correct ? '✅ Correct!' : '❌ Not quite — the answer is <b>' + r.answer + '</b>.'}</div>${r.explanation ? `<div class="impact-suggestion">💡 ${renderContent(r.explanation)}</div>` : ''}
      <div class="flex flex-wrap mt"><button class="btn small outline" data-act="prBm">${q.bookmarked ? '★ Bookmarked' : '☆ Bookmark'}</button><button class="btn" data-act="prNext">${PR.i + 1 >= PR.set.length ? 'Finish' : 'Next →'}</button></div>`;
    typeset($('#prFb'));
  } catch (e) { PR.answered = false; toast(e.message, 'error'); }
};
ACTIONS.prNext = () => { PR.i++; renderPQ(); };
ACTIONS.prBm = async (d, b) => {
  const q = PR.set[PR.i];
  try { const r = await api('studentToggleBookmark', S.token, q.qid); if (r.success) { q.bookmarked = r.bookmarked; b.textContent = r.bookmarked ? '★ Bookmarked' : '☆ Bookmark'; } else toast(r.message, 'error'); } catch (e) { toast(e.message, 'error'); }
};

/* ---- bookmarks & notes ---- */
let BMS = [];
ACTIONS.prNotes = async () => {
  $('#prBody').innerHTML = '<div class="empty"><span class="spinner"></span></div>';
  try {
    const r = await api('studentListBookmarks', S.token); BMS = r.rows;
    $('#prBody').innerHTML = `<div class="flex-between mb"><h3 style="margin:0">⭐ Bookmarks &amp; notes (${BMS.length})</h3><button class="btn small ghost" data-act="prBack">← Back</button></div>` +
      (BMS.length ? BMS.map(q => `<div class="impact-card"><div><span class="chip">${esc(q.topic)}</span></div><div style="margin:8px 0">${renderContent(q.question)}</div>
        ${['A', 'B', 'C', 'D'].filter(k => q['option' + k]).map(k => `<div class="small" style="padding:3px 6px;border-radius:6px;${k === q.correct ? 'background:var(--ok-bg)' : ''}"><b>${k}.</b> ${esc(q['option' + k])}${k === q.correct ? ' ✅' : ''}</div>`).join('')}
        ${q.explanation ? `<div class="impact-suggestion">💡 ${renderContent(q.explanation)}</div>` : ''}
        <div class="field mt"><label>My note</label><textarea rows="2" id="bn-${esc(q.qid)}" maxlength="500">${esc(q.note)}</textarea></div>
        <div class="flex flex-wrap"><button class="btn small" data-act="bmNote" data-id="${esc(q.qid)}">Save note</button><button class="btn small danger" data-act="bmDel" data-id="${esc(q.qid)}">Remove</button></div></div>`).join('') : '<div class="card empty">No bookmarks yet. Bookmark questions while practising.</div>');
    typeset($('#prBody'));
  } catch (e) { toast(e.message, 'error'); }
};
ACTIONS.bmNote = async d => { try { const r = await api('studentSaveNote', S.token, d.id, $('#bn-' + d.id).value); toast(r.success ? 'Note saved' : r.message, r.success ? 'success' : 'error'); } catch (e) { toast(e.message, 'error'); } };
ACTIONS.bmDel = async d => { try { await api('studentToggleBookmark', S.token, d.id); ACTIONS.prNotes(); } catch (e) { toast(e.message, 'error'); } };
