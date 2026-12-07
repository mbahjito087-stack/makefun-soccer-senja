# makefun-soccer-senja

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/mbahjito087-stack/makefun-soccer-senja/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/mbahjito087-stack/makefun-soccer-senja/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Senja Soccer** — a 5-a-side sunset derby under the floodlights. Senja FC (sunset orange) takes on Biru FC (deep blue) in a full match: two 90-second halves, a live scoreboard and clock, goals with confetti celebrations, half-time, and a full-time result screen. You control the Senja player nearest the ball; the rest of your team and the whole Biru side are AI-driven.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network requests — the game is plain static files under `game/`.

## How to play

- **Move:** WASD or arrow keys (Shift to sprint)
- **Shoot:** hold Space to charge, release to shoot at the goal
- **Pass:** X, or click anywhere on the pitch to pass that way (click near the opponent's goal to shoot there)
- **Pause:** P · **Restart:** R · **Kick off:** Enter or click

Goals, saves, tackles, keeper dives, and a roaring crowd (synthesized whistle, kicks, and goal cheers via WebAudio — no audio files). The match ends at full-time (03:00) with the result and a rematch prompt.

## Screenshots

Staged from the game's own code (`game/index.html?shot=start|play|goal|end&seed=1`):

1. `1-title.jpg` — title screen over a live demo match
2. `2-play.jpg` — mid-match, Senja leading 1–0
3. `3-goal.jpg` — GOOOL! celebration with confetti
4. `4-fulltime.jpg` — full-time: Senja FC win 4–1

## Local checks

- Headless self-test (`?test=1`): full AI-vs-AI match reaches full-time, goals scored, no NaN positions, all four staged shots land in their phase — **SELFTEST PASS**.
- AI-vs-AI balance over 10 seeded matches: 3–7 goals per 3-minute match, 16–24 shots, balanced scores.
- `MAKEFUN_OUTPUT_DIR=out node main.ts` writes `game/`, `screenshots/`, and `dossier.json` (all screenshots under the 256 KiB cap).

---

<sub>Entered on [make.fun](https://make.fun/?ref=2behakk4&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
