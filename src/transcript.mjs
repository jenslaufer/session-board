import { open, readdir, stat } from 'node:fs/promises';
import { join, basename } from 'node:path';

const HEAD = 64 * 1024;
const HEAD_MAX = 2 * 1024 * 1024;
const TAIL = 512 * 1024;
const MAX_TEXT = 4000;

export const cwdToProjectDir = (cwd) => cwd.replace(/[^A-Za-z0-9]/g, '-');

export const claudeUrl = (bridgeId) =>
  bridgeId?.startsWith('cse_') ? `https://claude.ai/code/session_${bridgeId.slice(4)}` : null;

async function readSlice(fh, start, length) {
  const buf = Buffer.alloc(length);
  const { bytesRead } = await fh.read(buf, 0, length, start);
  return buf.subarray(0, bytesRead).toString('utf8');
}

function parseLines(text) {
  const out = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch { /* partial or broken line */ }
  }
  return out;
}

// Plain text of a message; tool blocks and meta/wrapped content yield ''.
function messageText(rec) {
  if (rec.isMeta || rec.isCompactSummary) return '';
  const c = rec.message?.content;
  const text = typeof c === 'string' ? c
    : Array.isArray(c) ? c.filter((b) => b.type === 'text').map((b) => b.text).join('\n') : '';
  const t = text.trim();
  return t.startsWith('<') || t.startsWith('[Image') ? '' : t.slice(0, MAX_TEXT);
}

export async function readMeta(file) {
  const fh = await open(file, 'r');
  try {
    const { size, mtimeMs } = await fh.stat();
    // Head: grow in chunks until a user prompt appears (first records can be huge images).
    let headLen = Math.min(HEAD, size), head;
    for (;;) {
      head = parseLines(await readSlice(fh, 0, headLen));
      if (head.some((r) => r.type === 'user' && messageText(r)) || headLen >= Math.min(size, HEAD_MAX)) break;
      headLen = Math.min(headLen * 4, size, HEAD_MAX);
    }
    const tailStart = Math.max(headLen, size - TAIL);
    const recs = head.concat(tailStart < size ? parseLines(await readSlice(fh, tailStart, size - tailStart)) : []);

    const m = { sessionId: null, cwd: null, branch: null, bridgeId: null, customTitle: null, aiTitle: null,
      firstPrompt: '', lastPrompt: '', lastUser: '', lastAssistant: '' };
    for (const r of head) {
      if (r.type === 'user' && !m.firstPrompt) m.firstPrompt = messageText(r);
    }
    for (const r of recs) {
      if (r.sessionId) m.sessionId ??= r.sessionId;
      if (r.cwd) m.cwd = r.cwd;
      if (r.gitBranch) m.branch = r.gitBranch;
      if (r.type === 'bridge-session' && r.bridgeSessionId) m.bridgeId = r.bridgeSessionId;
      if (r.type === 'custom-title' && r.customTitle) m.customTitle = r.customTitle;
      if (r.type === 'ai-title' && r.aiTitle) m.aiTitle = r.aiTitle;
      if (r.type === 'last-prompt' && r.lastPrompt) m.lastPrompt = r.lastPrompt;
      if (r.type === 'user') { const t = messageText(r); if (t) m.lastUser = t; }
      if (r.type === 'assistant') { const t = messageText(r); if (t) m.lastAssistant = t; }
    }
    const title = (m.customTitle || m.aiTitle || m.firstPrompt.slice(0, 60)).replace(/^\[claude\]\s*/, '');
    return {
      sessionId: m.sessionId || basename(file, '.jsonl'), cwd: m.cwd, title,
      firstPrompt: m.firstPrompt, lastPrompt: m.lastPrompt || m.lastUser, lastUser: m.lastUser,
      lastAssistant: m.lastAssistant, branch: m.branch, bridgeId: m.bridgeId, mtimeMs, path: file,
    };
  } finally {
    await fh.close();
  }
}

export async function listTranscripts(projectsDir) {
  const out = [];
  let dirs = [];
  try { dirs = await readdir(projectsDir, { withFileTypes: true }); } catch { return out; }
  for (const d of dirs.filter((d) => d.isDirectory())) {
    const dir = join(projectsDir, d.name);
    for (const f of await readdir(dir).catch(() => [])) {
      if (!f.endsWith('.jsonl')) continue;
      const path = join(dir, f);
      const s = await stat(path).catch(() => null);
      if (s?.isFile() && s.size > 0) out.push({ path, sessionId: basename(f, '.jsonl'), mtimeMs: s.mtimeMs, size: s.size });
    }
  }
  return out;
}
