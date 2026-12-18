/* Admin portal part 1: navigation, dashboard, students, assessments, settings */
const AD = getSession('ADMIN');
if (!AD) location.replace('index.html');
initTheme();
$('#pName').textContent = AD.name;
const T = AD.token;

const G = { assessments: [], filters: { departments: [], years: [], sections: [] }, students: [] };

function toggleSidebar(open) { $('#sidebar').classList.toggle('open', open); $('#overlay').classList.toggle('show', open); }
const PAGE_TITLES = { analytics: 'Analytics', announce: 'Announcements', dashboard: 'Dashboard', students: 'Students', assessments: 'Assessments', pool: 'Question Pool', monitor: 'Live Monitor', impact: 'Impact Analysis', leaderboard: 'Leaderboard', reports: 'Reports', settings: 'Settings' };
const PAGE_HOOKS = {};
function goPage(p) {
  $$('.nav-item[data-page]').forEach(n => n.classList.toggle('active', n.dataset.page === p));
  $$('.page').forEach(pg => pg.classList.toggle('active', pg.id === 'page-' + p));
  $('#pageTitle').textContent = PAGE_TITLES[p]; toggleSidebar(false);
  if (PAGE_HOOKS[p]) PAGE_HOOKS[p]();
  location.hash = p;
}
$$('.nav-item[data-page]').forEach(n => n.onclick = () => goPage(n.dataset.page));

function confirmBox(title, msg, yesLabel) {
  return new Promise(res => {
    $('#cfTitle').textContent = title; $('#cfMsg').innerHTML = msg; $('#cfYes').textContent = yesLabel || 'Confirm';
    openModal('cfModal');
    $('#cfYes').onclick = () => { closeModal('cfModal'); res(true); };
    $('#cfModal').dataset.pending = '1';
  });
}
async function guard(btn, fn, busy) { setBusy(btn, true, busy); try { return await fn(); } catch (e) { toast(e.message, 'error'); } finally { setBusy(btn, false); } }

/* ---------- shared data ---------- */
async function loadAssessments() { G.assessments = await api('adminListAssessments', T); return G.assessments; }
async function loadFilters() {
  G.filters = await api('adminGetFilters', T);
  const fill = (id, arr) => { $('#' + id).innerHTML = arr.map(v => `<option>${esc(v)}</option>`).join(''); };
  fill('dlDept', G.filters.departments); fill('dlYear', G.filters.years); fill('dlSec', G.filters.sections);
  const opt = (arr, label) => `<option value="">${label}</option>` + arr.map(v => `<option>${esc(v)}</option>`).join('');
  ['sfDept', 'lbDept', 'abDept'].forEach(id => $('#' + id).innerHTML = opt(G.filters.departments, 'All depts'));
  ['sfYear', 'lbYear', 'abYear'].forEach(id => $('#' + id).innerHTML = opt(G.filters.years, 'All years'));
  ['sfSec', 'lbSec', 'abSec'].forEach(id => $('#' + id).innerHTML = opt(G.filters.sections, 'All sections'));
}
function assessOptions(selected, allowAll) {
  return (allowAll ? '<option value="">All assessments</option>' : '<option value="">— choose —</option>') +
    G.assessments.map(a => `<option value="${esc(a.id)}" ${a.id === selected ? 'selected' : ''}>${esc(a.date)} · ${esc(a.title)}</option>`).join('');
}
function fillAssessSelects() {
  const keep = id => $('#' + id).value;
  [['poolSel', false], ['monSel', false], ['impSel', false], ['lbAs', true], ['abAs', true]].forEach(([id, all]) => { const v = keep(id); $('#' + id).innerHTML = assessOptions(v, all); });
}

