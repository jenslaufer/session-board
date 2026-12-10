import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { repoLeftovers, attribute, clearCache } from '../src/leftovers.mjs';

const fakeExec = ({ git, gh }) => async (cmd) => {
  const v = cmd === 'git' ? git : gh;
  if (v instanceof Error) throw v;
  return { stdout: v };
};
const PR = JSON.stringify([{ number: 524, title: 'Kontaktliste', url: 'https://x/524', headRefName: 'feat/y' }]);

test('parses porcelain v2 branch, ahead and dirty', async () => {
  clearCache();
  const r = await repoLeftovers('/a', { exec: fakeExec({ git: '# branch.oid abc\n# branch.head feat/x\n# branch.upstream origin/feat/x\n# branch.ab +2 -0\n1 .M N... 100644 100644 100644 a b f.txt\n', gh: '[]' }) });
  assert.deepEqual({ branch: r.branch, ahead: r.ahead, dirty: r.dirty, ghOk: r.ghOk }, { branch: 'feat/x', ahead: 2, dirty: true, ghOk: true });
});

test('not a repo returns null', async () => {
  clearCache();
  const r = await repoLeftovers('/nope', { exec: fakeExec({ git: new Error('fatal: not a git repository'), gh: '[]' }) });
  assert.equal(r, null);
});

test('gh failure gives empty prs and ghOk false', async () => {
  clearCache();
  const r = await repoLeftovers('/b', { exec: fakeExec({ git: '# branch.head main\n', gh: new Error('gh: not logged in') }) });
  assert.deepEqual([r.prs, r.ghOk, r.ahead, r.dirty], [[], false, 0, false]);
});

test('results cached per cwd for 60 s', async () => {
  clearCache();
  let calls = 0;
  const exec = async (cmd) => { calls++; return { stdout: cmd === 'git' ? '# branch.head main\n' : '[]' }; };
  await repoLeftovers('/c', { exec, now: 0 });
  await repoLeftovers('/c', { exec, now: 59000 });
  assert.equal(calls, 2);
  await repoLeftovers('/c', { exec, now: 61000 });
  assert.equal(calls, 4);
});

test('attribute: unpushed on same branch, dirty only newest, PR by headRefName', () => {
  const repo = { branch: 'feat/x', ahead: 2, dirty: true, prs: JSON.parse(PR), ghOk: true };
  const metas = [
    { sessionId: 's1', branch: 'feat/x', mtimeMs: 1 },
    { sessionId: 's2', branch: 'feat/x', mtimeMs: 2 },
    { sessionId: 's3', branch: 'feat/y', mtimeMs: 0 },
  ];
  const m = attribute(metas, repo);
  assert.deepEqual(m.get('s1'), { unpushed: 2, dirty: false, prs: [] });
  assert.deepEqual(m.get('s2'), { unpushed: 2, dirty: true, prs: [] });
  assert.deepEqual(m.get('s3'), { unpushed: 0, dirty: false, prs: [{ number: 524, title: 'Kontaktliste', url: 'https://x/524' }] });
});

test('integration: real git repo with an unpushed commit', async () => {
  clearCache();
  const d = mkdtempSync(join(tmpdir(), 'sb-git-'));
  const remote = join(d, 'remote.git'), work = join(d, 'work');
  const g = (...a) => execFileSync('git', a, { cwd: d, stdio: 'pipe' });
  g('init', '-q', '--bare', remote);
  g('init', '-q', '-b', 'main', work);
  const w = (...a) => execFileSync('git', ['-C', work, '-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { stdio: 'pipe' });
  w('commit', '-q', '--allow-empty', '-m', 'one');
  w('remote', 'add', 'origin', remote);
  w('push', '-q', '-u', 'origin', 'main');
  w('commit', '-q', '--allow-empty', '-m', 'two');
  const r = await repoLeftovers(work, {});
  assert.equal(r.branch, 'main');
  assert.equal(r.ahead, 1);
  assert.equal(r.dirty, false);
});

test('repo without remote is not a gh failure', async () => {
  clearCache();
  const err = Object.assign(new Error('Command failed'), { stderr: 'no git remotes found\n' });
  const r = await repoLeftovers('/noremote', { exec: fakeExec({ git: '# branch.head main\n', gh: err }) });
  assert.deepEqual([r.prs, r.ghOk], [[], true]);
});
