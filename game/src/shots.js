// Senja Soccer — staged scenes for the screenshots, plus a headless self-test.
// ?shot=start|play|goal|end&seed=N renders one frozen, deterministic moment of
// the game (the same code path as the live game, only the state is staged).
// ?test=1 runs a full AI-vs-AI match in the page and reports PASS/FAIL into the DOM.
import { createWorld, step, setPhase, resetKickoff } from './world.js';
import { PITCH, MATCH } from './config.js';

// Run `seconds` of AI-vs-AI demo football, synchronously, at 60 steps/second.
export function simulate(world, seconds) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    if (world.phase === 'play') step(world, dt, null);
    else if (world.phase === 'goal' || world.phase === 'halftime') step(world, dt, null);
    else break;
    if (world.phase === 'fulltime') break;
  }
}

export function stageShot(world, shot, seed) {
  if (shot === 'start') {
    setPhase(world, 'title');
    resetKickoff(world, 0);
    return;
  }
  if (shot === 'play') {
    // A live mid-match moment: ~50 seconds of AI football, then freeze in play.
    setPhase(world, 'play');
    simulate(world, 50);
    // If the sim ended mid-celebration, let it finish and resume play.
    for (let i = 0; i < 60 * 8 && world.phase !== 'play' && world.phase !== 'fulltime'; i++) {
      step(world, 1 / 60, null);
    }
    if (world.phase !== 'play') {
      // Full-time (or anything odd): restart a clean mid-match state.
      resetKickoff(world, 0);
      setPhase(world, 'play');
      world.time = 52;
      simulate(world, 8);
    }
    // Nudge the ball into an attacking third for a lively frame if it is stuck
    // deep in its own half.
    if (world.ball.x < PITCH.w * 0.3 && world.ball.owner < 0) {
      world.ball.x = PITCH.w * 0.55;
      world.ball.y = PITCH.h * 0.42;
      world.ball.vx = 220;
      world.ball.vy = 60;
    }
    return;
  }
  if (shot === 'goal') {
    setPhase(world, 'play');
    simulate(world, 34);
    // Force a goal moment for the frame: Senja score, confetti mid-burst.
    if (world.phase !== 'goal') {
      world.score[0] += 1;
      world.goalScorer = 0;
      world.lastEvent = `GOAL! Senja FC ${world.score[0]}-${world.score[1]}`;
      world.events.push(`goal SEN ${world.score[0]}-${world.score[1]} (staged)`);
      world.crowdExcite = 1;
      world.ball.x = PITCH.w + 18;
      world.ball.y = PITCH.h / 2 - 10;
      world.ball.vx = 0;
      world.ball.vy = 0;
      // Confetti burst, already 0.7s into its flight.
      const { spawnConfettiForShot } = shotHelpers;
      spawnConfettiForShot(world, PITCH.w, PITCH.h / 2);
      setPhase(world, 'goal');
      world.phaseTime = 0.7;
    }
    return;
  }
  if (shot === 'end') {
    // Play a whole match out, then show the full-time screen.
    setPhase(world, 'play');
    simulate(world, 400);
    if (world.phase !== 'fulltime') {
      // Deterministic fallback final score if the sim ended oddly.
      world.score = [3, 2];
      world.half = 2;
      world.time = MATCH.halfSeconds;
      setPhase(world, 'fulltime');
    }
    return;
  }
}

const shotHelpers = {
  spawnConfettiForShot(world, x, y) {
    const colors = ['#ffb020', '#ff5a5a', '#4fc3f7', '#a5d6a7', '#fff176', '#ff8a65'];
    for (let i = 0; i < 90; i++) {
      world.particles.push({
        kind: 'confetti',
        x: x + (world.rng() - 0.5) * 160,
        y: y + (world.rng() - 0.5) * 120,
        vx: (world.rng() - 0.5) * 260,
        vy: -80 - world.rng() * 220,
        life: 1.6 + world.rng(),
        max: 2.6,
        size: 4 + world.rng() * 5,
        color: colors[Math.floor(world.rng() * colors.length)],
        rot: world.rng() * Math.PI * 2,
        vr: (world.rng() - 0.5) * 12,
      });
    }
  },
};