/* ====================== DASHBOARD ====================== */
PAGE_HOOKS.dashboard = async () => {
  try {
    const d = await api('adminDashboard', T);
    $('#dashStats').innerHTML = [['Students', d.totalStudents], ['Assessments', d.totalAssessments], ['Pool questions', d.totalQuestions], ['Attempts', d.totalAttempts]].map(x => `<div class="stat-card"><div class="num">${x[1]}</div><div class="label">${x[0]}</div></div>`).join('');
    $('#dashAlert').innerHTML = d.resetRequests ? `<div class="msg warn">🔑 ${d.resetRequests} student(s) asked for a password reset — see the Students page.</div>` : '';
    $('#dashToday').innerHTML = d.todayAssessments.length ? d.todayAssessments.map(a => `<div class="a-card"><div class="flex-between"><h3 style="margin:0">${esc(a.title)}</h3>${a.status === 'ACTIVE' ? '<span class="badge ok">Open</span>' : '<span class="badge err">Closed</span>'}</div>
      <div class="a-meta"><span>Eligible <b>${a.eligible}</b></span><span>Started <b>${a.started}</b></span><span>In progress <b>${a.inProgress}</b></span><span>Submitted <b>${a.submitted}</b></span><span>Terminated <b>${a.terminated}</b></span><span>Violations <b>${a.violations}</b></span><span>Pool <b>${a.pool}</b> (${a.topics} topics → ${a.planned}/student)</span></div>
      <div class="bar"><i style="width:${a.eligible ? Math.round(a.submitted / a.eligible * 100) : 0}%"></i></div>
      <div class="mt flex flex-wrap"><button class="btn small" data-act="goMonitor" data-id="${esc(a.id)}">🔴 Live monitor</button><button class="btn small outline" data-act="goPool" data-id="${esc(a.id)}">🧩 Pool</button></div></div>`).join('') :
      '<div class="empty">No assessment scheduled for today. <a href="#" data-act="newAssessment">Create one</a>.</div>';
  } catch (e) { $('#dashToday').innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }
};
ACTIONS.goMonitor = d => { goPage('monitor'); $('#monSel').value = d.id; loadMonitor(); };
ACTIONS.goPool = d => { goPage('pool'); $('#poolSel').value = d.id; loadPool(); };

