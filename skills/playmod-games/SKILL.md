---
name: playmod-games
description: Use when the user wants to play a game in Claude Code such as 2048 or Tetris, or asks how to start one.
---

# playmod

playmod adds small games that open in a pane beside the chat.

## Commands

| Command | Game |
| --- | --- |
| `/playmod 2048` or `/2048` | 2048 with square tiles; Claude can suggest the next move |
| `/playmod tetris` or `/tetris` | Classic Tetris with ghost piece, next preview and levels |
| `/playmod` | Lists the games |

## How to help

- The person types `/playmod 2048` or `/playmod tetris` themselves; you cannot open a pane for them. Tell them the command.
- Do not try to play the game for them. A hint in 2048 comes from the 💡 Hint button (`h`).

## Controls

2048:
- Arrow keys or `w` `a` `s` `d` move the tiles
- `h` asks Claude for the next best move (counts toward usage)
- `n` starts a new game

Tetris:
- `←` `→` (or `a` `d`) move, `↑` (`w`) rotates, `↓` (`s`) soft drops, space (`x`) hard drops
- `p` pauses, `n` starts a new game
- The game waits while the pane does not have focus

Best scores are kept across sessions.

## If a command is missing

Mods load at session start. If `/playmod` is not available right after installing, the person needs to start a new Claude Code session. playmod needs Claude Code 2.1.333 or newer (`claude --version`; update with `claude update`). Install commands:

- `npx skills add focks/playmod -g -a claude-code` (all projects)
- `npx skills add focks/playmod -a claude-code` (current project)
- `/plugin install playmod --marketplace focks/playmod`
