import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBoard } from '../src/board.mjs';

const NOW = new Date('2026-12-10T12:00:00');
const CFG = { projects: { '/r/buch': 'Buchhaltung' }, resumeCommand: null };
const clean = { unpushed: 0, dirty: false, prs: [] };
let n = 0;
const entry = ({ id = `s${++n}`, running = true, section = 'kurz', deadline = null, openQuestion = null, leftovers = clean, mtime = 0, cwd = '/r/x', bridgeId = null } = {}) => ({
  live: running === null ? null : { sessionId: id, cwd, running },
  meta: { sessionId: id, cwd, title: `Title ${id}`, mtimeMs: NOW.getTime() - mtime * 60000, bridgeId },
  leftovers,
  c: { section, shortTitle: `T ${id}`, keyword: 'kw', todos: [], deadline, openQuestion, summary: '' },
});
const build = (entries, state = { archived: [] }) => buildBoard({ entries, config: CFG, state, now: NOW, notices: [] });
const rows = (b, key) => b.sections.find((s) => s.key === key).items;

test('archived ids are hidden', () => {
  const b = build([entry({ id: 'a' }), entry({ id: 'b' })], { archived: ['a'] });
  assert.deepEqual(b.sections.flatMap((s) => s.items.map((r) => r.id)), ['b']);
});

test('stopped session with leftovers forced into weg with warn', () => {
  const b = build([entry({ id: 'x', running: null, section: 'jetzt', leftovers: { unpushed: 2, dirty: false, prs: [] } })]);
  const r = rows(b, 'weg')[0];
  assert.equal(r.id, 'x');
  assert.equal(r.warn, true);
  assert.equal(r.keyword, 'Reste offen');
});

test('stopped clean session is absent', () => {
  const b = build([entry({ running: null, section: 'weg' })]);
  assert.equal(b.sections.flatMap((s) => s.items).length, 0);
});

test('weg with open question warns', () => {
  const b = build([entry({ id: 'q', section: 'weg', openQuestion: 'Alte Domain kündigen?' })]);
  assert.equal(rows(b, 'weg')[0].warn, true);
});

test('weg clean does not warn', () => {
  assert.equal(rows(build([entry({ section: 'weg' })]), 'weg')[0].warn, false);
});

test('jetzt ordering: deadline today, later deadline, then longest waiting', () => {
  const b = build([
    entry({ id: 'none-new', section: 'jetzt', mtime: 5 }),
    entry({ id: 'tomorrow', section: 'jetzt', deadline: '2026-12-11' }),
    entry({ id: 'none-old', section: 'jetzt', mtime: 60 }),
    entry({ id: 'today', section: 'jetzt', deadline: '2026-12-10' }),
  ]);
  assert.deepEqual(rows(b, 'jetzt').map((r) => r.id), ['today', 'tomorrow', 'none-old', 'none-new']);
});

test('running session overrides to laeuft only if classifier says so; counts, projects, urls', () => {
  const b = build([
    entry({ id: 'l', section: 'laeuft', cwd: '/r/buch', bridgeId: 'cse_ABC' }),
    entry({ id: 'k', section: 'kurz' }),
  ]);
  assert.deepEqual(b.counts, { jetzt: 0, kurz: 1, laeuft: 1, weg: 0 });
  assert.deepEqual(b.projects, ['Buchhaltung']);
  const r = rows(b, 'laeuft')[0];
  assert.equal(r.project, 'Buchhaltung');
  assert.equal(r.repo, 'buch');
  assert.equal(r.openUrl, 'https://claude.ai/code/session_ABC');
  assert.equal(r.resumeCmd, "cd '/r/buch' && claude --resume 'l'");
  assert.equal(rows(b, 'kurz')[0].project, null);
});

test('resumeCommand template used when configured', () => {
  const b = buildBoard({ entries: [entry({ id: 'abcdef1234', cwd: '/r/game' })], config: { projects: {}, resumeCommand: 'claude-rc resume {repo} {sessionId}' }, state: { archived: [] }, now: NOW, notices: [] });
  assert.equal(b.sections.flatMap((s) => s.items)[0].resumeCmd, "claude-rc resume 'game' 'abcdef1234'");
});

test('idle live session (process exists, not busy) stays visible', () => {
  assert.equal(rows(build([entry({ id: 'idle', running: false, section: 'weg' })]), 'weg')[0].id, 'idle');
});

test('rows carry pid and live flag for actions', () => {
  const e = entry({ id: 'p' });
  e.live.pid = 77;
  const r = rows(build([e]), 'kurz')[0];
  assert.equal(r.pid, 77);
  assert.equal(r.live, true);
});