/* ====================== STUDENTS ====================== */
PAGE_HOOKS.students = async () => { await loadFilters(); await loadStudents(); };
async function loadStudents() {
  try { G.students = await api('adminListStudents', T); renderStudents(); } catch (e) { $('#sBody').innerHTML = `<tr><td colspan="7" class="empty">${esc(e.message)}</td></tr>`; }
}
function renderStudents() {
  const q = $('#sSearch').value.trim().toLowerCase(), d = $('#sfDept').value, y = $('#sfYear').value, s = $('#sfSec').value;
  const list = G.students.filter(x => (!d || x.dept === d) && (!y || x.year === y) && (!s || x.section === s) && (!q || (x.rollNo + ' ' + x.name).toLowerCase().includes(q)));
  $('#sCount').textContent = `(${list.length} of ${G.students.length})`;
  $('#sBody').innerHTML = list.length ? list.map(x => `<tr><td><b>${esc(x.rollNo)}</b></td><td>${esc(x.name)}${x.mentorEmail ? `<div class="muted small">🧑‍🏫 ${esc(x.mentorName || x.mentorEmail)}</div>` : ''}</td><td>${esc(x.dept)}</td><td>${esc(x.year)}</td><td>${esc(x.section)}</td>
    <td>${x.resetRequested ? '<span class="badge warn">Reset requested</span> ' : ''}${x.usingDefault ? '<span class="badge">Default</span>' : '<span class="badge ok">Changed</span>'}</td>
    <td class="nowrap"><button class="btn small ghost" data-act="stuReport" data-id="${esc(x.rollNo)}">Report</button> <button class="btn small ghost" data-act="stuEdit" data-id="${esc(x.rollNo)}">Edit</button> <button class="btn small outline" data-act="stuReset" data-id="${esc(x.rollNo)}">Reset pw</button> <button class="btn small danger" data-act="stuDel" data-id="${esc(x.rollNo)}">Delete</button></td></tr>`).join('') : '<tr><td colspan="7" class="empty">No students found.</td></tr>';
}
['sSearch', 'sfDept', 'sfYear', 'sfSec'].forEach(id => $('#' + id).addEventListener('input', renderStudents));
$('#sAddBtn').onclick = () => guard($('#sAddBtn'), async () => {
  const r = await api('adminAddStudent', T, { rollNo: $('#sRoll').value, name: $('#sName').value, dept: $('#sDept').value, year: $('#sYear').value, section: $('#sSec').value, mentorName: $('#sMName').value, mentorEmail: $('#sMEmail').value });
  if (!r.success) return toast(r.message, 'error');
  toast('Student added. Default password: ' + r.password); ['sRoll', 'sName', 'sMName', 'sMEmail'].forEach(i => $('#' + i).value = ''); await loadFilters(); loadStudents();
});
function rowsToStudents(rows) {
  if (rows.length && /roll/i.test(rows[0][0] || '')) rows = rows.slice(1);
  return rows.map(r => ({ rollNo: (r[0] || '').trim(), name: (r[1] || '').trim(), dept: (r[2] || '').trim(), year: String(r[3] || '').trim(), section: (r[4] || '').trim(), mentorName: (r[5] || '').trim(), mentorEmail: (r[6] || '').trim() }));
}
$('#sFile').onchange = async e => { try { const rows = await readFileRows(e.target.files[0]); $('#sPaste').value = rows.map(r => r.join(',')).join('\n'); } catch (err) { toast(err.message, 'error'); } };
$('#sBulkBtn').onclick = () => guard($('#sBulkBtn'), async () => {
  const list = rowsToStudents(parseCsv($('#sPaste').value)); if (!list.length) return toast('Nothing to import', 'error');
  const r = await api('adminBulkAddStudents', T, list); if (!r.success) return toast(r.message, 'error');
  const bad = r.results.filter(x => !x.success);
  $('#sBulkMsg').innerHTML = `<div class="msg ok">Added <b>${r.added}</b> student(s). Default password: <b>${esc(r.password)}</b></div>` + (bad.length ? `<div class="msg warn">${bad.length} skipped: ${bad.slice(0, 15).map(b => esc((b.rollNo || 'row ' + b.row) + ' (' + b.message + ')')).join(', ')}</div>` : '');
  $('#sPaste').value = ''; await loadFilters(); loadStudents();
}, 'Importing');
ACTIONS.stuReset = async d => { if (!await confirmBox('Reset password', `Reset password of <b>${esc(d.id)}</b> to the default?`, 'Reset')) return; try { const r = await api('adminResetStudentPassword', T, d.id); toast(r.success ? 'Reset to: ' + r.password : r.message, r.success ? 'success' : 'error'); loadStudents(); } catch (e) { toast(e.message, 'error'); } };
ACTIONS.stuDel = async d => { if (!await confirmBox('Delete student', `Delete <b>${esc(d.id)}</b>? Their past results stay in the sheet.`, 'Delete')) return; try { const r = await api('adminDeleteStudent', T, d.id); toast(r.success ? 'Deleted' : r.message, r.success ? 'success' : 'error'); loadStudents(); } catch (e) { toast(e.message, 'error'); } };
ACTIONS.stuEdit = d => { const s = G.students.find(x => x.rollNo === d.id); $('#eRoll').value = s.rollNo; $('#eName').value = s.name; $('#eDept').value = s.dept; $('#eYear').value = s.year; $('#eSec').value = s.section; $('#eMName').value = s.mentorName || ''; $('#eMEmail').value = s.mentorEmail || ''; openModal('stuModal'); };
$('#eSave').onclick = () => guard($('#eSave'), async () => { const r = await api('adminUpdateStudent', T, $('#eRoll').value, { name: $('#eName').value, dept: $('#eDept').value, year: $('#eYear').value, section: $('#eSec').value, mentorName: $('#eMName').value, mentorEmail: $('#eMEmail').value }); if (r.success) { closeModal('stuModal'); toast('Saved'); await loadFilters(); loadStudents(); } else toast(r.message, 'error'); });
ACTIONS.stuReport = d => { goPage('reports'); $('#slRoll').value = d.id; $('#slGo').click(); };

