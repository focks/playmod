# Contributing to play

## Setup

```sh
git clone https://github.com/focks/playmod.git play
cd play
claude --plugin-dir ./skills/play-games
```

You need a Claude Code build with mods (function-hook plugins) support. Loading the plugin once also writes `skills/play-games/.claude-plugin/types/`, which the type-check needs (it is git-ignored).

## Checks

Run all three before opening a PR:

```sh
claude plugin test skills/play-games
claude plugin validate skills/play-games
npx -p typescript@5.6.3 tsc -p skills/play-games
```

## Engine rules

These are the ones contributors trip on:

- A plugin may have only one `session.start` hook. Put every game's startup call inside the single hook in `hooks/register.tsx`.
- `$` may be passed across files only into function declarations (`async function start2048($: EngineInterface)`), not into arrow functions or other values.
- Render hooks (`ui.render`) never write state. Read atoms there; write them from key, button and command handlers.
- Bump an atom's `shape` tag (for example `game-1` to `game-2`) whenever its type's fields change. A value stored under another tag is read as the initial value, and stored values outlive a reload.

## Adding a game

1. Create `skills/play-games/hooks/<game>/` for the game's logic and pane.
2. Export `start<Game>($)` (registers the command and any timer), `open<Game>($)` (initializes the game on demand and opens its pane), and `register<Game>(on)` (the command, pane, key and render hooks). Pure game logic belongs in `game.ts`; UI and engine operations belong in `pane.tsx`. Reuse `hooks/shared/random.ts` for randomness.
3. Wire them in `skills/play-games/hooks/register.tsx`: call `register<Game>(on)` at the top level and `start<Game>($)` inside the single `session.start` hook, then add the game to the listing and `/play <game>` routing.
4. Add the game's state types to `skills/play-games/types/index.d.ts`.
5. Add tests in `skills/play-games/tests/`.
6. Add the game to the README and `skills/play-games/SKILL.md`.

## Commits and PRs

Use conventional commits: `feat: add snake`, `fix: tetris ghost piece at the left wall`, `docs: clarify install`. Allowed types: feat, fix, refactor, docs, test, chore, perf, ci.

A PR needs passing tests, validation and type-check. Describe what changed and how you tried it.
