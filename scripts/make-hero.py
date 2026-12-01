"""Builds docs/media/hero.png: the eight game stills in a 4 by 2 grid.

usage: python3 scripts/make-hero.py
"""
from pathlib import Path

from PIL import Image

MEDIA = Path(__file__).resolve().parent.parent / 'docs' / 'media'
GAMES = ['2048', 'tetris', 'snake', 'sudoku', 'bounce', 'pong', 'tictactoe', 'tictacgo']
TILE_WIDTH, GAP, BG = 440, 16, (24, 24, 27)

stills = [Image.open(MEDIA / f'{game}.png').convert('RGB') for game in GAMES]
scaled = [s.resize((TILE_WIDTH, round(s.height * TILE_WIDTH / s.width))) for s in stills]
row_height = max(s.height for s in scaled)
hero = Image.new('RGB', (4 * TILE_WIDTH + 5 * GAP, 2 * row_height + 3 * GAP), BG)
for i, still in enumerate(scaled):
    x = GAP + (i % 4) * (TILE_WIDTH + GAP)
    y = GAP + (i // 4) * (row_height + GAP)
    hero.paste(still, (x, y))
hero.save(MEDIA / 'hero.png', optimize=True)
print(MEDIA / 'hero.png', hero.size)
