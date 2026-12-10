import { listLive } from './live.mjs';
import { listTranscripts, readMeta } from './transcript.mjs';
import { repoLeftovers, attribute } from './leftovers.mjs';
import { classify } from './classify.mjs';
import { buildBoard } from './board.mjs';
import { defaultExec } from './exec.mjs';

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}

const groupBy = (xs, key) => xs.reduce((m, x) => m.set(key(x), [...(m.get(key(x)) || []), x]), new Map());

export async function scan({ exec = defaultExec, projectsDir, config, state, cacheDir, now = new Date() }) {
  const notices = [];
  const { sessions, notice } = await listLive({ exec, projectsDir, recentDays: config.recentDays ?? 7, now: now.getTime() });
  if (notice) notices.push(notice);
  if (config.invalid) notices.push('config.json fehlerhaft – Standardwerte aktiv');
  const liveById = new Map(sessions.map((s) => [s.sessionId, s]));
  const archived = new Set(state.archived);
  const transcripts = await listTranscripts(projectsDir);
  const since = now.getTime() - (config.recentDays ?? 7) * 86400e3;
  const picked = transcripts.filter((t) => liveById.has(t.sessionId) || (t.mtimeMs > since && !archived.has(t.sessionId)));

  const metas = (await mapLimit(picked, 8, (t) => readMeta(t.path).catch(() => null))).filter((m) => m?.cwd);
  const found = new Set(metas.map((m) => m.sessionId));
  for (const s of sessions) if (!found.has(s.sessionId)) metas.push({ sessionId: s.sessionId, cwd: s.cwd, title: s.name || s.cwd, firstPrompt: '', lastPrompt: '', lastUser: '', lastAssistant: '', branch: null, bridgeId: null, mtimeMs: s.startedAt || now.getTime() });

  const leftovers = new Map();
  let ghFailed = false;
  for (const [cwd, group] of groupBy(metas, (m) => m.cwd)) {
    const repo = await repoLeftovers(cwd, { exec });
    if (repo && !repo.ghOk) ghFailed = true;
    for (const [id, l] of attribute(group, repo)) leftovers.set(id, l);
  }
  if (ghFailed) notices.push('GitHub-PRs nicht geprüft');

  const has = (l) => l && (l.unpushed > 0 || l.dirty || l.prs.length > 0);
  const relevant = metas.filter((m) => liveById.has(m.sessionId) || has(leftovers.get(m.sessionId)));
  const entries = await mapLimit(relevant, 3, async (meta) => {
    const live = liveById.get(meta.sessionId) || null;
    const { c } = await classify(meta, { running: Boolean(live?.running), exec, cacheDir });
    return { live, meta, leftovers: leftovers.get(meta.sessionId) || null, c };
  });
  return buildBoard({ entries, config, state, now, notices });
}
