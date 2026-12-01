# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- Open-source readiness: code of conduct, security policy, issue and pull request templates.
- Agent instructions (AGENTS.md, CLAUDE.md, llms.txt), PRODUCT.md, DESIGN.md, REVIEWING.md, CODEOWNERS, animated clips and stills of every game.

## [0.2.0] - 2026-12-02

- Add `/tictacgo` (`/ttg`): a push puzzle modelled on Google's Tic-Tac-Go, with 12 original levels checked solvable by a solver, par moves, unlimited undo, and progress kept across sessions.
- Add `/tictactoe` (`/ttt`): three in a row against an easy or unbeatable computer, large marks, keypad and arrow controls, and a win, loss and draw tally kept across sessions.
- Add `/pong`: rally against a beatable computer paddle, first to 7, with arrow keys, serving, pause, and games won kept across sessions.
- Add `/bounce`: a brick breaker with a paddle, five rows of bricks, three lives, faster levels, arrow keys, and a saved best score.
- Arrow keys play Snake and Sudoku too, so Left no longer leaves their panes for the session switcher; Backspace and Delete erase in Sudoku.
- Sudoku draws a real board: highlighted row, column, box and matching digits, bold givens, blue entries, red conflicts, no buttons on the grid.
- The Snake and Sudoku boards sit centered with equal gaps, like 2048 and Tetris.
- Rename the plugin and main command to `play` and `/play`; organize its skill under `skills/play-games/`.
- Add `/snake`: buffered steering, increasing speed, compact rendering, bounded food placement, pause while unfocused, and a saved best score.
- Add `/sudoku`: generated puzzles with a single solution, pencil notes, conflict markers, local hints, and mouse and keyboard controls.
- Share the random source across games and cover the new logic and panes on both terminal and desktop surfaces.

## [0.1.0] - 2026-12-01

Initial release.

- `/2048`: 2048 with square, adaptively sized tiles, arrow keys or `w` `a` `s` `d`, a 💡 Hint button that asks Claude for the next move with a one-line reason (with a built-in expectimax fallback), and a best score kept across sessions.
- `/tetris`: classic Tetris played with the arrows and space (or `a` `d` `w` `s` `x`), with ghost piece, next-piece preview, levels every 10 lines, pause, and a best score kept across sessions.
- `/playmod <game>` opens a game (`/playmod 2048`, `/playmod tetris`); `/playmod` alone lists them.
- The `playmod-games` skill tells Claude how to start the games.
- The boards sit centered in their pane.
- Requires Claude Code 2.1.333 or newer (the `ui.key` event).

[Unreleased]: https://github.com/focks/playmod/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/focks/playmod/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/focks/playmod/releases/tag/v0.1.0
