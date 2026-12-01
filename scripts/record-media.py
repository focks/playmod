"""Records a live Claude Code game pane as an animated WebP and a PNG still.

Runs `claude` in a private tmux server, opens `/play <game>`, sends the keys on
schedule while capturing the pane, and renders the captures with Menlo.

usage: python3 scripts/record-media.py <game> <out-dir> <seconds> <schedule>
schedule: comma-separated "seconds:key" pairs, e.g. "0.5:Left,1.0:Up"
Usually run through scripts/record-media.sh.
"""
import re, subprocess, sys, tempfile, time
from PIL import Image, ImageDraw, ImageFont

game, out_dir, seconds, schedule = sys.argv[1], sys.argv[2], float(sys.argv[3]), sys.argv[4]
X0, X1, CW, CH, PAD, BG = 111, 199, 10, 20, 16, (24, 24, 27)
FONT = ImageFont.truetype('/System/Library/Fonts/Menlo.ttc', 15)
EMOJI = ImageFont.truetype('/System/Library/Fonts/Apple Color Emoji.ttc', 20)
# Menlo has no supplemental arrows (the Tetris drop button's ⤓); draw those from Apple Symbols.
SYMBOLS = ImageFont.truetype('/System/Library/Fonts/Apple Symbols.ttf', 16)

def draw_emoji(img, x, y, ch):
    tile = Image.new('RGBA', (26, 26), (0, 0, 0, 0))
    ImageDraw.Draw(tile).text((0, 0), ch, font=EMOJI, embedded_color=True)
    tile = tile.resize((CH - 2, CH - 2))
    img.paste(tile, (x, y + 1), tile)
session = f'rec{game}'

def tmux(*args):
    # A private tmux server that passes 24-bit color through untouched.
    return subprocess.run(['tmux', '-L', 'record', '-f', '/dev/null', *args],
                          capture_output=True, text=True).stdout

def x256(n):
    n = int(n)
    if n < 16:
        return [(0,0,0),(205,0,0),(0,205,0),(205,205,0),(0,0,238),(205,0,205),(0,205,205),(229,229,229),(127,127,127),(255,0,0),(0,255,0),(255,255,0),(92,92,255),(255,0,255),(0,255,255),(255,255,255)][n]
    if n < 232:
        n -= 16
        f = lambda v: 0 if v == 0 else 55 + v * 40
        return (f(n // 36), f((n // 6) % 6), f(n % 6))
    v = 8 + (n - 232) * 10
    return (v, v, v)

def last_row(raw):
    plain = [re.sub(r'\x1b\[[0-9;]*m', '', l) for l in raw]
    return max(i for i, l in enumerate(plain[:-6]) if l[X0:X1].strip())

def render(raw, rows):
    img = Image.new('RGB', ((X1 - X0) * CW + 2 * PAD, rows * CH + 2 * PAD), BG)
    d = ImageDraw.Draw(img)
    for y, line in enumerate(raw[:rows]):
        fg, bg, col = (225, 225, 225), None, 0
        for m in re.finditer(r'\x1b\[([0-9;]*)m|([^\x1b])', line):
            if m.group(1) is not None:
                c = m.group(1).split(';') if m.group(1) else ['0']
                i = 0
                while i < len(c):
                    v = c[i]
                    if v in ('0', ''):
                        fg, bg = (225, 225, 225), None
                    elif v in ('38', '48') and i + 2 < len(c) and c[i + 1] == '5':
                        if v == '38': fg = x256(c[i + 2])
                        else: bg = x256(c[i + 2])
                        i += 2
                    elif v in ('38', '48') and i + 4 < len(c) and c[i + 1] == '2':
                        rgb = tuple(map(int, c[i + 2:i + 5]))
                        if v == '38': fg = rgb
                        else: bg = rgb
                        i += 4
                    elif v == '2':
                        fg = tuple(int(x * 0.6) for x in fg)
                    elif v == '39':
                        fg = (225, 225, 225)
                    elif v == '49':
                        bg = None
                    i += 1
            else:
                if X0 <= col < X1:
                    X, Y = PAD + (col - X0) * CW, PAD + y * CH
                    if bg:
                        d.rectangle([X, Y, X + CW - 1, Y + CH - 1], fill=bg)
                    ch = m.group(2)
                    if ord(ch) >= 0x1F000:
                        draw_emoji(img, X, Y, ch)
                    elif 0x2900 <= ord(ch) <= 0x297F:
                        d.text((X, Y + 1), ch, font=SYMBOLS, fill=fg)
                    elif ch not in ('│', '✕'):
                        d.text((X, Y + 1), ch, font=FONT, fill=fg)
                col += 1
    return img

workdir = tempfile.mkdtemp()
tmux('kill-session', '-t', session)
tmux('new-session', '-d', '-s', 'keep', '-x', '200', '-y', '60', 'sleep 100000')
tmux('set', '-as', 'terminal-features', ',*:RGB')
# Claude Code falls back to 256 colors when it sees tmux, so the session runs
# without the tmux variables and as a true-color terminal.
tmux('new-session', '-d', '-s', session, '-x', '200', '-y', '60',
     f'cd {workdir} && env -u TMUX -u TMUX_PANE TERM=xterm-256color COLORTERM=truecolor claude')
time.sleep(7)
if 'trust this folder' in tmux('capture-pane', '-t', session, '-p'):
    tmux('send-keys', '-t', session, 'Down', 'Enter')
time.sleep(8)
tmux('send-keys', '-t', session, '-l', f'/play {game}')
time.sleep(1)
tmux('send-keys', '-t', session, 'Enter')
time.sleep(3)

events = sorted((float(t), k) for t, k in (p.split(':', 1) for p in schedule.split(',') if p))
frames, start = [], time.time()
while (now := time.time() - start) < seconds:
    while events and events[0][0] <= now:
        tmux('send-keys', '-t', session, events.pop(0)[1])
    # A capture can land mid-redraw; keep one only when two in a row agree.
    shot = tmux('capture-pane', '-t', session, '-p', '-e')
    for _ in range(4):
        again = tmux('capture-pane', '-t', session, '-p', '-e')
        if again == shot:
            break
        shot = again
    frames.append(shot.splitlines())
    time.sleep(max(0.0, 0.15 - (time.time() - start - now)))
tmux('kill-session', '-t', session)

rows = max(last_row(f) for f in frames) + 2
images = [render(f, rows) for f in frames]
# Drop consecutive duplicates, keeping how long each picture stays on screen.
kept, durations = [], []
for img in images:
    if kept and img.tobytes() == kept[-1].tobytes():
        durations[-1] += 150
    else:
        kept.append(img)
        durations.append(150)
durations[-1] += 1200
kept[0].save(f'{out_dir}/{game}.webp', save_all=True, append_images=kept[1:], duration=durations,
             loop=0, quality=80, method=6)
kept[-1].save(f'{out_dir}/{game}.png', optimize=True)
print(game, len(frames), 'frames ->', len(kept), 'kept', kept[0].size)
