const assert = require('assert');
const { makeEnv } = require('./harness');
const env = makeEnv(__dirname + '/../backend/Code.gs');
const { call, callRaw } = env;
let passed = 0;
const ok = (c, m) => { assert(c, 'FAILED: ' + m); passed++; console.log('  ok -', m); };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, 'FAILED: ' + m + ' | got ' + JSON.stringify(a) + ' expected ' + JSON.stringify(b)); passed++; console.log('  ok -', m); };

env.run('setup()');
let adm = call('login', 'admin', 'admin123'); call('changePassword', adm.token, 'admin123', 'Admin@2026'); adm = call('login', 'admin', 'Admin@2026'); const T = adm.token;
const roster = [];
for (let i = 1; i <= 4; i++) roster.push({ rollNo: '21CS00' + i, name: 'Student ' + i, dept: 'cse', year: '2', section: 'a', mentorName: 'Mentor A', mentorEmail: i === 1 || i === 2 ? 'm1@x.com' : (i === 3 ? 'm2@x.com' : 'bad') });
roster.push({ rollNo: '21EC001', name: 'Ece One', dept: 'ece', year: '2', section: 'a', mentorEmail: 'm3@x.com' });
call('adminBulkAddStudents', T, roster);
ok(call('adminListStudents', T).find(s => s.rollNo === '21CS004').mentorEmail === '', 'invalid e-mail discarded');
const login = r => call('login', r, 'student@123');
const stuTok = {}; ['21CS001', '21CS002', '21CS003', '21CS004', '21EC001'].forEach(r => stuTok[r] = login(r).token);

const today = env.run('todayStr_()');
const mk = (title, extra) => call('adminSaveAssessment', T, Object.assign({ title, date: today, duration: 30, dept: 'ALL', year: 'ALL', section: 'ALL', perStudent: 8, negativeMarking: true, negativeType: 'FIXED', negativeValue: 0.5, violationPenalty: 1, maxViolations: 3, resultMode: 'IMMEDIATE', passPercentage: 40 }, extra || {}));
const rows = []; ['Aptitude', 'Reasoning'].forEach(t => { for (let i = 1; i <= 8; i++) rows.push({ topic: t, question: `${t} Q${i}?`, optionA: 'a', optionB: 'b', optionC: 'c', optionD: 'd', correct: 'A', marks: 1, explanation: 'because' }); });

console.log('EXAM CONTROLS');
const A = mk('Secured', { accessCode: 'Open123', deviceLock: true }).id; call('adminBulkAddQuestions', T, A, rows);
ok(call('adminGetAssessment', T, A).assessment.accessCode === 'Open123', 'admin sees access code');
const home = call('studentGetHome', stuTok['21CS001']);
ok(home.assessments[0].needsCode === true && JSON.stringify(home).indexOf('Open123') < 0, 'student told a code is needed but never sees it');
eq(call('studentStartAttempt', stuTok['21CS001'], A, '', 'dev1').needsCode, true, 'missing code refused');
eq(call('studentStartAttempt', stuTok['21CS001'], A, 'wrong', 'dev1').message, 'Incorrect access code.', 'wrong code refused');
const ex = call('studentStartAttempt', stuTok['21CS001'], A, 'open123', 'dev1');
ok(ex.success && ex.questions.length === 8, 'correct code (case-insensitive) starts the test');
ok(call('studentStartAttempt', stuTok['21CS001'], A, '', 'dev1').resume === true, 'same device can resume without code');
const other = call('studentStartAttempt', stuTok['21CS001'], A, 'Open123', 'dev2');
ok(!other.success && /another device/.test(other.message), 'second device blocked by device lock');
eq(call('adminUnlockDevice', T, ex.attemptId).success, true, 'admin unlocks device');
ok(call('studentStartAttempt', stuTok['21CS001'], A, 'Open123', 'dev2').resume === true, 'new device allowed after unlock');
for (let i = 0; i < 9; i++) call('studentStartAttempt', stuTok['21CS002'], A, 'nope', 'd');
ok(/Too many/.test(call('studentStartAttempt', stuTok['21CS002'], A, 'Open123', 'd').message), 'access-code brute force limited');
// scheduled release
const B = mk('Scheduled', { resultMode: 'MANUAL', releaseAt: '2999-01-01T10:00' }).id; call('adminBulkAddQuestions', T, B, rows);
const bEx = call('studentStartAttempt', stuTok['21CS003'], B, '', 'x'); call('studentSubmit', stuTok['21CS003'], bEx.attemptId, {}, {});
eq(call('studentGetResult', stuTok['21CS003'], bEx.attemptId).status, 'wait', 'result hidden before scheduled release time');
const B2 = mk('Scheduled past', { resultMode: 'MANUAL', releaseAt: '2000-01-01 10:00' }).id; call('adminBulkAddQuestions', T, B2, rows);
const b2 = call('studentStartAttempt', stuTok['21CS003'], B2, '', 'x'); call('studentSubmit', stuTok['21CS003'], b2.attemptId, {}, {});
eq(call('studentGetResult', stuTok['21CS003'], b2.attemptId).status, 'ready', 'result visible after scheduled release time');

