# playmod

Small games for Claude Code, played in a pane beside the chat. playmod is a Claude Code mod (a function-hook plugin): type `/playmod 2048` or `/playmod tetris` (or the short `/2048` and `/tetris`), play while Claude works, and ask Claude for a hint when you are stuck.

## Games

### `/playmod 2048` (or `/2048`)

Square, adaptively sized tiles in the original game's colors with large digits. The 💡 Hint button asks Claude for the next best move with a one-line reason and highlights that move's button. Your best score is kept across sessions.

| Key | Action |
| --- | --- |
| Arrow keys, or `w` `a` `s` `d` | Move up, left, down, right |
| `h` (💡 Hint) | Ask Claude for the next move |
| `n` | New game |

### `/playmod tetris` (or `/tetris`)

Classic Tetris with the 7 classic piece colors, a ghost piece, a next-piece preview, and levels that speed up every 10 lines. Cells are square and scale with the pane. The game waits while the pane does not have focus. Your best score is kept across sessions.

| Key | Action |
| --- | --- |
| `←` `→`, or `a` `d` | Move left, right |
| `↑`, or `w` | Rotate |
| `↓`, or `s` | Soft drop |
| Space, or `x` | Hard drop |
| `p` | Pause |
| `n` | New game |

### `/playmod`

With no game named, lists the games.

Each key is also an on-screen button, so you can click instead. Keys work while the game's pane has focus.

## Install

### With the skills CLI

The open [skills CLI](https://github.com/vercel-labs/skills) copies `skills/playmod-games/` into Claude Code's skills folder, where Claude Code loads the mod at session start.

Global (all projects):

```sh
npx skills add focks/playmod -g -a claude-code
```

Current project only:

```sh
npx skills add focks/playmod -a claude-code
```

Start a new Claude Code session afterwards; already-open sessions do not pick it up. Then type `/playmod 2048` or `/playmod tetris`.

The skills CLI lists the folder as the `playmod-games` skill; the mod inside it is named `playmod`.

### As a plugin marketplace

At the prompt of a terminal Claude Code session:

```
/plugin install playmod --marketplace focks/playmod
```

Answer `y` to add the marketplace, then choose a scope.

### From a clone (development)

```sh
git clone https://github.com/focks/playmod.git
cd playmod
claude --plugin-dir ./skills/playmod-games
```

### If `/playmod`, `/2048` or `/tetris` is an unknown command

1. Start a new Claude Code session. Mods load when a session starts, so a session that was open during the install does not have them.
2. Check that the mod loaded: `claude plugin list` should show `playmod@skills-dir` with `Status: loaded`. If it is missing, check the folder exists: `ls ~/.claude/skills/playmod-games/.claude-plugin/plugin.json` (or `.claude/skills/playmod-games/` in the project for a project install).
3. Install for Claude Code: pass `-a claude-code` to `npx skills add`. Without `-g`, the install belongs to the current project only, and Claude Code loads it after you trust that folder.
4. Check `claude --version`: playmod needs 2.1.333 or newer. On an older build the log in step 5 shows `"ui.key" is not an event`. Update with `claude update`, or `npm install -g @anthropic-ai/claude-code@latest`.
5. Start Claude Code with `claude --debug-file /tmp/claude.log`, then `grep playmod /tmp/claude.log`: lines ending `/playmod listed`, `/2048 listed` and `/tetris listed` mean the commands registered; any other playmod line says why it did not.

### Uninstall

```sh
npx skills remove playmod-games -g
```

Or, if installed as a plugin: `/plugin uninstall playmod`.

## Hints from Claude

Pressing 💡 Hint in 2048 sends Claude the board, the legal moves, and the outcome of each move. Nothing else from your session is sent. The request uses the session's own model access (Sonnet), so it counts toward your usage.

If Claude cannot answer, a built-in two-ply expectimax search picks the move instead, and the hint line says it came from the local search.

## Requirements

Claude Code 2.1.333 or newer. Older builds, 2.1.330 (stable) included, have no key event for the arrow keys and refuse the mod. Update with `claude update`, or `npm install -g @anthropic-ai/claude-code@latest`, and check with `claude --version`.

## Development

Layout:

```
.claude-plugin/marketplace.json   marketplace listing
skills/playmod-games/             the mod (named playmod) and its skill
  SKILL.md                        instructions for the agent
  hooks/register.tsx              wires every game into the engine
  hooks/<game>/                   one folder per game
  tests/                          tests
  types/                          shared state types
```

Run the tests:

```sh
claude plugin test skills/playmod-games
```

Validate the plugin:

```sh
claude plugin validate skills/playmod-games
```

Type-check. Load the plugin once so Claude Code writes `skills/playmod-games/.claude-plugin/types/`, then run the compiler:

```sh
claude --plugin-dir ./skills/playmod-games
npx -p typescript@5.6.3 tsc -p skills/playmod-games
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT. See [LICENSE](LICENSE).
