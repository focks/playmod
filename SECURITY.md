# Security Policy

## Supported versions

Security fixes go to the latest commit on `main` and the latest tagged release. Older tags are not patched; upgrade instead.

## Reporting a vulnerability

Use GitHub private vulnerability reporting: open the repository's **Security** tab and choose **Report a vulnerability**. Do not open a public issue for a vulnerability.

Include what you found, the steps to reproduce it, the Claude Code version (`claude --version`) and the game involved.

## What to expect

This is a small project maintained on a best-effort basis. You can expect an acknowledgement within about 7 days. A fix or a written assessment usually follows within about 30 days, depending on severity and complexity. You will be told when a fix is released, and credited if you wish.

## What the mod can do

play is a Claude Code mod. It runs inside Claude Code with the permissions of a mod.

- It reads and writes only its own state and store: best scores, solved levels and other progress.
- The only network or model use is the 2048 hint. It sends Claude the board, the legal moves and each move's outcome, through the session's own model access. Nothing else from your session is sent.
- Nothing else leaves the machine.
- It starts no processes and reads no files.

If you find behavior that contradicts this list, report it as a vulnerability.
