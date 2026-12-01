# Design

The visual and interaction conventions every game follows. Change a convention here first, then in the games.

## Cells and boards

- Cells are square. A terminal cell is about twice as tall as wide, so a tile is two columns by one row (2:1), scaled up in whole steps.
- Boards scale with the pane and cap their size, so a wide pane does not stretch a board.
- A board has a frame and thin lines between cells.
- Boards are centered with equal gaps left and right. `centeredWidth` in `hooks/layout.ts` widens the board by one column when the spare space is odd, because a cell cannot be split between the two sides.
- Large digit and mark fonts: 2048 tiles, Sudoku digits and the tic-tac-toe and Tic-Tac-Go X and O marks are drawn several rows tall.

## Palettes

Each game keeps its colors in one file. These are the values now.

| Game | File | Colors |
| --- | --- | --- |
| 2048 | `hooks/g2048/tile.ts` | board `#bbada0`; empty `#cdc1b4`; 2 `#eee4da`, 4 `#ede0c8`, 8 `#f2b179`, 16 `#f59563`, 32 `#f67c5f`, 64 `#f65e3b`, 128 `#edcf72`, 256 `#edcc61`, 512 `#edc850`, 1024 `#edc53f`, 2048 `#edc22e`, beyond `#3c3a32`; digits `#776e65` (2, 4) and `#f9f6f2` (8 and up) |
| Tetris | `hooks/tetris/look.ts` | board `#1b1b1b`; empty `#2a2a2a`; ghost `#4a4a4a`; I `#00f0f0`, O `#f0f000`, T `#a000f0`, S `#00f000`, Z `#f00000`, J `#0000f0`, L `#f0a000` |
| Snake | `hooks/snake/game.ts` | board `#202b26`; body `#66c58c`; head `#b5f5c9`; food `#fa9b65` |
| Sudoku | `hooks/sudoku/look.ts` | frame `#8d7f71`; lines `#c9bcae`; cell `#fbf8f1`; selected `#f6d365`; row, column and box `#e8e1d3`; same digit `#cfe3f5`; given `#2d3436`; entry `#0b5ed7`; conflict `#d63031`; notes `#6c5f52` |
| Bounce | `hooks/bounce/game.ts` | field `#14181f`; paddle `#ecf0f1`; ball `#ffffff`; brick rows `#e74c3c`, `#e67e22`, `#f1c40f`, `#2ecc71`, `#3498db`, every other brick in the shade `#a93226`, `#b9560f`, `#b7950b`, `#1e8449`, `#1f618d` |
| Pong | `hooks/pong/game.ts` | field `#0b0f14`; net `#2d3436`; paddles `#ecf0f1`; ball `#fdcb6e` |
| Tic-tac-toe | `hooks/tictactoe/look.ts` | frame `#8d7f71`; cell `#f5f0e6`; cursor `#f6d365`; winning line `#b8e994`; X `#e74c3c`; O `#3498db` |
| Tic-Tac-Go | `hooks/tictacgo/look.ts` | frame `#8d7f71`; cell `#f5f0e6`; wall `#636e72`; solved `#b8e994`; lost `#fab1a0`; X `#e74c3c`; O `#3498db`; player `#1e8449` on `#d5f5e3`; eyes `#2d3436` |

Boards carry their own backgrounds, so they read the same in light and dark terminals. Keep text on a board at a readable contrast against its background. Never tell two states apart by color alone; add a glyph, bold or text.

## Controls

- Arrow keys play every game. A letter hotkey covers every action: `w` `a` `s` `d` for direction, `p` pause, `n` new game, `h` hint, `u` undo, `r` reset.
- Every key is also an on-screen Button with a visible label such as `Pause (p)`. Button hotkeys are unique within a pane.
- Arrow and special keys go through `ui.key` in `hooks/keys.ts`, so Left never opens the session switcher.
- Status lines are short and plain: a state, then the next step ("Game over. Press n for a new game."; "Focus this pane to play; the game waits meanwhile.").

## Time

Timed games (Tetris, Snake, Bounce, Pong) wait while the pane is unfocused. Pause with `p` and resume with `p`. Nothing moves on its own in the turn-based games.

## Compatibility

- Never use the Box prop `mono`.
- Claude Code 2.1.333 or newer, for the `ui.key` event.
- State is kept in atoms and the store; bump an atom's `shape` tag when its fields change.
