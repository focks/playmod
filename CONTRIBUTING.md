# Contributing to playmod

## Setup

```sh
git clone https://github.com/focks/playmod.git
cd playmod
claude --plugin-dir ./skills/playmod-games
```

You need a Claude Code build with mods (function-hook plugins) support. Loading the plugin once also writes `skills/playmod-games/.claude-plugin/types/`, which the type-check needs (it is git-ignored).

## Checks

Run all three before opening a PR:

```sh
claude plugin test skills/playmod-games
claude plugin validate skills/playmod-games
npx -p typescript@5.6.3 tsc -p skills/playmod-games
```

## Engine rules

These are the ones contributors trip on:

- A plugin may have only one `session.start` hook. Put every game's startup call inside the single hook in `hooks/register.tsx`.
- `$` may be passed across files only into function declarations (`async function start2048($: EngineInterface)`), not into arrow functions or other values.
- Render hooks (`ui.render`) never write state. Read atoms there; write them from key, button and command handlers.
- Bump an atom's `shape` tag (for example `game-1` to `game-2`) whenever its type's fields change. A value stored under another tag is read as the initial value, and stored values outlive a reload.

## Adding a game

1. Create `skills/playmod-games/hooks/<game>/` for the game's logic and pane.
2. Export `start<Game>($)` (registers the command and deals the first state) and `register<Game>(on)` (the command, pane, key and render hooks).
3. Wire both in `skills/playmod-games/hooks/register.tsx`: call `register<Game>(on)` at the top level and `start<Game>($)` inside the single `session.start` hook.
4. Add the game's state types to `skills/playmod-games/types/index.d.ts`.
5. Add tests in `skills/playmod-games/tests/`.
6. Add the game to the README and `skills/playmod-games/SKILL.md`.

## Commits and PRs

Use conventional commits: `feat: add snake`, `fix: tetris ghost piece at the left wall`, `docs: clarify install`. Allowed types: feat, fix, refactor, docs, test, chore, perf, ci.

A PR needs passing tests, validation and type-check. Describe what changed and how you tried it.
