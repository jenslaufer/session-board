# Session-Board v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local Node app, started with `npx session-board`, that shows a person's Claude Code sessions on one phone screen sorted by urgency, with leftovers, actions and an archive.

**Architecture:** One `node:http` server reads live sessions (`claude agents --json`), transcripts (`~/.claude/projects`), git/gh leftovers and cached `claude -p` classifications. A pure function `buildBoard()` turns these into a JSON view model. A static page (`public/`) renders it. Actions run configurable shell templates. Every external effect (exec, fs root, clock) is injected so that the core is unit-testable and a `--demo` mode can render fixtures.

**Tech Stack:** Node ≥ 20 ESM (`.mjs`), `node:test`, `node:http`, `node:child_process`; one runtime dependency `qrcode-terminal`; dev dependency `@playwright/test`. Plain HTML/CSS/JS frontend, no build step.

**Spec:** `docs/superpowers/specs/2026-12-10-session-board-design.md`

## Global Constraints

- Node ≥ 20 (`"engines": {"node": ">=20"}`); ESM only; runtime deps: `qrcode-terminal` only.
- Default bind `127.0.0.1`, default port `7420`. Non-loopback host ⇒ token required.
- Config `~/.config/session-board/config.json`, state `~/.config/session-board/state.json`, cache dir `~/.cache/session-board/` (respect `XDG_CONFIG_HOME` / `XDG_CACHE_HOME`).
- Template placeholders: `{sessionId}`, `{id8}`, `{cwd}`, `{repo}`. Every substituted value is shell-quoted.
- Never execute anything taken from transcripts. Frontend renders server text with `textContent` only.
- The classifier must not create transcripts: `claude -p` always runs with `--no-session-persistence`.
- The archive costs no model calls.
- Sections and German labels: `jetzt` "Jetzt", `kurz` "Kurz", `laeuft` "Läuft", `weg` "Kann weg". All UI strings live in `public/strings.js`.
- Row content: `shortTitle` ≤ 3 words, `keyword` ≤ 2 words (the classifier output is truncated server-side if it exceeds this).
- Colours/type only as CSS custom properties in one `:root` block in `public/style.css`; start near-monochrome with one accent `--accent` for `jetzt`.
- UI: no horizontal overflow at 360 px; with 11 sessions no vertical scroll at 390×844.
- Linux and macOS.

## Review Focus

- `claude agents --json` fails, is missing (older Claude Code) or returns unexpected fields → board still renders from transcripts changed in the last `recentDays`, with a one-line notice. Test in Task 3.
- A `cwd` that no longer exists or is not a git repo → that session has no leftovers and no error bubbles up. Test in Task 4.
- `gh` not installed or not logged in → PR leftovers skipped, `notices` holds "GitHub-PRs nicht geprüft". Test in Task 4.
- Very large transcripts (≥ 100 MB) and half-written last lines → metadata reads from a bounded tail, broken JSON lines are skipped. Test in Task 2.
- `claude -p` fails, times out (> 60 s) or returns invalid JSON → session shown with fallback classification (`kurz`, keyword "prüfen"), not cached, retried next scan. Test in Task 5.

---

## File Structure

```
package.json                 bin, engines, scripts (test, e2e, eval)
bin/session-board.mjs        CLI: parse args, start server, print URL + QR
src/paths.mjs                config/state/cache/projects paths (env-aware)
src/config.mjs               load/save config + state, fillTemplate()
src/transcript.mjs           read transcript metadata, list transcripts, claudeUrl()
src/live.mjs                 listLive(): claude agents --json + fallback
src/leftovers.mjs            git/gh leftovers per (cwd, branch), 60 s cache
src/classify.mjs             prompt, claude -p runner, parse, disk cache
src/board.mjs                buildBoard(): pure view model
src/actions.mjs              archive with undo, tidy, tag, resume
src/archive.mjs              incremental archive index + search
src/auth.mjs                 token + cookie check
src/scan.mjs                 orchestrates one scan (live → meta → leftovers → classify → board)
src/server.mjs               node:http routes, static files, demo mode
public/index.html, app.js, style.css, strings.js
tests/*.test.mjs, tests/fixtures/
e2e/board.spec.mjs, playwright.config.mjs
scripts/eval-classify.mjs    agreement check against the 2026-12-10 labels
README.md, CLAUDE.md
```

