// Minimal in-memory Google Apps Script simulator so the backend logic can be tested in Node.
const vm = require('vm');
const fs = require('fs');
const crypto = require('crypto');

function makeEnv(codePath) {
  const sheets = {};
  const cacheStore = {};
  let clockOffset = 0;
  const now = () => Date.now() + clockOffset;

  function Sheet(name) {
    const s = { name, data: [[]], fmt: {} };
    const api = {
      getName: () => name,
      getLastRow: () => s.data.filter(r => r.some(c => c !== '')).length ? lastNonEmptyRow() : 0,
      getLastColumn: () => s.data.reduce((m, r) => Math.max(m, r.length), 0),
      getMaxRows: () => Math.max(s.data.length, 1000),
      setFrozenRows() {},
      appendRow(row) { const lr = lastNonEmptyRow(); s.data[lr] = row.slice(); },
      deleteRow(n) { s.data.splice(n - 1, 1); },
      getRange(r, c, nr, nc) {
        nr = nr || 1; nc = nc || 1;
        const rng = {
          getValues() { const out = []; for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) { const v = (s.data[r - 1 + i] || [])[c - 1 + j]; row.push(v === undefined ? '' : v); } out.push(row); } return out; },
          setValues(vals) { for (let i = 0; i < vals.length; i++) { if (!s.data[r - 1 + i]) s.data[r - 1 + i] = []; for (let j = 0; j < vals[i].length; j++) s.data[r - 1 + i][c - 1 + j] = vals[i][j]; } return rng; },
          setValue(v) { if (!s.data[r - 1]) s.data[r - 1] = []; s.data[r - 1][c - 1] = v; return rng; },
          clearContent() { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (s.data[r - 1 + i]) s.data[r - 1 + i][c - 1 + j] = ''; return rng; },
          setFontWeight() { return rng; }, setBackground() { return rng; }, setFontColor() { return rng; }, setNumberFormat() { return rng; }
        };
        return rng;
      }
    };
    function lastNonEmptyRow() { let lr = 0; s.data.forEach((r, i) => { if (r.some(c => c !== '' && c !== undefined)) lr = i + 1; }); return lr; }
    return api;
  }

  const ssObj = {
    getSheetByName: n => sheets[n] || null,
    insertSheet: n => (sheets[n] = Sheet(n)),
    getSheets: () => Object.values(sheets),
    deleteSheet() {}
  };

  const ctx = {
    console,
    SpreadsheetApp: { getActiveSpreadsheet: () => ssObj, flush() {} },
    CacheService: { getScriptCache: () => ({
      get: k => { const e = cacheStore[k]; if (!e) return null; if (e.exp && e.exp < now()) { delete cacheStore[k]; return null; } return e.v; },
      put: (k, v, ttl) => { cacheStore[k] = { v, exp: ttl ? now() + ttl * 1000 : 0 }; },
      remove: k => { delete cacheStore[k]; }
    }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock() { return true; }, releaseLock() {} }) },
    Session: { getScriptTimeZone: () => 'UTC' },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ text: t, setMimeType() { return this; }, getContent() { return t; } }) },
    HtmlService: { createHtmlOutput: html => ({ getAs: () => ({ _html: html, setName(n) { this.n = n; return this; }, getName() { return this.n; }, getBytes() { return Buffer.from(this._html); } }) }) },
    ScriptApp: { _t: [], getProjectTriggers() { return this._t.slice(); }, deleteTrigger(t) { this._t = this._t.filter(x => x !== t); }, newTrigger(fn) { const self = this; const t = { getHandlerFunction: () => fn }; const b = { timeBased: () => b, everyMinutes: () => b, create() { self._t.push(t); return t; } }; return b; } },
    MailApp: { sent: [], sendEmail(m) { this.sent.push(m); }, getRemainingDailyQuota() { return 100 - this.sent.length; } },
    DriveApp: (() => { const files = {}; let n = 0; const D = {
      getRootFolder() {}, getFoldersByName() {}, Access: { ANYONE_WITH_LINK: 1 }, Permission: { VIEW: 1 }, files,
      createFolder(name) { return { getId: () => 'fold1', name, createFile(b) { const id = 'f' + (++n); files[id] = { b, trashed: false }; return { getId: () => id, setSharing() {} }; } }; },
      getFolderById(id) { if (id !== 'fold1') throw new Error('nf'); return D.createFolder('x'); },
      getFileById(id) { const f = files[id]; if (!f) throw new Error('nf'); return { getBlob: () => f.b, setTrashed(v) { f.trashed = v; } }; } }; return D; })(),
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      computeDigest: (alg, str) => Array.from(crypto.createHash('sha256').update(str).digest()).map(b => (b > 127 ? b - 256 : b)),
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      formatDate: (d, tz, fmt) => {
        const p = n => ('0' + n).slice(-2), dt = new Date(d);
        const map = { yyyy: dt.getUTCFullYear(), MM: p(dt.getUTCMonth() + 1), dd: p(dt.getUTCDate()), HH: p(dt.getUTCHours()), mm: p(dt.getUTCMinutes()), ss: p(dt.getUTCSeconds()) };
        return fmt.replace(/yyyy|MM|dd|HH|mm|ss/g, m => map[m]);
      },
      parseDate: (s) => new Date(s.replace(' ', 'T') + ':00Z'),
      base64Encode: b => Buffer.from(b).toString('base64'),
      base64Decode: s => Array.from(Buffer.from(s, 'base64')),
      newBlob: (bytes, mime, name) => ({ bytes, mime, name, getBytes() { return this.bytes; } })
    },
    Date: class extends Date { constructor(...a) { if (a.length === 0) super(now()); else super(...a); } static now() { return now(); } }
  };
  ctx.Date.UTC = Date.UTC;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(codePath, 'utf8'), ctx, { filename: 'Code.gs' });

  const call = (fn, ...args) => {
    const out = JSON.parse(vm.runInContext('doPost', ctx)({ postData: { contents: JSON.stringify({ fn, args }) } }).text);
    if (out.__gasError) throw new Error(out.__gasError);
    return out.__result;
  };
  const callRaw = (fn, ...args) => JSON.parse(vm.runInContext('doPost', ctx)({ postData: { contents: JSON.stringify({ fn, args }) } }).text);
  return { ctx, sheets, call, callRaw, cacheStore, advance: ms => { clockOffset += ms; }, run: code => vm.runInContext(code, ctx) };
}

module.exports = { makeEnv };