console.log('ANNOUNCEMENTS + E-MAIL');
const an = call('adminSaveAnnouncement', T, { title: 'Holiday', message: 'No test tomorrow', dept: 'CSE', pinned: true });
ok(an.success, 'announcement saved');
ok(call('studentGetHome', stuTok['21CS001']).announcements.length === 1, 'CSE student sees it');
ok(call('studentGetHome', stuTok['21EC001']).announcements.length === 0, 'ECE student does not');
call('adminSaveAnnouncement', T, { title: 'Old', message: 'x', expiresOn: '2000-01-01' });
ok(call('studentGetHome', stuTok['21CS001']).announcements.length === 1, 'expired announcement hidden');
let m = call('adminEmailAnnouncement', T, an.id);
eq([m.sent, m.skipped], [2, 1], 'announcement: one mail per distinct mentor, 1 student without valid mentor e-mail skipped');
ok(env.ctx.MailApp.sent.every(x => /^m\d@x\.com$/.test(x.to)), 'mail goes only to mentor addresses');
// manual result mail: one mail per mentor (B2 has attempts by 21CS003 only; mentors m1,m2,m3 + one bad address)
env.ctx.MailApp.sent.length = 0;
m = call('adminEmailResults', T, B2);
const bySent = {}; env.ctx.MailApp.sent.forEach(x => bySent[x.to] = x);
ok(m.sent === 3 && Object.keys(bySent).sort().join() === 'm1@x.com,m2@x.com,m3@x.com', 'one result mail per mentor (m1 for 2 mentees, m2, m3)');
ok(/Not attended/.test(bySent['m1@x.com'].htmlBody) && /Student 1/.test(bySent['m1@x.com'].htmlBody) && /Student 2/.test(bySent['m1@x.com'].htmlBody), 'mentor m1 mail lists both mentees, absentees shown as Not attended');
ok(!/Not attended/.test(bySent['m2@x.com'].htmlBody) && /Student 3/.test(bySent['m2@x.com'].htmlBody) && /\d+(\.\d+)? \/ \d+/.test(bySent['m2@x.com'].htmlBody), 'mentor m2 mail shows the marks of the attended mentee');
ok(bySent['m2@x.com'].attachments.length === 1 && !(bySent['m1@x.com'].attachments || []).length, 'PDF attached only for students who attended');
eq(m.skipped, 1, 'student without a mentor e-mail skipped');
m = call('adminEmailReminder', T, B2);
ok(m.sent === 2, 'reminder grouped per mentor (m1 for 21CS002/21CS001 absentees, m3 for 21EC001)');
const pdf = call('adminStudentReportPdf', T, '21CS001');
ok(pdf.success && pdf.base64.length > 50, 'parent / mentor student report PDF generated');

console.log('PRACTICE + BOOKMARKS');
// today's assessment questions are still open -> not practisable
ok(call('studentPracticeTopics', stuTok['21CS001']).total === 0, 'questions of open assessments are not available for practice');
// make an old, finished assessment
const OLD = call('adminSaveAssessment', T, { title: 'Old test', date: '2020-01-01', duration: 20, dept: 'CSE', year: 'ALL', section: 'ALL', perStudent: 0, resultMode: 'IMMEDIATE' }).id;
call('adminBulkAddQuestions', T, OLD, [{ topic: 'Verbal', question: 'Old Q1?', optionA: 'a', optionB: 'b', optionC: 'c', optionD: 'd', correct: 'B', explanation: 'b is right' }, { topic: 'Verbal', question: 'Old Q2?', optionA: 'a', optionB: 'b', correct: 'A' }, { topic: 'Logic', question: 'Old Q3?', optionA: 'a', optionB: 'b', correct: 'A' },
  { topic: 'Aptitude', question: 'Aptitude Q1?', optionA: 'a', optionB: 'b', correct: 'A' }]);
const pt = call('studentPracticeTopics', stuTok['21CS001']);
eq(pt.topics.map(t => t.topic), ['Logic', 'Verbal'], 'only finished-assessment topics offered; a question also in an open test is excluded (no leak)');
eq(call('studentPracticeTopics', stuTok['21EC001']).total, 0, 'practice limited to assigned department');
const ps = call('studentPracticeStart', stuTok['21CS001'], 'topics', ['Verbal'], 10);
eq(ps.questions.length, 2, 'practice set built from chosen topic');
ok(ps.questions.every(q => q.correct === undefined), 'practice questions do not reveal the answer');
const q1 = ps.questions.find(q => q.question === 'Old Q1?');
eq(call('studentPracticeCheck', stuTok['21CS001'], q1.qid, 'A').correct, false, 'wrong practice answer detected');
const chk = call('studentPracticeCheck', stuTok['21CS001'], q1.qid, 'B');
ok(chk.correct && chk.answer === 'B' && chk.explanation === 'b is right', 'right answer + explanation returned after answering');
eq(call('studentPracticeCheck', stuTok['21EC001'], q1.qid, 'B').success, false, 'cannot check a question outside own pool');
eq(call('studentToggleBookmark', stuTok['21CS001'], q1.qid).bookmarked, true, 'bookmark added');
eq(call('studentSaveNote', stuTok['21CS001'], q1.qid, 'revise this').success, true, 'note saved');
const bl = call('studentListBookmarks', stuTok['21CS001']);
ok(bl.rows.length === 1 && bl.rows[0].note === 'revise this' && bl.rows[0].correct === 'B', 'bookmark list has note and answer');
eq(call('studentPracticeStart', stuTok['21CS001'], 'bookmarks').questions.length, 1, 'practice from bookmarks');
eq(call('studentPracticeStart', stuTok['21CS001'], 'mistakes').success, false, 'no mistakes yet -> friendly message');
eq(call('studentToggleBookmark', stuTok['21CS001'], q1.qid).bookmarked, false, 'bookmark removed');
const pt2 = call('studentPracticeTopics', stuTok['21CS001']);
eq(pt2.topics.find(t => t.topic === 'Verbal').practiced, 2, 'practice log counted');

