/* Student portal: dashboard, exam engine with proctoring, results */
const S = getSession('STUDENT');
if (!S) location.replace('index.html');
initTheme();
$('#pName').textContent = S.name;
$('#pMeta').textContent = `${S.id} · ${S.dept} · Yr ${S.year} · Sec ${S.section}`;

function toggleSidebar(open) { $('#sidebar').classList.toggle('open', open); $('#overlay').classList.toggle('show', open); }
const TITLES = { home: 'Home', leaderboard: 'Leaderboard', progress: 'My Progress', results: 'My Results', settings: 'Change Password', practice: 'Practice' };
function goPage(p) {
  $$('.nav-item[data-page]').forEach(n => n.classList.toggle('active', n.dataset.page === p));
  $$('.page').forEach(pg => pg.classList.toggle('active', pg.id === 'page-' + p));
  $('#pageTitle').textContent = TITLES[p]; toggleSidebar(false);
  if (p === 'home') loadHome();
  if (p === 'leaderboard') loadLb();
  if (p === 'progress') { renderCal(); loadTopics(); }
  if (p === 'results') loadHistory();
  if (p === 'practice' && window.loadPractice) loadPractice();
}
$$('.nav-item[data-page]').forEach(n => n.onclick = () => goPage(n.dataset.page));

/* ====================== HOME ====================== */
let HOME = null;
async function loadHome() {
  try {
    HOME = await api('studentGetHome', S.token);
    const st = HOME.stats;
    $('#hTests').textContent = st.tests; $('#hMarks').textContent = st.marks;
    $('#hRank').textContent = st.rank ? '#' + st.rank + ' / ' + st.totalStudents : '–';
    $('#hAcc').textContent = pct(st.accuracy); $('#hStreak').textContent = st.streak; $('#hBest').textContent = st.bestStreak;
    $('#hDays').textContent = st.activeDays; $('#hCorrect').textContent = st.correct;
    const list = HOME.assessments;
    $('#heroTitle').textContent = list.length > 1 ? `Today's ${list.length} Assessments` : "Today's Assessment";
    $('#heroSub').textContent = !list.length ? 'No assessment is scheduled for you today. Enjoy the break or revise old topics!' :
      list.some(a => a.status === 'AVAILABLE' || a.status === 'IN_PROGRESS') ? 'Your assessment is ready. Good luck! 🚀' : 'Check the status below.';
    $('#annBox').innerHTML = (HOME.announcements || []).map(a => `<div class="msg info" style="margin-bottom:10px"><b>${a.pinned ? '📌 ' : '📢 '}${esc(a.title)}</b><div class="small" style="white-space:pre-wrap;margin-top:4px">${esc(a.message)}</div></div>`).join('');
    $('#todayList').innerHTML = list.map(cardHtml).join('');
    $('#upCard').style.display = HOME.upcoming.length ? '' : 'none';
    $('#upList').innerHTML = HOME.upcoming.map(u => `<div class="flex-between" style="padding:6px 0;border-bottom:1px solid var(--border)"><b>${esc(u.title)}</b><span class="muted small">${u.date}${u.startTime ? ' · ' + u.startTime : ''} · ${u.duration} min</span></div>`).join('');
  } catch (e) { $('#heroSub').textContent = e.message; }
}
function rulesList(a) {
  const r = [];
  r.push(`<b>${a.questionCount}</b> questions${a.topics.length ? ' from ' + a.topics.map(esc).join(', ') : ''} (randomly picked for you).`);
  r.push(a.perQuestionSeconds ? `Each question has <b>${a.perQuestionSeconds} seconds</b>; you cannot go back.` : `Total time <b>${a.duration} minutes</b>; you can move between questions freely.`);
  r.push(a.negativeMarking && a.negativeValue > 0 ? `<b>Negative marking:</b> each wrong answer costs ${a.negativeType === 'PERCENT' ? a.negativeValue + '% of the question marks' : a.negativeValue + ' mark(s)'}. Skipped questions cost nothing.` : 'No negative marking for wrong answers.');
  r.push(`<b>Proctoring:</b> the test runs in full screen. Switching tabs/windows, leaving full screen, copy/paste, right-click and developer-tool shortcuts are violations.` +
    ` ${a.violationPenalty > 0 ? `Each violation costs <b>${a.violationPenalty} mark(s)</b>. ` : ''}The test is <b>terminated after ${a.maxViolations} violation${a.maxViolations > 1 ? 's' : ''}</b>.`);
  if (a.endTime) r.push(`The assessment window closes at <b>${a.endTime}</b>.`);
  return '<ul>' + r.map(x => '<li>' + x + '</li>').join('') + '</ul>';
}
function cardHtml(a) {
  let action = '';
  if (a.status === 'AVAILABLE') action = `<button class="btn" data-act="start" data-id="${esc(a.id)}">▶ Start Assessment</button>`;
  else if (a.status === 'IN_PROGRESS') action = `<button class="btn" data-act="start" data-id="${esc(a.id)}">↻ Resume Assessment</button>`;
  else if (a.attemptId && (a.status === 'COMPLETED' || a.status === 'TERMINATED')) action = `<button class="btn outline" data-act="viewres" data-id="${esc(a.attemptId)}">View result</button>`;
  const sum = a.summary ? `<div class="msg ok">Score <b>${a.summary.finalScore} / ${a.summary.maxScore}</b> · ${a.summary.correct} correct · ${a.summary.wrong} wrong · ${a.summary.violations} violation(s)</div>` :
    (a.status === 'COMPLETED' || a.status === 'TERMINATED') ? `<div class="msg info">${a.status === 'TERMINATED' ? 'Your test was terminated because of violations. ' : 'Submitted. '}Results are not published yet.</div>` : '';
  return `<div class="a-card"><div class="flex-between"><h3>${esc(a.title)}</h3>${statusBadge(a.status)}</div>
    <div class="a-meta"><span>📅 ${a.date}</span><span>⏱ ${a.duration} min</span><span>❓ ${a.questionCount} questions</span>${a.startTime ? `<span>🕘 ${a.startTime}${a.endTime ? ' – ' + a.endTime : ''}</span>` : ''}</div>
    <div class="chips">${a.topics.map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>
    <div class="rules">${rulesList(a)}</div>${sum}<div class="mt">${action}</div></div>`;
}
function deviceId() {
  try { let v = localStorage.getItem('odoa_dev'); if (!v) { v = 'd' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('odoa_dev', v); } return v; } catch (e) { return 'nodev'; }
}
ACTIONS.start = d => openInstructions(d.id);
ACTIONS.viewres = d => viewResult(d.id);

