const assert = require('assert');
const { makeEnv } = require('./harness');
const env = makeEnv(__dirname + '/../backend/Code.gs');
const { call, callRaw } = env;
let passed = 0;
const ok = (cond, msg) => { assert(cond, 'FAILED: ' + msg); passed++; console.log('  ok -', msg); };
const eq = (a, b, msg) => { assert.deepStrictEqual(a, b, 'FAILED: ' + msg + ' | got ' + JSON.stringify(a) + ' expected ' + JSON.stringify(b)); passed++; console.log('  ok -', msg); };

console.log('SETUP + AUTH');
env.run('setup()');
let adm = call('login', 'admin', 'admin123');
ok(adm.success && adm.role === 'ADMIN' && adm.mustChange === true, 'default admin logs in and is forced to change password');
eq(call('changePassword', adm.token, 'admin123', 'weak').success, false, 'weak admin password rejected');
eq(call('changePassword', adm.token, 'admin123', 'Admin@2026').success, true, 'admin password changed');
eq(call('login', 'admin', 'admin123').success, false, 'old admin password no longer works');
adm = call('login', 'admin', 'Admin@2026');
ok(adm.mustChange === false, 'mustChange cleared');
const T = adm.token;

console.log('STUDENTS');
const roster = [];
for (let i = 1; i <= 6; i++) roster.push({ rollNo: '21CS' + String(i).padStart(3, '0'), name: 'Student ' + i, dept: 'cse', year: '2', section: 'a' });
roster.push({ rollNo: '21EC001', name: 'Other Dept', dept: 'ece', year: '2', section: 'a' });
let bulk = call('adminBulkAddStudents', T, roster.concat([{ rollNo: '21CS001', name: 'dup', dept: 'cse', year: '2', section: 'a' }, { rollNo: '', name: 'x' }]));
eq(bulk.added, 7, '7 students added, duplicates/invalid rejected');
eq(bulk.results.filter(r => !r.success).length, 2, 'two bad rows reported');
let st1 = call('login', '21cs001', 'student@123');
ok(st1.success && st1.mustChange === true && st1.dept === 'CSE', 'student logs in (case-insensitive roll), dept normalised');
eq(call('changePassword', st1.token, 'student@123', 'student@123').success, false, 'cannot reuse default password');
eq(call('changePassword', st1.token, 'student@123', 'MyNewPass1').success, true, 'student password changed');
eq(call('login', '21CS001', 'student@123').success, false, 'default no longer works');
st1 = call('login', '21CS001', 'MyNewPass1');
eq(call('studentForgotPassword', '21CS002', 'Student 2').success, true, 'forgot-password request accepted');
let list = call('adminListStudents', T);
ok(list.find(s => s.rollNo === '21CS002').resetRequested !== '', 'reset request visible to admin');
eq(call('adminResetStudentPassword', T, '21CS002').password, 'student@123', 'admin reset gives default password');

console.log('ASSESSMENT + TOPIC POOL');
const today = env.run('todayStr_()');
const save = call('adminSaveAssessment', T, { title: 'Daily Test', date: today, duration: 30, dept: 'CSE', year: '2', section: 'ALL',
  perStudent: 20, shuffle: false, negativeMarking: true, negativeType: 'PERCENT', negativeValue: 25, violationPenalty: 1.5,
  maxViolations: 3, resultMode: 'NEXT_DAY', showAnswerKey: true, passPercentage: 40, instructions: 'Be honest' });
ok(save.success, 'assessment created');
const AID = save.id;
const topics = ['Aptitude', 'Reasoning', 'Verbal', 'Technical'];
const rows = [];
topics.forEach(t => { for (let i = 1; i <= 10; i++) rows.push({ topic: t.toLowerCase() === 'verbal' ? 'VERBAL' : t, question: `${t} Q${i}?`, optionA: 'a', optionB: 'b', optionC: 'c', optionD: 'd', correct: 'ABCD'[i % 4], marks: 2, difficulty: 'MEDIUM' }); });
rows.push({ topic: 'verbal', question: 'case test', optionA: 'a', optionB: 'b', correct: 'A', marks: 2 });          // spelling unified to the first-seen 'VERBAL'
rows.push({ topic: 'Bad', question: 'no options', correct: 'A' });
const bq = call('adminBulkAddQuestions', T, AID, rows);
eq(bq.added, 41, '41 valid questions imported');
eq(bq.errors.length, 1, 'invalid row reported');
const qs = call('adminListQuestions', T, AID);
eq([...new Set(qs.map(q => q.topic))].sort(), ['Aptitude', 'Reasoning', 'Technical', 'VERBAL'], 'topic spelling unified');
const asm = call('adminGetAssessment', T, AID).assessment;
eq(asm.topics.length, 4, '4 topics in pool');
eq(asm.plannedPerStudent, 20, 'plans 20 questions per student');

