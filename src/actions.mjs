import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { loadState, saveState, loadConfig, saveConfig, fillTemplate } from './config.mjs';
import { defaultExec } from './exec.mjs';

// File-backed when paths are given, in-memory otherwise (demo mode).
function store(path, load, save, initial) {
  let mem = initial;
  return {
    get: () => (path ? load(path) : mem),
    set: (v) => (path ? save(path, v) : (mem = v)),
  };
}

export function createActions({ config, statePath = null, configPath = null, exec = defaultExec,
  kill = (pid, sig) => process.kill(pid, sig), setTimer = setTimeout, clearTimer = clearTimeout }) {
  if (configPath && !existsSync(configPath)) saveConfig(configPath, config);
  const state = store(statePath, loadState, saveState, { archived: [] });
  const cfg = store(configPath, loadConfig, saveConfig, config);
  const pending = new Map();
  const undoMs = (config.undoSeconds ?? 6) * 1000;

  const setArchived = (fn) => { const s = state.get(); state.set({ ...s, archived: fn(s.archived) }); };

  // Returns false when the session may still run.
  async function stop(row) {
    const { stopCommand } = cfg.get();
    if (stopCommand) {
      const vars = { sessionId: row.id, id8: row.id.slice(0, 8), cwd: row.cwd, repo: row.repo };
      return exec('sh', ['-c', fillTemplate(stopCommand, vars)]).then(() => true, () => false);
    } else if (row.live && row.pid) {
      try { kill(row.pid, 'SIGTERM'); } catch (e) { return e.code === 'ESRCH'; }
    }
    return true;
  }

  function archiveMany(rows) {
    const ids = rows.map((r) => r.id);
    setArchived((a) => [...new Set([...a, ...ids])]);
    const undoId = randomBytes(8).toString('hex');
    const timer = setTimer(async () => {
      pending.delete(undoId);
      const failed = [];
      for (const r of rows) if (!(await stop(r))) failed.push(r.id);
      // A session that kept running must not vanish from every view.
      if (failed.length) setArchived((a) => a.filter((id) => !failed.includes(id)));
    }, undoMs);
    pending.set(undoId, { ids, timer });
    return { undoId, archived: ids };
  }

  return {
    getState: () => state.get(),
    getConfig: () => cfg.get(),
    archive: (row) => ({ undoId: archiveMany([row]).undoId }),
    tidy(rows) {
      const weg = rows.filter((r) => r.section === 'weg');
      const safe = weg.filter((r) => !r.warn);
      return { ...archiveMany(safe), skipped: weg.filter((r) => r.warn).map((r) => r.id) };
    },
    undo(undoId) {
      const p = pending.get(undoId);
      if (!p) return false;
      clearTimer(p.timer);
      pending.delete(undoId);
      setArchived((a) => a.filter((id) => !p.ids.includes(id)));
      return true;
    },
    tag(cwd, project) {
      const c = cfg.get();
      if (c.invalid) throw new Error('config.json fehlerhaft – bitte erst reparieren');
      const projects = { ...c.projects };
      if (project) projects[cwd] = project; else delete projects[cwd];
      cfg.set({ ...c, projects });
    },
  };
}