function openInstructions(id) {
  const a = HOME.assessments.find(x => x.id === id); if (!a) return;
  $('#iTitle').textContent = a.title;
  $('#iBody').innerHTML = (a.instructions ? `<div class="msg info">${renderContent(a.instructions)}</div>` : '') +
    `<div class="rules">${rulesList(a)}</div><ul class="muted small" style="margin-left:18px"><li>Do not refresh or close the page. If something goes wrong, log in again and press <b>Resume</b> — the timer keeps running.</li><li>Your answers are saved automatically.</li></ul>`;
  if (a.needsCode && a.status === 'AVAILABLE') $('#iBody').innerHTML += '<div class="field mt"><label>🔑 Access code (ask your invigilator)</label><input id="iCode" autocomplete="off"></div>';
  if (a.proctor) $('#iBody').innerHTML += '<div class="msg warn small">📷 <b>Camera proctoring is ON.</b> You must allow your camera. A small photo is taken about every ' + a.proctorInterval + ' seconds during the test and shown only to your admin. Keep your face visible and stay alone. Turning the camera off counts as a violation.</div>';
  if (a.deviceLock) $('#iBody').innerHTML += '<div class="msg warn small">This test is locked to the device you start it on.</div>';
  $('#iAgree').checked = false; $('#iStart').disabled = true; $('#iStart').dataset.id = id;
  openModal('instrModal');
}
$('#iAgree').onchange = e => $('#iStart').disabled = !e.target.checked;
const fsSupported = () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
const inFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
/* must be called straight from a click handler (browsers only allow full screen inside a user gesture) */
function enterFs() {
  try {
    const el = document.documentElement, p = el.requestFullscreen ? el.requestFullscreen() : (el.webkitRequestFullscreen ? el.webkitRequestFullscreen() : null);
    if (p && p.catch) p.catch(() => { });
  } catch (e) { /* ignored - the full-screen gate will ask again */ }
}
$('#iStart').onclick = async e => {
  const btn = e.currentTarget, id = btn.dataset.id;
  enterFs();                                  // inside the click gesture, before any network wait
  const ha = HOME.assessments.find(x => x.id === id);
  const camP = ha && ha.proctor ? openCam() : null;   // permission prompt starts inside the click too
  setBusy(btn, true, 'Preparing');
  try {
    if (camP) { const ok = await camP; if (!ok) { toast('Camera access is required for this proctored test. Allow the camera and try again.', 'error'); setBusy(btn, false); return; } }
    const p = await api('studentStartAttempt', S.token, id, ($('#iCode') || {}).value || '', deviceId());
    if (!p.success && p.needsCode) { toast(p.message, 'error'); stopCam(); setBusy(btn, false); return; }
    if (!p.success) { stopCam(); closeModal('instrModal'); toast(p.message, 'error'); loadHome(); return; }
    closeModal('instrModal');
    await beginExam(p);
  } catch (err) { toast(err.message, 'error'); }
  setBusy(btn, false);
};

/* ====================== EXAM ENGINE ====================== */
let X = null;
const VLABEL = { CAMERA_OFF: 'Camera turned off or blocked', TAB_SWITCH: 'Tab switch / page hidden', WINDOW_BLUR: 'Window or app focus lost', FULLSCREEN_EXIT: 'Exited full-screen mode', COPY: 'Copy attempted', CUT: 'Cut attempted', PASTE: 'Paste attempted', RIGHT_CLICK: 'Right-click attempted', PRINT_SHORTCUT: 'Print shortcut', SAVE_SHORTCUT: 'Save-page shortcut', VIEW_SOURCE: 'View-source shortcut', DEVTOOLS_SHORTCUT: 'Developer-tools shortcut' };

