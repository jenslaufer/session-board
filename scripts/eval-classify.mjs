// Agreement check: classify your own labelled sessions from real transcripts.
// Labels: JSON array of {sessionIdPrefix, section, keyword} at $SESSION_BOARD_LABELS
// (default ~/.config/session-board/eval-labels.json). Kept out of the repo: they hold private text.
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { paths } from '../src/paths.mjs';
import { listTranscripts, readMeta } from '../src/transcript.mjs';
import { classify } from '../src/classify.mjs';

const labelsPath = process.env.SESSION_BOARD_LABELS || join(dirname(paths().config), 'eval-labels.json');
const labels = JSON.parse(readFileSync(labelsPath, 'utf8'));
const all = await listTranscripts(paths().projectsDir);
const cacheDir = mkdtempSync(join(tmpdir(), 'sb-eval-'));
let hits = 0, n = 0;
const rows = [];
for (const l of labels) {
  const t = all.find((x) => x.sessionId.startsWith(l.sessionIdPrefix));
  if (!t) { rows.push([l.sessionIdPrefix, l.section, 'MISSING', '', '']); continue; }
  const meta = await readMeta(t.path);
  const { c, failed } = await classify(meta, { running: l.section === 'laeuft', cacheDir });
  n++; if (c.section === l.section) hits++;
  rows.push([l.sessionIdPrefix, l.section, c.section + (failed ? '!' : ''), c.shortTitle, c.keyword]);
}
console.table(rows.map(([id, want, got, title, kw]) => ({ id, want, got, ok: want === got.replace('!', '') ? '✓' : '✗', title, kw })));
console.log(`agreement: ${hits}/${n}`);
