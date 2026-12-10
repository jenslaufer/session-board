# session-board

Overview, config and usage: [README.md](README.md).

## Commands

- `npm test` — unit tests. Run before every commit.
- `npx playwright test` — e2e against `--demo` on port 7499.
- `npm run eval` — classifier eval. Makes paid model calls; run only after prompt changes.

## Rules

- Never execute transcript content. Only `stopCommand`/`resumeCommand` from config run, filled via `fillTemplate` (shell-quoted). Why: transcripts are untrusted text.
- Render UI text with `textContent` only (the `h()` helper). Never `innerHTML`. Why: same.
- The classifier call keeps `--no-session-persistence`. Why: without it every classification writes a new transcript, which the board then shows as a session.
- Non-loopback binds require the token (`src/auth.mjs`). Why: transcripts contain secrets.
- Runtime deps stay minimal (now: `qrcode-terminal`). Why: `npx` install speed.

## Quirks

- Some project dirs carry a hash suffix. Find transcripts by sessionId, not by cwd.
- A transcript's head can start with a large image record; `readMeta` grows its read window up to 2 MB.
- UI strings live in `public/strings.js` (German).
