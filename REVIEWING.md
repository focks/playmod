# Reviewing play changes

Use this guide for initial and revised PR reviews. Judge the value to players, the cost of maintaining the change, and its effect on the games that already work. [CONTRIBUTING.md](CONTRIBUTING.md) describes what contributors owe; [PRODUCT.md](PRODUCT.md) says what the project will not become.

## 1. Classify the change

Decide whether it is a fix, a new game or feature, or maintenance (docs, media, tooling). Note which games it touches, and whether it touches shared code (`register.tsx`, `keys.ts`, `layout.ts`, `hooks/shared/`), which reaches every game.

## 2. Check scope

- A new game or feature fits [PRODUCT.md](PRODUCT.md): no network, no ads, no trademarked art, playable at terminal frame rates. If it does not, say so before reviewing the code.
- The diff does only what the description says. Unrelated changes go in their own PR.
- Engine rules hold (see [AGENTS.md](AGENTS.md#engine-rules-that-break-the-mod-if-ignored)): one `session.start` hook, no `mono`, render hooks write no state, special keys answered at once through `ui.key`, boards centered with `centeredWidth`.
- Colors and layout follow [DESIGN.md](DESIGN.md).

## 3. Run the checks

```sh
claude plugin test skills/play-games
claude plugin validate skills/play-games
claude plugin validate .
npx -y -p typescript@5.6.3 tsc -p skills/play-games
```

Load the plugin once with `claude --plugin-dir ./skills/play-games` before the type-check. A new test must fail on the old code; check it, do not assume.

## 4. Live-check

In a Claude Code 2.1.333 or newer session started with `claude --plugin-dir ./skills/play-games`, open every touched game with `/play <game>`. Check that the arrows play, every hotkey works, Left never opens the session switcher, the board stays centered at a narrow and a wide pane, and a timed game waits while the pane is unfocused. For a shared-code change, open all eight games.

## 5. Media, docs, changelog

- If a game's look changed, its clip and still in `docs/media/` were regenerated with `scripts/record-media.sh`, and each clip is under about 150 KB.
- README, `skills/play-games/SKILL.md` and CHANGELOG are updated when behavior changes.
- No em-dash characters, no CI workflow files, no secrets or personal data.

## 6. Give actionable feedback

- **Blocking:** a defect or rule violation, with the trigger, the impact and what must change.
- **Required evidence:** an unverified claim that matters, and the smallest check that settles it (for example, a live check of one game).
- **Suggestion:** a worthwhile improvement that does not block; preference alone does not block.
- **Ready:** the change does what it says, the checks pass, and nothing above is open.

Consolidate scope concerns in the first substantive review. Record unrelated issues separately. On re-review, compare against the last reviewed head and check what came in from the base.
