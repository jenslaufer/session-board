import { S } from './strings.js';

const $ = (sel) => document.querySelector(sel);
const KEYS = ['jetzt', 'kurz', 'laeuft', 'weg'];
let board = null;
let filter = 'all';
let loadedAt = 0;
let archiveItems = [];
const inArchive = () => location.hash === '#archiv';

// Tiny DOM builder: text always goes through textContent.
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}

const svg = (markup) => { const t = document.createElement('template'); t.innerHTML = markup; return t.content.firstChild; };
const warnIcon = () => svg('<svg class="warn" data-warn viewBox="0 0 20 20" aria-label="Reste offen"><path d="M10 3.2 18 17H2L10 3.2Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 8.2v4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="10" cy="14.6" r="0.95" fill="currentColor"/></svg>');

const visible = (rows) => (filter === 'all' ? rows : rows.filter((r) => r.project === filter));

function renderHeader() {
  $('#date').textContent = new Date().toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\.,/, ',').replace(/\.$/, '');
  $('#updated').textContent = loadedAt ? S.updated(Math.floor((Date.now() - loadedAt) / 60000)) : '';
}

function renderNav() {
  const a = inArchive();
  $('#nav').textContent = a ? S.back : S.archiveNav;
  $('#nav').setAttribute('href', a ? '#' : '#archiv');
  $('#board').hidden = a;
  $('#archive').hidden = !a;
  $('#refresh').hidden = a;
}

function renderFilters() {
  const chips = [['all', S.all], ...board.projects.map((p) => [p, p])];
  if (filter !== 'all' && !board.projects.includes(filter)) filter = 'all';
  $('#filters').replaceChildren(...chips.map(([key, label]) =>
    h('button', { class: 'chip', type: 'button', 'data-filter': key, 'aria-pressed': String(filter === key), onclick: () => { filter = key; render(); if (inArchive()) loadArchive(); } }, label)));
}

function rowEnd(r) {
  if (r.running) return h('span', { class: 'ring', 'data-running': true, 'aria-label': S.running });
  if (r.warn) return warnIcon();
  return r.keyword;
}

function renderRow(r) {
  return h('button', { class: 'row', type: 'button', 'data-row': r.id, onclick: () => openSheet(r) },
    h('span', { class: 'row-title' }, r.shortTitle),
    h('span', { class: `row-project${r.project ? '' : ' untagged'}` }, r.project || r.repo),
    h('span', { class: 'row-end' }, rowEnd(r)));
}

function renderBoard() {
  const secs = board.sections.map((s) => ({ ...s, items: visible(s.items) })).filter((s) => s.items.length);
  if (!secs.length) return $('#board').replaceChildren(h('p', { class: 'empty' }, S.empty));
  $('#board').replaceChildren(...secs.map((s) =>
    h('section', { class: 'sec', 'data-section': s.key },
      h('div', { class: 'sec-head' }, h('h2', {}, S.sections[s.key]), h('span', { 'data-count': true }, s.items.length),
        s.key === 'weg' && s.items.some((r) => !r.warn) && h('button', { class: 'tidy', type: 'button', onclick: tidy }, S.tidy)),
      s.items.map(renderRow))));
}

function render() {
  renderHeader();
  renderNav();
  renderFilters();
  renderBoard();
  $('#notice').textContent = (board.notices || []).join(' · ');
}

function leftoverLines(r) {
  const l = r.leftovers;
  return [
    l.unpushed > 0 && S.unpushed(l.unpushed),
    l.dirty && S.dirty,
    ...l.prs.map((p) => S.pr(p)),
    r.openQuestion && S.question(r.openQuestion),
  ].filter(Boolean);
}

async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); btn.textContent = S.copied; } catch { /* clipboard blocked */ }
}

