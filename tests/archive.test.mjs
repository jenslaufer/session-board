import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createArchive, resume } from '../src/archive.mjs';
import { readMeta } from '../src/transcript.mjs';

const FIX = new URL('./fixtures/projects', import.meta.url).pathname;
const ID1 = '11111111-aaaa-4000-8000-000000000001';
const ID2 = '11111111-aaaa-4000-8000-000000000002';

function setup() {
  const d = mkdtempSync(join(tmpdir(), 'sb-ar-'));
  const projectsDir = join(d, 'projects');
  cpSync(FIX, projectsDir, { recursive: true });
  let reads = 0;
  const spy = async (p) => { reads++; return readMeta(p); };
  const ar = createArchive({ projectsDir, indexPath: join(d, 'archive-index.json'), readMeta: spy });
  return { ar, projectsDir, reads: () => reads };
}
const cfg = { projects: { '/home/u/repos/demo': 'Demo' }, resumeCommand: null };

test('refresh indexes once, then only changed files', async () => {
  const { ar, projectsDir, reads } = setup();
  assert.equal(await ar.refresh(), 3);
  assert.equal(reads(), 3);
  await ar.refresh();
  assert.equal(reads(), 3);
  const f = join(projectsDir, '-home-u-repos-demo', `${ID2}.jsonl`);
  const t = new Date(Date.now() + 5000);
  utimesSync(f, t, t);
  await ar.refresh();
  assert.equal(reads(), 4);
});

test('index survives a new archive instance (persisted)', async () => {
  const { ar, projectsDir } = setup();
  await ar.refresh();
  let reads = 0;
  const ar2 = createArchive({ projectsDir, indexPath: ar.indexPath, readMeta: async (p) => { reads++; return readMeta(p); } });
  await ar2.refresh();
  assert.equal(reads, 0);
});

test('search: all words must match title or first prompt, case-insensitive', async () => {
  const { ar } = setup();
  await ar.refresh();
  assert.deepEqual(ar.search({ q: 'bilanz', config: cfg }).map((r) => r.id), [ID1]);
  assert.deepEqual(ar.search({ q: 'BILANZ prüfen', config: cfg }).map((r) => r.id), [ID1]);
  assert.deepEqual(ar.search({ q: 'bilanz kippball', config: cfg }), []);
});

test('search excludes live ids, filters by project, newest first, row shape', async () => {
  const { ar } = setup();
  await ar.refresh();
  const all = ar.search({ q: '', config: cfg, liveIds: new Set([ID2]) });
  assert.ok(!all.some((r) => r.id === ID2));
  assert.equal(all.length, 2);
  assert.ok(all[0].date >= all[1].date);
  const r = all.find((x) => x.id === ID1);
  assert.equal(r.project, 'Demo');
  assert.equal(r.repo, 'demo');
  assert.equal(r.title, 'Bilanzsumme ausrichten');
  assert.equal(r.resumeCmd, `cd '/home/u/repos/demo' && claude --resume '${ID1}'`);
  assert.equal(ar.search({ q: '', project: 'Other', config: cfg }).length, 0);
});

test('resume runs configured command, else returns cmd to copy', async () => {
  const calls = [];
  const exec = async (cmd, args) => { calls.push([cmd, ...args]); return { stdout: '' }; };
  const row = { id: ID1, cwd: '/home/u/repos/demo', repo: 'demo', resumeCmd: 'cd x && claude --resume y' };
  assert.deepEqual(await resume(row, { config: { resumeCommand: 'claude-rc resume {repo} {sessionId}' }, exec }), { started: true });
  assert.deepEqual(calls, [['sh', '-c', `claude-rc resume 'demo' '${ID1}'`]]);
  assert.deepEqual(await resume(row, { config: { resumeCommand: null }, exec }), { started: false, cmd: 'cd x && claude --resume y' });
});
