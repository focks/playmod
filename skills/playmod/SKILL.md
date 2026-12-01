---
name: playmod
description: Use when the user wants to play a game in Claude Code such as 2048 or Tetris, or asks how to start one.
---

# playmod

playmod adds small games that open in a pane beside the chat.

## Commands

| Command | Game |
| --- | --- |
| `/2048` | 2048 with square tiles; Claude can suggest the next move |
| `/tetris` | Classic Tetris with ghost piece, next preview and levels |
| `/playmod` | This skill: lists the games |

## How to help

- The person types `/2048` or `/tetris` themselves; you cannot open a pane for them. Tell them the command.
- Do not try to play the game for them. A hint in 2048 comes from the 💡 Hint button (`h`).

## Controls

2048:
- Arrow keys or `w` `a` `s` `d` move the tiles
- `h` asks Claude for the next best move (counts toward usage)
- `n` starts a new game

Tetris:
- `←` `→` move, `↑` rotate, `↓` soft drop, space hard drop
- Buttons and hotkeys `a` `d` `w` `s` `x` mirror those actions
- `p` pauses, `n` starts a new game
- The game waits while the pane does not have focus

Best scores are kept across sessions.

## If a command is missing

Mods load at session start. If `/2048` or `/tetris` is not available right after installing, the person needs to start a new Claude Code session. Install commands:

- `npx skills add focks/playmod -g -a claude-code` (all projects)
- `npx skills add focks/playmod -a claude-code` (current project)
- `/plugin install playmod --marketplace focks/playmod`
