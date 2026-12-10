import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readMeta, listTranscripts, claudeUrl, cwdToProjectDir } from '../src/transcript.mjs';

const ROOT = new URL('./fixtures/projects', import.meta.url).pathname;
const F = (n) => join(ROOT, '-home-u-repos-demo', `11111111-aaaa-4000-8000-00000000000${n}.jsonl`);

test('custom title wins and [claude] prefix is stripped', async () => {
  const m = await readMeta(F(1));
  assert.equal(m.title, 'Bilanzsumme ausrichten');
  assert.equal(m.sessionId, '11111111-aaaa-4000-8000-000000000001');
  assert.equal(m.cwd, '/home/u/repos/demo');
});

test('ai-title used when no custom title', async () => {
  assert.equal((await readMeta(F(2))).title, 'Kippball Stadionspiel');
});

test('branch, bridge id, prompts and last messages', async () => {
  const m = await readMeta(F(1));
  assert.equal(m.branch, 'feat/bilanz');
  assert.equal(m.bridgeId, 'cse_014ExB47dGm7xwtVraZHaGgK');
  assert.equal(m.firstPrompt, 'Bitte die Bilanzsumme prüfen');
  assert.equal(m.lastPrompt, 'Und jetzt?');
  assert.equal(m.lastUser, 'Und jetzt?');
  assert.equal(m.lastAssistant, 'Fertig. Soll ich mergen?');
});

test('truncated last line and string content do not throw', async () => {
  const m = await readMeta(F(3));
  assert.equal(m.firstPrompt, 'Plain string prompt for DNS');
  assert.equal(m.lastAssistant, 'DNS erledigt. Alte Domain kündigen?');
  assert.equal(m.title, 'Plain string prompt for DNS');
});

test('large file: head for first prompt, tail for last assistant', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sb-'));
  const f = join(dir, 'big.jsonl');
  const pad = JSON.stringify({ type: 'attachment', data: 'x'.repeat(10000) });
  const lines = [JSON.stringify({ type: 'user', sessionId: 'big', cwd: '/x', message: { content: 'HEAD PROMPT' } })];
  for (let i = 0; i < 200; i++) lines.push(pad);
  lines.push(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'TAIL ANSWER' }] } }));
  writeFileSync(f, lines.join('\n') + '\n');
  const m = await readMeta(f);
  assert.equal(m.firstPrompt, 'HEAD PROMPT');
  assert.equal(m.lastAssistant, 'TAIL ANSWER');
  assert.equal(m.sessionId, 'big');
});

test('listTranscripts skips empty files', async () => {
  const l = await listTranscripts(ROOT);
  assert.equal(l.length, 3);
  assert.ok(l.every((t) => t.size > 0 && t.sessionId.startsWith('11111111')));
});

test('claudeUrl maps bridge id', () => {
  assert.equal(claudeUrl('cse_014ExB47dGm7xwtVraZHaGgK'), 'https://claude.ai/code/session_014ExB47dGm7xwtVraZHaGgK');
  assert.equal(claudeUrl(null), null);
});

test('cwdToProjectDir', () => {
  assert.equal(cwdToProjectDir('/home/u/rc-launcher'), '-home-u-rc-launcher');
});

test('first prompt found after a huge leading record; image-only and compact summary skipped', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sb-'));
  const f = join(dir, 's.jsonl');
  const lines = [
    JSON.stringify({ type: 'user', sessionId: 's', cwd: '/x', message: { content: [{ type: 'image', source: { data: 'x'.repeat(150000) } }] } }),
    JSON.stringify({ type: 'user', message: { content: [{ type: 'text', text: '[Image: source: /tmp/a.png]' }] } }),
    JSON.stringify({ type: 'user', message: { content: 'REAL FIRST PROMPT' } }),
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'answer' }] } }),
    JSON.stringify({ type: 'user', message: { content: 'LAST REAL USER' } }),
    JSON.stringify({ type: 'user', isCompactSummary: true, message: { content: 'This session is being continued from a previous conversation' } }),
  ];
  writeFileSync(f, lines.join('\n') + '\n');
  const m = await readMeta(f);
  assert.equal(m.firstPrompt, 'REAL FIRST PROMPT');
  assert.equal(m.lastUser, 'LAST REAL USER');
});