async function beginExam(p) {
  X = { attemptId: p.attemptId, qs: p.questions, ans: p.answers || {}, times: p.times || {}, cfg: p.config, idx: 0, endEpoch: p.endEpoch,
    offset: p.serverNow - Date.now(), viol: p.violations || 0, running: true, armed: false, paused: false, lastV: 0, qStart: Date.now(),
    perQ: p.config.perQuestionSeconds > 0, saving: false, dirty: false, finishing: false, noFs: false, spent: {}, font: 16, warned: {}, marks: loadMarks(p.attemptId) };
  X.qs.forEach(q => { X.spent[q.qid] = (X.times[q.qid] || 0) * 1000; });
  if (X.perQ) { const i = X.qs.findIndex(q => !X.ans[q.qid] && budgetLeft(q) > 0); X.idx = i < 0 ? 0 : i; }
  $('#xTitle').textContent = X.cfg.title;
  $('#xQTimer').classList.toggle('hidden', !X.perQ);
  $('#xCard').style.fontSize = ''; $('#xSave').textContent = '';
  $('#exam').classList.add('show'); document.body.style.overflow = 'hidden';
  updViol();
  X.noFs = !fsSupported();                    // e.g. iPhone: no full-screen API, so it is simply not enforced
  X.wasFs = inFs();
  fsGate();
  X.graceUntil = Date.now() + 1500;
  setTimeout(() => { if (X && X.running) X.armed = true; }, 1500);
  X.ticker = setInterval(tick, 500);
  if (X.cfg.proctor) startProctor(X.cfg.proctorInterval || 30); else stopCam();
  renderQ();
}
/* "marked for review" flags live in the browser only (no backend change) and survive a page reload */
const marksKey = id => 'odoa_rev_' + id;
function loadMarks(id) { try { return JSON.parse(localStorage.getItem(marksKey(id)) || '{}') || {}; } catch (e) { return {}; } }
function saveMarks() { try { localStorage.setItem(marksKey(X.attemptId), JSON.stringify(X.marks)); } catch (e) { /* private mode */ } }
/* Not in full screen yet (the browser refused, or the student pressed Esc): show a gate with a button. Only LEAVING full screen after having been in it is a violation. */
function fsGate() {
  if (!X || X.noFs) { $('#fsGate').classList.add('hidden'); return; }
  const fs = inFs(); if (fs) X.wasFs = true;
  $('#fsGate').classList.toggle('hidden', fs || X.paused || X.finishing || !X.running);
}
/* ====================== CAMERA PROCTORING (periodic snapshots, only when the admin enabled it) ====================== */
const CAM = { stream: null, snapT: null, detector: null, lost: false, busy: false };
function openCam() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.resolve(false);
  return navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240, facingMode: 'user' }, audio: false })
    .then(st => { stopCam(); CAM.stream = st; CAM.lost = false; const v = $('#camPrev'); v.srcObject = st; v.classList.remove('hidden'); try { v.play(); } catch (e) { /* autoplay */ } return true; })
    .catch(() => false);
}
function stopCam() {
  clearInterval(CAM.snapT); CAM.snapT = null;
  if (CAM.stream) { CAM.stream.getTracks().forEach(t => { try { t.stop(); } catch (e) { /* ignore */ } }); CAM.stream = null; }
  const v = $('#camPrev'); if (v) { v.srcObject = null; v.classList.add('hidden'); }
  const g = $('#camGate'); if (g) g.classList.add('hidden');
}
function camAlive() { return !!(CAM.stream && CAM.stream.getVideoTracks().some(t => t.readyState === 'live' && t.enabled)); }
function startProctor(sec) {
  try { if ('FaceDetector' in window) CAM.detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 3 }); } catch (e) { CAM.detector = null; }
  clearInterval(CAM.snapT);
  setTimeout(snap, 3000);
  CAM.snapT = setInterval(snap, Math.max(15, sec) * 1000);
}
async function snap() {
  if (!X || !X.running || X.finishing || CAM.busy || CAM.lost || !camAlive()) return;
  const v = $('#camPrev'); if (!v.videoWidth) return;
  CAM.busy = true;
  try {
    const c = document.createElement('canvas'); c.width = 320; c.height = 240; c.getContext('2d').drawImage(v, 0, 0, 320, 240);
    let flag = '';
    if (CAM.detector) { try { const f = await CAM.detector.detect(c); flag = f.length === 0 ? 'NO_FACE' : (f.length > 1 ? 'MULTI_FACE' : ''); } catch (e) { CAM.detector = null; } }
    await api('studentProctorSnap', S.token, X.attemptId, c.toDataURL('image/jpeg', 0.6), flag);
  } catch (e) { /* a missed photo is not a violation */ }
  CAM.busy = false;
}
/* called every tick: camera unplugged / blocked / switched off -> one violation + gate until it is turned back on */
function camWatch() {
  if (!X || !X.cfg.proctor || !X.running || X.finishing) return;
  if (camAlive()) { if (CAM.lost) { CAM.lost = false; $('#camGate').classList.add('hidden'); } return; }
  if (!CAM.lost) { CAM.lost = true; raise('CAMERA_OFF'); }
  $('#camGate').classList.remove('hidden');
}
$('#camBtn').onclick = async () => { const ok = await openCam(); if (ok) { CAM.lost = false; $('#camGate').classList.add('hidden'); startProctor(X.cfg.proctorInterval || 30); } else toast('Camera still blocked - allow it in the browser address bar.', 'error'); };
$('#fsBtn').onclick = () => { enterFs(); setTimeout(fsGate, 400); };
const nowMs = () => Date.now() + X.offset;
/* Timed-question mode: every question has its own time budget that is used up across visits. You may move freely, but a question whose time is over becomes read-only. */
function budgetLeft(q) {
  if (!X.perQ) return Infinity;
  const cur = X.qs[X.idx] && X.qs[X.idx].qid === q.qid && X.running ? Date.now() - X.qStart : 0;
  return Math.max(0, X.cfg.perQuestionSeconds * 1000 - (X.spent[q.qid] || 0) - cur);
}
const isLocked = q => X.perQ && budgetLeft(q) <= 0;
function tick() {
  if (!X || !X.running) return;
  fsGate(); camWatch();
  const rem = Math.round((X.endEpoch - nowMs()) / 1000);
  const t = $('#xTimer'); t.textContent = fmtSec(rem); t.classList.toggle('warn', rem <= 60);
  if (rem <= 0) return finishExam(true);
  if (rem <= 300 && !X.warned[300] && X.cfg.duration * 60 > 400) { X.warned[300] = 1; toast('⏳ 5 minutes left', 'error'); }
  if (rem <= 60 && !X.warned[60]) { X.warned[60] = 1; toast('⏳ Only 1 minute left!', 'error'); }
  if (X.perQ && !X.paused) {
    const q = X.qs[X.idx], r = Math.ceil(budgetLeft(q) / 1000), el = $('#xQTimer');
    el.textContent = r; el.classList.toggle('warn', r <= 5);
    if (r <= 0) autoAdvance();
  }
}
function leaveQ() {
  const q = X.qs[X.idx]; if (!q) return;
  X.spent[q.qid] = (X.spent[q.qid] || 0) + (Date.now() - X.qStart); X.qStart = Date.now();
  X.times[q.qid] = Math.round(X.spent[q.qid] / 1000);
}
function go(i) { if (!X || X.finishing || i < 0 || i >= X.qs.length) return; leaveQ(); X.idx = i; queueSave(); renderQ(); }
function autoAdvance() {                       // time for this question is over -> next one that still has time
  leaveQ();
  const n = X.qs.length;
  for (let k = 1; k <= n; k++) { const j = (X.idx + k) % n; if (budgetLeft(X.qs[j]) > 0 && j !== X.idx) { X.idx = j; queueSave(); renderQ(); toast('⏱ Time over for that question — moved on', 'error'); return; } }
  if (X.qs.every(q => budgetLeft(q) <= 0)) finishExam(false); else renderQ();
}
/* Submit is enabled only when every question is attended (a question whose own time is over counts as done) */
function updateSubmit() {
  const b = $('#xSubmit'); if (!b || !X) return;
  const left = X.qs.filter(q => !X.ans[q.qid] && !isLocked(q)).length;
  b.disabled = left > 0;
  b.title = left > 0 ? 'Answer all questions to enable Submit (' + left + ' left)' : 'Submit your assessment';
  b.textContent = left > 0 ? 'Submit (' + left + ' left)' : 'Submit';
}
function renderQ() {
  const q = X.qs[X.idx], n = X.qs.length;
  X.qStart = Date.now();
  const locked = isLocked(q), answered = Object.keys(X.ans).length, marked = X.qs.filter(x => X.marks[x.qid]).length;
  $('#xProg').textContent = `Question ${X.idx + 1} of ${n} · ${answered} answered`;
  const opts = ['A', 'B', 'C', 'D'].filter(k => q['option' + k]).map(k =>
    `<div class="opt ${X.ans[q.qid] === k ? 'sel' : ''}" ${locked ? 'style="opacity:.6;cursor:not-allowed"' : ''} data-act="pick" data-k="${k}"><span class="k">${k}</span><div>${renderContent(q['option' + k])}</div></div>`).join('');
  $('#xCard').innerHTML = `<div class="q-topic"><span class="chip">${esc(q.topic)}</span> <span class="chip">${q.marks} mark${q.marks > 1 ? 's' : ''}</span>${X.marks[q.qid] ? ' <span class="chip" style="background:#FEF3C7;color:#B45309">🚩 Marked for review</span>' : ''}</div>` +
    (locked ? '<div class="msg warn small" style="margin:8px 0">⏱ Time for this question is over — it is now read-only.</div>' : '') +
    (q.imageUrl ? `<img class="q-img" src="${esc(imgUrl(q.imageUrl))}" alt="" draggable="false">` : '') + `<div class="q-text">${renderContent(q.question)}</div>${opts}`;
  typeset($('#xCard'));
  const last = X.idx === n - 1;
  $('#xNext').classList.toggle('hidden', last);
  $('#xPrev').disabled = X.idx === 0;
  $('#xClear').disabled = locked;
  $('#xMark').textContent = X.marks[q.qid] ? '🚩 Unmark review' : '🚩 Mark for review';
  $('#xMark').classList.toggle('active', !!X.marks[q.qid]);
  $('#xPalette').innerHTML = X.qs.map((qq, i) => `<button class="pal ${X.ans[qq.qid] ? 'ans' : ''} ${X.marks[qq.qid] ? 'rev' : ''} ${isLocked(qq) ? 'lock' : ''} ${i === X.idx ? 'cur' : ''}" data-act="goq" data-i="${i}" title="Question ${i + 1}">${i + 1}${X.marks[qq.qid] ? '<b class="flag">🚩</b>' : ''}</button>`).join('');
  $('#xCounts').innerHTML = `<span class="cnt ans">${answered}</span> answered · <span class="cnt">${n - answered}</span> not answered · <span class="cnt rev">${marked}</span> for review`;
  updateSubmit();
  $('#xCard').parentElement.scrollTop = 0;
}
ACTIONS.pick = d => {
  if (!X || X.paused || X.finishing) return;
  const q = X.qs[X.idx]; if (isLocked(q)) return toast('Time for this question is over', 'error');
  X.ans[q.qid] = d.k; queueSave();
  $$('#xCard .opt').forEach(o => o.classList.toggle('sel', o.dataset.k === d.k));
  const pb = $$('#xPalette .pal')[X.idx]; if (pb) pb.classList.add('ans');
  $('#xProg').textContent = `Question ${X.idx + 1} of ${X.qs.length} · ${Object.keys(X.ans).length} answered`;
  const answered = Object.keys(X.ans).length; $('#xCounts').innerHTML = `<span class="cnt ans">${answered}</span> answered · <span class="cnt">${X.qs.length - answered}</span> not answered · <span class="cnt rev">${X.qs.filter(x => X.marks[x.qid]).length}</span> for review`;
  updateSubmit();
};
ACTIONS.goq = d => go(+d.i);
ACTIONS.goqClose = d => { closeModal('cModal'); X.paused = false; X.qStart = Date.now(); go(+d.i); };
$('#xPrev').onclick = () => go(X.idx - 1);
$('#xNext').onclick = () => go(X.idx + 1);
$('#xClear').onclick = () => { const q = X.qs[X.idx]; if (isLocked(q)) return; delete X.ans[q.qid]; queueSave(); renderQ(); };
function toggleMark() { const q = X.qs[X.idx]; if (X.marks[q.qid]) delete X.marks[q.qid]; else X.marks[q.qid] = 1; saveMarks(); renderQ(); }
$('#xMark').onclick = () => { if (X && !X.paused) toggleMark(); };
function jumpTo(pred, label) {
  const n = X.qs.length;
  for (let k = 1; k <= n; k++) { const j = (X.idx + k) % n; if (pred(X.qs[j]) && j !== X.idx) return go(j); }
  toast('No ' + label + ' questions', 'success');
}
$('#xNextUn').onclick = () => X && jumpTo(q => !X.ans[q.qid], 'unanswered');
$('#xNextMk').onclick = () => X && jumpTo(q => X.marks[q.qid], 'marked');
$('#xFontUp').onclick = () => { X.font = Math.min(26, X.font + 2); $('#xCard').style.fontSize = X.font + 'px'; };
$('#xFontDn').onclick = () => { X.font = Math.max(12, X.font - 2); $('#xCard').style.fontSize = X.font + 'px'; };
$('#xSubmit').onclick = () => {
  if (!X || $('#xSubmit').disabled) return toast('Answer all questions before submitting', 'error');
  leaveQ();
  const un = X.qs.map((q, i) => X.ans[q.qid] ? 0 : i + 1).filter(Boolean), mk = X.qs.map((q, i) => X.marks[q.qid] ? i + 1 : 0).filter(Boolean);
  const chips = (arr, cls) => arr.map(i => `<button class="pal ${cls}" data-act="goqClose" data-i="${i - 1}" style="margin:2px">${i}</button>`).join('');
  $('#cMsg').innerHTML = `You answered <b>${X.qs.length - un.length}</b> of <b>${X.qs.length}</b> questions.` +
    (un.length ? `<div class="mt"><b style="color:var(--err)">${un.length} unanswered</b> (tap to go): ${chips(un, '')}</div>` : '') +
    (mk.length ? `<div class="mt"><b style="color:var(--warn)">${mk.length} marked for review</b> (tap to go): ${chips(mk, 'rev')}</div>` : '') +
    '<div class="mt small muted">You cannot change answers after submitting.</div>';
  X.paused = true; openModal('cModal');
};
$('#cNo').onclick = () => { closeModal('cModal'); X.paused = false; X.qStart = Date.now(); };
$('#cYes').onclick = () => { closeModal('cModal'); finishExam(false); };
/* keyboard: ← → (or P / N) move, A-D or 1-4 pick, M marks for review */
document.addEventListener('keydown', e => {
  if (!X || !X.running || X.paused || X.finishing || e.ctrlKey || e.metaKey || e.altKey) return;
  if ((e.target.tagName || '') === 'INPUT' || (e.target.tagName || '') === 'TEXTAREA') return;
  const k = String(e.key || '').toLowerCase(), pick = { a: 'A', b: 'B', c: 'C', d: 'D', 1: 'A', 2: 'B', 3: 'C', 4: 'D' }[k];
  if (pick) { if (X.qs[X.idx]['option' + pick]) ACTIONS.pick({ k: pick }); }
  else if (k === 'arrowright' || k === 'n') go(X.idx + 1);
  else if (k === 'arrowleft' || k === 'p') go(X.idx - 1);
  else if (k === 'm') toggleMark();
});

