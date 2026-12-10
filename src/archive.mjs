import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { listTranscripts, readMeta as defaultReadMeta } from './transcript.mjs';
import { writeJson, fillTemplate, defaultResumeCmd } from './config.mjs';
import { defaultExec } from './exec.mjs';

const cut = (s, n) => (s || '').slice(0, n);
const resumeCmdFor = (e, config) => {
  const vars = { sessionId: e.sessionId, id8: e.sessionId.slice(0, 8), cwd: e.cwd || '', repo: basename(e.cwd || '') };
  return config.resumeCommand ? fillTemplate(config.resumeCommand, vars) : defaultResumeCmd(e);
};

// Without projectsDir the archive is static (demo mode): `index` is used as given.
export function createArchive({ projectsDir = null, indexPath = null, readMeta = defaultReadMeta, index: initial = null }) {
  let index = initial || {};
  if (indexPath) try { index = JSON.parse(readFileSync(indexPath, 'utf8')); } catch { /* fresh */ }

  async function refresh() {
    if (!projectsDir) return Object.keys(index).length;
    const files = await listTranscripts(projectsDir);
    const next = {};
    let changed = false;
    for (const t of files) {
      const old = index[t.path];
      if (old && old.mtimeMs === t.mtimeMs && old.size === t.size) { next[t.path] = old; continue; }
      const m = await readMeta(t.path).catch(() => null);
      if (!m) continue;
      changed = true;
      next[t.path] = { mtimeMs: t.mtimeMs, size: t.size, sessionId: m.sessionId, cwd: m.cwd, title: cut(m.title, 120),
        firstPrompt: cut(m.firstPrompt, 200), lastAssistant: cut(m.lastAssistant, 200) };
    }
    if (changed || Object.keys(next).length !== Object.keys(index).length) writeJson(indexPath, next);
    index = next;
    return Object.keys(index).length;
  }

  function search({ q = '', project = null, config, liveIds = new Set(), limit = 50 }) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return Object.values(index)
      .filter((e) => !liveIds.has(e.sessionId))
      .map((e) => ({ e, project: config.projects[e.cwd] ?? null }))
      .filter(({ project: p }) => !project || p === project)
      .filter(({ e }) => { const hay = `${e.title} ${e.firstPrompt}`.toLowerCase(); return words.every((w) => hay.includes(w)); })
      .sort((a, b) => b.e.mtimeMs - a.e.mtimeMs)
      .slice(0, limit)
      .map(({ e, project: p }) => ({
        id: e.sessionId, title: e.title, project: p, repo: basename(e.cwd || ''), cwd: e.cwd, date: new Date(e.mtimeMs).toISOString(),
        firstPrompt: e.firstPrompt, lastAssistant: e.lastAssistant, resumeCmd: resumeCmdFor(e, config), canResume: Boolean(config.resumeCommand),
      }));
  }

  return { refresh, search, indexPath };
}

export async function resume(row, { config, exec = defaultExec }) {
  if (!config.resumeCommand) return { started: false, cmd: row.resumeCmd };
  const vars = { sessionId: row.id, id8: row.id.slice(0, 8), cwd: row.cwd || '', repo: row.repo };
  await exec('sh', ['-c', fillTemplate(config.resumeCommand, vars)]);
  return { started: true };
}
