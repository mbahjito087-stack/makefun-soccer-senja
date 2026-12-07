// Senja Soccer — boot and main loop. Owns the canvas, the clock, the phase
// machine around the world simulation, and the screenshot/self-test hooks.
import { createWorld, step, setPhase, resetKickoff, getControlled } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { render, computeView, toWorld } from './render.js';
import { stageShot, runSelfTest } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1) || 1;
const shot = params.get('shot');
const isTest = params.get('test') === '1';

const world = createWorld(seed);
const audio = createAudio();
const ui = { now: 0, controlled: -1, paused: false, dpr: 1 };
let view = null;

function cssSize() {
  return { w: canvas.clientWidth || window.innerWidth, h: canvas.clientHeight || window.innerHeight };
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  ui.dpr = dpr;
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  const { w, h } = cssSize();
  view = computeView(w, h);
}
window.addEventListener('resize', resize);
resize();

const input = createInput(canvas, (sx, sy) => toWorld(view, sx, sy));
let lastGoalCount = 0;
let lastShotCharge = 0;

function startMatch() {
  audio.unlock();
  audio.click();
  input.active = true;
  world.score = [0, 0];
  world.half = 1;
  world.time = 0;
  world.events = [];
  resetKickoff(world, 0);
  setPhase(world, 'play');
  audio.whistle(true);
}

function restartMatch() {
  startMatch();
}

if (isTest) {
  // Headless self-test: run it once, paint one frame, report into the DOM.
  const verdict = runSelfTest();
  document.getElementById('status').textContent = verdict;
  render(ctx, canvas, world, ui);
} else if (shot) {
  // Staged screenshot scene: deterministic, frozen at a good moment.
  stageShot(world, shot, seed);
  ui.controlled = getControlled(world);
  ui.now = 12.34; // fixed "now" so crowd shimmer and pulses are reproducible
  render(ctx, canvas, world, ui);
  document.getElementById('status').textContent = `shot=${shot} phase=${world.phase} score=${world.score[0]}-${world.score[1]} clock=${world.time.toFixed(1)}`;
  // Keep one live frame going so confetti settles the same way every run; the
  // screenshot is taken after the virtual-time budget, so this is stable.
  let frames = 0;
  (function settle() {
    if (frames++ < 30) {
      ui.now += 1 / 60;
      render(ctx, canvas, world, ui);
      requestAnimationFrame(settle);
    }
  })();
} else {
  // Live game.
  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    ui.now = now / 1000;
    const c = input.consume();

    if (c.startPressed && (world.phase === 'title' || world.phase === 'fulltime')) {
      audio.unlock();
      startMatch();
    }
    if (c.restartPressed && world.phase !== 'title') {
      restartMatch();
    }
    if (c.pausePressed && world.phase === 'play') {
      ui.paused = !ui.paused;
    }

    if (!ui.paused) {
      // Sound cues on transitions the loop can see.
      const goals = world.score[0] + world.score[1];
      if (goals > lastGoalCount) {
        audio.goalCheer();
        audio.whistle(false);
        lastGoalCount = goals;
      }
      if (world.shotCharge > 0.05 && lastShotCharge <= 0.05) {
        // Charging started; nothing to play yet.
      }
      if (c.shootReleased && world.shotCharge > 0.05) {
        audio.kick(world.shotCharge / 0.9);
      }
      lastShotCharge = world.shotCharge;
      if (world.phase === 'halftime' && world.phaseTime < dt) audio.whistle(true);
      if (world.phase === 'fulltime' && world.phaseTime < dt) audio.whistle(true);

      const control = world.phase === 'play' && input.active ? { ...c, active: true } : null;
      step(world, dt, control);
    }
    ui.controlled = getControlled(world);
    render(ctx, canvas, world, ui);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
