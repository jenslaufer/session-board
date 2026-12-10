import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig, fillTemplate, loadState, saveState, defaultResumeCmd } from '../src/config.mjs';
import { paths } from '../src/paths.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'sb-'));

test('loadConfig creates defaults when missing', () => {
  const f = join(tmp(), 'sub', 'config.json');
  const c = loadConfig(f);
  assert.deepEqual(c, { projects: {}, stopCommand: null, resumeCommand: null, port: 7420, host: '127.0.0.1', recentDays: 7, undoSeconds: 6 });
  assert.ok(existsSync(f));
});

test('loadConfig merges partial file with defaults', () => {
  const f = join(tmp(), 'config.json');
  writeFileSync(f, JSON.stringify({ port: 9000 }));
  const c = loadConfig(f);
  assert.equal(c.port, 9000);
  assert.equal(c.host, '127.0.0.1');
});

test('state round-trips', () => {
  const f = join(tmp(), 'state.json');
  assert.deepEqual(loadState(f), { archived: [] });
  saveState(f, { archived: ['a'] });
  assert.deepEqual(loadState(f).archived, ['a']);
});

test('fillTemplate quotes values', () => {
  assert.equal(fillTemplate('claude-rc stop {id8}', { id8: '04223abf' }), "claude-rc stop '04223abf'");
});

test('fillTemplate escapes single quotes and shell metacharacters', () => {
  assert.equal(fillTemplate('x {cwd}', { cwd: "/tmp/a'b; rm -rf ~" }), "x '/tmp/a'\\''b; rm -rf ~'");
});

test('paths honours XDG_CONFIG_HOME', () => {
  assert.equal(paths({ HOME: '/h', XDG_CONFIG_HOME: '/c' }).config, '/c/session-board/config.json');
  assert.equal(paths({ HOME: '/h' }).projectsDir, '/h/.claude/projects');
  assert.equal(paths({ HOME: '/h', CLAUDE_CONFIG_DIR: '/cc' }).projectsDir, '/cc/projects');
});

test('broken config file is kept, defaults used in memory, flagged invalid', () => {
  const f = join(tmp(), 'config.json');
  writeFileSync(f, '{ "stopCommand": "x", }');
  const c = loadConfig(f);
  assert.equal(c.invalid, true);
  assert.equal(c.stopCommand, null);
  assert.equal(readFileSync(f, 'utf8'), '{ "stopCommand": "x", }');
});

test('defaultResumeCmd quotes cwd and sessionId', () => {
  assert.equal(defaultResumeCmd({ cwd: '/r/a b', sessionId: 'x; rm -rf ~' }), "cd '/r/a b' && claude --resume 'x; rm -rf ~'");
});