Shared types (JSDoc in `src/types.mjs`, referenced by all tasks):

```js
/** @typedef {{sessionId:string, cwd:string, running:boolean, pid?:number, name?:string, startedAt?:number}} LiveSession */
/** @typedef {{sessionId:string, cwd:string|null, title:string, firstPrompt:string, lastPrompt:string,
 *   lastUser:string, lastAssistant:string, branch:string|null, bridgeId:string|null, mtimeMs:number, path:string}} Meta */
/** @typedef {{unpushed:number, dirty:boolean, prs:{number:number,title:string,url:string}[]}} Leftovers */
/** @typedef {{section:'jetzt'|'kurz'|'laeuft'|'weg', shortTitle:string, keyword:string, todos:string[],
 *   deadline:string|null, openQuestion:string|null, summary:string}} Classification */
/** @typedef {{id:string, shortTitle:string, title:string, project:string|null, repo:string, cwd:string,
 *   keyword:string, warn:boolean, todos:string[], deadline:string|null, openQuestion:string|null,
 *   leftovers:Leftovers, lastActivity:string, running:boolean, openUrl:string|null, resumeCmd:string}} Row */
/** @typedef {{generatedAt:string, counts:Record<string,number>, projects:string[],
 *   sections:{key:string, items:Row[]}[], notices:string[]}} Board */
```

---

## Milestone 1 — Board, read-only

### Task 1: Scaffold, paths, config and templates

**Files:**
- Create: `package.json`, `src/types.mjs`, `src/paths.mjs`, `src/config.mjs`, `tests/config.test.mjs`, `.gitignore`

**Interfaces:**
- Produces:
  - `paths(env = process.env) -> {config:string, state:string, cacheDir:string, projectsDir:string}`; `projectsDir` = `$CLAUDE_CONFIG_DIR/projects` or `~/.claude/projects`.
  - `loadConfig(file) -> Config` with defaults `{projects:{}, stopCommand:null, resumeCommand:null, port:7420, host:'127.0.0.1', recentDays:7, undoSeconds:6}`; creates the file with defaults if missing.
  - `saveConfig(file, cfg)`, `loadState(file) -> {archived:string[]}`, `saveState(file, state)`; writes are atomic (tmp + rename).
  - `fillTemplate(tpl:string, vars:{sessionId,id8,cwd,repo}) -> string`, each value single-quote shell-escaped.

- [ ] **Step 1: Write failing tests** in `tests/config.test.mjs`:
  - `loadConfig` on a missing file returns the defaults above and creates the file.
  - A partial config file merges with the defaults (`{port:9000}` → `host` is still `'127.0.0.1'`).
  - `fillTemplate("claude-rc stop {id8}", {id8:"04223abf",...})` → `"claude-rc stop '04223abf'"`.
  - `fillTemplate("x {cwd}", {cwd:"/tmp/a'b; rm -rf ~"})` → `"x '/tmp/a'\\''b; rm -rf ~'"`.
  - `paths({HOME:'/h', XDG_CONFIG_HOME:'/c'}).config === '/c/session-board/config.json'`.
- [ ] **Step 2:** `npm test` → FAIL (modules missing).
- [ ] **Step 3:** Create `package.json` (`"type":"module"`, `"bin":{"session-board":"bin/session-board.mjs"}`, `"files":["bin","src","public"]`, scripts `test: node --test tests/`, `e2e: playwright test`, `eval: node scripts/eval-classify.mjs`), plus `.gitignore` (`node_modules`, `test-results`). Implement the three modules.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: scaffold, paths, config and shell-safe templates`.

### Task 2: Transcript metadata

**Files:**
- Create: `src/transcript.mjs`, `tests/transcript.test.mjs`, `tests/fixtures/projects/-home-u-repos-demo/<uuid>.jsonl` (3–4 trimmed, secret-free fixtures built from the record types listed below)

**Interfaces:**
- Consumes: `paths().projectsDir`.
- Produces:
  - `cwdToProjectDir(cwd) -> string`: replace every `/` and `.` with `-` (verify against real dirs, e.g. `/home/u/rc-launcher` → `-home-u-rc-launcher`).
  - `readMeta(file) -> Promise<Meta>`: reads the **first 64 KB** (for `firstPrompt`) and the **last 512 KB** (for everything else); skips unparseable lines. Title precedence: last `custom-title.customTitle` › last `ai-title` value › first 60 chars of `firstPrompt`. Strips a leading `[claude] ` from titles. `cwd` and `branch` come from the last record carrying `cwd` / `gitBranch`. `lastUser`/`lastAssistant` are plain text of the last `user`/`assistant` message (text blocks joined, tool blocks dropped), each cut to 4000 chars.
  - `listTranscripts(projectsDir) -> Promise<{path, sessionId, mtimeMs, size}[]>`: non-empty `*.jsonl` only.
  - `claudeUrl(bridgeId) -> string|null`: `cse_X` → `https://claude.ai/code/session_X`.

