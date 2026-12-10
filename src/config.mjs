import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';

const DEFAULTS = { projects: {}, stopCommand: null, resumeCommand: null, port: 7420, host: '127.0.0.1', recentDays: 7, undoSeconds: 6 };

function readJson(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

// undefined: file missing; null: file exists but does not parse.
function readJsonStrict(file) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return undefined; throw e; }
  try { return JSON.parse(text); } catch { return null; }
}

export function writeJson(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  renameSync(tmp, file);
}

export function loadConfig(file) {
  const raw = readJsonStrict(file);
  if (raw === undefined) writeJson(file, DEFAULTS);
  // Never overwrite a file the user broke by hand; run on defaults and say so.
  if (raw === null || (raw !== undefined && typeof raw !== 'object')) return { ...DEFAULTS, projects: {}, invalid: true };
  return { ...DEFAULTS, ...raw, projects: { ...(raw?.projects || {}) } };
}

export const saveConfig = writeJson;

export function loadState(file) {
  const raw = readJson(file) || {};
  return { ...raw, archived: Array.isArray(raw.archived) ? raw.archived : [] };
}

export const saveState = writeJson;

const quote = (v) => `'${String(v).replaceAll("'", "'\\''")}'`;

export function fillTemplate(tpl, vars) {
  return tpl.replace(/\{(sessionId|id8|cwd|repo)\}/g, (_, k) => quote(vars[k] ?? ''));
}

export const defaultResumeCmd = ({ cwd, sessionId }) => `cd ${quote(cwd || '')} && claude --resume ${quote(sessionId)}`;
