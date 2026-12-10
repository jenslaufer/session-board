import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultExec } from './exec.mjs';

const SECTIONS = ['jetzt', 'kurz', 'laeuft', 'weg'];

export const CLASSIFICATION_SCHEMA = {
  type: 'object',
  properties: {
    section: { type: 'string', enum: ['jetzt', 'kurz', 'weg'] },
    shortTitle: { type: 'string' },
    keyword: { type: 'string' },
    todos: { type: 'array', items: { type: 'string' } },
    deadline: { type: ['string', 'null'] },
    openQuestion: { type: ['string', 'null'] },
    summary: { type: 'string' },
  },
  required: ['section', 'shortTitle', 'keyword', 'todos', 'deadline', 'openQuestion', 'summary'],
};

const EXAMPLES = `Beispiele:
- Letzte Nachricht: "Der Quartalsbericht ist heute fällig. Soll ich die Zahlen so freigeben?" → {"section":"jetzt","shortTitle":"Quartalsbericht","keyword":"Frist heute","deadline":"<heute>", ...}
- Letzte Nachricht: "Gate grün für PR #524. Sag „mergen“, danach Deploy." → {"section":"jetzt","shortTitle":"PR #524","keyword":"mergen?", ...}
- Letzte Nachricht: "Uninstall-Counter fertig. Handtest-Schritt ins Protokoll aufnehmen?" → {"section":"kurz","shortTitle":"Uninstall-Zähler","keyword":"ja/nein?", ...}
- Letzte Nachricht: "Repo-Umbau fertig. Ordner umbenennen erst, wenn die Spiel-Sessions beendet sind." → {"section":"kurz","shortTitle":"Repo-Umbau","keyword":"wartet", ...}
- Letzte Nachricht: "PR gemergt, alles gepusht. Nichts mehr offen." → {"section":"weg","shortTitle":"Kippball","keyword":"", ...}
- Letzte Nachricht: "DNS umgezogen. Soll ich die alte Domain kündigen?" → {"section":"weg","keyword":"","openQuestion":"Alte Domain kündigen?", ...} nur wenn die Arbeit selbst erledigt ist.`;

export function buildPrompt(meta, { today = new Date().toLocaleDateString('sv') } = {}) {
  const user = (meta.lastPrompt || meta.lastUser || '').slice(0, 1500);
  const assistant = (meta.lastAssistant || '').slice(0, 3000);
  return `Du sortierst eine Claude-Code-Session für eine Übersicht auf dem Handy. Heute ist ${today}.

Abschnitte:
- "jetzt": eine Frist oder eine Entscheidung des Menschen blockiert die Arbeit.
- "kurz": nur ein kurzes Ja/Nein nötig, oder die Session wartet auf andere Sessions.
- "weg": erledigt, nichts mehr zu tun.

Antworte nur mit JSON nach Schema. Regeln: shortTitle höchstens 3 Wörter, keyword höchstens 2 Wörter (was der Mensch tun muss, z. B. "mergen?", "Frist heute", "ja/nein?"; bei "weg" leer). todos: offene Punkte für den Menschen, je ein kurzer Satz. deadline: ISO-Datum oder null. openQuestion: eine unbeantwortete Frage an den Menschen oder null. summary: ein Satz. Deutsch.

${EXAMPLES}

Session-Titel: ${meta.title}
Letzte Nachricht des Menschen: ${user}
Letzte Nachricht des Agenten: ${assistant}`;
}

const words = (s, n) => String(s ?? '').trim().split(/\s+/).filter(Boolean).slice(0, n).join(' ');

function validate(raw, meta) {
  if (!raw || !SECTIONS.includes(raw.section)) throw new Error('invalid classification');
  return {
    section: raw.section === 'laeuft' ? 'kurz' : raw.section,
    shortTitle: words(raw.shortTitle || meta.title, 3),
    keyword: words(raw.keyword, 2),
    todos: Array.isArray(raw.todos) ? raw.todos.map(String).slice(0, 8) : [],
    deadline: typeof raw.deadline === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw.deadline) ? raw.deadline.slice(0, 10) : null,
    openQuestion: typeof raw.openQuestion === 'string' && raw.openQuestion.trim() ? raw.openQuestion.trim() : null,
    summary: String(raw.summary ?? ''),
  };
}

export async function runClaude(prompt, { exec = defaultExec } = {}) {
  const args = ['-p', '--model', 'haiku', '--output-format', 'json', '--json-schema', JSON.stringify(CLASSIFICATION_SCHEMA),
    '--no-session-persistence', '--setting-sources', '', '--tools', ''];
  const { stdout } = await exec('claude', args, { input: prompt, timeout: 60000, cwd: '/' });
  const env = JSON.parse(stdout);
  if (env.is_error) throw new Error('claude error');
  return env.structured_output ?? JSON.parse(env.result);
}

const fallback = (meta) => ({ section: 'kurz', shortTitle: words(meta.title, 3), keyword: 'prüfen', todos: [], deadline: null, openQuestion: null, summary: '' });

export async function classify(meta, { running, exec = defaultExec, cacheDir, today }) {
  if (running) return { c: { ...fallback(meta), section: 'laeuft', keyword: '' }, cached: false, failed: false };
  const key = createHash('sha1').update(meta.sessionId + '\0' + meta.lastAssistant).digest('hex');
  const file = join(cacheDir, 'classify', `${key}.json`);
  try { return { c: JSON.parse(readFileSync(file, 'utf8')), cached: true, failed: false }; } catch { /* miss */ }
  try {
    const c = validate(await runClaude(buildPrompt(meta, { today }), { exec }), meta);
    mkdirSync(join(cacheDir, 'classify'), { recursive: true });
    writeFileSync(file, JSON.stringify(c));
    return { c, cached: false, failed: false };
  } catch {
    return { c: fallback(meta), cached: false, failed: true };
  }
}