console.log('BALANCED RANDOM SELECTION');
let s1 = call('login', '21CS001', 'MyNewPass1'), s3 = call('login', '21CS003', 'student@123');
const home = call('studentGetHome', s1.token);
eq(home.assessments.length, 1, 'student sees today\'s assessment');
eq(home.assessments[0].status, 'AVAILABLE', 'status AVAILABLE');
eq(home.assessments[0].questionCount, 20, 'student told 20 questions');
const ex1 = call('studentStartAttempt', s1.token, AID);
ok(ex1.success && ex1.questions.length === 20, 'attempt started with 20 questions');
const byTopic = {};
ex1.questions.forEach(q => byTopic[q.topic] = (byTopic[q.topic] || 0) + 1);
eq(Object.values(byTopic).sort(), [5, 5, 5, 5], '5 questions from each of the 4 topics (20 / 4)');
ok(ex1.questions.every(q => q.correct === undefined && q.explanation === undefined), 'answers are NOT sent to the student');
const ex3 = call('studentStartAttempt', s3.token, AID);
ok(JSON.stringify(ex1.questions.map(q => q.qid)) !== JSON.stringify(ex3.questions.map(q => q.qid)), 'different students get different random sets');
const resume = call('studentStartAttempt', s1.token, AID);
ok(resume.resume === true && JSON.stringify(resume.questions.map(q => q.qid)) === JSON.stringify(ex1.questions.map(q => q.qid)), 'resume returns the same question set');
// grouped by topic when shuffle is off
const seq = ex1.questions.map(q => q.topic); let changes = 0; for (let i = 1; i < seq.length; i++) if (seq[i] !== seq[i - 1]) changes++;
eq(changes, 3, 'questions grouped topic-by-topic when shuffle is off');
eq(call('studentStartAttempt', call('login', '21EC001', 'student@123').token, AID).success, false, 'other department cannot start it');

console.log('SCORING: NEGATIVE MARK + VIOLATION PENALTY');
// Student 1: answer 12 correct, 4 wrong, 4 skipped. Marks=2 each, negative = 25% of 2 = 0.5 per wrong
const bankAll = env.run('bankFor_("' + AID + '")').map ? null : null;
const answerKey = {};
env.run(`JSON.stringify(bankFor_("${AID}").map(q=>[q.QID,q.Correct]))`);
JSON.parse(env.run(`JSON.stringify(bankFor_("${AID}").map(function(q){return [String(q.QID),String(q.Correct)]}))`)).forEach(([id, c]) => answerKey[id] = c);
const ans1 = {};
ex1.questions.forEach((q, i) => { if (i < 12) ans1[q.qid] = answerKey[q.qid]; else if (i < 16) ans1[q.qid] = answerKey[q.qid] === 'A' ? 'B' : 'A'; });
call('studentSaveProgress', s1.token, ex1.attemptId, ans1, {});
let v = call('studentRecordViolation', s1.token, ex1.attemptId, 'TAB_SWITCH', 3, ans1, {});
ok(v.success && v.count === 1 && !v.terminated && v.penalty === 1.5, '1st violation counted, test continues');
v = call('studentRecordViolation', s1.token, ex1.attemptId, 'WINDOW_BLUR', 3, ans1, {});
ok(v.ignored === true && v.count === 1, 'burst events within 3 seconds count only once');
env.advance(5000);
v = call('studentRecordViolation', s1.token, ex1.attemptId, 'COPY', 4, ans1, {});
eq(v.count, 2, '2nd violation counted');
const sub = call('studentSubmit', s1.token, ex1.attemptId, ans1, {}, false);
ok(sub.success && sub.status === 'SUBMITTED', 'submitted');
eq(sub.resultVisible, false, 'NEXT_DAY mode hides result today');
// expected: earned 24, negative 2, raw 22, penalty 3, final 19, max 40
const sheetRow = JSON.parse(JSON.stringify(call('adminLiveBoard', T, AID).rows.find(r => r.rollNo === '21CS001')));
eq([sheetRow.correct, sheetRow.wrong, sheetRow.unattempted], [12, 4, 4], 'counts 12/4/4');
eq([sheetRow.earned, sheetRow.negative, sheetRow.raw, sheetRow.violationPenalty, sheetRow.finalScore, sheetRow.maxScore], [24, 2, 22, 3, 19, 40], 'earned 24 - negative 2 - penalty 3 = 19 / 40');
eq(call('studentSubmit', s1.token, ex1.attemptId, {}, {}, false).status, 'SUBMITTED', 'double submit is idempotent');
eq(call('studentStartAttempt', s1.token, AID).alreadySubmitted, true, 'cannot start again');