/* ====================== ASSESSMENTS ====================== */
PAGE_HOOKS.assessments = async () => { await loadFilters(); await renderAssessments(); };
async function renderAssessments() {
  try {
    await loadAssessments(); fillAssessSelects();
    $('#aList').innerHTML = G.assessments.length ? G.assessments.map(aCard).join('') : '<div class="card empty">No assessments yet. Click <b>New assessment</b> to create your first one.</div>';
  } catch (e) { $('#aList').innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }
}
function aCard(a) {
  const quota = Object.keys(a.quota || {}).length ? 'Exact per topic: ' + Object.keys(a.quota).map(t => `${esc(t)} ${a.quota[t]}`).join(', ') : (a.perStudent ? a.perStudent + ' per student (even split)' : 'whole pool');
  return `<div class="a-card"><div class="flex-between"><div><h3 style="margin:0">${esc(a.title)}</h3><div class="muted small">${a.date}${a.startTime ? ' · ' + a.startTime + (a.endTime ? '–' + a.endTime : '') : ''} · ${a.duration} min · ${esc(a.dept)} / Yr ${esc(a.year)} / Sec ${esc(a.section)}</div></div>
    <div class="flex flex-wrap">${a.status === 'ACTIVE' ? '<span class="badge ok">Open</span>' : '<span class="badge err">Closed</span>'}${a.released ? '<span class="badge ok">Results released</span>' : `<span class="badge">Results: ${a.resultMode.replace('_', ' ').toLowerCase()}</span>`}</div></div>
    <div class="a-meta"><span>🧩 Pool <b>${a.poolSize}</b> in <b>${a.topics.length}</b> topic(s)</span><span>🎯 Each student gets <b>${a.plannedPerStudent}</b> (${quota})</span><span>👥 Eligible <b>${a.eligible}</b></span><span>✅ Submitted <b>${a.submitted}</b>/${a.attempts}</span></div>
    <div class="a-meta"><span>➖ Wrong answer: <b>${a.negativeMarking ? (a.negativeType === 'PERCENT' ? a.negativeValue + '% of marks' : a.negativeValue + ' mark(s)') : 'no penalty'}</b></span><span>⚠ Violation: <b>${a.violationPenalty}</b> mark(s) each, ends after <b>${a.maxViolations}</b></span><span>Pass ${a.passPercentage}%</span>${a.accessCode ? `<span>🔑 Code <b>${esc(a.accessCode)}</b></span>` : ''}${a.deviceLock ? '<span>📱 Device lock</span>' : ''}${a.autoMail ? `<span>✉ Mentor mail: ${a.autoMailDone ? '<b>sent</b>' : 'pending'}</span>` : ''}${a.releaseAt ? `<span>⏰ Auto-publish ${esc(a.releaseAt)}</span>` : ''}</div>
    <div class="chips mb">${a.topics.map(t => `<span class="chip">${esc(t.topic)} · ${t.count}</span>`).join('')}</div>
    <div class="flex flex-wrap"><button class="btn small" data-act="goPool" data-id="${esc(a.id)}">🧩 Question pool</button><button class="btn small ghost" data-act="goMonitor" data-id="${esc(a.id)}">🔴 Monitor</button>
      <button class="btn small ghost" data-act="goImpact" data-id="${esc(a.id)}">🧠 Impact</button><button class="btn small outline" data-act="editAssessment" data-id="${esc(a.id)}">✏️ Edit</button>
      <button class="btn small outline" data-act="relToggle" data-id="${esc(a.id)}" data-v="${a.released ? 0 : 1}">${a.released ? '🙈 Hide results' : '📢 Release results'}</button>
      <button class="btn small outline" data-act="statToggle" data-id="${esc(a.id)}" data-v="${a.status === 'ACTIVE' ? 'CLOSED' : 'ACTIVE'}">${a.status === 'ACTIVE' ? '⏹ Close' : '▶ Reopen'}</button>
      <button class="btn small outline" data-act="mailRemind" data-id="${esc(a.id)}">✉ Remind absentees</button><button class="btn small outline" data-act="mailResults" data-id="${esc(a.id)}">✉ E-mail results</button>
      ${a.proctor ? `<button class="btn small outline" data-act="delProctor" data-id="${esc(a.id)}">📷 Delete photos</button>` : ''}<button class="btn small outline" data-act="cloneAssessment" data-id="${esc(a.id)}">⧉ Clone</button><button class="btn small danger" data-act="delAssessment" data-id="${esc(a.id)}">🗑</button></div></div>`;
}
ACTIONS.delProctor = async d => { if (!await confirmBox('Delete camera photos', 'Permanently delete ALL proctoring photos of this assessment from your Drive?', 'Delete')) return; try { const r = await api('adminDeleteProctor', T, d.id); toast(r.deleted + ' photo(s) deleted'); } catch (e) { toast(e.message, 'error'); } };
ACTIONS.goImpact = d => { goPage('impact'); $('#impSel').value = d.id; $('#impGo').click(); };
ACTIONS.relToggle = async d => { try { await api('adminSetAssessmentField', T, d.id, 'Released', d.v === '1'); toast(d.v === '1' ? 'Results released to students' : 'Results hidden'); renderAssessments(); } catch (e) { toast(e.message, 'error'); } };
ACTIONS.statToggle = async d => { try { await api('adminSetAssessmentField', T, d.id, 'Status', d.v); toast(d.v === 'CLOSED' ? 'Assessment closed' : 'Assessment reopened'); renderAssessments(); } catch (e) { toast(e.message, 'error'); } };
ACTIONS.cloneAssessment = async d => {
  const dt = prompt('Date for the cloned assessment (YYYY-MM-DD):', today()); if (!dt) return;
  try { const r = await api('adminCloneAssessment', T, d.id, dt); if (r.success) { toast(`Cloned with ${r.copied} questions`); renderAssessments(); } else toast(r.message, 'error'); } catch (e) { toast(e.message, 'error'); }
};
ACTIONS.delAssessment = async d => {
  try {
    let r = await api('adminDeleteAssessment', T, d.id, false);
    if (!r.success && r.hasAttempts) { if (!await confirmBox('Delete with results?', esc(r.message), 'Delete everything')) return; r = await api('adminDeleteAssessment', T, d.id, true); }
    else if (r.success !== false && !r.hasAttempts) { }
    toast(r.success ? 'Assessment deleted' : r.message, r.success ? 'success' : 'error'); renderAssessments();
  } catch (e) { toast(e.message, 'error'); }
};
ACTIONS.newAssessment = () => openAssessmentForm(null);
ACTIONS.editAssessment = d => openAssessmentForm(G.assessments.find(a => a.id === d.id));
const AF = { id: 'af-id', title: 'af-title', date: 'af-date', startTime: 'af-start', endTime: 'af-end', duration: 'af-duration', instructions: 'af-instr',
  perStudent: 'af-perStudent', perQuestionSeconds: 'af-perQ', proctorInterval: 'af-pint', negativeType: 'af-negType', negativeValue: 'af-negVal', violationPenalty: 'af-vpen', maxViolations: 'af-vmax', passPercentage: 'af-pass', resultMode: 'af-resMode', accessCode: 'af-code', releaseAt: 'af-release' };
