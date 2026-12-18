/* Shared helpers: API client, session, rendering, downloads */
const CFG = window.APP_CONFIG || {};
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

function esc(s) {
  return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------- API ---------- */
async function api(fn, ...args) {
  if (!CFG.API_URL || CFG.API_URL.indexOf('PASTE_') === 0) throw new Error('API_URL is not set. Open js/config.js and paste your Apps Script Web App URL.');
  let res;
  try {
    res = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn, args }) });
  } catch (e) { throw new Error('Cannot reach the server. Check your internet connection.'); }
  let data;
  try { data = await res.json(); } catch (e) { throw new Error('Unexpected server response. Re-deploy the Apps Script as a NEW VERSION.'); }
  if (data.__gasError) {
    if (/SESSION_EXPIRED/.test(data.__gasError)) { clearSession(); location.replace('index.html?expired=1'); throw new Error('Session expired'); }
    throw new Error(data.__gasError);
  }
  return data.__result;
}
/* same as api() but retries on network failure (used for exam save / submit) */
async function apiRetry(fn, args, tries) {
  let last;
  for (let i = 0; i < (tries || 3); i++) {
    try { return await api(fn, ...args); } catch (e) { last = e; if (/Session expired|not set/.test(e.message)) throw e; await new Promise(r => setTimeout(r, 1200 * (i + 1))); }
  }
  throw last;
}

/* ---------- session ---------- */
const SKEY = 'odoa_session';
function getSession(role) {
  try { const s = JSON.parse(sessionStorage.getItem(SKEY) || 'null'); return s && s.token && (!role || s.role === role) ? s : null; } catch (e) { return null; }
}
function setSession(s) { sessionStorage.setItem(SKEY, JSON.stringify(s)); }
function clearSession() { sessionStorage.removeItem(SKEY); }
async function logout() { const s = getSession(); try { if (s) await api('logout', s.token); } catch (e) { } clearSession(); location.replace('index.html'); }