- [ ] **Step 1: Failing tests:**
  - A fixture with `custom-title` "[claude] Bilanzsumme ausrichten" gives `title === "Bilanzsumme ausrichten"`.
  - A fixture without a custom title uses `ai-title`.
  - `branch` equals the last `gitBranch`; `bridgeId` equals the last `bridge-session.bridgeSessionId`.
  - A truncated final line (half JSON) does not throw.
  - A file of 2 MB generated in the test (padding records) parses with `firstPrompt` from the head and `lastAssistant` from the tail.
  - `claudeUrl('cse_014ExB47dGm7xwtVraZHaGgK') === 'https://claude.ai/code/session_014ExB47dGm7xwtVraZHaGgK'`; `claudeUrl(null) === null`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement with `fs.open` + positional `read` (no full-file reads).
- [ ] **Step 4:** `npm test` → PASS. Also run `node -e` over one real transcript of yours and print `readMeta` to check that the fields look right.
- [ ] **Step 5:** Commit `feat: transcript metadata reader`.

### Task 3: Live sessions

**Files:**
- Create: `src/live.mjs`, `tests/live.test.mjs`

**Interfaces:**
- Consumes: `listTranscripts`, `readMeta`.
- Produces: `listLive({exec, projectsDir, recentDays, now}) -> Promise<{sessions:LiveSession[], notice:string|null}>`.
  - `exec(cmd, args, opts) -> Promise<{stdout}>` (injected; default wraps `execFile` with a 20 s timeout).
  - Runs `claude agents --json`. Maps `kind:'interactive'` rows with `status==='busy'` to `running:true`, and other interactive rows to `running:false`. Keeps `kind:'background'` rows only when `state` is `'running'` or `'busy'`. Unknown fields are ignored; rows without `sessionId` or `cwd` are dropped.
  - On error or non-array output: fallback to transcripts with `mtimeMs > now - recentDays*86400e3`, `running:false`, notice `"Live-Liste nicht verfügbar – zeige letzte Sessions"`.

- [ ] **Step 1: Failing tests** with a fake `exec`:
  - The real sample output (interactive idle/busy, background failed) → 2 sessions with correct `running` flags; the failed background session is excluded.
  - `exec` rejects → fallback from fixture transcripts, `notice` set.
  - `exec` returns `{"foo":1}` → fallback.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: live session listing with fallback`.

### Task 4: Leftovers

**Files:**
- Create: `src/leftovers.mjs`, `tests/leftovers.test.mjs`

**Interfaces:**
- Consumes: injected `exec`.
- Produces:
  - `repoLeftovers(cwd, {exec}) -> Promise<{branch:string|null, ahead:number, dirty:boolean, prs:{number,title,url,headRefName}[], ghOk:boolean}|null>`. It runs `git -C cwd status --porcelain=v2 --branch` (parse `# branch.head`, `# branch.ab +A -B`, and any non-`#` line ⇒ dirty) and `gh pr list --author @me --state open --json number,title,url,headRefName` with `cwd` as the working dir. It returns `null` when the cwd is missing or not a repo. `ghOk:false` when `gh` fails. Results are cached 60 s per cwd.
  - `attribute(metas:Meta[], repo) -> Map<sessionId, Leftovers>`, following spec decision 1: unpushed only for sessions whose `branch` equals the repo's checked-out branch; PRs where `headRefName === meta.branch`; `dirty` only on the session with the highest `mtimeMs` in that cwd.

