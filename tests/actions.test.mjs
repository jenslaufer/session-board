import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createActions } from '../src/actions.mjs';

function setup(config = {}) {
  const d = mkdtempSync(join(tmpdir(), 'sb-a-'));
  const calls = { exec: [], kill: [] };
  const timers = [];
  const actions = createActions({
    config: { projects: {}, stopCommand: null, undoSeconds: 6, ...config },
    statePath: join(d, 'state.json'), configPath: join(d, 'config.json'),
    exec: async (cmd, args) => { calls.exec.push([cmd, ...args]); return { stdout: '' }; },
    kill: (pid, sig) => calls.kill.push([pid, sig]),
    setTimer: (fn, ms) => { const t = { fn, ms, cleared: false }; timers.push(t); return t; },
    clearTimer: (t) => { t.cleared = true; },
  });
  const state = () => JSON.parse(readFileSync(join(d, 'state.json'), 'utf8'));
  const cfg = () => JSON.parse(readFileSync(join(d, 'config.json'), 'utf8'));
  return { actions, calls, timers, state, cfg };
}
const row = (o = {}) => ({ id: '04223abf-a69c-40b9-9887-5d56e6b874fe', cwd: '/r/buch', repo: 'buch', pid: 42, live: true, section: 'weg', warn: false, ...o });

test('archive hides immediately, stops only after the timer', async () => {
  const { actions, calls, timers, state } = setup({ stopCommand: 'claude-rc stop {id8}' });
  const { undoId } = actions.archive(row());
  assert.ok(undoId);
  assert.deepEqual(state().archived, ['04223abf-a69c-40b9-9887-5d56e6b874fe']);
  assert.equal(calls.exec.length, 0);
  assert.equal(timers[0].ms, 6000);
  await timers[0].fn();
  assert.deepEqual(calls.exec, [['sh', '-c', "claude-rc stop '04223abf'"]]);
});

test('undo before the timer restores and never stops', async () => {
  const { actions, calls, timers, state } = setup({ stopCommand: 'x {id8}' });
  const { undoId } = actions.archive(row());
  assert.equal(actions.undo(undoId), true);
  assert.deepEqual(state().archived, []);
  assert.equal(timers[0].cleared, true);
  assert.equal(calls.exec.length, 0);
  assert.equal(actions.undo(undoId), false);
});

test('no stopCommand: SIGTERM to live pid; no pid: nothing', async () => {
  const { actions, calls, timers } = setup();
  actions.archive(row());
  actions.archive(row({ id: 'gone', pid: undefined, live: false }));
  for (const t of timers) await t.fn();
  assert.deepEqual(calls.kill, [[42, 'SIGTERM']]);
  assert.equal(calls.exec.length, 0);
});

test('tidy archives safe weg rows and skips warned ones', () => {
  const { actions, state } = setup();
  const r = actions.tidy([row({ id: 'a' }), row({ id: 'b', warn: true }), row({ id: 'c', section: 'kurz' }), row({ id: 'd' })]);
  assert.deepEqual(r.archived, ['a', 'd']);
  assert.deepEqual(r.skipped, ['b']);
  assert.deepEqual(state().archived, ['a', 'd']);
  assert.equal(actions.undo(r.undoId), true);
  assert.deepEqual(state().archived, []);
});

test('tag writes config; empty project removes mapping', () => {
  const { actions, cfg } = setup();
  actions.tag('/r/sim', 'Blorbix');
  assert.equal(cfg().projects['/r/sim'], 'Blorbix');
  actions.tag('/r/sim', '');
  assert.equal(cfg().projects['/r/sim'], undefined);
});

test('failed stop command un-archives the session', async () => {
  const d = mkdtempSync(join(tmpdir(), 'sb-a-'));
  const timers = [];
  const actions = createActions({
    config: { projects: {}, stopCommand: 'false', undoSeconds: 6 },
    statePath: join(d, 'state.json'), configPath: join(d, 'config.json'),
    exec: async () => { throw new Error('exit 1'); },
    kill: () => {}, setTimer: (fn) => { const t = { fn }; timers.push(t); return t; }, clearTimer: () => {},
  });
  actions.archive(row());
  await timers[0].fn();
  assert.deepEqual(JSON.parse(readFileSync(join(d, 'state.json'), 'utf8')).archived, []);
});

test('tag refuses to overwrite an invalid config file', () => {
  const d = mkdtempSync(join(tmpdir(), 'sb-a-'));
  writeFileSync(join(d, 'config.json'), '{ broken');
  const actions = createActions({ config: { projects: {} }, statePath: join(d, 's.json'), configPath: join(d, 'config.json') });
  assert.throws(() => actions.tag('/r', 'P'));
  assert.equal(readFileSync(join(d, 'config.json'), 'utf8'), '{ broken');
});
