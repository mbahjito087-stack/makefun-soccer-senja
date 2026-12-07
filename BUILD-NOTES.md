# Senja Soccer — build notes (builder session, 7 Des 2026 ~23:05–23:40 WIB)

## Game
**Senja Soccer** — 5-a-side sunset derby, Senja FC (orange) vs Biru FC (blue).
Canvas 2D, no libraries, no network, static files under `game/`.
- Pitch with mowing stripes, boxes, arcs, goals with nets, corner flags; dusk
  sky, low sun, floodlight glows, stands with 1,500 crowd dots that jump on goals.
- Full match: 2 × 90-second halves, live scoreboard + clock + half label,
  kickoffs, half-time (ends swap), full-time result screen, restart (R/click).
- Controls: WASD/arrows move, Shift sprint, hold Space to charge a shot,
  X or mouse click to pass (click near the goal shoots there), P pause.
  Human controls the Senja outfielder nearest the ball (ring + arrow marker).
- AI: pressing defenders, support runs, dribble/shoot/pass decisions, keeper
  who holds his line, rushes slow balls, dives to read shots, parries clear.
- Synthesized WebAudio: kicks, referee whistle, goal cheer. No audio files.
- Title screen runs a live AI-vs-AI demo match behind the menu.

## Files
- `main.ts` — kit-pattern program: copies `game/` + `screenshots/` to
  `/output` (`MAKEFUN_OUTPUT_DIR` outside the grader) and writes `dossier.json`
  via `vendor/makefun-game.ts` (copied from the kit, unchanged, sha256 verified).
- `game/src/`: `config.js`, `random.js` (seeded RNG), `world.js` (simulation),
  `input.js`, `audio.js`, `render.js`, `shots.js` (staged shots + self-test),
  `main.js` (boot/loop). `game/index.html` only loads local ES modules.
- `screenshots/`: 4 real renders, 1280×480 JPEG, 65–88 KiB each (cap 256 KiB),
  staged via `?shot=start|play|goal|end&seed=1` (see `shots.json`).
- `serve.ts` (kit dev server), `LICENSE` (MIT, from kit), `README.md`.

## Verification (all local, headless Chromium 140)
- Self-test `?test=1`: **SELFTEST PASS** — 10 players, kickoff owner, full-time
  reached (Senja 1–4), shots taken, 5 goals, no NaN, half-time + end swap,
  loose ball stays in play, all 4 staged shots land in their phase.
- Balance, 10 seeded AI-vs-AI full matches: 3–7 goals per 3-min match,
  16–24 shots, balanced scores (no blowouts).
- Human-input test (Node, scripted): move +211 units, Space charge 0.50 then
  release fires a shot (604 u/s), click pass goes toward the click.
- `main.ts` runs clean (exit 0); two runs produce byte-identical `/output`
  (deterministic, 885 KiB total). No console errors; no `http(s)://` refs in `game/`.
- No grade-local exists for this bounty (RULES.txt: "the server grades every
  entry") — the checks above are the local equivalent.

## Bugs found & fixed during the build
1. `PITCH.ballRadius` does not exist (radius lives in `PHYSICS`) — every
   wall/goal check compared against `NaN` and never fired: 0 goals in 10
   matches and the ball could roll out of the pitch. Fixed to `PHYSICS.ballRadius`.
2. Instant steals made dribbling impossible (2–3 shots/match) — replaced with a
   0.5 s tackle timer; passes sped up; AI shoots from 280 units, aims corners.
3. Keeper rushed out at fast balls and lost the chase — rush now only for slow
   balls (<200 u/s); he holds the line, dives to read shots, parries clear.
4. Headless viewport is 393 px for a 480 px window — screenshots taken with
   `--window-size=1280,567` (viewport 480) and cropped to 1280×480.
5. HUD clock sat outside the scoreboard bar — moved inside it (bar widened to 640).

## Handoff to parent
- Do NOT push/submit from this session — repo creation, push, About, bundle and
  submit are the parent's job. Local commit only (see `git log`).
- Suggested repo name: `makefun-soccer-senja` (README badges already use it).
- Kit: `~/workspace/makefun/kits/best-soccer-game-20261207-1600-kit/`.
- Deadline: 8 Des 23:00 WIB; blind round cutoffs 04:00 / 10:00 / 16:00 WIB.
