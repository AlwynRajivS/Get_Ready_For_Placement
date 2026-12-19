/* Admin portal part 4: analytics, announcements, e-mail actions, device unlock */

/* ================= ANALYTICS ================= */
PAGE_HOOKS.analytics = async () => {
  if (!$('#anDept').options.length) {
    const opt = (arr, l) => `<option value="">${l}</option>` + arr.map(v => `<option>${esc(v)}</option>`).join('');
    $('#anDept').innerHTML = opt(G.filters.departments, 'All depts'); $('#anYear').innerHTML = opt(G.filters.years, 'All years'); $('#anSec').innerHTML = opt(G.filters.sections, 'All sections');
  }
};
let AN = null;
const heatColor = v => v === null ? 'transparent' : `hsl(${Math.round(Math.max(0, Math.min(100, v)) * 1.2)},65%,${document.documentElement.getAttribute('data-theme') === 'dark' ? 30 : 82}%)`;
const barRow = (label, v, cls) => `<div style="display:grid;grid-template-columns:150px 1fr 52px;gap:8px;align-items:center;margin:5px 0;font-size:12.5px"><span class="nowrap" style="overflow:hidden;text-overflow:ellipsis">${esc(label)}</span><div class="bar ${cls || (v >= 70 ? 'ok' : v >= 40 ? 'warn' : 'err')}"><i style="width:${Math.max(2, Math.min(100, v))}%"></i></div><b>${Math.round(v)}%</b></div>`;
$('#anGo').onclick = () => guard($('#anGo'), async () => {
  const d = await api('adminAnalytics', T, { from: $('#anFrom').value, to: $('#anTo').value, dept: $('#anDept').value, year: $('#anYear').value, section: $('#anSec').value });
  if (!d.success) return toast(d.message, 'error');
  AN = d; $('#anCsv').classList.remove('hidden'); $('#anPdf').classList.remove('hidden'); renderAnalytics();
}, 'Loading');
function renderAnalytics() {
  const d = AN, o = d.overall;
  if (!o.assessments) { $('#anBody').innerHTML = '<div class="card empty">No assessments found for these filters.</div>'; return; }
  $('#anBody').innerHTML = `
  <div class="card"><div class="grid cols-auto">${kpi(o.assessments, 'Assessments')}${kpi(o.students, 'Students')}${kpi(o.attempts, 'Attempts')}${kpi(pct(o.avgScorePct), 'Avg score')}${kpi(pct(o.avgAccuracy), 'Avg accuracy')}${kpi(o.violations, 'Violations')}</div></div>
  <div class="card"><h3>📈 Trend by assessment</h3>${d.trend.map(t => `<div style="margin:8px 0"><div class="flex-between small"><b>${esc(t.date)} · ${esc(t.title)}</b><span class="muted">${t.participants}/${t.eligible} attended · pass ${Math.round(t.passRate)}% · ${t.violations} viol.</span></div>${barRow('Avg score', t.avgScorePct)}${barRow('Participation', t.participation, 'ok')}</div>`).join('')}</div>
  <div class="grid cols-2"><div class="card"><h3>🏫 Department comparison</h3>${d.byDept.map(x => `<div style="margin:8px 0"><b class="small">${esc(x.name)}</b> <span class="muted small">${x.students} students · participation ${Math.round(x.participation)}%</span>${barRow('Avg score', x.avgScorePct)}${barRow('Accuracy', x.avgAccuracy)}</div>`).join('') || '<div class="empty">No data</div>'}</div>
    <div class="card"><h3>👥 Section comparison</h3>${d.bySection.map(x => `<div style="margin:8px 0"><b class="small">${esc(x.name)}</b> <span class="muted small">${x.students} students</span>${barRow('Avg score', x.avgScorePct)}</div>`).join('') || '<div class="empty">No data</div>'}</div></div>
  <div class="card"><h3>🔥 Topic × department heat-map <span class="muted small">(accuracy %)</span></h3><div class="table-wrap"><table class="compact"><thead><tr><th>Dept</th>${d.topics.map(t => `<th>${esc(t)}</th>`).join('')}</tr></thead><tbody>${d.heatmap.map(r => `<tr><td><b>${esc(r.dept)}</b></td>${r.cells.map(c => `<td style="text-align:center;background:${heatColor(c ? c.accuracy : null)}">${c ? Math.round(c.accuracy) + '%' : '–'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <h4 class="mt">Topics, weakest first</h4>${d.topicTotals.map(t => barRow(t.topic, t.accuracy)).join('')}</div>
  <div class="card"><h3>🚨 Students needing attention (${d.atRisk.length})</h3>${d.atRisk.length ? `<div class="table-wrap"><table class="compact"><thead><tr><th>Roll</th><th>Name</th><th>Dept/Yr/Sec</th><th>Taken</th><th>Avg score</th><th>Why</th></tr></thead><tbody>${d.atRisk.map(s => `<tr><td>${esc(s.rollNo)}</td><td>${esc(s.name)}</td><td>${esc(s.dept)}/${esc(s.year)}/${esc(s.section)}</td><td>${s.taken}/${s.eligible}</td><td>${Math.round(s.avgScorePct)}%</td><td>${esc(s.reason)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="msg ok">Nobody flagged 🎉</div>'}</div>`;
}
$('#anPdf').onclick = e => guard(e.target, async () => downloadPdf(await api('adminAnalyticsPdf', T, { from: $('#anFrom').value, to: $('#anTo').value, dept: $('#anDept').value, year: $('#anYear').value, section: $('#anSec').value })));
$('#anCsv').onclick = () => {
  const d = AN, out = [['TREND BY ASSESSMENT'], ['Date', 'Assessment', 'Eligible', 'Attended', 'Participation %', 'Avg score %', 'Avg accuracy %', 'Pass rate %', 'Violations']];
  d.trend.forEach(t => out.push([t.date, t.title, t.eligible, t.participants, t.participation, t.avgScorePct, t.avgAccuracy, t.passRate, t.violations]));
  out.push([], ['DEPARTMENT / SECTION'], ['Group', 'Students', 'Attempts', 'Participation %', 'Avg score %', 'Avg accuracy %', 'Violations']);
  d.byDept.concat(d.bySection).forEach(x => out.push([x.name, x.students, x.attempts, x.participation, x.avgScorePct, x.avgAccuracy, x.violations]));
  out.push([], ['TOPIC x DEPARTMENT ACCURACY %'], ['Dept'].concat(d.topics));
  d.heatmap.forEach(r => out.push([r.dept].concat(r.cells.map(c => c ? c.accuracy : ''))));
  out.push([], ['STUDENTS NEEDING ATTENTION'], ['Roll', 'Name', 'Dept', 'Year', 'Section', 'Taken', 'Eligible', 'Avg score %', 'Reason']);
  d.atRisk.forEach(s => out.push([s.rollNo, s.name, s.dept, s.year, s.section, s.taken, s.eligible, s.avgScorePct, s.reason]));
  downloadCsv('analytics.csv', out);
};

/* ================= ANNOUNCEMENTS ================= */
let ANNS = [];
PAGE_HOOKS.announce = () => loadAnn();
async function loadAnn() {
  try {
    ANNS = await api('adminListAnnouncements', T);
    $('#annList').innerHTML = ANNS.length ? ANNS.map(a => `<div class="impact-card"><div class="flex-between flex-wrap"><b>${a.pinned ? '📌 ' : ''}${esc(a.title)}</b><span class="muted small">${esc(a.dept)}/${esc(a.year)}/${esc(a.section)}${a.expiresOn ? ' · until ' + a.expiresOn : ''}</span></div>
      <div class="small mt" style="white-space:pre-wrap">${esc(a.message)}</div><div class="flex flex-wrap mt"><button class="btn small ghost" data-act="annEdit" data-id="${esc(a.id)}">Edit</button><button class="btn small outline" data-act="annMail" data-id="${esc(a.id)}">✉ E-mail mentors</button><button class="btn small danger" data-act="annDel" data-id="${esc(a.id)}">Delete</button></div></div>`).join('') : '<div class="empty">No announcements yet.</div>';
  } catch (e) { $('#annList').innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }
}
function annClear() { ['anId', 'ann-title', 'ann-msg', 'ann-exp'].forEach(i => $('#' + i).value = ''); ['ann-dept', 'ann-year', 'ann-sec'].forEach(i => $('#' + i).value = 'ALL'); $('#ann-pin').checked = false; $('#annSave').textContent = 'Publish'; }
$('#annClear').onclick = annClear;
$('#annSave').onclick = () => guard($('#annSave'), async () => {
  const r = await api('adminSaveAnnouncement', T, { id: $('#anId').value || undefined, title: $('#ann-title').value, message: $('#ann-msg').value, dept: $('#ann-dept').value, year: $('#ann-year').value, section: $('#ann-sec').value, expiresOn: $('#ann-exp').value, pinned: $('#ann-pin').checked });
  if (!r.success) return toast(r.message, 'error'); toast('Announcement published'); annClear(); loadAnn();
});
ACTIONS.annEdit = d => { const a = ANNS.find(x => x.id === d.id); $('#anId').value = a.id; $('#ann-title').value = a.title; $('#ann-msg').value = a.message; $('#ann-dept').value = a.dept; $('#ann-year').value = a.year; $('#ann-sec').value = a.section; $('#ann-exp').value = a.expiresOn; $('#ann-pin').checked = a.pinned; $('#annSave').textContent = 'Update'; window.scrollTo({ top: 0, behavior: 'smooth' }); };
ACTIONS.annDel = async d => { if (!await confirmBox('Delete announcement', 'Remove this announcement?', 'Delete')) return; try { const r = await api('adminDeleteAnnouncement', T, d.id); toast(r.success ? 'Deleted' : r.message, r.success ? 'success' : 'error'); loadAnn(); } catch (e) { toast(e.message, 'error'); } };

/* ================= E-MAIL + DEVICE + PDF ACTIONS ================= */
const mailAction = (fn, title, text) => async d => {
  if (!await confirmBox(title, text, 'Send')) return;
  toast('Sending…');
  try { const r = await api(fn, T, d.id); toast(r.message, r.success ? 'success' : 'error'); } catch (e) { toast(e.message, 'error'); }
};
ACTIONS.annMail = mailAction('adminEmailAnnouncement', 'E-mail announcement', 'Send this announcement by e-mail to the mentors of the matching students (one mail per mentor)?');
ACTIONS.mailResults = mailAction('adminEmailResults', 'E-mail results', 'E-mail the marks and impact analysis of each student to their mentor (PDF with question-wise marks attached)? Results must be released first.');
ACTIONS.mailRemind = mailAction('adminEmailReminder', 'Remind absentees', 'E-mail each mentor the list of their mentees who have not started this assessment?');
ACTIONS.attUnlock = async d => { try { const r = await api('adminUnlockDevice', T, d.id); toast(r.message, r.success ? 'success' : 'error'); } catch (e) { toast(e.message, 'error'); } };
ACTIONS.stuPdf = async (d, b) => { setBusy(b, true); try { downloadPdf(await api('adminStudentReportPdf', T, d.id)); } catch (e) { toast(e.message, 'error'); } setBusy(b, false); };

/* ================= AUTOMATIC MENTOR E-MAILS ================= */
async function loadAutoMail() {
  try {
    const s = await api('adminAutoMailStatus', T);
    $('#amStatus').className = 'msg ' + (s.enabled ? 'ok' : 'warn');
    $('#amStatus').innerHTML = (s.enabled ? '✅ <b>ON</b> — checked every 10 minutes.' : '⚠️ <b>OFF</b> — turn it on so mentors are mailed automatically when tests end.') + (s.quota !== null ? ` <span class="muted">E-mails left today: ${s.quota}</span>` : '');
    const okV = s.version && /mail-v4/.test(s.version);   /* old deployments return no version */
    $('#amStatus').innerHTML += '<br>' + (okV ? '<span class="muted">Backend ' + esc(s.version) + ' - "E-mail results" and automatic mails use the same new format.</span>'
      : '⚠️ <b>Backend is OLD</b> - "E-mail results" still sends the old format. In Apps Script: Deploy → Manage deployments → ✏️ Edit → Version: <b>New version</b> → Deploy.');
  } catch (e) { $('#amStatus').textContent = e.message; }
}
const prevSettingsHook = PAGE_HOOKS.settings;
PAGE_HOOKS.settings = async () => { loadAutoMail(); if (prevSettingsHook) await prevSettingsHook(); };
$('#amOn').onclick = () => guard($('#amOn'), async () => { const r = await api('adminEnableAutoMail', T, true); toast(r.message, r.success ? 'success' : 'error'); loadAutoMail(); });
$('#amOff').onclick = () => guard($('#amOff'), async () => { const r = await api('adminEnableAutoMail', T, false); toast(r.message, r.success ? 'success' : 'error'); loadAutoMail(); });
$('#amRun').onclick = () => guard($('#amRun'), async () => {
  const r = await api('adminRunAutoMail', T);
  toast(r.success ? `${r.sent} mail(s) sent for ${r.assessments} finished assessment(s).` + (r.notes.length ? ' ' + r.notes.join('; ') : '') : r.message, r.success ? 'success' : 'error'); loadAutoMail(); loadAssessments();
});
