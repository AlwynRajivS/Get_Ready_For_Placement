/* Admin portal part 3: live monitor, impact analysis, leaderboard, reports */
const kpi = (v, l) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`;
const tagOf = t => `<span class="tag ${t}">${t === 'none' ? 'n/a' : t}</span>`;

/* ================= LIVE MONITOR ================= */
let monTimer = null;
PAGE_HOOKS.monitor = async () => { if (!G.assessments.length) { await loadAssessments(); fillAssessSelects(); } loadMonitor(); startMon(); };
function startMon() { clearInterval(monTimer); monTimer = setInterval(() => { if ($('#page-monitor').classList.contains('active') && $('#monAuto').checked && !$('#sheetModal').classList.contains('show')) loadMonitor(true); }, 15000); }
$('#monSel').onchange = () => loadMonitor();
$('#monRefresh').onclick = () => loadMonitor();

async function loadMonitor(silent) {
  const id = $('#monSel').value;
  if (!id) { $('#monBody').innerHTML = '<div class="card empty">Choose an assessment to monitor.</div>'; return; }
  if (!silent) $('#monBody').innerHTML = '<div class="card empty"><span class="spinner"></span> Loading…</div>';
  try {
    const d = await api('adminLiveBoard', T, id); if (!d.success) throw new Error(d.message);
    const a = d.assessment;
    $('#monBody').innerHTML = `<div class="card"><div class="grid cols-auto mb">${kpi(d.eligible, 'Eligible')}${kpi(d.started, 'Started')}${kpi(d.inProgress, 'In progress')}${kpi(d.submitted, 'Submitted')}${kpi(Math.max(0, d.eligible - d.started), 'Not started')}</div>
      <div class="table-wrap"><table class="compact"><thead><tr><th>Rank</th><th>Roll</th><th>Name</th><th>Dept/Yr/Sec</th><th>Status</th><th>Answered</th><th>Correct</th><th>Wrong</th><th>Neg.</th><th>Viol.</th><th>Score</th><th>Last saved</th><th></th></tr></thead><tbody>` +
      (d.rows.length ? d.rows.map(r => {
        const fin = r.status !== 'IN_PROGRESS';
        return `<tr><td>${r.rank ? rankBadge(r.rank) : '–'}</td><td>${esc(r.rollNo)}</td><td>${esc(r.name)}</td><td>${esc(r.dept)}/${esc(r.year)}/${esc(r.section)}</td>
          <td><span class="badge ${r.status === 'SUBMITTED' ? 'ok' : r.status === 'TERMINATED' ? 'err' : 'warn'}">${r.status.replace('_', ' ')}</span></td>
          <td>${r.answered}/${r.selected}</td><td>${r.correct}</td><td>${r.wrong}</td><td>${r.negative ? '-' + r.negative : 0}</td><td>${r.violations ? `<b style="color:var(--err)">${r.violations}</b>` : 0}</td>
          <td>${fin ? `<b>${r.finalScore}</b>/${r.maxScore}` : '–'}</td><td class="muted small">${esc(r.lastSaved || '')}</td>
          <td class="nowrap"><button class="btn small ghost" data-act="ansSheet" data-id="${esc(r.attemptId)}">Answers</button> ${r.status === 'IN_PROGRESS' ? `<button class="btn small outline" data-act="attUnlock" data-id="${esc(r.attemptId)}" title="Allow the student to continue on a different device">Unlock device</button> ` : ''}<button class="btn small danger" data-act="attReset" data-id="${esc(r.attemptId)}">Reset</button></td></tr>`;
      }).join('') : '<tr><td colspan="13" class="empty">Nobody has started yet.</td></tr>') + '</tbody></table></div></div>';
  } catch (e) { if (!silent) $('#monBody').innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }
}
ACTIONS.attReset = async d => { if (!await confirmBox('Reset attempt', 'Remove this attempt so the student can take the assessment again? Their answers will be lost.', 'Reset')) return; try { const r = await api('adminResetAttempt', T, d.id); toast(r.message, r.success ? 'success' : 'error'); loadMonitor(); } catch (e) { toast(e.message, 'error'); } };
ACTIONS.ansSheet = async d => {
  $('#sheetBody').innerHTML = '<div class="empty"><span class="spinner"></span></div>'; openModal('sheetModal');
  try {
    const r = await api('adminAnswerSheet', T, d.id); if (!r.success) throw new Error(r.message);
    const at = r.attempt;
    $('#sheetBody').innerHTML = `<div class="flex-between"><h3 style="margin:0">${esc(at.name)} <span class="muted">(${esc(at.rollNo)})</span></h3><button class="btn small outline" id="ansPdf">📄 PDF</button></div>
      <div class="grid cols-auto mt mb">${kpi(at.correct, 'Correct')}${kpi(at.wrong, 'Wrong')}${kpi(at.unattempted, 'Skipped')}${kpi('-' + at.negative, 'Negative')}${kpi(at.violations + ' (-' + at.violationPenalty + ')', 'Violations')}${kpi(at.finalScore + '/' + at.maxScore, 'Final')}</div>
      <div class="table-wrap mb"><table class="compact"><thead><tr><th>Topic</th><th>Attended</th><th>Correct</th><th>Wrong</th><th>Skipped</th></tr></thead><tbody>${r.topics.map(t => `<tr><td>${esc(t.topic)}</td><td>${t.attempted}/${t.asked}</td><td>${t.correct}</td><td>${t.wrong}</td><td>${t.unattempted}</td></tr>`).join('')}</tbody></table></div>` +
      r.rows.map(q => `<div class="impact-card"><div><span class="chip">${esc(q.topic)}</span> <span class="badge ${q.status === 'CORRECT' ? 'ok' : q.status === 'WRONG' ? 'err' : 'warn'}">${q.status}</span> <span class="muted small">${q.awarded} / ${q.marks} marks · ${q.timeSec}s</span></div>
        <div style="margin:6px 0"><b>Q${q.no}.</b> ${renderContent(q.question)}</div>` +
        ['A', 'B', 'C', 'D'].filter(l => q['option' + l]).map(l => `<div class="small" style="padding:3px 6px;border-radius:6px;${l === q.correct ? 'background:var(--ok-bg);' : l === q.given ? 'background:var(--err-bg);' : ''}"><b>${l}.</b> ${esc(q['option' + l])}${l === q.correct ? ' ✔' : ''}${l === q.given ? ' ← student' : ''}</div>`).join('') + '</div>').join('');
    $('#sheetBody').insertAdjacentHTML('beforeend', `<div class="mt"><h3>📷 Camera snapshots</h3><div id="camBox" class="small muted">Photos are loaded on request.</div><div class="mt"><button class="btn small outline" id="camLoad">Load camera photos</button></div></div>`);
    let camOff = 0;
    $('#camLoad').onclick = e => guard(e.target, async () => {
      const c = await api('adminProctorImages', T, d.id, camOff, 12);
      if (!c.total) { $('#camBox').textContent = 'No camera photos for this attempt (camera proctoring was off, or the student never started).'; $('#camLoad').classList.add('hidden'); return; }
      if (!camOff) $('#camBox').innerHTML = `<div class="mb">${c.total} photo(s)</div><div id="camGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px"></div>`;
      $('#camGrid').insertAdjacentHTML('beforeend', c.items.map(i => `<figure style="margin:0">${i.image ? `<img src="${i.image}" alt="snapshot" style="width:100%;border-radius:8px;border:2px solid ${i.flag ? '#ef4444' : '#e5e7eb'}">` : '<div class="empty small">missing</div>'}<figcaption class="small">${esc(String(i.at).slice(-8))}${i.flag ? ` <span class="badge err">${esc(i.flag.replace('_', ' '))}</span>` : ''}</figcaption></figure>`).join(''));
      camOff += c.items.length;
      $('#camLoad').textContent = 'Load more photos'; $('#camLoad').classList.toggle('hidden', camOff >= c.total);
    });
    $('#ansPdf').onclick = e => guard(e.target, async () => downloadPdf(await api('adminAnswerSheetPdf', T, d.id)));
    typeset($('#sheetBody'));
  } catch (e) { $('#sheetBody').innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }
};

/* ================= IMPACT ================= */
let IMP = null;
$('#impGo').onclick = () => guard($('#impGo'), async () => {
  const id = $('#impSel').value; if (!id) return toast('Choose an assessment', 'error');
  const d = await api('adminImpact', T, id); if (!d.success) return toast(d.message, 'error');
  IMP = d; renderImpact(); ['impPdf', 'impResPdf', 'impVioPdf'].forEach(i => $('#' + i).classList.remove('hidden')); $('#impCsv').classList.remove('hidden');
}, 'Analysing');
$('#impPdf').onclick = e => guard(e.target, async () => downloadPdf(await api('adminImpactPdf', T, IMP.assessment.id)));
$('#impResPdf').onclick = e => guard(e.target, async () => downloadPdf(await api('adminResultsPdf', T, IMP.assessment.id)));
$('#impVioPdf').onclick = e => guard(e.target, async () => downloadPdf(await api('adminViolationsPdf', T, IMP.assessment.id)));
$('#impCsv').onclick = () => {
  const topics = IMP.topics.map(t => t.topic);
  const head = ['Rank', 'Roll', 'Name', 'Dept', 'Year', 'Section', 'Asked', 'Attended', 'Correct', 'Wrong', 'Skipped', 'Negative marks', 'Violations', 'Violation penalty', 'Final score', 'Max score', 'Score %', 'Accuracy %', 'Level'];
  topics.forEach(t => head.push(t + ' attended', t + ' asked', t + ' correct', t + ' accuracy %'));
  const rows = [head].concat(IMP.students.map(s => {
    const r = [s.rank, s.rollNo, s.name, s.dept, s.year, s.section, s.asked, s.attended, s.correct, s.wrong, s.unattempted, s.negative, s.violations, s.violationPenalty, s.finalScore, s.maxScore, Math.round(s.scorePct), Math.round(s.accuracy), s.overallLabel];
    topics.forEach(n => { const t = s.topics.find(x => x.topic === n); r.push(t ? t.attempted : 0, t ? t.asked : 0, t ? t.correct : 0, t ? Math.round(t.accuracy) : 0); });
    return r;
  }));
  downloadCsv('impact-' + IMP.assessment.date + '.csv', rows);
};
function renderImpact() {
  const d = IMP, o = d.overall, a = d.assessment;
  $('#impBody').innerHTML = `
  <div class="card"><h3>📋 ${esc(a.title)} <span class="muted small">${esc(a.date)}</span></h3>
    <p class="muted small mb">${a.perStudent || 'All'} questions/student from a pool of ${a.poolSize} · negative marking: ${a.negativeMarking ? a.negativeValue + (a.negativeType === 'PERCENT' ? '% of marks' : ' mark(s)') + ' per wrong answer' : 'off'} · violation: −${a.violationPenalty} each, ends after ${a.maxViolations}</p>
    <div class="grid cols-auto">${kpi(o.eligible, 'Eligible')}${kpi(o.participants, 'Attended')}${kpi(o.absent, 'Absent')}${kpi(pct(o.participation), 'Participation')}${kpi(o.avgScore, 'Avg score')}${kpi(pct(o.avgScorePct), 'Avg score %')}${kpi(pct(o.avgAccuracy), 'Avg accuracy')}${kpi(o.avgAttended, 'Avg attended')}${kpi(pct(o.passRate), 'Pass rate')}${kpi(o.totalViolations, 'Violations')}${kpi(o.terminated, 'Terminated')}${kpi(o.totalNegative, 'Negative marks')}</div>
    ${o.participants ? `<div class="impact-suggestion mt"><b>Class strength:</b> ${esc(o.strongest)}<br><b>Needs attention:</b> ${esc(o.weakest)} (${o.weakestPct}% of students)<br><b>Suggested action:</b> ${esc(o.action)}${o.weakTopics.length ? '<br><b>Weakest topics:</b> ' + o.weakTopics.map(esc).join(', ') : ''}</div>` : '<div class="msg info mt">No submitted attempts yet.</div>'}</div>

  <div class="card"><h3>🧩 Topic-wise performance (whole class)</h3><div class="table-wrap"><table class="compact"><thead><tr><th>Topic</th><th>Pool</th><th>Shown</th><th>Attended</th><th>Correct</th><th>Wrong</th><th>Skipped</th><th>Accuracy</th><th>Level</th><th>Weak students</th></tr></thead><tbody>` +
    (d.topics.map(t => `<tr><td><b>${esc(t.topic)}</b></td><td>${t.pool}</td><td>${t.asked}</td><td>${t.attempted} <span class="muted">(${pct(t.attemptRate)})</span></td><td>${t.correct}</td><td>${t.wrong}</td><td>${t.unattempted}</td><td><b>${pct(t.accuracy)}</b></td><td>${tagOf(t.tag)}</td><td>${t.weakStudents}</td></tr>`).join('') || '<tr><td colspan="10" class="empty">No data</td></tr>') + `</tbody></table></div></div>

  <div class="card"><div class="flex-between mb"><h3 style="margin:0">👩‍🎓 Student-wise impact (${d.students.length})</h3><input id="impFilter" placeholder="Search name / roll…" style="max-width:240px"></div><div id="impStudents"></div></div>

  <div class="card"><h3>❓ Question analysis <span class="muted small">(hardest first)</span></h3><div class="table-wrap"><table class="compact"><thead><tr><th>Topic</th><th>Question</th><th>Shown</th><th>Attempted</th><th>Accuracy</th><th>Skip %</th><th>Avg time</th><th>Common wrong</th><th>Flag</th></tr></thead><tbody>` +
    (d.questions.slice(0, 80).map(q => `<tr><td><span class="chip">${esc(q.topic)}</span></td><td style="max-width:360px">${esc(q.question)}</td><td>${q.asked}</td><td>${q.attempted}</td><td><b>${pct(q.accuracy)}</b></td><td>${pct(q.skipRate)}</td><td>${q.avgTime}s</td><td>${q.topWrong || '–'}</td><td>${q.flag ? `<span class="badge ${q.flag === 'HARD' ? 'err' : 'ok'}">${q.flag}</span>` : ''}</td></tr>`).join('') || '<tr><td colspan="9" class="empty">No data</td></tr>') + `</tbody></table></div></div>` +
    (d.absentees.length ? `<div class="card"><h3>🚫 Absent (${d.absentees.length})</h3><div class="small">${d.absentees.map(s => `${esc(s.rollNo)} – ${esc(s.name)} (${esc(s.dept)}/${esc(s.year)}/${esc(s.section)})`).join('<br>')}</div></div>` : '');
  const draw = () => {
    const q = $('#impFilter').value.toLowerCase();
    $('#impStudents').innerHTML = d.students.filter(s => !q || (s.name + s.rollNo).toLowerCase().includes(q)).map(studentCard).join('') || '<div class="empty">No students match.</div>';
  };
  $('#impFilter').oninput = draw; draw();
}
function studentCard(s) {
  return `<div class="impact-card"><div class="flex-between flex-wrap"><div><b>#${s.rank} ${esc(s.name)}</b> <span class="muted small">${esc(s.rollNo)} · ${esc(s.dept)}/${esc(s.year)}/${esc(s.section)}</span></div><span class="tag ${s.overallTag}">${esc(s.overallLabel)}</span></div>
    <div class="grid cols-auto mt mb">${kpi(s.attended + ' / ' + s.asked, 'Attended')}${kpi(s.correct, 'Correct')}${kpi(s.wrong, 'Wrong')}${kpi('-' + s.negative, 'Negative')}${kpi(s.violations + ' (-' + s.violationPenalty + ')', 'Violations')}${kpi(s.finalScore + '/' + s.maxScore, 'Score')}${kpi(pct(s.accuracy), 'Accuracy')}</div>
    <div class="table-wrap"><table class="compact"><thead><tr><th>Topic</th><th>Attended</th><th>Correct</th><th>Wrong</th><th>Skipped</th><th>Accuracy</th><th>Level</th></tr></thead><tbody>${s.topics.map(t => `<tr><td>${esc(t.topic)}</td><td>${t.attempted} / ${t.asked}</td><td>${t.correct}</td><td>${t.wrong}</td><td>${t.unattempted}</td><td>${t.attempted ? pct(t.accuracy) : '–'}</td><td>${tagOf(t.tag)}</td></tr>`).join('')}</tbody></table></div>
    ${s.strengths.length ? `<ul class="impact-list">${s.strengths.map(x => `<li style="color:var(--ok)">${esc(x)}</li>`).join('')}</ul>` : ''}${s.weaknesses.length ? `<ul class="impact-list">${s.weaknesses.map(x => `<li style="color:var(--err)">${esc(x)}</li>`).join('')}</ul>` : ''}
    <div class="impact-suggestion">${esc(s.suggestion)}</div>
    <div class="mt"><button class="btn small ghost" data-act="ansSheet" data-id="${esc(s.attemptId)}">View answer sheet</button></div></div>`;
}

/* ================= LEADERBOARD ================= */
PAGE_HOOKS.leaderboard = () => { if (!G.assessments.length) loadAssessments().then(fillAssessSelects); };
$('#lbPeriod').onchange = () => $$('.lbr').forEach(e => e.classList.toggle('hidden', $('#lbPeriod').value !== 'range'));
function lbFilter() { const p = $('#lbPeriod').value; return { assessmentId: $('#lbAs').value, period: p === 'range' ? 'all' : p, from: p === 'range' ? $('#lbFrom').value : '', to: p === 'range' ? $('#lbTo').value : '', dept: $('#lbDept').value, year: $('#lbYear').value, section: $('#lbSec').value }; }
let LB = [];
$('#lbGo').onclick = () => guard($('#lbGo'), async () => {
  const r = await api('adminLeaderboard', T, lbFilter()); LB = r.rows || [];
  $('#lbBody').innerHTML = LB.length ? LB.map(s => `<tr><td>${rankBadge(s.rank)}</td><td>${esc(s.rollNo)}</td><td>${esc(s.name)}</td><td>${esc(s.dept)}</td><td>${esc(s.year)}</td><td>${esc(s.section)}</td><td><b>${s.marks}</b></td><td>${s.correct}/${s.attempted}</td><td>${pct(s.accuracy)}</td><td>${s.violations}</td><td>${s.avgTime}s</td></tr>`).join('') : '<tr><td colspan="11" class="empty">No data for these filters.</td></tr>';
});
$('#lbPdf').onclick = e => guard(e.target, async () => downloadPdf(await api('adminTopperPdf', T, lbFilter())));
$('#lbCsv').onclick = () => { if (!LB.length) return toast('Click Show first', 'error'); downloadCsv('leaderboard.csv', [['Rank', 'Roll', 'Name', 'Dept', 'Year', 'Section', 'Marks', 'Correct', 'Attempted', 'Accuracy %', 'Violations', 'Avg time (s)']].concat(LB.map(s => [s.rank, s.rollNo, s.name, s.dept, s.year, s.section, s.marks, s.correct, s.attempted, s.accuracy, s.violations, s.avgTime]))); };

/* ================= REPORTS ================= */
PAGE_HOOKS.reports = () => { if (!G.assessments.length) loadAssessments().then(fillAssessSelects); };
let AB = [];
const abFilter = () => ({ assessmentId: $('#abAs').value, date: $('#abDate').value, dept: $('#abDept').value, year: $('#abYear').value, section: $('#abSec').value });
$('#abGo').onclick = () => guard($('#abGo'), async () => {
  const f = abFilter(); if (!f.assessmentId && !f.date) return toast('Pick an assessment or a date', 'error');
  const r = await api('adminAbsentees', T, f); AB = r.rows || [];
  $('#abBody').innerHTML = `<div class="msg ${AB.length ? 'warn' : 'ok'}">${AB.length ? AB.length + ' absent' : 'Full attendance 🎉'}</div>` + (AB.length ? `<div class="table-wrap"><table class="compact"><thead><tr><th>#</th><th>Roll</th><th>Name</th><th>Dept</th><th>Year</th><th>Sec</th><th>Assessment</th></tr></thead><tbody>${AB.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.rollNo)}</td><td>${esc(s.name)}</td><td>${esc(s.dept)}</td><td>${esc(s.year)}</td><td>${esc(s.section)}</td><td>${esc(s.assessments)}</td></tr>`).join('')}</tbody></table></div>` : '');
});
$('#abPdf').onclick = e => { const f = abFilter(); if (!f.assessmentId && !f.date) return toast('Pick an assessment or a date', 'error'); guard(e.target, async () => downloadPdf(await api('adminAbsenteePdf', T, f))); };
$('#abCsv').onclick = () => { if (!AB.length) return toast('Click Show absentees first', 'error'); downloadCsv('absentees.csv', [['Roll', 'Name', 'Dept', 'Year', 'Section', 'Assessment']].concat(AB.map(s => [s.rollNo, s.name, s.dept, s.year, s.section, s.assessments]))); };

