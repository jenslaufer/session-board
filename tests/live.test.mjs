import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listLive } from '../src/live.mjs';

const ROOT = new URL('./fixtures/projects', import.meta.url).pathname;
const SAMPLE = [
  { id: '36c71b43', cwd: '/home/u/mini', kind: 'background', sessionId: 'bg-failed', state: 'failed' },
  { id: 'bgrun', cwd: '/home/u/x', kind: 'background', sessionId: 'bg-run', state: 'running' },
  { pid: 29216, cwd: '/home/u/rc', kind: 'interactive', sessionId: 'a1', name: 'RC Launcher', status: 'idle', startedAt: 1 },
  { pid: 29610, cwd: '/home/u/b', kind: 'interactive', sessionId: 'a2', name: 'Bilanz', status: 'busy' },
  { pid: 1, kind: 'interactive', status: 'idle' },
];
const execOk = (out) => async () => ({ stdout: JSON.stringify(out) });

test('maps claude agents output', async () => {
  const { sessions, notice } = await listLive({ exec: execOk(SAMPLE), projectsDir: ROOT, recentDays: 7, now: Date.now() });
  assert.equal(notice, null);
  assert.deepEqual(sessions.map((s) => [s.sessionId, s.running]), [['bg-run', true], ['a1', false], ['a2', true]]);
  assert.equal(sessions[1].pid, 29216);
});

test('falls back to recent transcripts when exec fails', async () => {
  const exec = async () => { throw new Error('ENOENT'); };
  const { sessions, notice } = await listLive({ exec, projectsDir: ROOT, recentDays: 100000, now: Date.now() });
  assert.match(notice, /Live-Liste nicht verfügbar/);
  assert.deepEqual(sessions, []);
});

test('falls back when output is not an array', async () => {
  const { notice } = await listLive({ exec: execOk({ foo: 1 }), projectsDir: ROOT, recentDays: 100000, now: Date.now() });
  assert.ok(notice);
});

test('fallback respects recentDays', async () => {
  const exec = async () => { throw new Error('x'); };
  const { sessions } = await listLive({ exec, projectsDir: ROOT, recentDays: 1, now: Date.now() + 10 * 86400e3 });
  assert.equal(sessions.length, 0);
});

test('renamed fields fall back with notice instead of an empty live list', async () => {
  const { notice } = await listLive({ exec: execOk([{ session_id: 'a', path: '/x', status: 'idle' }]), projectsDir: ROOT, recentDays: 7, now: Date.now() });
  assert.match(notice, /Live-Liste nicht verfügbar/);
});

test('fallback marks no session live', async () => {
  const exec = async () => { throw new Error('ENOENT'); };
  const { sessions } = await listLive({ exec, projectsDir: ROOT, recentDays: 100000, now: Date.now() });
  assert.deepEqual(sessions, []);
});
