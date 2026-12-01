# Changelog

## 0.1.0

Initial release.

- `/2048`: 2048 with square, adaptively sized tiles, `w` `a` `s` `d`, a 💡 Hint button that asks Claude for the next move with a one-line reason (with a built-in expectimax fallback), and a best score kept across sessions.
- `/tetris`: classic Tetris with ghost piece, next-piece preview, levels every 10 lines, pause, and a best score kept across sessions.
- `/playmod <game>` opens a game (`/playmod 2048`, `/playmod tetris`); `/playmod` alone lists them.
- The `playmod-games` skill tells Claude how to start the games.