// Student 3: terminated after 3 violations
const ans3 = {}; ex3.questions.slice(0, 10).forEach(q => ans3[q.qid] = answerKey[q.qid]);
for (let i = 0; i < 3; i++) { env.advance(5000); v = call('studentRecordViolation', s3.token, ex3.attemptId, 'RIGHT_CLICK', 1, ans3, {}); }
ok(v.terminated === true && v.count === 3, 'terminated at the 3rd violation');
let r3 = call('adminLiveBoard', T, AID).rows.find(r => r.rollNo === '21CS003');
eq([r3.status, r3.correct, r3.violationPenalty, r3.finalScore], ['TERMINATED', 10, 4.5, 15.5], 'terminated attempt scored with answers so far (20 - 4.5)');
eq(call('studentSaveProgress', s3.token, ex3.attemptId, ans3, {}).final, true, 'no more saving after termination');

// Student 4: negative total floors at 0
const s4 = call('login', '21CS004', 'student@123'); const ex4 = call('studentStartAttempt', s4.token, AID);
const ans4 = {}; ex4.questions.forEach(q => ans4[q.qid] = answerKey[q.qid] === 'A' ? 'B' : 'A');
call('studentSubmit', s4.token, ex4.attemptId, ans4, {}, false);
let r4 = call('adminLiveBoard', T, AID).rows.find(r => r.rollNo === '21CS004');
eq([r4.wrong, r4.negative, r4.finalScore], [20, 10, 0], 'all wrong: -10 marks; total floored at 0');

console.log('RESULT VISIBILITY');
eq(call('studentGetResult', s1.token, ex1.attemptId).status, 'wait', 'result hidden (NEXT_DAY)');
call('adminSetAssessmentField', T, AID, 'Released', true);
const res = call('studentGetResult', s1.token, ex1.attemptId);
assert(res.impact && res.impact.topics.length===4 && Array.isArray(res.impact.weakTopics) && res.impact.suggestion, 'student impact analysis present'); console.log('  ok - student impact analysis present');
ok(res.status === 'ready' && res.summary.finalScore === 19 && res.rank === 1 && res.participants === 3, 'released: score 19, rank 1 of 3');
eq(res.breakdown.length, 20, 'answer key breakdown has 20 rows');
eq(res.topics.reduce((a, t) => a + t.asked, 0), 20, 'topic breakdown sums to 20');

console.log('IMPACT ANALYSIS');
const imp = call('adminImpact', T, AID);
eq(imp.overall.eligible, 6, '6 eligible CSE-2 students');
eq(imp.overall.participants, 3, '3 attended');
eq(imp.overall.absent, 3, '3 absent');
eq(imp.topics.length, 4, 'class topic table has 4 topics');
eq(imp.topics.map(t => t.asked), [15, 15, 15, 15], 'each topic shown 15 times (3 students x 5)');
const stud1 = imp.students.find(s => s.rollNo === '21CS001');
eq(stud1.attended, 16, 'student-wise attended = 16 of 20');
eq(stud1.topics.reduce((a, t) => a + t.attempted, 0), 16, 'topic-wise attended sums to 16');
ok(stud1.topics.every(t => t.asked === 5), 'every topic row shows 5 asked');
ok(imp.questions.length > 0 && imp.students[0].suggestion.length > 0, 'question analysis + suggestions present');
ok(call('adminImpactPdf', T, AID).base64.length > 100, 'impact PDF generated');

console.log('LEADERBOARD / ABSENTEES / REPORTS');
const lb = call('adminLeaderboard', T, { period: 'all' }).rows;
eq(lb.map(r => r.rollNo), ['21CS001', '21CS003', '21CS004'], 'admin leaderboard ordered 19 > 15.5 > 0');
eq(lb.map(r => r.rank), [1, 2, 3], 'ranks 1-3');
eq(call('studentGetLeaderboard', s1.token, 'day', 'CLASS').rows.length, 3, 'student leaderboard (published) visible');
const ab = call('adminAbsentees', T, { date: today, dept: 'CSE' });
eq(ab.rows.map(r => r.rollNo), ['21CS002', '21CS005', '21CS006'], 'absentees listed');
ok(call('adminAbsenteePdf', T, { date: today }).base64.length > 50, 'absentee PDF');
ok(call('adminTopperPdf', T, { period: 'all' }).base64.length > 50, 'topper PDF');
const rep = call('adminStudentReport', T, '21CS001');
eq(rep.stats.tests, 1, 'student report loads'); ok(rep.topics.length === 4, 'student report topic performance');
ok(call('adminAnswerSheetPdf', T, ex1.attemptId).base64.length > 50, 'answer sheet PDF');
const home2 = call('studentGetHome', s1.token);
eq([home2.stats.tests, home2.stats.marks, home2.stats.rank], [1, 19, 1], 'home stats from published results');
eq(home2.stats.streak, 1, 'streak = 1');
const cal = call('studentGetCalendar', s1.token);
ok(cal.days.find(d => d.date === today).tests === 1, 'calendar shows today');
const hist = call('studentGetHistory', s1.token);
eq(hist.topics.length, 4, 'student topic performance (history)');