- [ ] **Step 1: Failing tests** with a fake `exec`:
  - Porcelain `# branch.head feat/x\n# branch.ab +2 -0\n1 .M ...` → `{branch:'feat/x', ahead:2, dirty:true}`.
  - Two sessions in one cwd, both on `feat/x`, mtime 1 and 2: both get `unpushed:2`, only the newer gets `dirty:true`.
  - A PR with `headRefName:'feat/y'` attaches only to the session on `feat/y`.
  - `exec` for git rejects with ENOENT/"not a git repository" → `null`.
  - `exec` for gh rejects → `prs:[]`, `ghOk:false`.
  - Integration test (real git, temp dir): `git init`, commit, add a bare remote, commit again without pushing → `ahead:1`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: git/gh leftovers per session branch`.

### Task 5: Classifier

**Files:**
- Create: `src/classify.mjs`, `tests/classify.test.mjs`, `scripts/eval-classify.mjs`

**Interfaces:**
- Consumes: `Meta`, `paths().cacheDir`, injected `exec`.
- Produces:
  - `buildPrompt(meta, {running}) -> string`: German instructions. Defines the four sections exactly as the spec does (`jetzt` = deadline or decision, `kurz` = yes/no or waiting on other sessions, `laeuft` = working, `weg` = done), the word limits and the JSON-only answer. Includes 4 few-shot examples from the labels file (one per section). Inputs are truncated: title, last user ≤ 1500 chars, last assistant ≤ 3000 chars, today's date.
  - `CLASSIFICATION_SCHEMA` (JSON Schema of `Classification`) passed via `--json-schema`.
  - `runClaude(prompt, {exec}) -> Promise<Classification>`: `claude -p --model haiku --output-format json --json-schema <schema> --no-session-persistence --setting-sources "" --tools ""`, with the prompt on stdin, 60 s timeout. It reads `structured_output` (or parses `result`) from the JSON envelope, then validates and clamps word counts. **First implementation step:** run this exact command by hand once and confirm that it returns JSON without loading user hooks. If a flag is rejected, drop it and note that in CLAUDE.md.
  - `classify(meta, {running, exec, cacheDir}) -> Promise<{c:Classification, cached:boolean, failed:boolean}>`. A running session ⇒ `{section:'laeuft', keyword:'', shortTitle: from title}` with no model call. Otherwise the cache key is `sha1(sessionId + lastAssistant)`, the file is `cacheDir/classify/<key>.json`. On failure the fallback is `{section:'kurz', keyword:'prüfen', shortTitle: first 3 words of title, todos:[], deadline:null, openQuestion:null, summary:''}`, which is **not** cached.
- eval labels (outside the repo, `~/.config/session-board/eval-labels.json`): the 11 real sessions of that day as `{sessionIdPrefix, section, keyword, deadline?}` (prefixes 04223abf, a1696b76, 20fbb8c3, 412567f6 → jetzt; 5b43de3d, 9918e734, 3edc339f → kurz; cea8899d → laeuft; 12753340, 72bd700f, 936696c3 → weg).

- [ ] **Step 1: Failing tests** with a fake `exec`:
  - `running:true` ⇒ `exec` is never called and the section is `laeuft`.
  - A valid envelope ⇒ parsed classification, written to cache. A second call ⇒ `cached:true`, `exec` not called.
  - A changed `lastAssistant` ⇒ new key, so `exec` is called again.
  - `keyword:"bitte jetzt mergen"` gets clamped to 2 words.
  - Invalid JSON, a timeout or a rejection ⇒ fallback with `failed:true` and no cache file.
  - `buildPrompt` contains today's date and is ≤ 8000 chars for a 4000-char `lastAssistant`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** Write `scripts/eval-classify.mjs`. It finds the 11 transcripts by prefix under the real projects dir, classifies them live and prints the agreement on `section` (n/11) plus a diff table. Run `npm run eval` and report the number (no gate).
- [ ] **Step 6:** Commit `feat: session classifier with cache and eval`.

### Task 6: Board view model

**Files:**
- Create: `src/board.mjs`, `tests/board.test.mjs`

**Interfaces:**
- Consumes: `LiveSession`, `Meta`, `Leftovers`, `Classification`, config, state.
- Produces: `buildBoard({entries, config, state, now, notices}) -> Board`, where `entries = {live:LiveSession|null, meta:Meta, leftovers:Leftovers|null, c:Classification}[]`.
  - Visibility (spec decision 2): drop ids in `state.archived`. A non-running entry with no leftovers and no `openQuestion` is dropped (it belongs to the archive).
  - `warn = section==='weg' && (unpushed>0 || dirty || prs.length>0 || openQuestion)`. A non-running entry with leftovers is forced into `weg` with `warn:true` and keyword `"Reste offen"`.
  - `project = config.projects[cwd] ?? null`; `repo = basename(cwd)`.
  - Order in `jetzt`: `deadline <= today` first, then other deadlines ascending, then the rest by `lastActivity` ascending (longest waiting first). Other sections: `lastActivity` descending.
  - `openUrl = claudeUrl(meta.bridgeId)`. `resumeCmd = config.resumeCommand ? fillTemplate(...) : "cd '<cwd>' && claude --resume <id>"`.
  - `projects` = sorted distinct non-null projects among visible rows; `counts` per section.

- [ ] **Step 1: Failing tests:**
  - An archived id is absent.
  - A stopped session with `unpushed:2` ends up in `weg` with `warn:true` and keyword "Reste offen".
  - A stopped clean session is absent.
  - A `weg` session with `openQuestion` gets `warn:true`.
  - Order in `jetzt`: deadline today < deadline tomorrow < no deadline (older first).
  - `counts` equals the section lengths. A repo mapped in `config.projects` gets `project` set.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: board view model`.