function openSheet(r) {
  const rest = leftoverLines(r);
  const flag = r.deadline ? S.deadline(r.deadline) : r.keyword;
  const cmd = h('code', {}, r.resumeCmd);
  const copyBtn = h('button', { class: 'btn secondary small', type: 'button', onclick: (e) => copy(r.resumeCmd, e.currentTarget) }, S.copy);
  $('#sheet').replaceChildren(...[
    h('div', { class: 'grab' }),
    h('div', { class: 'sheet-meta' }, [r.project, r.repo].filter(Boolean).join(' · '),
      h('button', { class: 'link', type: 'button', onclick: () => openPicker(r) }, r.project ? S.changeProject : S.assignProject)),
    h('h3', { id: 'sheet-title' }, r.title),
    flag && h('span', { class: 'flag' }, flag),
    r.summary && h('p', { class: 'summary' }, r.summary),
    r.todos.length > 0 && [h('h4', {}, S.needed), h('ul', {}, r.todos.map((t) => h('li', {}, t)))],
    rest.length > 0 && [h('h4', {}, S.leftovers), h('ul', {}, rest.map((t) => h('li', {}, t)))],
    h('h4', {}, S.lastActivity), h('p', { class: 'summary' }, S.ago(r.lastActivity)),
    h('div', { class: 'actions', id: 'sheet-actions' },
      r.openUrl && h('a', { class: 'btn primary', href: r.openUrl, target: '_blank', rel: 'noopener' }, S.openInClaude),
      h('button', { class: 'btn secondary', type: 'button', onclick: () => archive(r) }, S.archive)),
    h('h4', {}, S.resumeCmd), h('div', { class: 'cmd' }, cmd, copyBtn),
  ].flat().filter(Boolean));
  $('#sheet').hidden = false;
  $('#backdrop').hidden = false;
  $('#sheet').focus?.();
}

function showSheet(...kids) {
  $('#sheet').replaceChildren(...kids.flat().filter(Boolean));
  $('#sheet').hidden = false;
  $('#backdrop').hidden = false;
}

function openPicker(r) {
  const input = h('input', { name: 'project', type: 'text', maxlength: '40', placeholder: S.newProjectPlaceholder, autocomplete: 'off' });
  const choose = (project) => tag(r.cwd, project);
  showSheet(
    h('div', { class: 'grab' }),
    h('h3', { id: 'sheet-title' }, S.pickTitle(r.repo)),
    h('p', { class: 'summary' }, S.pickHint(r.repo)),
    h('div', { class: 'picks' }, board.projects.map((p) =>
      h('button', { class: `chip${p === r.project ? ' on' : ''}`, type: 'button', 'data-pick': p, onclick: () => choose(p) }, p))),
    h('form', { class: 'newproj', onsubmit: (e) => { e.preventDefault(); if (input.value.trim()) choose(input.value.trim()); } },
      input, h('button', { class: 'btn primary small', type: 'submit' }, S.create)),
    r.project && h('button', { class: 'link', type: 'button', onclick: () => choose('') }, S.removeProject),
  );
}

async function post(path, body) {
  const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
  if (!res.ok) throw new Error(res.status);
  return res.json();
}

let toastTimer = null;
function toast(text, undoId) {
  clearTimeout(toastTimer);
  const undo = undoId && h('button', { type: 'button', onclick: async () => { $('#toast').hidden = true; await post(`api/undo/${undoId}`).catch(() => {}); load(); } }, S.undo);
  $('#toast').replaceChildren(...[h('span', {}, text), undo].filter(Boolean));
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 6000);
}

async function archive(r) {
  closeSheet();
  try { const { undoId } = await post(`api/archive/${encodeURIComponent(r.id)}`); toast(S.archived(1), undoId); } catch { toast(S.actionFailed); }
  load();
}

async function tidy() {
  try {
    const { undoId, archived, skipped } = await post('api/tidy');
    const names = skipped.map((id) => board.sections.flatMap((s) => s.items).find((r) => r.id === id)?.shortTitle).filter(Boolean);
    toast([S.archived(archived.length), names.length && S.skipped(names)].filter(Boolean).join(' · '), undoId);
  } catch { toast(S.actionFailed); }
  load();
}