// --- headless self-test (?test=1) -------------------------------------------
// Simulates a full match AI-vs-AI plus spot checks, then writes a one-line
// verdict into document.title and #test-output (read via --dump-dom).
export function runSelfTest() {
  const out = [];
  const fail = (msg) => out.push(`FAIL: ${msg}`);
  const ok = (msg) => out.push(`OK: ${msg}`);
  try {
    const w = createWorld(7);
    if (w.players.length !== 10) fail(`expected 10 players, got ${w.players.length}`);
    else ok('10 players (5v5)');
    if (w.ball.owner < 0) fail('kickoff has no ball owner');
    else ok('kickoff owner set');

    setPhase(w, 'play');
    let sawGoal = false;
    let sawShot = false;
    let nanSeen = false;
    const dt = 1 / 60;
    for (let i = 0; i < 60 * 400; i++) {
      step(w, dt, null);
      if (w.events.some((e) => e.startsWith('shoot'))) sawShot = true;
      if (w.events.some((e) => e.startsWith('goal'))) sawGoal = true;
      for (const p of w.players) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) nanSeen = true;
      }
      if (!Number.isFinite(w.ball.x) || !Number.isFinite(w.ball.y)) nanSeen = true;
      if (w.phase === 'fulltime') break;
    }
    if (w.phase !== 'fulltime') fail(`match never reached full-time (phase=${w.phase}, half=${w.half}, time=${w.time.toFixed(1)})`);
    else ok(`full-time reached, final score Senja ${w.score[0]}-${w.score[1]}`);
    if (!sawShot) fail('no shot was ever taken in a full match');
    else ok('shots taken');
    if (!sawGoal) out.push('NOTE: no goal in this seeded match (possible, not a failure)');
    else ok(`goals scored: ${w.events.filter((e) => e.startsWith('goal')).length}`);
    if (nanSeen) fail('NaN in player/ball positions');
    else ok('no NaN positions');
    if (!w.events.includes('halftime')) fail('no half-time event');
    else ok('half-time happened, ends swapped');

    // Ball containment: after a loose-ball spell the ball must stay in play.
    const w2 = createWorld(3);
    setPhase(w2, 'play');
    w2.ball.owner = -1;
    w2.ball.x = 540;
    w2.ball.y = 340;
    w2.ball.vx = 700;
    w2.ball.vy = -260;
    for (let i = 0; i < 60 * 3; i++) step(w2, 1 / 60, null);
    if (w2.ball.x < -60 || w2.ball.x > PITCH.w + 60 || w2.ball.y < -10 || w2.ball.y > PITCH.h + 10) {
      fail(`loose ball escaped the pitch: (${w2.ball.x.toFixed(0)}, ${w2.ball.y.toFixed(0)})`);
    } else ok('loose ball stays in play');

    // Staged shots must not throw and must land in the expected phase.
    for (const shot of ['start', 'play', 'goal', 'end']) {
      const ws = createWorld(1);
      stageShot(ws, shot, 1);
      const want = { start: 'title', play: 'play', goal: 'goal', end: 'fulltime' }[shot];
      if (ws.phase !== want) fail(`shot ${shot}: phase ${ws.phase}, want ${want}`);
      else ok(`shot ${shot} stages as ${want}`);
    }
  } catch (err) {
    fail(`exception: ${err && err.message}`);
  }
  const failed = out.some((l) => l.startsWith('FAIL'));
  const verdict = failed ? 'SELFTEST FAIL' : 'SELFTEST PASS';
  const text = `${verdict} | ${out.join(' | ')}`;
  document.title = text;
  const el = document.getElementById('test-output');
  if (el) el.textContent = text;
  return text;
}