$('#slGo').onclick = () => guard($('#slGo'), async () => {
  const roll = $('#slRoll').value.trim(); if (!roll) return;
  const r = await api('adminStudentReport', T, roll);
  if (!r.success) { $('#slBody').innerHTML = `<div class="msg err">${esc(r.message)}</div>`; return; }
  const s = r.student, st = r.stats;
  $('#slBody').innerHTML = `<div class="flex-between"><h3>${esc(s.name)} <span class="muted small">${esc(s.rollNo)} · ${esc(s.dept)}/${esc(s.year)}/${esc(s.section)}</span></h3><button class="btn small outline" data-act="stuPdf" data-id="${esc(s.rollNo)}">📄 Mentor report PDF</button></div>
    <div class="grid cols-auto mb">${kpi(st.tests, 'Tests')}${kpi(st.marks + '/' + st.maxMarks, 'Marks')}${kpi(pct(st.accuracy), 'Accuracy')}${kpi(st.rank ? '#' + st.rank + ' of ' + st.totalStudents : '–', 'Overall rank')}${kpi(st.violations, 'Violations')}${kpi(st.streak + ' / ' + st.bestStreak, 'Streak / best')}</div>
    <h4>Topic-wise (all tests)</h4><div class="table-wrap mb"><table class="compact"><thead><tr><th>Topic</th><th>Attended</th><th>Correct</th><th>Wrong</th><th>Accuracy</th><th>Level</th></tr></thead><tbody>${r.topics.map(t => `<tr><td>${esc(t.topic)}</td><td>${t.attempted} / ${t.asked}</td><td>${t.correct}</td><td>${t.wrong}</td><td>${t.attempted ? pct(t.accuracy) : '–'}</td><td>${tagOf(t.tag)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">No attempts</td></tr>'}</tbody></table></div>
    <h4>History</h4><div class="table-wrap"><table class="compact"><thead><tr><th>Date</th><th>Assessment</th><th>Attended</th><th>Correct</th><th>Wrong</th><th>Viol.</th><th>Score</th><th>Rank</th><th>Status</th><th></th></tr></thead><tbody>${r.history.map(h => `<tr><td>${esc(h.date)}</td><td>${esc(h.title)}</td><td>${h.correct + h.wrong}/${h.asked}</td><td>${h.correct}</td><td>${h.wrong}</td><td>${h.violations}</td><td><b>${h.finalScore}/${h.maxScore}</b></td><td>${h.rank || '–'}</td><td>${esc(h.status)}</td><td><button class="btn small ghost" data-act="ansSheet" data-id="${esc(h.attemptId)}">Answers</button></td></tr>`).join('') || '<tr><td colspan="10" class="empty">No attempts</td></tr>'}</tbody></table></div>`;
});