async function tag(cwd, project) {
  closeSheet();
  try { await post('api/tag', { cwd, project }); } catch { toast(S.actionFailed); }
  load();
}

const fmtDate = (iso) => new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: '2-digit' });

function renderArchive() {
  const list = archiveItems.map((r) =>
    h('button', { class: 'row', type: 'button', 'data-archive-row': r.id, onclick: () => openArchiveSheet(r) },
      h('span', { class: 'row-title' }, r.title),
      h('span', { class: `row-project${r.project ? '' : ' untagged'}` }, r.project || r.repo),
      h('span', { class: 'row-end' }, fmtDate(r.date))));
  $('#archive-list').replaceChildren(...(list.length ? list : [h('p', { class: 'empty' }, S.archiveEmpty)]));
}

let archiveSeq = 0;
async function loadArchive() {
  const seq = ++archiveSeq;
  const params = new URLSearchParams({ q: $('#q').value });
  if (filter !== 'all') params.set('project', filter);
  try {
    const res = await fetch(`api/archive?${params}`);
    if (!res.ok) throw new Error(res.status);
    const { items } = await res.json();
    if (seq !== archiveSeq) return;
    archiveItems = items;
    renderArchive();
  } catch {
    $('#archive-list').replaceChildren(h('p', { class: 'empty' }, S.loadError));
  }
}

function openArchiveSheet(r) {
  const slot = h('div', { class: 'actions' });
  const go = async () => {
    try {
      const out = await post(`api/resume/${encodeURIComponent(r.id)}`);
      if (out.started) { closeSheet(); toast(S.resumed); return; }
      const copyBtn = h('button', { class: 'btn secondary small', type: 'button', onclick: (e) => copy(out.cmd, e.currentTarget) }, S.copy);
      slot.replaceChildren(h('h4', {}, S.resumeCmd), h('div', { class: 'cmd' }, h('code', {}, out.cmd), copyBtn));
    } catch { toast(S.actionFailed); }
  };
  slot.append(h('button', { class: 'btn primary', type: 'button', onclick: go }, S.resume));
  showSheet(
    h('div', { class: 'grab' }),
    h('div', { class: 'sheet-meta' }, [r.project, r.repo, fmtDate(r.date)].filter(Boolean).join(' · ')),
    h('h3', { id: 'sheet-title' }, r.title),
    r.firstPrompt && [h('h4', {}, S.started), h('p', { class: 'summary' }, r.firstPrompt)],
    r.lastAssistant && [h('h4', {}, S.ended), h('p', { class: 'summary' }, r.lastAssistant)],
    slot,
  );
}

export function closeSheet() {
  $('#sheet').hidden = true;
  $('#backdrop').hidden = true;
}

async function load() {
  $('#refresh').classList.add('spin');
  try {
    const res = await fetch('api/board', { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(res.status);
    board = await res.json();
    loadedAt = Date.now();
    render();
  } catch {
    if (!board) $('#board').replaceChildren(h('p', { class: 'empty' }, S.loadError));
  } finally {
    $('#refresh').classList.remove('spin');
  }
}

$('#backdrop').addEventListener('click', closeSheet);
let qTimer = null;
$('#q').addEventListener('input', () => { clearTimeout(qTimer); qTimer = setTimeout(loadArchive, 200); });
addEventListener('hashchange', () => { closeSheet(); if (board) render(); else renderNav(); if (inArchive()) loadArchive(); });
renderNav();
if (inArchive()) loadArchive();
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
$('#refresh').addEventListener('click', load);
$('#refresh').setAttribute('aria-label', S.refresh);
$('#board').replaceChildren(h('p', { class: 'empty' }, S.loading));
renderHeader();
load();
setInterval(load, 30000);
setInterval(renderHeader, 30000);
