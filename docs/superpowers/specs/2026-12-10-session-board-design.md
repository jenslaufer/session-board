# Session-Board — design

Date: 2026-12-10 · Status: draft for approval

## Intent

People who run many Claude Code sessions in parallel lose track. Jens ran 11 Remote-Control sessions on 2026-12-10 and could no longer tell which ones he could close, which ones still held loose ends, and which ones needed him first. A hand-made prototype exists: `~/rc-launcher/overview/sessions.html` (+ `.png`).

Session-Board is a local web app, used mainly from the phone, that answers three questions at a glance:

1. **What needs me, and how urgently?** Deadlines, decisions, short yes/no answers.
2. **What is still running?** Leave it alone.
3. **What can go?** Done, with no leftovers. Sessions that look done but leave something behind are flagged: an unmerged PR, unpushed commits, an open question.

It also keeps an **archive** of past sessions so that one can be found again and resumed.

## Audience, channel, bet

- Audience: power users of Claude Code with many parallel sessions (Remote Control, tmux, worktrees). Jens is user #1.
- Channel: open source and organic (GitHub, Hacker News, r/ClaudeAI, X). Under `toolkit:bet-rules` this is an **exploration bet**. No payment target. Signal: strangers install it, star it and share it unprompted. First check about 6 weeks after seeding, decision after 2–3 months. Budget: about 2 agent-days for v1.
- Viral loop: a user posts a screenshot of the board ("7 sessions closable, 2 PRs forgotten"). Others with the same session chaos recognise themselves and install it with one command. Honestly, the loop is thin; the screenshot has to be good.
- Positioning against existing tools (Agent View, purplemux, claudectl, kansh, Muxara, Claude Code UI; comparison: https://claude.ai/artifact/HMYW4HrKQABUxRG1geHLS2): they show *running or waiting*. None shows *closable / leftovers / priority*, and most look like developer terminals. Session-Board must read like a calm consumer app.

## Goals

- One phone screen, no scrolling at about 11 sessions: urgency first, one line per session.
- Status derived automatically. No hand-written triage.
- Leftovers detected from git/gh, not guessed.
- Archive with search and resume.
- Installs with one command for anyone with Claude Code: `npx session-board`.

## Non-goals (v1)

- Idea backlog (Jens raised it; deferred to a later version).
- Chatting with a session or answering it from the board. "Open in Claude" hands off to the Claude app or terminal.
- Teams, accounts, cloud hosting, payments.
- Docker as the main install path. It may come later as an optional server image; see Constraints.
- Final colours and type (see Visual design).

## Anti-goals

- A developer-terminal look: monospace, session IDs up front, token counts, jargon ("idle", "cwd", "PID").
- Text-heavy rows. Round 1 of the mockups was rejected as "überladen, textlastig".
- AI-slop styling: gradients, glow, pastel pill clouds, "ember/honey" palettes. Round 3 was rejected for this.
- Exposing transcripts (secrets, private data) to the network without the user knowing.
- Archiving a session that still holds leftovers without saying so.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Node npm package, `npx session-board`; one process serves a plain HTML/JS page | Nothing extra to install, because every Claude Code user has Node. Matches Jens' rule: JS first, one file, minimal deps. Not his usual FastAPI/Vue stack. |
| B | FastAPI backend + Vue frontend | Jens' default stack, but needs Python + Node and a build step. A barrier for a one-command open-source tool. |
| C | Claude Code plugin with hooks + small server | Sessions report their status at each turn end, which is more precise. But it only sees sessions started after install, needs the plugin loaded in every session and depends on hook APIs. Can be added to A later. |

Jens picked A and asked for an easy install for everyone, Docker if possible. Docker is deferred, because a container cannot see host processes (`claude agents`), the host's `claude` login, `gh` auth or the repos without heavy mounts.

## Decided UI structure (approved by Jens)

Urgency first; project as a small label; project filter on top. Details appear only on tap.

```
Do, 10. Dez                              ⟳ vor 1 Min
[Alle] [Blorbix] [Buchhaltung] [Launch Kit] …       [Archiv]

Jetzt                         4
  Quartalsbericht Buchhaltung    Frist heute
  PR #524         Launch Kit     mergen?
  Newsletter      ExtCharge      senden?
  5 More Minutes  Blorbix        Launch
Kurz                          3
  Uninstall-Zähler FinGrab       ja/nein?
  Netzwerk-Sim    network-success-sim (+)  weiter?
  Repo-Umbau      Blorbix        wartet
Läuft                         1
  Figur-Entwürfe  Blorbix        ◌
Kann weg                      3      [Aufräumen]
  Kippball        Web Game
  Dino Dig        Roblox
  DNS-Umzug       Blorbix        ⚠
```

- **Row:** short title (≤ 3 words), project label, one keyword (≤ 2 words). Nothing else.
- **Sections:** `Jetzt` (deadline or decision), `Kurz` (yes/no, or blocked by other sessions), `Läuft` (agent is working), `Kann weg` (done). Order inside `Jetzt`: deadline today, then other deadlines, then decisions by age.
- **⚠** looks done but has leftovers. Shown only as the icon on the row.
- **Tap → bottom sheet:** full title, project + repo, what is needed (list), leftovers in plain words ("1 Pull Request nicht gemergt", "2 Commits nicht hochgeladen", "Offene Frage: …"), last activity, buttons **In Claude öffnen** and **Archivieren**.
- **Aufräumen** archives every safe `Kann weg` session at once, skips ⚠ ones, says so, and offers undo.
- **Project filter:** chips on top; counts follow the filter.
- **Tagging:** a project is assigned per repo, not per session. An untagged row shows the repo name with a "+". Tapping it opens a picker ("Repo X gehört zu: [projects] [+ Neues Projekt]"), and the choice applies to every session of that repo.
- **Archive view:** search field (title + first user prompt), project filter, newest first. Tap → sheet with title, project, date, last summary and **Fortsetzen**.
- Light and dark mode. No horizontal overflow at 360 px. German UI for v1, with strings kept in one place so English can follow (open-source audience).

Mockups for structure (not for look): `/tmp/design-variants/20261210-092823/v3-a-things.html` (layout, sheet, picker, tidy-up; colours rejected). Rounds 1–3 are published at https://claude.ai/artifact/YW7PwRnLyc7iwGkTLxGUGo, https://claude.ai/artifact/JKgXA7X7RUtN28aBBZG6XL and https://claude.ai/artifact/7K6t2Zgeu6nTSUWbM8R9Ux.

## Visual design

Jens decided to **separate the look from the build**. All colours, type and radii live in CSS custom properties in one block. Starting point (my proposal, still open): near-monochrome. Black, white and greys, plus one strong accent used only for `Jetzt`. `Läuft` is a grey ring; `Kann weg` is greyed out. Projects are plain text, without coloured dots. Hierarchy comes from weight and spacing. The final look gets settled against the real app with real sessions.

## Data sources

All local, read-only except the actions below.

| What | Source |
|---|---|
| Live sessions | `claude agents --json` (verified on v2.1.341): `sessionId`, `cwd`, `name`, `kind`, `status`, `pid`, `startedAt`. Lists interactive sessions, Remote Control included, and background ones. |
| Transcript | `~/.claude/projects/<cwd with / → ->/<sessionId>.jsonl`. Records used: `custom-title` (`customTitle`), `ai-title`, `last-prompt`, the last `user` and `assistant` messages, the first `user` message (for archive search), `bridge-session` (`bridgeSessionId`). |
| "Open in Claude" link | `bridgeSessionId` `cse_X` → `https://claude.ai/code/session_X`, verified for this session. Without a bridge id, fall back to showing `claude --resume <id>` to copy. |
| Leftovers | Per session `cwd`: `git status --porcelain=v2 --branch` (ahead count = unpushed commits; dirty tree = uncommitted changes), `gh pr list --author @me --state open --json number,title,headRefName,url` (open PRs on that repo). `gh` is optional; without it PR leftovers are skipped and the UI says so once. |
| Archive | Every transcript under `~/.claude/projects/` not in the live list. Jens has 788 non-empty files, 2.6 GB. |

## Status classification

- The model call is `claude -p` with a small model (Haiku), run through the user's own Claude login. No API key.
- Input: the session title, the last assistant message and the last user message, both truncated, plus the running/idle flag from `claude agents`.
- Output (JSON): `section` (`jetzt|kurz|laeuft|weg`), `short_title` (≤ 3 words), `keyword` (≤ 2 words), `todos[]`, `deadline` (ISO date or null), `open_question` (string or null), `summary` (1 sentence).
- `laeuft` comes straight from `claude agents` status (busy), with no model call.
- Leftovers from git/gh are merged in afterwards. A `weg` session with leftovers or an `open_question` gets ⚠.
- Cache: keyed by session id + hash of the last assistant message, stored on disk. A model call happens only when a session has a new message. This keeps cost and time low.
- The prompt and few-shot examples come from the 11 real sessions of 2026-12-10 (expected labels in the prototype).

## Actions

- **Archivieren:** stops the live session and hides it from the board; the transcript stays. Default stop: SIGTERM to `pid` from `claude agents`. Configurable stop command for setups where that is wrong. For Jens it is `claude-rc stop {id8}`, because his sessions run as systemd units with `Restart=always`, so a plain kill would come back.
- **Undo** (after Aufräumen or a single archive): available for a few seconds before the stop is executed.
- **Fortsetzen** (archive): runs a configurable resume command (Jens: `claude-rc resume {repo} {sessionId}`). Without a configured command, it shows `cd <cwd> && claude --resume <sessionId>` to copy.
- **Tagging:** writes the repo → project map to the config file.

## Configuration

One file, `~/.config/session-board/config.json` (created on first run):

```json
{
  "projects": { "/home/me/repos/nexar-games": "Blorbix", "/home/me/repos/incremental-games": "Blorbix" },
  "stopCommand": "claude-rc stop {id8}",
  "resumeCommand": "claude-rc resume {repo} {sessionId}",
  "port": 7420,
  "host": "127.0.0.1"
}
```

Placeholders: `{sessionId}`, `{id8}`, `{cwd}`, `{repo}` (basename of cwd).

## Security

- Binds `127.0.0.1` by default. To reach it from the phone, the user opts in with `--host 0.0.0.0` or a Tailscale address. Then a random access token is required. It is shown at start as a URL and a QR code and stored as a cookie.
- Commands are built from config templates with escaped arguments. Nothing from transcripts is ever executed.
- The page renders transcript-derived text with `textContent` only.

## Constraints

- Node ≥ 20 (ships with Claude Code installs). Minimal dependencies. Ideally none at runtime besides a QR generator, which may be inlined.
- Linux and macOS. Windows untested in v1.
- Must keep working when `claude agents --json` changes shape. Parse defensively, and fall back to transcripts modified in the last N hours when the command fails.
- Refresh: the page polls every 30 s, plus pull-to-refresh. The server rescans on request and caches git/gh results for 60 s.

## Testing

- Unit tests (tests first, per Jens' workflow) for: transcript parsing, the bridge-id → URL mapping, the leftover merge and ⚠ rule, the section ordering and the config template escaping.
- Fixture transcripts trimmed from real sessions, with secrets removed.
- A classification check against the 11 labelled sessions of 2026-12-10. Report the agreement rate; no hard gate.
- Playwright e2e at 390×844 and 360×800: no scroll and no overflow with 11 sessions; tap → sheet; tidy-up + undo; tagging picker; archive search.

## Decisions after the builder check (Claude's calls, for Jens to review)

1. **Leftovers per session, through its branch.** Each transcript record carries `gitBranch`, so each session belongs to the pair (`cwd`, branch from its latest record). Unpushed commits are counted on that branch. A PR counts when its `headRefName` equals that branch. A dirty working tree counts for the session in that `cwd` that was active most recently. Sessions on `main` with no feature branch get only unpushed/dirty leftovers. Jens' worktree rule (one worktree per branch) makes most sessions' `cwd` unique anyway.
2. **Stored archive state.** `~/.config/session-board/state.json` holds the ids of archived sessions. A session leaves the board only when it is archived explicitly, or when it is not running **and** has no leftovers. A session that ended on its own but still has leftovers stays in `Kann weg` with ⚠ ("beendet, Reste offen") until archived. This upholds the anti-goal.
3. **Archive costs no model calls.** Archive rows and sheets use only what the transcript holds: the title (`customTitle` › `ai-title`), the first user prompt, `last-prompt`, and the last assistant text truncated to about 200 chars. The archive index is built incrementally from file mtimes and stored in a cache file.
4. **Blocking comes from the session's own text.** A session that says it waits for others lands in `Kurz` with keyword "wartet". No cross-session reasoning in v1; the label updates when that session gets a new message.

## Milestones (approved by Jens)

Each milestone ships on its own. If the 2 agent-days run out, cut from the end: the archive first, then the actions. Viewing from the phone always ships.

1. **Board, read-only:** live sessions, classification, leftovers, sections, project labels (from config), sheet, "In Claude öffnen".
2. **Phone access:** opt-in host binding, token, QR code.
3. **Actions:** Archivieren + undo, Aufräumen, tagging picker writes config.
4. **Archive:** index, search, project filter, Fortsetzen.

## Left to the builder

- Module layout, the HTTP framework (plain `node:http` preferred), how the cache is stored.
- How to read large transcripts efficiently (tail reads, an index file for the archive).
- Exact prompt wording and truncation lengths.
- Polling vs SSE.
- Package name availability on npm.

## Open after v1

- Idea backlog integration.
- Final visual design (colours/type) against real data.
- Hook-based status (approach C) as an optional accuracy boost.
- Optional Docker image for server setups.
- English UI.