console.log('EXACT TOPIC QUOTAS');
const q2 = call('adminSaveAssessment', T, { id: AID, title: 'Daily Test', date: today, duration: 30, dept: 'CSE', year: '2', section: 'ALL', perStudent: 0,
  quota: { Aptitude: 4, Reasoning: 4, VERBAL: 4, Technical: 4 }, negativeMarking: true, negativeType: 'PERCENT', negativeValue: 25, violationPenalty: 1.5, maxViolations: 3 });
ok(q2.success, 'quota saved');
eq(call('adminGetAssessment', T, AID).assessment.plannedPerStudent, 16, 'quota 4 x 4 topics = 16 questions');
call('adminResetAttempt', T, ex4.attemptId);
const ex4b = call('studentStartAttempt', s4.token, AID);
const bt = {}; ex4b.questions.forEach(q => bt[q.topic] = (bt[q.topic] || 0) + 1);
eq(Object.values(bt), [4, 4, 4, 4], 'exact quota: 4 per topic after admin reset');
eq(call('adminDeleteAssessment', T, AID, false).hasAttempts, true, 'delete protected when attempts exist');

console.log('FIXED NEGATIVE, SMALL POOL, CLONE, EXPIRY');
const A2 = call('adminSaveAssessment', T, { title: 'Fixed neg', date: today, duration: 1, dept: 'ALL', perStudent: 50, negativeMarking: true, negativeType: 'FIXED', negativeValue: 0.5, violationPenalty: 0, maxViolations: 1 }).id;
call('adminBulkAddQuestions', T, A2, [{ topic: 'T1', question: 'q1', optionA: 'a', optionB: 'b', correct: 'A', marks: 1 }, { topic: 'T1', question: 'q2', optionA: 'a', optionB: 'b', correct: 'B', marks: 1 }]);
const sB = call('login', '21CS005', 'student@123'); const exB = call('studentStartAttempt', sB.token, A2);
eq(exB.questions.length, 2, 'perStudent larger than pool -> uses whole pool');
const ansB = {}; exB.questions.forEach(q => ansB[q.qid] = 'C');
env.advance(200000);                                         // beyond duration + grace: time is up
const late = call('studentSubmit', sB.token, exB.attemptId, ansB, {}, false);
ok(late.status === 'AUTO_SUBMITTED', 'late submit is auto-submitted and ignores late payload');
const rB = call('adminLiveBoard', T, A2).rows[0];
eq([rB.correct, rB.wrong, rB.unattempted, rB.finalScore], [0, 0, 2, 0], 'late answers ignored (nothing was auto-saved)');
const cl = call('adminCloneAssessment', T, AID, today, 'Cloned');
eq(cl.copied, 41, 'clone copies the whole pool');
const c2 = call('adminCopyQuestions', T, AID, A2, ['Aptitude']);
eq(c2.copied, 10, 'copy single topic between assessments');
call('adminRenameTopic', T, AID, 'Technical', 'Technology');
eq(call('adminGetAssessment', T, AID).assessment.topics.map(t => t.topic).sort(), ['Aptitude', 'Reasoning', 'Technology', 'VERBAL'], 'topic renamed');
eq(call('adminDeleteTopic', T, A2, 'Aptitude').deleted, 10, 'delete topic');

console.log('SECURITY');
eq(callRaw('adminListStudents', s1.token).__gasError, 'Admin access required', 'student token cannot call admin functions');
eq(callRaw('adminListStudents', 'bogus').__gasError, 'SESSION_EXPIRED', 'invalid token rejected');
eq(callRaw('studentGetResult', s3.token, ex1.attemptId).__gasError, 'Attempt not found.', "student cannot read another student's attempt");
eq(callRaw('nonexistent').__gasError.startsWith('Unknown or disallowed'), true, 'unknown functions blocked');
for (let i = 0; i < 6; i++) call('login', '21CS006', 'wrong');
eq(call('login', '21CS006', 'student@123').success, false, 'brute-force lockout after repeated failures');

console.log('\nALL ' + passed + ' CHECKS PASSED');
