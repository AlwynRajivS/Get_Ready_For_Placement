const assert = require('assert');
const { makeEnv } = require('./harness');
const env = makeEnv(__dirname + '/../backend/Code.gs');
const { call, callRaw } = env;
let passed = 0;
const ok = (c, m) => { assert(c, 'FAILED: ' + m); passed++; console.log('  ok -', m); };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, 'FAILED: ' + m + ' | got ' + JSON.stringify(a) + ' expected ' + JSON.stringify(b)); passed++; console.log('  ok -', m); };

env.run('setup()');
let adm = call('login', 'admin', 'admin123'); call('changePassword', adm.token, 'admin123', 'Admin@2026'); adm = call('login', 'admin', 'Admin@2026'); const T = adm.token;
call('adminBulkAddStudents', T, [
  { rollNo: '21CS001', name: 'Student 1', dept: 'cse', year: '2', section: 'a', mentorName: 'Mentor A', mentorEmail: 'm1@x.com' },
  { rollNo: '21CS002', name: 'Student 2', dept: 'cse', year: '2', section: 'a', mentorName: 'Mentor B', mentorEmail: 'm2@x.com' },
  { rollNo: '21CS003', name: 'Student 3', dept: 'cse', year: '2', section: 'a' }]);
const tok = {}; ['21CS001', '21CS002', '21CS003'].forEach(r => tok[r] = call('login', r, 'student@123').token);
const today = env.run('todayStr_()');
const rows = []; ['Aptitude', 'Reasoning'].forEach(t => { for (let i = 1; i <= 6; i++) rows.push({ topic: t, question: `${t} Q${i}?`, optionA: 'a', optionB: 'b', optionC: 'c', optionD: 'd', correct: 'A', marks: 1 }); });
const mk = (title, extra) => call('adminSaveAssessment', T, Object.assign({ title, date: today, duration: 30, dept: 'ALL', year: 'ALL', section: 'ALL', perStudent: 6, negativeMarking: false, violationPenalty: 1, maxViolations: 3 }, extra || {}));

console.log('CAMERA PROCTORING');
const P = mk('Proctored', { proctor: true, proctorInterval: 5 }).id; call('adminBulkAddQuestions', T, P, rows);
const g = call('adminGetAssessment', T, P).assessment;
ok(g.proctor === true && g.proctorInterval === 15, 'proctor flag saved, interval clamped to 15s minimum');
const home = call('studentGetHome', tok['21CS001']).assessments.find(a => a.id === P);
ok(home.proctor === true && home.proctorInterval === 15, 'student card shows proctoring + interval');
const st = call('studentStartAttempt', tok['21CS001'], P, '', 'd1');
ok(st.success && st.config.proctor === true, 'exam config carries proctor flag');
const img = 'data:image/jpeg;base64,' + Buffer.alloc(600, 7).toString('base64');
eq(call('studentProctorSnap', tok['21CS001'], st.attemptId, img, 'NO_FACE').success, true, 'snapshot accepted');
ok(call('studentProctorSnap', tok['21CS001'], st.attemptId, img, '').ignored === true, 'second snapshot within 8s rate-limited');
ok(!call('studentProctorSnap', tok['21CS001'], st.attemptId, 'data:image/png;base64,AAAA', '').success, 'non-JPEG rejected');
ok(!call('studentProctorSnap', tok['21CS001'], st.attemptId, 'data:image/jpeg;base64,' + Buffer.alloc(200 * 1024, 1).toString('base64'), '').success, 'oversized image rejected');
eq(callRaw('studentProctorSnap', tok['21CS002'], st.attemptId, img, '').__gasError !== undefined, true, "a student cannot post into another student's attempt");
const files = Object.keys(env.ctx.DriveApp.files);
eq(files.length, 1, 'one private photo stored in Drive (not shared)');
const gal = call('adminProctorImages', T, st.attemptId, 0, 12);
ok(gal.total === 1 && gal.items[0].flag === 'NO_FACE' && /^data:image\/jpeg;base64,/.test(gal.items[0].image), 'admin gallery returns the photo with its flag');
eq(callRaw('adminProctorImages', tok['21CS001'], st.attemptId, 0, 12).__gasError !== undefined, true, 'students cannot open the gallery');
const v = call('studentRecordViolation', tok['21CS001'], st.attemptId, 'CAMERA_OFF', 1, {}, {});
ok(v.success && v.count === 1, 'CAMERA_OFF counts as a violation');
ok(call('adminViolationsPdf', T, P).base64.length > 50, 'violations PDF builds');
// proctoring off -> snapshots ignored
const Q = mk('Plain').id; call('adminBulkAddQuestions', T, Q, rows);
const q = call('studentStartAttempt', tok['21CS002'], Q, '', 'd2');
ok(call('studentProctorSnap', tok['21CS002'], q.attemptId, img, '').ignored === true, 'no storage when proctoring is off');
// after submit nothing is stored
call('studentSubmit', tok['21CS001'], st.attemptId, {}, {});
ok(call('studentProctorSnap', tok['21CS001'], st.attemptId, img, '').final === true, 'no photos after submission');
// clone keeps proctor flag, delete clears photos
const c = call('adminCloneAssessment', T, P, today, 'Proctored copy');
ok(call('adminGetAssessment', T, c.id).assessment.proctor === true, 'clone keeps proctoring');
eq(call('adminDeleteProctor', T, P).deleted, 1, 'admin can delete all photos');
eq(env.ctx.DriveApp.files[files[0]].trashed, true, 'Drive file trashed');
eq(call('adminProctorImages', T, st.attemptId, 0, 12).total, 0, 'gallery empty after delete');

console.log('PDF REPORTS');
const raw = x => (x && x.base64) ? Buffer.from(x.base64, 'base64').toString() : '';
const imp = raw(call('adminImpactPdf', T, P)); 
ok(/Absent students/.test(imp) && /<table>.*Not attended/s.test(imp.slice(imp.indexOf('Absent students'))), 'impact PDF lists absentees in a table');
ok(imp.slice(imp.indexOf('Absent students')).includes('21CS003'), 'absent student appears in the table');
ok(/Mentor/.test(imp), 'absentee table has a mentor column');
const res = raw(call('adminResultsPdf', T, P));
ok(/RESULTS REPORT/.test(res) && /Rank list/.test(res) && /21CS003/.test(res), 'results PDF has rank list and absentees');
const ana = raw(call('adminAnalyticsPdf', T, {}));
ok(/ANALYTICS REPORT/.test(ana) && /Assessment trend/.test(ana) && /heat-map|Department-wise/.test(ana), 'analytics PDF built');
const vio = raw(call('adminViolationsPdf', T, P));
ok(/VIOLATIONS REPORT/.test(vio) && /Camera turned off/.test(vio), 'violations PDF lists the camera violation');
eq(callRaw('adminResultsPdf', tok['21CS001'], P).__gasError !== undefined, true, 'students cannot download reports');
console.log('\nALL ' + passed + ' v3.2 CHECKS PASSED');