### Task 7: Scan, server and demo mode

**Files:**
- Create: `src/scan.mjs`, `src/server.mjs`, `bin/session-board.mjs`, `tests/server.test.mjs`, `tests/fixtures/demo-board.json` (the 11 sessions as a `Board`, project map as in the spec mockup)

**Interfaces:**
- Consumes: Tasks 1–6.
- Produces:
  - `scan(deps) -> Promise<Board>`. Runs `listLive`, then `readMeta` per session, then `repoLeftovers` per distinct cwd, then `attribute`, `classify` (concurrency 3) and `buildBoard`. For non-running candidates it also includes non-archived transcripts with mtime in the last `config.recentDays` (leftovers only, so `buildBoard` keeps those with leftovers). Adds the notice "GitHub-PRs nicht geprüft" when any `ghOk:false`.
  - `createServer({deps, config, demo:boolean}) -> http.Server`, routes: `GET /` and static files from `public/`; `GET /api/board` (in demo: `demo-board.json`; else `scan()` memoised for 15 s).
  - CLI: `session-board [--port N] [--host H] [--demo]` prints `Session-Board läuft: http://H:N`.

- [ ] **Step 1: Failing tests:** start `createServer({demo:true})` on port 0. `GET /api/board` returns 200 with 11 rows across 4 sections. `GET /` returns HTML. `GET /../package.json` returns 404 (path traversal).
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** Smoke: `node bin/session-board.mjs` on your machine, then `curl localhost:7420/api/board | jq '.counts'` shows real counts.
- [ ] **Step 6:** Commit `feat: scan pipeline, http server, demo mode`.

### Task 8: Board page

**Files:**
- Create: `public/index.html`, `public/app.js`, `public/style.css`, `public/strings.js`, `playwright.config.mjs`, `e2e/board.spec.mjs`

**Interfaces:**
- Consumes: `GET /api/board` → `Board`.
- Produces: a DOM contract for later tasks:
  - `[data-section=<key>]` per section, with `[data-count]`;
  - `[data-row=<id>]` per row;
  - `#sheet` bottom sheet, `[data-filter=<project|all>]` chips;
  - `#notice`, `#toast`.

Structure and behaviour follow the spec's "Decided UI structure":
- header with date (`Do, 10. Dez`), "vor N Min" and refresh;
- filter chips;
- four sections, each with label and count;
- rows: shortTitle · project (or repo in grey + "+") · keyword or ⚠ or a running ring;
- tap opens the sheet: title, project/repo, todos, leftovers in plain words, last activity, "In Claude öffnen" (`openUrl`, hidden when null) and the resume command with a copy button.

Polls every 30 s. Uses `textContent` only. Tokens in `:root`, near-monochrome, `--accent` only for `jetzt`; dark mode through `prefers-color-scheme`. The structure reference is `/tmp/design-variants/20261210-092823/v3-a-things.html`, but **not** its colours.

