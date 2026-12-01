# Product

## Users

People using Claude Code in a terminal who wait on the agent and want a short, low-effort break without leaving the session. Many keep the chat open beside the game and glance back when Claude finishes. Contributors and AI agents who extend the games are a second audience.

## Product purpose

play opens small, finished games in a pane beside the chat, so a wait is not dead time. Success means a person types `/play <game>`, is playing at once, and loses nothing when Claude needs their attention: timers wait while the pane is unfocused, and best scores and progress persist.

## Personality

Calm, tidy, a little playful. The games look like their well-known originals, stay out of the way, and say plainly what happened ("Game over. Press n for a new game.").

## Anti-references

- Ads, accounts, telemetry or any network use beyond the opt-in 2048 hint.
- Games that need fast reflexes Claude Code cannot render smoothly; a game must stay playable at terminal frame rates.
- Clones of trademarked art, names or levels. Tic-Tac-Go is modelled on a concept; its 12 levels are original.
- Games that read files, start processes or touch anything outside their own state and store.
- Feature creep that turns a small game into a platform: menus, settings screens, multiplayer.

## Design principles

1. Keyboard first: every action has a key, and the arrow keys never leave the pane.
2. Small and finished: a game is complete, tested and documented before it ships.
3. Honest about cost: the one feature that uses the model (the 2048 hint) is explicit, counts toward usage, and has a local fallback.
4. Respect the session: never steal focus or time; wait while the pane is unfocused.
5. One shared look: square cells, centered boards, consistent controls (see [DESIGN.md](DESIGN.md)).

## Accessibility

- Keyboard first. The mouse works through on-screen buttons but is never required.
- Color plus shape: marks, digits and states are also told apart by glyph, bold, text or position, never by color alone (X and O are different shapes, Sudoku conflicts are marked as well as red).
- Works in light and dark terminals: boards and tiles carry their own backgrounds, so they do not depend on the terminal theme.
- Reduced motion: no decorative animation. Movement comes only from a game's own timer, which waits while the pane is unfocused and can be paused with `p`.
