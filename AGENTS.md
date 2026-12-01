# Agent instructions

play is a Claude Code mod (a function-hook plugin) that opens eight small games in a pane beside the chat: 2048, Tetris, Snake, Sudoku, Bounce, Pong, tic-tac-toe and Tic-Tac-Go.
It ships as one skill folder, `skills/play-games/`, which Claude Code loads as the mod `play`. It needs Claude Code 2.1.333 or newer.

## Repository map

- `skills/play-games/`: the mod and its skill; the only folder the installer copies.
- `skills/play-games/SKILL.md`: what the agent tells a user about the games and the install commands.
- `skills/play-games/.claude-plugin/plugin.json`: plugin manifest (name, version, keywords).
- `skills/play-games/hooks/register.tsx`: wires every game in; holds the single `session.start` hook and `/play` routing.
- `skills/play-games/hooks/keys.ts`: arrow and special keys, through `ui.key` hooks.
- `skills/play-games/hooks/layout.ts`: shared layout helpers such as `centeredWidth`.
- `skills/play-games/hooks/<game>/`: one folder per game; logic in `game.ts`, UI and engine calls in `pane.tsx`, colors in `look.ts` or `tile.ts`.
- `skills/play-games/hooks/shared/`: the shared random source.
- `skills/play-games/tests/`: the tests, one `*-game.test.ts` and one `*-pane.test.tsx` per game, plus `keys`, `layout` and `play`.
- `skills/play-games/types/`: shared state types.
- `.claude-plugin/marketplace.json`: marketplace listing.
- `docs/media/`: README clips (`<game>.webp`), stills (`<game>.png`) and `hero.png`.
- `scripts/record-media.py`, `scripts/record-media.sh`: regenerate `docs/media/`.
- `README.md`, `CONTRIBUTING.md`, `DESIGN.md`, `PRODUCT.md`, `REVIEWING.md`, `CHANGELOG.md`, `SECURITY.md`: documentation.
- `llms.txt`: install steps for an agent acting for a user.

## Before changing code

Read [CONTRIBUTING.md](CONTRIBUTING.md) and [DESIGN.md](DESIGN.md). [PRODUCT.md](PRODUCT.md) says what the project will not become.

## Edit loop and verification

The test runner has no filter, so run the whole suite after a change:

```sh
claude plugin test skills/play-games
claude plugin validate skills/play-games
claude plugin validate .
```

Type-check after loading the plugin once, so `skills/play-games/.claude-plugin/types/` exists (it is git-ignored):

```sh
claude --plugin-dir ./skills/play-games
npx -y -p typescript@5.6.3 tsc -p skills/play-games
```

Tests that mount a pane pass `PANE_TIMEOUT` (`{ timeoutMs: 15_000 }`), because drawing is slow on a busy machine.

For a change to play or keys, also run `claude --plugin-dir ./skills/play-games`, type `/play <game>`, and check that the arrows play and Left never opens the session switcher.

## Engine rules that break the mod if ignored

- A plugin may have only one `session.start` hook. Every game's startup call goes inside the one in `hooks/register.tsx`.
- `$` crosses files only into function declarations (`async function start2048($: EngineInterface)`), never into arrow functions or other values.
- Render hooks (`ui.render`) never write state. Write atoms from key, button and command handlers.
- Never use the Box prop `mono`.
- Special keys go through `ui.key` hooks in `hooks/keys.ts`. Answer at once with `{}` and run the action unawaited (`void move($, dir).catch(() => undefined)`). A key unanswered for 50 ms reaches the engine, and Left opens the session switcher. With ctrl, shift or meta held, call `next(e)`.
- Center boards with `centeredWidth` from `hooks/layout.ts`.
- Bump an atom's `shape` tag when its type's fields change; stored values outlive a reload.

## Adding a game

1. Create `skills/play-games/hooks/<game>/` with `game.ts` (pure logic), `pane.tsx` and, for colors, `look.ts`.
2. Export `start<Game>($)`, `open<Game>($)` and `register<Game>(on)` from `pane.tsx`.
3. Wire it in `hooks/register.tsx`: `register<Game>(on)` at the top level, `start<Game>($)` inside the single `session.start` hook, plus the listing and `/play <game>` routing.
4. Add its arrow and special keys to `hooks/keys.ts`.
5. Add its state types to `skills/play-games/types/index.d.ts`.
6. Add `<game>-game.test.ts` and `<game>-pane.test.tsx` in `skills/play-games/tests/`.
7. Add a README section (text, clip, controls table), update `SKILL.md`, `DESIGN.md` (palette) and the media script's game list.
8. Add its keyword to `.claude-plugin/marketplace.json` and `plugin.json`, and a CHANGELOG entry under `Unreleased`.
9. Record its clip and still (see Media).

## Media

When a game's look changes, regenerate its clip and still with `scripts/record-media.sh` (see [CONTRIBUTING.md](CONTRIBUTING.md#media)). It needs tmux, Python 3 with Pillow, and the macOS fonts Menlo, Apple Color Emoji and Apple Symbols. Commit the changed `docs/media/<game>.webp` and `.png`; keep each clip under about 150 KB.

## PR preparation

Follow [REVIEWING.md](REVIEWING.md) as a reviewer would, and fill in [the PR template](.github/PULL_REQUEST_TEMPLATE.md). Update the README, `SKILL.md` and CHANGELOG when behavior changes. Never use the em-dash character. Do not add CI workflows unless asked.

## Live installations

Install, update, reinstall or remove a live installation of play only when the user explicitly asks. Editing, testing, reviewing or publishing this repository does not authorize installation.

- Discover first with `npx -y skills@latest add focks/playmod --list --full-depth` and expect exactly one skill, `play-games`. Stop on a failed or different listing.
- Keep the scope (agent, global or project) within the request. Do not add other skills, agents or force flags.
- Preserve unrelated files and any existing unmanaged `play-games` folder; report a conflict instead of replacing it.
- Report the action, source, targets and result, including skipped or failed destinations.

Install steps for a user are in [llms.txt](llms.txt).