console.log('AUTOMATIC MENTOR MAIL');
call('adminEnableAutoMail', T, true);
eq(call('adminAutoMailStatus', T).enabled, true, 'auto-mail trigger turned on');
const C = mk('Auto', { autoMail: true, perStudent: 4 }).id; call('adminBulkAddQuestions', T, C, rows);
const c1 = call('studentStartAttempt', stuTok['21CS001'], C), c2 = call('studentStartAttempt', stuTok['21CS002'], C), c3 = call('studentStartAttempt', stuTok['21CS003'], C);
const ansAll = e => { const o = {}; e.questions.forEach(q => o[q.qid] = 'A'); return o; };
call('studentSubmit', stuTok['21CS001'], c1.attemptId, ansAll(c1), {}); call('studentSubmit', stuTok['21CS003'], c3.attemptId, ansAll(c3), {});
env.ctx.MailApp.sent.length = 0;
eq(call('adminRunAutoMail', T).sent, 0, 'nothing sent while the test is still open');
call('adminSetAssessmentField', T, C, 'Status', 'CLOSED');
let run = call('adminRunAutoMail', T);
eq(run.sent, 0, 'closed but a student is still writing -> waits');
env.advance(31 * 60000);
run = call('adminRunAutoMail', T);
const got = {}; env.ctx.MailApp.sent.forEach(x => got[x.to] = x);
ok(run.assessments === 1 && Object.keys(got).sort().join() === 'm1@x.com,m2@x.com,m3@x.com', 'after time-out every mentor gets exactly one mail');
ok(got['m1@x.com'].attachments.length === 2 && /Student 1/.test(got['m1@x.com'].htmlBody) && /Student 2/.test(got['m1@x.com'].htmlBody), 'mentor with two students: single mail, separate PDF per student');
ok(got['m1@x.com'].attachments.every(p => /Impact Analysis/.test(p._html) && /Topic-wise performance/.test(p._html) && /Strengths/.test(p._html) && /Areas to improve/.test(p._html) && /Suggested focus/.test(p._html) && /Question-wise answer sheet/.test(p._html)), 'each attached PDF carries the student impact analysis + answer sheet');
ok(!/Student answer|Correct answer/.test(got['m1@x.com'].htmlBody) && /<th[^>]*>Marks<\/th>/.test(got['m1@x.com'].htmlBody), 'mail body: no question-wise table, topic-wise marks shown');
ok(/Not attended/.test(got['m3@x.com'].htmlBody) && !(got['m3@x.com'].attachments || []).length, 'absent mentee shown as Not attended (no PDF)');
ok(call('adminListAssessments', T).find(a => a.id === C).autoMailDone, 'assessment marked as mailed');
env.ctx.MailApp.sent.length = 0;
eq(call('adminRunAutoMail', T).sent, 0, 'no duplicate mails on the next run');
const D = mk('No auto', { autoMail: false }).id; call('adminBulkAddQuestions', T, D, rows); call('adminSetAssessmentField', T, D, 'Status', 'CLOSED');
eq(call('adminRunAutoMail', T).sent, 0, 'assessments with auto-mail off are not mailed');
env.ctx.MailApp.sent.length = 0;

console.log('ANALYTICS');
// give completed data for analytics: B2 had 2 attempts (21CS003, 21CS001) with 0 score
const an2 = call('adminAnalytics', T, {});
ok(an2.success && an2.trend.length >= 2, 'trend per assessment returned');
ok(an2.byDept.find(d => d.name === 'CSE') && an2.bySection.length >= 1, 'department and section comparison returned');
ok(Array.isArray(an2.heatmap) && an2.topics.includes('Aptitude'), 'topic heat-map returned');
ok(an2.atRisk.some(s => s.rollNo === '21CS003'), 'at-risk list flags low scorer');
eq(call('adminAnalytics', T, { dept: 'ECE' }).overall.attempts, 0, 'department filter applied');
eq(callRaw('adminAnalytics', stuTok['21CS001']).__gasError !== undefined, true, 'students cannot call analytics');
console.log('\nALL ' + passed + ' v3.1 CHECKS PASSED');