/* ---- autosave (one request at a time; always sends the latest state) ---- */
function queueSave() { X.dirty = true; clearTimeout(X.saveT); X.saveT = setTimeout(flushSave, 700); }
async function flushSave() {
  if (!X || X.saving || !X.dirty || X.finishing) return;
  X.saving = true; X.dirty = false; $('#xSave').textContent = 'Saving…';
  let okSave = true;
  try { await api('studentSaveProgress', S.token, X.attemptId, X.ans, X.times); } catch (e) { okSave = false; if (X) X.dirty = true; }
  if (X) { $('#xSave').textContent = okSave ? 'Saved ✓' : 'Offline — retrying…'; X.saving = false; if (X.dirty) X.saveT = setTimeout(flushSave, 1500); }
}

async function finishExam(auto) {
  if (!X || X.finishing) return;
  X.finishing = true; X.running = false; clearInterval(X.ticker); clearTimeout(X.saveT);
  leaveQ(); closeModal('cModal'); closeModal('vModal');
  $('#xCard').innerHTML = '<div class="center"><span class="spinner" style="width:28px;height:28px"></span><p class="mt">Submitting your answers…</p></div>';
  let res = null, err = null;
  try { res = await apiRetry('studentSubmit', [S.token, X.attemptId, X.ans, X.times, !!auto], 5); } catch (e) { err = e; }
  exitFs(); $('#exam').classList.remove('show'); document.body.style.overflow = '';
  if (err) { X.finishing = false; X.running = true; showDone('⚠️', 'Could not submit', err.message + ' — your answers are saved on the server. Log in again and press Resume.'); X = null; return; }
  let msg = res.resultVisible && res.summary ? `Your score: ${res.summary.finalScore} / ${res.summary.maxScore}` :
    (res.resultMode === 'MANUAL' ? 'Results will be published by your admin.' : `Results will be published after ${res.date}.`);
  showDone(auto ? '⏰' : '✅', auto ? 'Time is up — auto-submitted' : 'Submitted successfully', msg);
  X = null;
}
function exitFs() { stopCam(); $('#fsGate').classList.add('hidden'); if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => { }); }
function showDone(icon, title, msg) { $('#dIcon').textContent = icon; $('#dTitle').textContent = title; $('#dMsg').textContent = msg; openModal('dModal'); }
$('#dBtn').onclick = () => { closeModal('dModal'); loadHome(); };

