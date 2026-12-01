#!/usr/bin/env bash
# Records every game's clip (docs/media/<game>.webp) and still (<game>.png)
# from a live Claude Code session, then rebuilds docs/media/hero.png.
#
# Needs: macOS (Menlo, Apple Color Emoji and Apple Symbols fonts), tmux, Python 3 with Pillow,
# and Claude Code 2.1.333+ with play installed (npx skills add focks/playmod -g
# -a claude-code). Each key schedule is "seconds:key" pairs sent while recording.
#
# usage: scripts/record-media.sh [game ...]   (default: all eight)
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=docs/media
PY=${PYTHON:-python3}
mkdir -p "$OUT"

# Keys to send while recording, and how long each clip runs (stock macOS bash 3.2
# has no associative arrays, hence the case statements).
schedule() {
  case $1 in
    2048) echo "0.4:Left,0.9:Up,1.4:Left,1.9:Down,2.4:Left,2.9:Up,3.4:Right,3.9:Left,4.4:Up,4.9:Left,5.4:Down,5.9:Left,6.4:Up,6.9:Left" ;;
    tetris) echo "0.5:Left,0.9:Left,1.3:Space,1.9:Right,2.3:Up,2.7:Space,3.3:Right,3.6:Right,3.9:Right,4.2:Space,4.8:Left,5.1:Up,5.4:Up,5.7:Space,6.3:Up,6.6:Right,6.9:Space" ;;
    snake) echo "0.0:n,0.5:Down,1.3:Left,2.5:Up,3.3:Right,4.3:Down,5.1:Left" ;;
    sudoku) echo "0.5:Right,0.9:Down,1.3:4,1.8:Right,2.2:Right,2.6:7,3.1:Down,3.5:Down,3.9:Left,4.3:9,4.8:m,5.2:2,5.6:3,6.1:m,6.5:Up,6.9:BSpace" ;;
    bounce) echo "0.6:Left,0.9:Left,1.2:Space,2.0:Right,2.4:Right,3.2:Left,4.0:Right,4.8:Left,5.6:Right,6.4:Left" ;;
    pong) echo "0.5:Space,1.2:Up,1.6:Up,2.4:Down,3.0:Down,3.6:Up,4.4:Down,5.2:Up,6.0:Down" ;;
    tictactoe) echo "0.0:n,0.6:5,1.6:Up,2.0:Enter,3.0:Left,3.4:Down,3.8:Down,4.2:Enter,5.2:Right,5.6:Enter" ;;
    tictacgo) echo "0.8:Right,2.2:],3.0:Right,3.6:Up,5.0:],5.8:Up,6.4:Left" ;;
    *) echo "unknown game: $1" >&2; exit 1 ;;
  esac
}
duration() {
  case $1 in
    2048) echo 7.5 ;;
    snake) echo 6.5 ;;
    tictactoe) echo 6 ;;
    *) echo 8 ;;
  esac
}

if [ $# -eq 0 ]; then
  set -- 2048 tetris snake sudoku bounce pong tictactoe tictacgo
fi
for game in "$@"; do
  "$PY" scripts/record-media.py "$game" "$OUT" "$(duration "$game")" "$(schedule "$game")"
done
"$PY" scripts/make-hero.py