const AFC = { shuffle: 'af-shuffle', negativeMarking: 'af-neg', allowNegativeTotal: 'af-allowNeg', showAnswerKey: 'af-key', deviceLock: 'af-device', autoMail: 'af-automail', proctor: 'af-proctor' };
/* Department / Year / Section pickers built from the uploaded student roster */
const PICKS = { dept: ['af-dept', () => G.filters.departments], year: ['af-year', () => G.filters.years], section: ['af-section', () => G.filters.sections] };
function renderPick(key, selected) {
  const box = $('#' + PICKS[key][0]), all = PICKS[key][1]() || [];
  const sel = String(selected || 'ALL').split(',').map(x => x.trim()).filter(Boolean), isAll = !sel.length || sel.some(x => x.toUpperCase() === 'ALL');
  const extra = isAll ? [] : sel.filter(x => !all.some(v => String(v).toUpperCase() === x.toUpperCase()));   // keep values no longer in the roster
  box.innerHTML = `<label><input type="checkbox" value="ALL" ${isAll ? 'checked' : ''}> All</label>` +
    all.concat(extra).map(v => `<label><input type="checkbox" value="${esc(v)}" ${!isAll && sel.some(x => x.toUpperCase() === String(v).toUpperCase()) ? 'checked' : ''}> ${esc(v)}</label>`).join('') +
    (all.length ? '' : '<span class="none">Upload students first to pick specific values.</span>');
  box.onchange = e => {
    const cbs = [...box.querySelectorAll('input')], allCb = cbs[0];
    if (e.target === allCb && allCb.checked) cbs.slice(1).forEach(c => c.checked = false);
    else if (e.target !== allCb && e.target.checked) allCb.checked = false;
    if (!cbs.some(c => c.checked)) allCb.checked = true;
  };
}
function readPick(key) {
  const cbs = [...$('#' + PICKS[key][0]).querySelectorAll('input')];
  if (!cbs.length || cbs[0].checked) return 'ALL';
  const v = cbs.filter(c => c.checked).map(c => c.value);
  return v.length ? v.join(',') : 'ALL';
}
async function openAssessmentForm(a) {
  try { await loadFilters(); } catch (e) { /* keep the lists we already have */ }
  $('#afHead').textContent = a ? 'Edit assessment' : 'New assessment'; $('#afMsg').classList.add('hidden');
  const def = { id: '', title: '', date: today(), startTime: '', endTime: '', duration: 30, instructions: '', dept: 'ALL', year: 'ALL', section: 'ALL', perStudent: 0, perQuestionSeconds: 0,
    negativeType: 'PERCENT', negativeValue: 25, violationPenalty: 1, maxViolations: 3, passPercentage: 40, resultMode: 'NEXT_DAY', accessCode: '', releaseAt: '', deviceLock: false, proctor: false, proctorInterval: 30, autoMail: true, shuffle: false, negativeMarking: true, allowNegativeTotal: false, showAnswerKey: true };
  const v = Object.assign(def, a || {});
  v.releaseAt = String(v.releaseAt || '').replace(' ', 'T');
  Object.keys(AF).forEach(k => $('#' + AF[k]).value = v[k] === undefined ? '' : v[k]);
  Object.keys(AFC).forEach(k => $('#' + AFC[k]).checked = !!v[k]);
  Object.keys(PICKS).forEach(k => renderPick(k, v[k]));
  G.editQuota = a ? a.quota : {};
  openModal('aModal');
}
function readAssessmentForm() {
  const o = {};
  Object.keys(AF).forEach(k => o[k] = $('#' + AF[k]).value);
  Object.keys(AFC).forEach(k => o[k] = $('#' + AFC[k]).checked);
  Object.keys(PICKS).forEach(k => o[k] = readPick(k));
  o.id = o.id || undefined; o.quota = G.editQuota || {};
  return o;
}
$('#afSave').onclick = () => guard($('#afSave'), async () => {
  const r = await api('adminSaveAssessment', T, readAssessmentForm());
  if (!r.success) { $('#afMsg').textContent = r.message; $('#afMsg').classList.remove('hidden'); return; }
  closeModal('aModal'); toast('Assessment saved');
  await renderAssessments();
  if (!$('#af-id').value) { goPage('pool'); $('#poolSel').value = r.id; loadPool(); toast('Now add questions to the pool'); }
  else if ($('#page-pool').classList.contains('active')) loadPool();
});

