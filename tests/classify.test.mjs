import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classify, buildPrompt } from '../src/classify.mjs';

const meta = (o = {}) => ({ sessionId: 's1', title: 'Buchhaltung Prüfungsbefunde', lastPrompt: 'weiter', lastUser: 'weiter',
  lastAssistant: 'Quartalsbericht heute fällig. Zahlen freigeben?', firstPrompt: '', ...o });
const envelope = (c) => ({ stdout: JSON.stringify({ is_error: false, structured_output: c }) });
const GOOD = { section: 'jetzt', shortTitle: 'Quartalsbericht', keyword: 'Frist heute', todos: ['Zahlen freigeben?'], deadline: '2026-12-10', openQuestion: null, summary: 'Frist heute.' };
const dir = () => mkdtempSync(join(tmpdir(), 'sb-c-'));

test('running session: no model call, section laeuft', async () => {
  let called = false;
  const r = await classify(meta(), { running: true, exec: async () => { called = true; }, cacheDir: dir() });
  assert.equal(called, false);
  assert.equal(r.c.section, 'laeuft');
  assert.equal(r.c.shortTitle, 'Buchhaltung Prüfungsbefunde');
});

test('valid envelope parsed, cached, second call from cache', async () => {
  const cacheDir = dir();
  let calls = 0, lastArgs, lastOpts;
  const exec = async (cmd, args, opts) => { calls++; lastArgs = args; lastOpts = opts; return envelope(GOOD); };
  const a = await classify(meta(), { running: false, exec, cacheDir });
  assert.deepEqual(a.c, GOOD);
  assert.equal(a.cached, false);
  assert.ok(lastArgs.includes('--no-session-persistence'));
  assert.ok(lastOpts.input.includes('Quartalsbericht heute fällig'));
  const b = await classify(meta(), { running: false, exec, cacheDir });
  assert.equal(b.cached, true);
  assert.equal(calls, 1);
  const c = await classify(meta({ lastAssistant: 'Neue Nachricht' }), { running: false, exec, cacheDir });
  assert.equal(c.cached, false);
  assert.equal(calls, 2);
});

test('word limits are clamped', async () => {
  const r = await classify(meta(), { running: false, cacheDir: dir(), exec: async () => envelope({ ...GOOD, keyword: 'bitte jetzt mergen', shortTitle: 'eins zwei drei vier' }) });
  assert.equal(r.c.keyword, 'bitte jetzt');
  assert.equal(r.c.shortTitle, 'eins zwei drei');
});

for (const [name, exec] of [
  ['invalid JSON', async () => ({ stdout: 'not json' })],
  ['rejection/timeout', async () => { throw new Error('ETIMEDOUT'); }],
  ['bad section', async () => envelope({ ...GOOD, section: 'foo' })],
]) {
  test(`fallback on ${name}, not cached`, async () => {
    const cacheDir = dir();
    const r = await classify(meta(), { running: false, exec, cacheDir });
    assert.equal(r.failed, true);
    assert.deepEqual([r.c.section, r.c.keyword, r.c.shortTitle], ['kurz', 'prüfen', 'Buchhaltung Prüfungsbefunde']);
    const cdir = join(cacheDir, 'classify');
    assert.ok(!existsSync(cdir) || readdirSync(cdir).length === 0);
  });
}

test('buildPrompt contains date and stays bounded', () => {
  const p = buildPrompt(meta({ lastAssistant: 'x'.repeat(4000) }), { today: '2026-12-10' });
  assert.ok(p.includes('2026-12-10'));
  assert.ok(p.length <= 8000, `length ${p.length}`);
});

test('model may not return laeuft for an idle session; mapped to kurz and enum excludes it', async () => {
  let schemaArg;
  const exec = async (cmd, args) => { schemaArg = JSON.parse(args[args.indexOf('--json-schema') + 1]); return envelope({ ...GOOD, section: 'laeuft' }); };
  const r = await classify(meta(), { running: false, exec, cacheDir: dir() });
  assert.equal(r.c.section, 'kurz');
  assert.deepEqual(schemaArg.properties.section.enum, ['jetzt', 'kurz', 'weg']);
});
