import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scan } from '../src/scan.mjs';
import { clearCache } from '../src/leftovers.mjs';

const ROOT = new URL('./fixtures/projects', import.meta.url).pathname;
const ID1 = '11111111-aaaa-4000-8000-000000000001';

test('scan composes live, meta, leftovers and classification; gh failure noted', async () => {
  clearCache();
  const exec = async (cmd, args) => {
    if (cmd === 'claude' && args[0] === 'agents') return { stdout: JSON.stringify([{ kind: 'interactive', sessionId: ID1, cwd: '/home/u/repos/demo', status: 'idle', pid: 5 }]) };
    if (cmd === 'claude') return { stdout: JSON.stringify({ structured_output: { section: 'jetzt', shortTitle: 'Bilanz', keyword: 'mergen?', todos: [], deadline: null, openQuestion: null, summary: '' } }) };
    if (cmd === 'git') return { stdout: '# branch.head feat/bilanz\n# branch.ab +1 -0\n' };
    throw new Error('gh missing');
  };
  const b = await scan({ exec, projectsDir: ROOT, config: { projects: {}, recentDays: 0 }, state: { archived: [] }, cacheDir: mkdtempSync(join(tmpdir(), 'sb-s-')), now: new Date() });
  const r = b.sections.find((s) => s.key === 'jetzt').items[0];
  assert.equal(r.id, ID1);
  assert.equal(r.leftovers.unpushed, 1);
  assert.equal(r.openUrl, 'https://claude.ai/code/session_014ExB47dGm7xwtVraZHaGgK');
  assert.ok(b.notices.includes('GitHub-PRs nicht geprüft'));
});

test('invalid config produces a notice', async () => {
  const exec = async (cmd) => { if (cmd === 'claude') return { stdout: '[]' }; throw new Error('no'); };
  const b = await scan({ exec, projectsDir: ROOT, config: { projects: {}, recentDays: 7, invalid: true }, state: { archived: [] }, cacheDir: mkdtempSync(join(tmpdir(), 'sb-s-')), now: new Date() });
  assert.ok(b.notices.some((n) => /config.json/.test(n)));
});
