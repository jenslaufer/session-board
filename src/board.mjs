import { basename } from 'node:path';
import { claudeUrl } from './transcript.mjs';
import { fillTemplate, defaultResumeCmd } from './config.mjs';

const KEYS = ['jetzt', 'kurz', 'laeuft', 'weg'];
const clean = { unpushed: 0, dirty: false, prs: [] };
const hasLeftovers = (l) => l.unpushed > 0 || l.dirty || l.prs.length > 0;
const localDate = (d) => d.toLocaleDateString('sv');

function toRow({ live, meta, leftovers, c }, config) {
  const l = leftovers || clean;
  const running = Boolean(live?.running);
  const stoppedWithRest = !live && (hasLeftovers(l) || c.openQuestion);
  const section = stoppedWithRest ? 'weg' : c.section;
  const cwd = meta.cwd || live?.cwd || '';
  const repo = basename(cwd);
  const vars = { sessionId: meta.sessionId, id8: meta.sessionId.slice(0, 8), cwd, repo };
  return {
    id: meta.sessionId, shortTitle: c.shortTitle, title: meta.title, project: config.projects[cwd] ?? null, repo, cwd,
    section, keyword: stoppedWithRest ? 'Reste offen' : c.keyword,
    warn: section === 'weg' && Boolean(hasLeftovers(l) || c.openQuestion),
    todos: c.todos, deadline: c.deadline, openQuestion: c.openQuestion, summary: c.summary, leftovers: l,
    lastActivity: new Date(meta.mtimeMs).toISOString(), running, live: Boolean(live), pid: live?.pid ?? null,
    openUrl: claudeUrl(meta.bridgeId),
    resumeCmd: config.resumeCommand ? fillTemplate(config.resumeCommand, vars) : defaultResumeCmd(meta),
  };
}

function jetztOrder(today) {
  const rank = (r) => (r.deadline && r.deadline <= today ? 0 : r.deadline ? 1 : 2);
  return (a, b) => rank(a) - rank(b) || (rank(a) === 1 ? a.deadline.localeCompare(b.deadline) : 0) || a.lastActivity.localeCompare(b.lastActivity);
}

export function buildBoard({ entries, config, state, now = new Date(), notices = [] }) {
  const archived = new Set(state.archived);
  const visible = entries.filter((e) => !archived.has(e.meta.sessionId))
    .filter((e) => e.live || hasLeftovers(e.leftovers || clean) || e.c.openQuestion);
  const all = visible.map((e) => toRow(e, config));
  const today = localDate(now);
  const sections = KEYS.map((key) => {
    const items = all.filter((r) => r.section === key);
    items.sort(key === 'jetzt' ? jetztOrder(today) : (a, b) => b.lastActivity.localeCompare(a.lastActivity));
    return { key, items };
  });
  return {
    generatedAt: now.toISOString(),
    counts: Object.fromEntries(sections.map((s) => [s.key, s.items.length])),
    projects: [...new Set(all.map((r) => r.project).filter(Boolean))].sort(),
    sections, notices,
  };
}
