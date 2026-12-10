import { defaultExec } from './exec.mjs';

const BUSY = new Set(['busy', 'running']);

function mapAgents(rows) {
  return rows
    .filter((r) => r && r.sessionId && r.cwd)
    .filter((r) => r.kind !== 'background' || BUSY.has(r.status ?? r.state))
    .map((r) => ({ sessionId: r.sessionId, cwd: r.cwd, running: BUSY.has(r.status ?? r.state), pid: r.pid, name: r.name, startedAt: r.startedAt }));
}

export async function listLive({ exec = defaultExec } = {}) {
  try {
    const { stdout } = await exec('claude', ['agents', '--json']);
    const rows = JSON.parse(stdout);
    if (!Array.isArray(rows)) throw new Error('unexpected output');
    // Non-empty output that maps to nothing means the format changed: fall back loudly.
    if (rows.length && !rows.some((r) => r && r.sessionId && r.cwd)) throw new Error('unknown fields');
    return { sessions: mapAgents(rows), notice: null };
  } catch {
    // No live info: scan still shows recent transcripts, but none counts as live
    // (no classification storm, no kill of a guessed pid).
    return { sessions: [], notice: 'Live-Liste nicht verfügbar – zeige letzte Sessions' };
  }
}