/* ====================== SETTINGS ====================== */
PAGE_HOOKS.settings = async () => {
  try { const s = await api('adminGetSettings', T); $('#setName').value = s.appName; $('#setPw').value = s.defaultStudentPassword; $('#setPass').value = s.defaultPassPercentage; } catch (e) { toast(e.message, 'error'); }
};
$('#setSave').onclick = () => guard($('#setSave'), async () => { const r = await api('adminSaveSettings', T, { appName: $('#setName').value, defaultStudentPassword: $('#setPw').value, defaultPassPercentage: $('#setPass').value }); toast(r.success ? 'Settings saved' : r.message, r.success ? 'success' : 'error'); });
$('#apSave').onclick = () => guard($('#apSave'), async () => { const r = await api('changePassword', T, $('#apOld').value, $('#apNew').value); toast(r.message, r.success ? 'success' : 'error'); if (r.success) { $('#apOld').value = $('#apNew').value = ''; } });
if (AD.mustChange) {
  openModal('mustModal');
  $('#mBtn').onclick = async () => {
    const m = $('#mMsg'); m.classList.add('hidden');
    try { const r = await api('changePassword', T, $('#mOld').value, $('#mNew').value); if (!r.success) { m.textContent = r.message; m.classList.remove('hidden'); return; } AD.mustChange = false; setSession(AD); closeModal('mustModal'); toast('Password changed'); } catch (e) { m.textContent = e.message; m.classList.remove('hidden'); }
  };
}

(async () => { try { await loadFilters(); await loadAssessments(); fillAssessSelects(); } catch (e) { toast(e.message, 'error'); } const p = location.hash.slice(1); goPage(PAGE_TITLES[p] ? p : 'dashboard'); })();