/* ---- proctoring ---- */
function updViol() {
  const b = $('#xViol'), n = X.viol, m = X.cfg.maxViolations;
  b.textContent = `Violations ${n}/${m}`; b.className = 'vbadge' + (n >= m - 1 && n > 0 ? ' danger' : n > 0 ? ' some' : '');
}
const VHELP = {
  CAMERA_OFF: 'Keep your camera on for the whole test. Turn it back on to continue.',
  TAB_SWITCH: 'The test page was hidden: another tab/window was opened or the browser was minimised.',
  WINDOW_BLUR: 'The browser window lost focus: a pop-up, notification, another app, the taskbar, or clicking outside the browser took focus.',
  FULLSCREEN_EXIT: 'Full-screen mode ended: the Esc key, F11, a swipe/gesture or a system pop-up closed it.',
  COPY: 'A copy action was attempted.', CUT: 'A cut action was attempted.', PASTE: 'A paste action was attempted.', RIGHT_CLICK: 'The right-click menu was opened.'
};
/* what the browser reported at the moment of the event - shown in the pop-up so the cause can be identified */
function snap(ev, e) {
  const t = e && e.target && e.target.tagName ? e.target.tagName + (e.target.className && String(e.target.className).slice ? '.' + String(e.target.className).split(' ')[0] : '') : '-';
  return `event=${ev}; window focus=${document.hasFocus()}; page hidden=${document.hidden}; full screen=${inFs()}; target=${t}; time=${new Date().toLocaleTimeString()}`;
}
async function raise(type, detail) {
  if (!X || !X.running || !X.armed || X.paused || X.finishing) return;
  if (Date.now() < X.graceUntil || Date.now() - X.lastV < 2500) return;
  X.lastV = Date.now(); X.paused = true; leaveQ();
  $('#vTitle').textContent = '⚠ Violation detected'; $('#vMsg').innerHTML = '<b>' + esc(VLABEL[type] || type) + '</b><div class="small muted" style="margin-top:4px">' + esc(VHELP[type] || '') + '</div>'; $('#vInfo').innerHTML = 'Recording…';
  $('#vBtn').classList.add('hidden'); openModal('vModal');
  let r = null;
  for (let i = 0; i < 3 && !r; i++) {
    try { r = await api('studentRecordViolation', S.token, X.attemptId, type, X.idx + 1, X.ans, X.times); } catch (e) { await new Promise(z => setTimeout(z, 1200)); }
  }
  if (!X) return;
  if (!r || !r.success) { r = { count: X.viol + 1, allowed: X.cfg.maxViolations, penalty: X.cfg.violationPenalty, terminated: false, offline: true }; }
  X.viol = r.count; updViol();
  if (r.terminated) {
    X.running = false; clearInterval(X.ticker); closeModal('vModal'); exitFs(); $('#exam').classList.remove('show'); document.body.style.overflow = '';
    showDone('⛔', 'Test terminated', `${VLABEL[type] || type}. You reached the limit of ${r.allowed || X.cfg.maxViolations} violation(s). Your answers so far were submitted.`);
    X = null; return;
  }
  $('#vTitle').textContent = `⚠ Violation ${r.count} of ${r.allowed || X.cfg.maxViolations}`;
  $('#vInfo').innerHTML = `${r.penalty > 0 ? `<b>${r.penalty} mark(s)</b> will be deducted for this violation.<br>` : ''}You can have <b>${Math.max(0, (r.allowed || X.cfg.maxViolations) - r.count)}</b> more before the test is terminated.` + (r.offline ? '<br><i>(Could not reach the server — recorded locally.)</i>' : '');
  $('#vBtn').classList.remove('hidden');
}
$('#vBtn').onclick = async () => {
  if (!X.noFs && !inFs()) enterFs();
  closeModal('vModal'); X.graceUntil = Date.now() + 1500; X.lastV = Date.now(); X.qStart = Date.now();
  setTimeout(() => { if (X) X.paused = false; }, 600);
};
const running = () => X && X.running && X.armed && !X.paused && !X.finishing;
document.addEventListener('visibilitychange', e => { if (running() && document.hidden) raise('TAB_SWITCH', snap('visibilitychange', e)); }, true);
const onFsChange = e => { if (!X) return; if (inFs()) { X.wasFs = true; fsGate(); return; } if (X.running && X.armed && !X.paused && !X.noFs && X.wasFs) raise('FULLSCREEN_EXIT', snap('fullscreenchange', e)); fsGate(); };
document.addEventListener('fullscreenchange', onFsChange, true); document.addEventListener('webkitfullscreenchange', onFsChange, true);
window.addEventListener('blur', e => {
  if (!running() || Date.now() < X.graceUntil) return;
  const d = snap('blur', e);
  /* a short focus flicker (double-click, touch, system pop-up) is ignored: only a blur that lasts counts */
  setTimeout(() => { if (!running()) return; if (document.hidden) raise('TAB_SWITCH', d); else if (!document.hasFocus() && !inFsTransition()) raise('WINDOW_BLUR', d); }, 900);
}, true);
let fsTransUntil = 0; const inFsTransition = () => Date.now() < fsTransUntil;
['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, () => { fsTransUntil = Date.now() + 1200; }, true));
/* a double-click / double-tap must never select text, zoom or toggle anything on the exam screen */
document.addEventListener('dblclick', e => { if (X && X.running) { e.preventDefault(); e.stopPropagation(); } }, true);
document.addEventListener('selectstart', e => { if (X && X.running && !/^(INPUT|TEXTAREA)$/.test((e.target.tagName || ''))) e.preventDefault(); }, true);
['copy', 'cut', 'paste'].forEach(ev => document.addEventListener(ev, e => { if (X && X.running && !X.finishing) { e.preventDefault(); if (running()) raise(ev.toUpperCase(), snap(ev, e)); } }, true));
/* right-click / long-press / two-finger tap: the menu is blocked silently - it is NOT counted as a violation */
document.addEventListener('contextmenu', e => { if (X && X.running) e.preventDefault(); }, true);
document.addEventListener('dragstart', e => { if (X && X.running) e.preventDefault(); }, true);
document.addEventListener('keydown', e => {
  if (!X || !X.running) return;
  const k = String(e.key || '').toLowerCase(), mod = e.ctrlKey || e.metaKey;
  let t = null;
  if (e.key === 'F12' || (mod && e.shiftKey && ['i', 'j', 'c'].includes(k))) t = 'DEVTOOLS_SHORTCUT';
  else if (mod && k === 'p') t = 'PRINT_SHORTCUT'; else if (mod && k === 's') t = 'SAVE_SHORTCUT'; else if (mod && k === 'u') t = 'VIEW_SOURCE';
  if (t) { e.preventDefault(); if (running()) raise(t); }
}, true);
window.addEventListener('beforeunload', e => { if (X && X.running && !X.finishing) { e.preventDefault(); e.returnValue = ''; } });

/* ====================== LEADERBOARD ====================== */
let lbPeriod = 'day';
$$('#lbTabs .t').forEach(t => t.onclick = () => { lbPeriod = t.dataset.p; $$('#lbTabs .t').forEach(x => x.classList.toggle('active', x === t)); loadLb(); });
$('#lbScope').onchange = loadLb;
async function loadLb() {
  $('#lbBody').innerHTML = '<tr><td colspan="6" class="empty">Loading…</td></tr>';
  try {
    const r = await api('studentGetLeaderboard', S.token, lbPeriod, $('#lbScope').value);
    $('#lbNote').textContent = r.note + (r.me ? ` Your rank: #${r.me.rank} of ${r.total}.` : '');
    $('#lbBody').innerHTML = r.rows.length ? r.rows.map(x => `<tr ${x.me ? 'style="background:var(--info-bg)"' : ''}><td>${rankBadge(x.rank, x.me)}</td><td>${esc(x.rollNo)}</td><td>${esc(x.name)}${x.me ? ' (you)' : ''}</td><td><b>${x.marks}</b></td><td>${x.correct}/${x.attempted}</td><td>${x.tests}</td></tr>`).join('') : '<tr><td colspan="6" class="empty">No published results for this period yet.</td></tr>';
  } catch (e) { $('#lbBody').innerHTML = `<tr><td colspan="6" class="empty">${esc(e.message)}</td></tr>`; }
}

/* ====================== PROGRESS ====================== */
const now0 = new Date(); let calY = now0.getFullYear(), calM = now0.getMonth() + 1;
const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
$('#calPrev').onclick = () => { calM--; if (calM < 1) { calM = 12; calY--; } renderCal(); };
$('#calNext').onclick = () => { calM++; if (calM > 12) { calM = 1; calY++; } renderCal(); };
async function renderCal() {
  $('#calLabel').textContent = MN[calM - 1] + ' ' + calY;
  try {
    const r = await api('studentGetCalendar', S.token, calY, calM), first = new Date(calY, calM - 1, 1).getDay(), td = today();
    let h = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<div class="cal-cell pad muted b">${d}</div>`).join('') + '<div class="cal-cell pad"></div>'.repeat(first);
    r.days.forEach(d => { h += `<div class="cal-cell ${d.tests ? (d.perfect ? 'allcorrect' : 'attempted') : ''} ${d.date === td ? 'today' : ''}" title="${d.tests ? d.tests + ' assessment(s), ' + d.correct + '/' + d.attempted + ' correct, ' + d.marks + ' marks' : 'No attempt'}">${d.day}</div>`; });
    $('#calGrid').innerHTML = h;
  } catch (e) { $('#calGrid').innerHTML = esc(e.message); }
}
async function loadTopics() {
  try {
    const r = await api('studentGetHistory', S.token);
    $('#topicPerf').innerHTML = r.topics.length ? r.topics.map(t => {
      const c = t.accuracy >= 75 ? 'ok' : t.accuracy >= 50 ? 'warn' : 'err';
      return `<div style="margin-bottom:12px"><div class="flex-between"><b>${esc(t.topic)}</b><span class="small muted">${t.correct} correct · ${t.wrong} wrong · attended ${t.attempted}/${t.asked} · <b>${pct(t.accuracy)}</b></span></div><div class="bar ${c}"><i style="width:${t.accuracy}%"></i></div></div>`;
    }).join('') : '<div class="empty">Topic performance appears once your results are published.</div>';
  } catch (e) { $('#topicPerf').innerHTML = esc(e.message); }
}

/* ====================== HISTORY / RESULT VIEWER ====================== */
async function loadHistory() {
  $('#histBody').innerHTML = '<tr><td colspan="7" class="empty">Loading…</td></tr>';
  try {
    const r = await api('studentGetHistory', S.token);
    $('#histBody').innerHTML = r.rows.length ? r.rows.map(x => `<tr><td>${x.date}</td><td>${esc(x.title)}</td><td>${statusBadge(x.status)}</td>
      <td>${x.resultVisible ? `<b>${x.summary.finalScore}</b> / ${x.summary.maxScore}` : '<span class="muted">Not published</span>'}</td>
      <td>${x.resultVisible ? `${x.summary.correct} / ${x.summary.wrong} / ${x.summary.unattempted}` : '–'}</td><td>${x.summary.violations || 0}</td>
      <td><button class="btn small outline" data-act="viewres" data-id="${esc(x.attemptId)}">Details</button></td></tr>`).join('') : '<tr><td colspan="7" class="empty">No assessments completed yet.</td></tr>';
  } catch (e) { $('#histBody').innerHTML = `<tr><td colspan="7" class="empty">${esc(e.message)}</td></tr>`; }
}
async function viewResult(id) {
  $('#resBody').innerHTML = '<div class="empty"><span class="spinner"></span> Loading…</div>'; openModal('resModal');
  try {
    const r = await api('studentGetResult', S.token, id);
    if (r.status !== 'ready') { $('#resBody').innerHTML = `<h3>${esc(r.title || 'Result')}</h3><div class="msg info">${esc(r.message || 'Not available yet.')}</div>${r.violations ? `<p>Violations recorded: <b>${r.violations}</b></p>` : ''}`; return; }
    const s = r.summary;
    let h = `<h3>${esc(r.title)} <span class="muted small">· ${r.date}</span></h3>
      <div class="grid cols-auto mb"><div class="kpi"><b>${s.finalScore} / ${s.maxScore}</b><span>Final score</span></div><div class="kpi"><b>#${r.rank} / ${r.participants}</b><span>Rank</span></div>
      <div class="kpi"><b>${s.correct}</b><span>Correct</span></div><div class="kpi"><b>${s.wrong}</b><span>Wrong</span></div><div class="kpi"><b>${s.unattempted}</b><span>Skipped</span></div>
      <div class="kpi"><b>${r.passed ? '✅ Pass' : '❌ Fail'}</b><span>Pass mark ${r.passPercentage}%</span></div></div>
      <div class="msg info">Earned <b>${s.earned}</b> · Negative marks <b>-${s.negative}</b> · Violations <b>${s.violations}</b> (<b>-${s.violationPenalty}</b>)${r.attemptStatus === 'TERMINATED' ? ' · <b>Terminated due to violations</b>' : ''}</div>
      <h3 class="mt">Topic-wise analysis</h3><div class="table-wrap"><table class="compact"><thead><tr><th>Topic</th><th>Attended</th><th>Correct</th><th>Wrong</th><th>Skipped</th><th>Marks</th><th>Accuracy</th></tr></thead><tbody>` +
      r.topics.map(t => `<tr><td>${esc(t.topic)}</td><td>${t.attempted} / ${t.asked}</td><td>${t.correct}</td><td>${t.wrong}</td><td>${t.unattempted}</td><td>${t.marks}</td><td><span class="tag ${t.attempted ? (t.accuracy >= 75 ? 'strong' : t.accuracy >= 50 ? 'moderate' : 'weak') : 'none'}">${t.attempted ? pct(t.accuracy) : '–'}</span></td></tr>`).join('') + '</tbody></table></div>';
    const im = r.impact;
    if (im) {
      const chips = (arr, c) => arr.length ? arr.map(t => `<span class="tag ${c}">${esc(t)}</span>`).join('') : '<span class="muted small">None</span>';
      h += `<h3 class="mt">Your impact analysis <span class="tag ${im.tag}">${esc(im.label)}</span></h3>
        <div class="impact-card"><div class="grid cols-auto mb"><div class="kpi"><b>${im.attended} / ${im.asked}</b><span>Questions attended</span></div><div class="kpi"><b>${pct(im.accuracy)}</b><span>Accuracy</span></div><div class="kpi"><b>${pct(im.completion)}</b><span>Completion</span></div></div>
        <div class="mb"><b>💪 Strong topics</b><br>${chips(im.strongTopics, 'strong')}</div>
        <div class="mb"><b>🙂 Moderate topics</b><br>${chips(im.moderateTopics, 'moderate')}</div>
        <div class="mb"><b>⚠️ Weak topics (focus here)</b><br>${chips(im.weakTopics, 'weak')}</div>
        <div class="table-wrap mb"><table class="compact"><thead><tr><th>Topic</th><th>You</th><th>Class avg</th><th>Level</th></tr></thead><tbody>${im.topics.map(t => `<tr><td>${esc(t.topic)}</td><td>${t.attempted ? pct(t.accuracy) : '–'}</td><td>${pct(t.classAccuracy)}</td><td><span class="tag ${t.tag}">${t.tag === 'none' ? 'not attempted' : t.tag}</span></td></tr>`).join('')}</tbody></table></div>
        <b>Strengths</b><ul class="impact-list">${im.strengths.map(x => `<li style="color:var(--ok)">${esc(x)}</li>`).join('') || '<li class="muted">–</li>'}</ul>
        <b>Areas to improve</b><ul class="impact-list">${im.weaknesses.map(x => `<li style="color:var(--err)">${esc(x)}</li>`).join('')}</ul>
        ${im.pacing ? `<div class="muted small">${esc(im.pacing)}</div>` : ''}<div class="impact-suggestion">🎯 ${esc(im.suggestion)}</div></div>`;
    }
    if (r.breakdown) {
      h += '<h3 class="mt">Answer review</h3>' + r.breakdown.map(q => {
        const c = q.status === 'CORRECT' ? 'ok' : q.status === 'WRONG' ? 'err' : 'warn';
        return `<div class="impact-card"><div class="flex-between"><b>Q${q.no}. <span class="chip">${esc(q.topic)}</span></b><span class="badge ${c}">${q.status}</span></div>
          <div class="mt0" style="margin:8px 0">${renderContent(q.question)}</div>${q.imageUrl ? `<img class="q-img" src="${esc(imgUrl(q.imageUrl))}">` : ''}` +
          ['A', 'B', 'C', 'D'].filter(k => q['option' + k]).map(k => `<div class="opt" style="cursor:default;${k === q.correct ? 'border-color:var(--ok);background:var(--ok-bg)' : (k === q.given ? 'border-color:var(--err);background:var(--err-bg)' : '')}"><span class="k">${k}</span><div>${renderContent(q['option' + k])}${k === q.correct ? ' ✅' : ''}${k === q.given && k !== q.correct ? ' (your answer)' : ''}</div></div>`).join('') +
          (q.explanation ? `<div class="impact-suggestion">💡 ${renderContent(q.explanation)}</div>` : '') + '</div>';
      }).join('');
    }
    $('#resBody').innerHTML = h; typeset($('#resBody'));
  } catch (e) { $('#resBody').innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }
}

/* ====================== PASSWORD ====================== */
$('#pwBtn').onclick = async () => {
  const n = $('#newPass').value; if (n !== $('#newPass2').value) return toast('Passwords do not match', 'error');
  setBusy($('#pwBtn'), true);
  try { const r = await api('changePassword', S.token, $('#oldPass').value, n); toast(r.message, r.success ? 'success' : 'error'); if (r.success) { $('#oldPass').value = $('#newPass').value = $('#newPass2').value = ''; } } catch (e) { toast(e.message, 'error'); }
  setBusy($('#pwBtn'), false);
};
if (S.mustChange) {
  openModal('mustModal');
  $('#mBtn').onclick = async () => {
    const n = $('#mNew').value, m = $('#mMsg'); m.classList.add('hidden');
    if (n !== $('#mNew2').value) { m.textContent = 'Passwords do not match'; m.classList.remove('hidden'); return; }
    try { const r = await api('changePassword', S.token, $('#mOld').value, n);
      if (!r.success) { m.textContent = r.message; m.classList.remove('hidden'); return; }
      S.mustChange = false; setSession(S); closeModal('mustModal'); toast('Password updated'); } catch (e) { m.textContent = e.message; m.classList.remove('hidden'); }
  };
}
goPage('home');