/* ---------- ui ---------- */
function toast(msg, type) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.className = 'toast show ' + (type || 'success');
  clearTimeout(t._h); t._h = setTimeout(() => t.className = 'toast', 3200);
}
function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  localStorage.setItem('odoa_theme', t);
  const b = $('#themeToggle'); if (b) b.textContent = t === 'dark' ? '☀️ Light' : '🌙 Dark';
}
function initTheme() {
  applyTheme(localStorage.getItem('odoa_theme') || 'light');
  const b = $('#themeToggle');
  if (b) b.onclick = () => applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
}
function openModal(id) { $('#' + id).classList.add('show'); }
function closeModal(id) { $('#' + id).classList.remove('show'); }
function setBusy(btn, busy, label) {
  if (!btn) return;
  if (busy) { btn._t = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> ' + (label || 'Please wait'); }
  else { btn.disabled = false; if (btn._t) btn.innerHTML = btn._t; }
}
function togglePw(id, btn) { const i = $('#' + id); i.type = i.type === 'password' ? 'text' : 'password'; btn.textContent = i.type === 'password' ? '👁' : '🙈'; }
function rankBadge(r, me) {
  const cls = me ? 'me' : r === 1 ? 'gold' : r === 2 ? 'silver' : r === 3 ? 'bronze' : '';
  return `<span class="badge ${cls}">${r === 1 ? '🥇 ' : r === 2 ? '🥈 ' : r === 3 ? '🥉 ' : '#'}${r}</span>`;
}
const tagCls = t => t === 'strong' ? 'strong' : t === 'moderate' ? 'moderate' : t === 'none' ? 'none' : 'weak';
function pct(n) { return (Math.round(Number(n) * 10) / 10) + '%'; }
function fmtSec(s) { s = Math.max(0, Math.round(s)); const m = Math.floor(s / 60); return m + ':' + ('0' + (s % 60)).slice(-2); }
function today() { const d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function statusBadge(st) {
  const m = { AVAILABLE: ['ok', 'Available'], IN_PROGRESS: ['warn', 'In progress'], COMPLETED: ['ok', 'Completed'], TERMINATED: ['err', 'Terminated'],
    NOT_YET: ['', 'Not started yet'], MISSED: ['err', 'Missed'], CLOSED: ['err', 'Closed'], SUBMITTED: ['ok', 'Submitted'], AUTO_SUBMITTED: ['warn', 'Auto-submitted'] };
  const x = m[st] || ['', st];
  return `<span class="badge ${x[0]}">${x[1]}</span>`;
}

/* ---------- rich text: escaped text + markdown-style tables + $latex$ ---------- */
const isRow = l => !!l && l.trim().startsWith('|') && l.trim().endsWith('|');
const isSep = l => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test((l || '').trim());
const splitRow = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
function renderContent(text) {
  if (!text) return '';
  const lines = String(text).split(/\r?\n/);
  let html = '', i = 0;
  while (i < lines.length) {
    if (isRow(lines[i]) && i + 1 < lines.length && isSep(lines[i + 1])) {
      const head = splitRow(lines[i]); let k = i + 2; const body = [];
      while (k < lines.length && isRow(lines[k])) { body.push(splitRow(lines[k])); k++; }
      html += '<div style="overflow-x:auto"><table class="rich-table"><thead><tr>' + head.map(h => `<th>${esc(h)}</th>`).join('') + '</tr></thead><tbody>' +
        body.map(r => '<tr>' + r.map(c => `<td>${esc(c)}</td>`).join('') + '</tr>').join('') + '</tbody></table></div>';
      i = k;
    } else { html += esc(lines[i]) + (i < lines.length - 1 ? '<br>' : ''); i++; }
  }
  return html;
}
function typeset(el) { if (window.MathJax && MathJax.typesetPromise) MathJax.typesetPromise(el ? [el] : undefined).catch(() => { }); }
function imgUrl(u) {   // accept normal drive share links too
  u = String(u || '').trim(); if (!u) return '';
  const m = u.match(/drive\.google\.com\/file\/d\/([^/]+)/) || u.match(/[?&]id=([^&]+)/);
  return m && /drive\.google\.com/.test(u) && !/thumbnail/.test(u) ? 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w1200' : u;
}
window.MathJax = { tex: { inlineMath: [['$', '$'], ['\\(', '\\)']] }, svg: { fontCache: 'global' } };

/* ---------- files ---------- */
function downloadBlob(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function downloadPdf(res) {
  if (!res || !res.base64) { toast((res && res.message) || 'PDF failed', 'error'); return; }
  const bin = atob(res.base64), arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  downloadBlob(new Blob([arr], { type: 'application/pdf' }), res.fileName || 'report.pdf');
}
function toCsv(rows) {
  const q = v => { v = v === undefined || v === null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return rows.map(r => r.map(q).join(',')).join('\r\n');
}
function downloadCsv(name, rows) { downloadBlob(new Blob(['\ufeff' + toCsv(rows)], { type: 'text/csv;charset=utf-8' }), name); }
/* RFC-4180 style parser; auto-detects comma / tab / semicolon */
function parseCsv(text) {
  text = String(text || '').replace(/^\ufeff/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const delim = (first.match(/\t/g) || []).length >= Math.max((first.match(/,/g) || []).length, (first.match(/;/g) || []).length) && first.includes('\t') ? '\t'
    : ((first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',');
  const rows = []; let row = [], cur = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else inQ = false; } else cur += c; }
    else if (c === '"') inQ = true;
    else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x.trim() !== '')) rows.push(row); row = []; }
    else cur += c;
  }
  row.push(cur); if (row.some(x => x.trim() !== '')) rows.push(row);
  return rows;
}
function readFileRows(file) {   // csv / txt / xlsx -> array of rows
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    if (/\.xlsx?$/i.test(file.name)) {
      if (!window.XLSX) return reject(new Error('Excel reader failed to load. Use a CSV file instead.'));
      r.onload = () => { try { const wb = XLSX.read(r.result, { type: 'array' }); resolve(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false }).filter(x => x.some(c => String(c).trim() !== ''))); } catch (e) { reject(e); } };
      r.readAsArrayBuffer(file);
    } else { r.onload = () => resolve(parseCsv(r.result)); r.readAsText(file); }
    r.onerror = () => reject(new Error('Could not read the file'));
  });
}

/* ---------- click delegation: <button data-act="name" data-id="..."> ---------- */
const ACTIONS = {};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b && ACTIONS[b.dataset.act]) { e.preventDefault(); ACTIONS[b.dataset.act](b.dataset, b); }
});
