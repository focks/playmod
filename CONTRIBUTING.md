# Contributing to play

Thanks for helping. Agents working in this repository also follow [AGENTS.md](AGENTS.md). The visual and interaction conventions are in [DESIGN.md](DESIGN.md), and reviews follow [REVIEWING.md](REVIEWING.md). Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md). Report vulnerabilities as described in [SECURITY.md](SECURITY.md), never in a public issue.

## Setup

```sh
git clone https://github.com/focks/playmod.git play
cd play
claude --plugin-dir ./skills/play-games
```

You need Claude Code 2.1.333 or newer (`claude --version`), a build with mods (function-hook plugins) support and the `ui.key` event. Loading the plugin once also writes `skills/play-games/.claude-plugin/types/`, which the type-check needs (it is git-ignored).

## Checks

Run all of these before opening a PR:

```sh
claude plugin test skills/play-games
claude plugin validate skills/play-games
claude plugin validate .
npx -p typescript@5.6.3 tsc -p skills/play-games
```

Run the type-check after loading the plugin once, so `.claude-plugin/types/` exists.

## Engine rules

These are the ones contributors trip on:

- A plugin may have only one `session.start` hook. Put every game's startup call inside the single hook in `hooks/register.tsx`.
- `$` may be passed across files only into function declarations (`async function start2048($: EngineInterface)`), not into arrow functions or other values.
- Render hooks (`ui.render`) never write state. Read atoms there; write them from key, button and command handlers.
- Bump an atom's `shape` tag (for example `game-1` to `game-2`) whenever its type's fields change. A value stored under another tag is read as the initial value, and stored values outlive a reload.
- Arrow keys and other special keys go through `ui.key` hooks in `hooks/keys.ts`. A hook must answer within 50 ms, or the key goes on to the engine (Left opens the session switcher). Act unawaited (`void move($, dir).catch(() => undefined)`) and return `{}` at once. With ctrl, shift or meta held, call `next(e)`.
- Never use the Box prop `mono`.
- Tests that mount a pane use `PANE_TIMEOUT` (`{ timeoutMs: 15_000 }`), because drawing is slow on a busy machine.
- Center boards with `centeredWidth` from `hooks/layout.ts`.

## Adding a game

1. Create `skills/play-games/hooks/<game>/` for the game's logic and pane.
2. Export `start<Game>($)` (registers the command and any timer), `open<Game>($)` (initializes the game on demand and opens its pane), and `register<Game>(on)` (the command, pane, key and render hooks). Pure game logic belongs in `game.ts`; UI and engine operations belong in `pane.tsx`. Reuse `hooks/shared/random.ts` for randomness.
3. Wire them in `skills/play-games/hooks/register.tsx`: call `register<Game>(on)` at the top level and `start<Game>($)` inside the single `session.start` hook, then add the game to the listing and `/play <game>` routing.
4. Add the game's arrow and special keys to `skills/play-games/hooks/keys.ts`.
5. Add the game's state types to `skills/play-games/types/index.d.ts`.
6. Add tests in `skills/play-games/tests/`.
7. Add a README section with a controls table and its clip (`docs/media/<game>.webp`, in the README's "See it in action" table and above the game's controls table), record the clip and still (see Media), and update `skills/play-games/SKILL.md`.
8. Add a CHANGELOG entry under `Unreleased`, and add the game's keyword to `.claude-plugin/marketplace.json` and `skills/play-games/.claude-plugin/plugin.json`.

## Media

`docs/media/` holds a short animated clip (`<game>.webp`) and a still (`<game>.png`) per game, plus `hero.png`, a 4x2 grid of stills. Regenerate a game's pair when its look changes, and record new ones for a new game:

```sh
scripts/record-media.sh
```

`scripts/record-media.py` drives a live session in tmux and encodes the files. It needs tmux, Python 3 with Pillow, and the macOS fonts Menlo, Apple Color Emoji and Apple Symbols. Keep each clip short and under about 150 KB. Look at the result before committing: no tokens, paths or personal data on screen.

## Commits and PRs

Use conventional commits: `feat: add snake`, `fix: tetris ghost piece at the left wall`, `docs: clarify install`. Allowed types: feat, fix, refactor, docs, test, chore, perf, ci.

A PR needs passing tests, both validations and the type-check, and should be tried in a live Claude Code 2.1.333+ session. Describe what changed and how you tried it, and fill in the pull request template. Update the README, `SKILL.md` and CHANGELOG when behavior changes. Do not use the em-dash character in code, docs or commit messages.