- [ ] **Step 1: Failing e2e** (`--demo` server via `webServer` in the Playwright config):
  - at 390×844: 11 `[data-row]`, `document.scrollingElement.scrollHeight <= innerHeight`;
  - at 360×800: `scrollWidth <= clientWidth`;
  - tapping the Quartalsbericht row shows `#sheet` with "Zahlen für Q4 freigeben?";
  - filter `Blorbix` leaves only Blorbix rows and updates `[data-count]`;
  - the DNS row shows ⚠;
  - dark mode (`colorScheme:'dark'`) renders without overflow.
- [ ] **Step 2:** `npx playwright test` → FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** Take screenshots at 390×844 (light/dark/sheet) into `docs/screenshots/` and look at them. No AI-slop styling (gradients, glows, pastel pill clouds).
- [ ] **Step 6:** Commit `feat: board page` — **Milestone 1 done.**

## Milestone 2 — Phone access

### Task 9: Token access and QR

**Files:**
- Create: `src/auth.mjs`, `tests/auth.test.mjs`
- Modify: `src/server.mjs`, `bin/session-board.mjs`, `package.json` (dependency `qrcode-terminal`)

**Interfaces:**
- Produces:
  - `createAuth({required:boolean, token?:string}) -> {token, check(req) -> 'ok'|'login'|'deny', loginResponse(res)}`. The token is 32 hex chars from `crypto.randomBytes`, persisted in `state.json` as `token` so that the phone link stays valid across restarts.
  - `?t=<token>` sets the cookie `sb=<token>; HttpOnly; SameSite=Strict; Max-Age=31536000` and redirects to `/`. Comparison uses `crypto.timingSafeEqual`.
  - `required` is true iff the host is not `127.0.0.1`/`::1`/`localhost`.
- CLI with a non-loopback host prints `http://<host>:<port>/?t=<token>` and its QR code via `qrcode-terminal` (small mode). `--host` accepts `0.0.0.0`; then the URL uses the first non-internal IPv4 address (a Tailscale `100.x` address preferred if present).

- [ ] **Step 1: Failing tests:**
  - loopback ⇒ `/api/board` 200 without a cookie;
  - required ⇒ 401 without a cookie, 302 + `Set-Cookie` with the right `?t=`, 401 with a wrong token, 200 with the cookie;
  - a token of the wrong length doesn't throw.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** Manual: `node bin/session-board.mjs --host 0.0.0.0`, scan the QR with your phone over Tailscale, and the board loads.
- [ ] **Step 6:** Commit `feat: token access and QR for phone` — **Milestone 2 done.**

## Milestone 3 — Actions

### Task 10: Archive with undo, tidy, tag

**Files:**
- Create: `src/actions.mjs`, `tests/actions.test.mjs`
- Modify: `src/server.mjs`, `public/app.js`, `public/strings.js`, `e2e/board.spec.mjs`

**Interfaces:**
- Consumes: `fillTemplate`, `loadState`/`saveState`, `loadConfig`/`saveConfig`, `Row`.
- Produces:
  - `createActions({config, statePath, configPath, exec, kill, setTimer, undoSeconds}) -> {archive(row) -> {undoId}, tidy(rows) -> {undoId, archived:string[], skipped:string[]}, undo(undoId) -> boolean, tag(cwd, project) -> void}`.
  - `archive`: adds the id to `state.archived` immediately (it disappears from the board) and schedules the stop after `undoSeconds`. Stop = `config.stopCommand` through `sh -c fillTemplate(...)`, else `kill(pid,'SIGTERM')` when running, else nothing. `undo` before the timer fires removes the id and cancels the stop.
  - `tidy`: archives every `weg` row with `warn:false`; skips `warn:true`.
  - `tag`: sets `config.projects[cwd] = project` (empty string deletes it) and saves.
- Routes: `POST /api/archive/:id`, `POST /api/tidy`, `POST /api/undo/:undoId`, `POST /api/tag {cwd, project}`. All require the auth check and `Content-Type: application/json` (cheap CSRF guard together with SameSite=Strict).
- UI:
  - the sheet gets an "Archivieren" button;
  - the section `weg` gets "Aufräumen";
  - the toast "2 archiviert · DNS-Umzug übersprungen (Reste offen)" with "Rückgängig";
  - tapping a grey repo label + "+" opens a picker with the existing projects + "Neues Projekt" and the line "Gilt für alle Sessions aus <repo>".

