# Session-Board

See at a glance which Claude Code sessions need you, which are running, and which can go — on your phone.

![Board](docs/screenshots/board-light.png)

When you run many Claude Code sessions in parallel, you lose track: which one waits for your answer, which one has a deadline, which one left unpushed commits behind. Session-Board reads your local sessions and sorts them into four groups:

| Group | Meaning |
|---|---|
| **Jetzt** | Needs you now — a deadline, a blocking question, a PR to merge |
| **Kurz** | Needs a short answer when you have a minute |
| **Läuft** | Working right now |
| **Kann weg** | Done. ⚠ marks sessions with leftovers (unpushed commits, open PRs, uncommitted changes, an open question) |

One line per session. Tap a line for details: what is open, the leftovers in plain words, a link to open it in Claude, and the command to resume it.

The UI is German for now.

## Start

Requires Node 20+ and Claude Code (`claude` on your PATH).

```sh
npx session-board
```

It prints `Session-Board läuft: http://127.0.0.1:7420/`. Open it in your browser.

Try it without your own data:

```sh
npx session-board --demo
```

Options: `--port <n>`, `--host <addr>`, `--demo`.

## On your phone

Bind to all interfaces (or to your Tailscale address):

```sh
npx session-board --host 0.0.0.0
```

Any address other than localhost requires an access code. The terminal prints a link with the code and a QR code — scan it with your phone. The phone keeps a cookie, so you scan once. The code is stored in the state file; delete the `token` entry there to issue a new one.

Use it only in networks you trust (home Wi-Fi, Tailscale). It speaks plain HTTP.

## Actions

- **Archivieren** (in the detail sheet): hides the session and stops it after 6 seconds. "Rückgängig" in the toast undoes it.
- **Aufräumen** (in the "Kann weg" header): archives all sessions without leftovers. Sessions with ⚠ are skipped.
- **Projekt zuordnen**: tags a repo with a project. A project can span several repos. The filter chips on top use these projects.
- **Archiv** (top right): searches all past sessions by title and first message, and resumes one.

## Configuration

`~/.config/session-board/config.json` (created on first start):

```json
{
  "projects": { "/home/me/repos/game-a": "Blorbix", "/home/me/repos/game-b": "Blorbix" },
  "stopCommand": null,
  "resumeCommand": null,
  "port": 7420,
  "host": "127.0.0.1",
  "recentDays": 7,
  "undoSeconds": 6
}
```

| Key | Meaning |
|---|---|
| `projects` | Repo path → project name. Set it from the UI or by hand. |
| `stopCommand` | Shell command to stop a session. `null`: send SIGTERM to its process. |
| `resumeCommand` | Shell command to resume a session from the archive. `null`: show a command to copy. |
| `recentDays` | How far back stopped sessions show on the board. |
| `undoSeconds` | Time to undo an archive before the session is stopped. |

Placeholders in commands: `{sessionId}`, `{id8}` (first 8 chars), `{cwd}`, `{repo}`. Values are shell-quoted.

Example for sessions run as systemd units by a `claude-rc` script:

```json
{
  "stopCommand": "claude-rc stop {id8}",
  "resumeCommand": "claude-rc resume {repo} {sessionId}"
}
```

## How it works

- **Live sessions** come from `claude agents --json`. If that fails, the board shows sessions active in the last days.
- **Titles and text** come from the transcripts in `~/.claude/projects/`.
- **Leftovers** come from `git status` in each session's directory and `gh pr list` (optional; without `gh` the board says PRs were not checked).
- **Grouping** uses one small model call per changed session (`claude -p --model haiku`, about $0.001). Results are cached until the session changes. Running sessions and the archive cost nothing.

## Privacy

Everything stays on your machine. Transcripts can contain secrets, so the server binds to localhost by default and requires the access code on any other address. The only data that leaves your machine is the classification call to Claude, through your own Claude Code login. Nothing from a transcript is ever executed.

Files:

- `~/.config/session-board/config.json` — configuration
- `~/.config/session-board/state.json` — archived sessions, access code
- `~/.cache/session-board/` — classification cache, archive index

## Development

```sh
npm install
npm test               # unit tests (node:test)
npx playwright test    # e2e against --demo on port 7499
npm run eval           # classifier against your labelled sessions (makes model calls; labels in ~/.config/session-board/eval-labels.json)
```

## License

MIT