- [ ] **Step 1: Failing unit tests** with a fake `exec`/`kill`/`setTimer`:
  - archive ⇒ the state contains the id and no exec before the timer;
  - firing the timer ⇒ exec gets `sh -c "claude-rc stop '04223abf'"`;
  - undo before firing ⇒ id removed, exec never called;
  - no stopCommand + running ⇒ `kill(pid,'SIGTERM')`;
  - tidy skips the warn row and reports it;
  - tag writes config, and an empty project deletes the mapping.
- [ ] **Step 2: Failing e2e** (demo mode backed by an in-memory actions fake):
  - Aufräumen removes 2 rows and the toast mentions DNS-Umzug;
  - Rückgängig restores them;
  - the tag picker assigns "Blorbix" to network-success-sim and the row label changes.
- [ ] **Step 3:** FAIL. **Step 4:** implement. **Step 5:** PASS.
- [ ] **Step 6:** Commit `feat: archive, tidy, undo, tagging` — **Milestone 3 done.**

## Milestone 4 — Archive

### Task 11: Archive index, search, resume

**Files:**
- Create: `src/archive.mjs`, `tests/archive.test.mjs`
- Modify: `src/server.mjs`, `public/app.js`, `public/index.html`, `public/strings.js`, `e2e/board.spec.mjs`

**Interfaces:**
- Consumes: `listTranscripts`, `readMeta`, `fillTemplate`, config, state, the live ids from the last scan.
- Produces:
  - `createArchive({projectsDir, indexPath, readMeta}) -> {refresh() -> Promise<number>, search({q, project, config, liveIds, limit=50}) -> ArchiveRow[]}`. The index file `cacheDir/archive-index.json` maps `path → {mtimeMs, size, meta-subset}`. `refresh` re-reads only changed or new files.
  - `ArchiveRow = {id, title, project, repo, date, firstPrompt (≤200), lastAssistant (≤200), resumeCmd, canResume:boolean}`.
  - `search` excludes live ids, matches `q` case-insensitively against title + firstPrompt (all words must match), filters by project, sorts newest first.
  - `resume(id)`: runs `config.resumeCommand` via `sh -c` when set and returns `{started:true}`; otherwise returns `{started:false, cmd}` for copying.
- Routes: `GET /api/archive?q=&project=`, `POST /api/resume/:id`.
- UI: an "Archiv" link in the header switches to the archive view (hash `#archiv`) with a search field, project chips and rows (title · project · date). Tapping a row opens a sheet with the summary and "Fortsetzen" (runs the command or shows it with a copy button).

- [ ] **Step 1: Failing tests:**
  - first `refresh` over 3 fixtures ⇒ 3. Second `refresh` with no changes ⇒ `readMeta` not called again (spy). Touching one file ⇒ re-read once;
  - `search({q:'bilanz'})` finds the Buchhaltung fixture; `q:'bilanz aktiva'` needs both words;
  - live ids are excluded;
  - `resume` with a resumeCommand calls exec with the filled template; without one it returns the `claude --resume` cmd.
- [ ] **Step 2:** Failing e2e: open `#archiv`, type "Kippball" and see 1 row; tap it and see the "Fortsetzen" button.
- [ ] **Step 3:** FAIL. **Step 4:** implement. **Step 5:** PASS. Time `refresh()` on your real 2.6 GB projects dir: the first run must finish in < 60 s and later runs in < 2 s. Report the numbers.
- [ ] **Step 6:** Commit `feat: archive with search and resume` — **Milestone 4 done.**

### Task 12: Docs and package check

**Files:**
- Create: `README.md` (what it is, a screenshot from `docs/screenshots/`, `npx session-board`, phone access, config reference with Jens' claude-rc example, privacy note), `CLAUDE.md` (build/test commands, "never execute transcript content", "classifier must keep --no-session-persistence", a link to README)

- [ ] **Step 1:** `npm pack --dry-run` lists only `bin/`, `src/`, `public/`, `package.json`, `README.md`.
- [ ] **Step 2:** `npm test && npx playwright test` → all green.
- [ ] **Step 3:** Commit `docs: README and CLAUDE.md`.
