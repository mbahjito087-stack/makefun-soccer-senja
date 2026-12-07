// Senja Soccer — world: match state, physics, player AI, goals and the clock.
// Pure simulation: no DOM, no canvas here, so the same step() drives the live
// game, the title-screen demo match and the staged screenshot scenes.
import { PITCH, MATCH, PHYSICS, TEAMS, FORMATION, PLAYER_NAMES, NUMBERS } from './config.js';
import { mulberry32, clamp, dist2 } from './random.js';

export function createWorld(seed = 1) {
  const rng = mulberry32(seed);
  const world = {
    rng,
    seed,
    time: 0, // seconds elapsed in the current half
    clock: 0, // monotonic seconds since the match started (both halves)
    possessSince: 0, // clock value when the current ball owner took the ball
    lastOwner: -1,
    half: 1,
    score: [0, 0],
    phase: 'title', // title | play | goal | halftime | fulltime
    phaseTime: 0,
    goalScorer: -1, // team index that just scored
    lastEvent: '',
    ball: { x: PITCH.w / 2, y: PITCH.h / 2, vx: 0, vy: 0, owner: -1, spin: 0 },
    players: [],
    particles: [],
    crowdExcite: 0,
    kickoffTeam: 0,
    shotCharge: 0,
    shotAlert: null, // { team, y, at } — the keeper reads the latest shot
    events: [], // human-readable log for the self-test and debugging
  };
  for (let t = 0; t < 2; t++) {
    for (let i = 0; i < 5; i++) {
      world.players.push(makePlayer(world, t, i));
    }
  }
  resetKickoff(world, 0);
  return world;
}

function makePlayer(world, team, index) {
  const f = FORMATION[index];
  return {
    team,
    index,
    role: f.role,
    name: PLAYER_NAMES[team][index],
    number: NUMBERS[index],
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    hx: 0, // home/formation anchor
    hy: 0,
    dirX: TEAMS[team].attackDir,
    dirY: 0,
    moving: false,
    sprinting: false,
    stealCd: 0,
    kickCd: 0,
    tackleT: 0,
    wobble: world.rng() * Math.PI * 2,
  };
}

// Place both teams in formation for a kickoff. `team` takes the kickoff.
export function resetKickoff(world, team) {
  world.kickoffTeam = team;
  const b = world.ball;
  b.x = PITCH.w / 2;
  b.y = PITCH.h / 2;
  b.vx = 0;
  b.vy = 0;
  b.owner = -1;
  b.spin = 0;
  for (const p of world.players) {
    const f = FORMATION[p.index];
    const dir = TEAMS[p.team].attackDir;
    // Formation x is measured along the attack direction; flip for the team
    // attacking left.
    const fx = dir === 1 ? f.x * PITCH.w : PITCH.w - f.x * PITCH.w;
    const fy = f.y * PITCH.h;
    // The kickoff team's forward starts on the ball; everyone else stands off.
    if (p.team === team && p.role === 'FW') {
      p.x = PITCH.w / 2 - dir * 24;
      p.y = PITCH.h / 2 + 10;
    } else if (p.team === team && p.role === 'MF') {
      p.x = PITCH.w / 2 - dir * 60;
      p.y = PITCH.h / 2 - 40;
    } else {
      p.x = fx;
      p.y = fy;
    }
    p.hx = fx;
    p.hy = fy;
    p.vx = 0;
    p.vy = 0;
    p.dirX = dir;
    p.dirY = 0;
    p.stealCd = 0;
    p.kickCd = 0;
  }
  // The kickoff forward starts with the ball.
  const fw = world.players.find((p) => p.team === team && p.role === 'FW');
  b.owner = world.players.indexOf(fw);
}

function teamOf(world, i) {
  return world.players[i].team;
}

function goalX(team) {
  // The goal a team attacks: team 0 attacks right (x = PITCH.w), team 1 left.
  return TEAMS[team].attackDir === 1 ? PITCH.w : 0;
}

function ownGoalX(team) {
  return TEAMS[team].attackDir === 1 ? 0 : PITCH.w;
}

// --- main step ---------------------------------------------------------------

// `control` is the human input for this frame (or null for AI-only demo):
// { mx, my, sprint, shoot, shootReleased, pass, passX, passY, clickX, clickY, click }
// `dt` is seconds. Runs the clock, players, ball and phase transitions.
export function step(world, dt, control) {
  world.phaseTime += dt;
  world.clock += dt;
  updateParticles(world, dt);
  world.crowdExcite = Math.max(0, world.crowdExcite - dt * 0.25);

  if (world.phase === 'goal') {
    // Ball keeps rolling in the net during the celebration, players idle-cheer.
    stepBall(world, dt);
    idlePlayers(world, dt);
    if (world.phaseTime >= MATCH.goalCelebrateSeconds) {
      resetKickoff(world, 1 - world.goalScorer);
      setPhase(world, 'play');
    }
    return;
  }
  if (world.phase === 'halftime') {
    idlePlayers(world, dt);
    if (world.phaseTime >= MATCH.halftimeSeconds) {
      // Swap ends, reset the clock, second half kicks off.
      for (const t of TEAMS) t.attackDir *= -1;
      world.half = 2;
      world.time = 0;
      resetKickoff(world, 1);
      setPhase(world, 'play');
    }
    return;
  }
  if (world.phase !== 'play') {
    // Title screen: a live AI-vs-AI demo match runs behind the menu.
    stepPlayers(world, dt, null, true);
    stepBall(world, dt);
    checkGoal(world);
    return;
  }

  world.time += dt;
  const human = control && control.active ? control : null;

  stepPlayers(world, dt, human, false);
  stepBall(world, dt);
  // Track possession changes so the AI cannot shoot the instant it traps a
  // rebound — it must control the ball first.
  if (world.ball.owner !== world.lastOwner) {
    world.possessSince = world.clock;
    world.lastOwner = world.ball.owner;
  }
  const goal = checkGoal(world);
  if (goal) return; // phase switched to 'goal'

  if (world.time >= MATCH.halfSeconds) {
    if (world.half === 1) {
      setPhase(world, 'halftime');
      world.lastEvent = 'Half-time';
      world.events.push('halftime');
    } else {
      setPhase(world, 'fulltime');
      world.lastEvent = 'Full-time';
      world.events.push('fulltime');
      world.time = MATCH.halfSeconds;
    }
  }
}

export function setPhase(world, phase) {
  world.phase = phase;
  world.phaseTime = 0;
}

function idlePlayers(world, dt) {
  for (const p of world.players) {
    // Little celebration bounce for the scoring team, drift back otherwise.
    const celebrating = world.phase === 'goal' && p.team === world.goalScorer;
    p.vx *= 0.9;
    p.vy *= 0.9;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.wobble += dt * (celebrating ? 14 : 2);
    p.y += Math.sin(p.wobble) * (celebrating ? 0.9 : 0.1);
    p.x = clamp(p.x, 20, PITCH.w - 20);
    p.y = clamp(p.y, 20, PITCH.h - 20);
  }
}

// --- players -----------------------------------------------------------------

function controlledIndex(world) {
  // The human controls the outfield player nearest the ball (goalkeeper is
  // always AI). Recomputed every frame so control switches naturally.
  const b = world.ball;
  let best = -1;
  let bestD = Infinity;
  world.players.forEach((p, i) => {
    if (p.team !== 0 || p.role === 'GK') return;
    const d = dist2(p.x, p.y, b.x, b.y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

export function getControlled(world) {
  return world.phase === 'play' ? controlledIndex(world) : -1;
}

function stepPlayers(world, dt, control, demo) {
  const humanIdx = !demo && control ? controlledIndex(world) : -1;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    p.stealCd = Math.max(0, p.stealCd - dt);
    p.kickCd = Math.max(0, p.kickCd - dt);
    if (i === humanIdx) {
      stepHuman(world, p, dt, control);
    } else {
      stepAI(world, p, dt, demo);
    }
    // Integrate and keep players inside the pitch (goalkeepers may step into
    // the goal mouth a little).
    p.x = clamp(p.x + p.vx * dt, 14, PITCH.w - 14);
    p.y = clamp(p.y + p.vy * dt, 14, PITCH.h - 14);
    p.moving = Math.hypot(p.vx, p.vy) > 30;
    if (p.moving) {
      const s = Math.hypot(p.vx, p.vy);
      p.dirX = p.vx / s;
      p.dirY = p.vy / s;
    }
    // Soft separation so players never stack on one spot.
    for (let j = 0; j < world.players.length; j++) {
      if (j === i) continue;
      const q = world.players[j];
      const dx = p.x - q.x;
      const dy = p.y - q.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.01 && d2 < 30 * 30) {
        const d = Math.sqrt(d2);
        const push = ((30 - d) / d) * 0.5;
        p.x += dx * push * 0.4;
        p.y += dy * push * 0.4;
      }
    }
  }
  // Steals: a defender must stay on the ball carrier's heels for a beat
  // (a tackle) instead of an instant touch taking the ball — otherwise nobody
  // can ever dribble into shooting range.
  const b = world.ball;
  if (b.owner >= 0) {
    const owner = world.players[b.owner];
    const ballSpeed = Math.hypot(b.vx, b.vy);
    for (let i = 0; i < world.players.length; i++) {
      const p = world.players[i];
      if (p.team === owner.team || p.stealCd > 0) continue;
      const d2 = dist2(p.x, p.y, b.x, b.y);
      if (d2 < 30 * 30 && ballSpeed < 520) {
        p.tackleT = (p.tackleT || 0) + dt;
        if (p.tackleT > 0.5) {
          b.owner = i;
          p.stealCd = PHYSICS.stealCooldown;
          owner.stealCd = PHYSICS.stealCooldown;
          p.tackleT = 0;
          spawnPuff(world, b.x, b.y, 4);
          break;
        }
      } else {
        p.tackleT = Math.max(0, (p.tackleT || 0) - dt * 2);
      }
    }
  }
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    p.vx *= 0.85;
    p.vy *= 0.85;
    return;
  }
  const want = Math.min(speed, (d / dt) * 0.5 + 60);
  const ax = (dx / d) * PHYSICS.playerAccel;
  const ay = (dy / d) * PHYSICS.playerAccel;
  p.vx += ax * dt;
  p.vy += ay * dt;
  const s = Math.hypot(p.vx, p.vy);
  if (s > want) {
    p.vx = (p.vx / s) * want;
    p.vy = (p.vy / s) * want;
  }
}

function stepHuman(world, p, dt, c) {
  const sprint = !!c.sprint;
  const speed = sprint ? PHYSICS.sprintSpeed : PHYSICS.playerSpeed;
  p.sprinting = sprint && (c.mx !== 0 || c.my !== 0);
  const len = Math.hypot(c.mx, c.my);
  if (len > 0.01) {
    const nx = c.mx / len;
    const ny = c.my / len;
    p.vx += nx * PHYSICS.playerAccel * dt;
    p.vy += ny * PHYSICS.playerAccel * dt;
    const s = Math.hypot(p.vx, p.vy);
    if (s > speed) {
      p.vx = (p.vx / s) * speed;
      p.vy = (p.vy / s) * speed;
    }
  } else {
    p.vx *= Math.exp(-8 * dt);
    p.vy *= Math.exp(-8 * dt);
  }

  const b = world.ball;
  const isOwner = b.owner === world.players.indexOf(p);
  if (!isOwner) return;

  // Hold Space to charge a shot; release to shoot at the goal.
  if (c.shoot) {
    world.shotCharge = Math.min(PHYSICS.shotChargeMax, world.shotCharge + dt);
  } else if (world.shotCharge > 0.05) {
    shootAt(world, p, goalX(p.team), PITCH.h / 2, 0.45 + (world.shotCharge / PHYSICS.shotChargeMax) * 0.55);
    world.shotCharge = 0;
  }
  // X or mouse click: pass to a teammate (towards the click when given).
  if (c.pass) {
    passBall(world, p, c.passX, c.passY);
  }
  if (c.click) {
    // Clicking near the opponent's goal shoots; anywhere else passes that way.
    const gx = goalX(p.team);
    const nearGoal = Math.abs(c.clickX - gx) < 260;
    if (nearGoal) shootAt(world, p, c.clickX, c.clickY, 0.9);
    else passBall(world, p, c.clickX, c.clickY);
  }
}

function stepAI(world, p, dt, demo) {
  const b = world.ball;
  const myIdx = world.players.indexOf(p);
  const isOwner = b.owner === myIdx;
  const myTeamHasBall = b.owner >= 0 && teamOf(world, b.owner) === p.team;
  const gx = goalX(p.team);
  const ox = ownGoalX(p.team);
  const speed = PHYSICS.playerSpeed * (p.role === 'GK' ? 0.9 : 1);

  if (p.role === 'GK') {
    // Guard the goal line, tracking the ball. Only a slow ball is worth
    // rushing out for — chasing a fast ball leaves the goal open behind him.
    const guardX = ox + (TEAMS[p.team].attackDir === 1 ? 26 : -26);
    const ballSpeed = Math.hypot(b.vx, b.vy);
    const ballClose = Math.abs(b.x - ox) < 190 && ballSpeed < 200;
    if (ballClose && b.owner < 0) moveToward(p, b.x, b.y, speed * 1.05, dt);
    else if (world.shotAlert && world.shotAlert.team === p.team && world.clock - world.shotAlert.at < 0.45) {
      // Read the shot: dive towards where it is heading.
      moveToward(p, guardX, clamp(world.shotAlert.y, PITCH.h / 2 - 75, PITCH.h / 2 + 75), speed * 1.55, dt);
    } else {
      const ty = clamp(b.y, PITCH.h / 2 - 70, PITCH.h / 2 + 70);
      moveToward(p, guardX, ty, speed, dt);
    }
    if (isOwner) {
      // Goalkeeper clears upfield after a short hold.
      p.kickCd -= dt;
      if (p.kickCd <= -0.9) {
        passBall(world, p, PITCH.w / 2 + TEAMS[p.team].attackDir * 150, PITCH.h / 2);
        p.kickCd = 0;
      }
    }
    return;
  }

  if (isOwner) {
    // Dribble upfield at a sprint when there is space; shoot when in range,
    // pass when pressured. A fresh trap needs a beat of control first.
    const distGoal = Math.abs(gx - b.x);
    const pressure = nearestOpponentDist(world, p);
    const settled = world.clock - world.possessSince > 1.0;
    if (settled && distGoal < 280 && Math.abs(b.y - PITCH.h / 2) < 210 && p.kickCd <= 0) {
      // Aim for the corners, away from the keeper; one shot in five is
      // mishit wide.
      const side = world.rng() < 0.5 ? -1 : 1;
      const mishit = world.rng() < 0.2;
      const aimY = mishit
        ? PITCH.h / 2 + side * (95 + world.rng() * 30)
        : PITCH.h / 2 + side * (52 + world.rng() * 24);
      shootAt(world, p, gx, aimY, 0.85 + world.rng() * 0.15);
      p.kickCd = 0.8;
      return;
    }
    if (pressure < 55 && p.kickCd <= 0) {
      passBall(world, p);
      p.kickCd = 0.9;
      return;
    }
    const tx = gx - TEAMS[p.team].attackDir * 40;
    const ty = PITCH.h / 2 + (p.index % 2 === 0 ? -70 : 70) * (b.y > PITCH.h / 2 ? -1 : 1);
    moveToward(p, tx, clamp(ty, 60, PITCH.h - 60), speed * 1.12, dt);
    return;
  }

  if (myTeamHasBall) {
    // Support: push upfield into space, stay onside-ish of the ball.
    const dir = TEAMS[p.team].attackDir;
    const tx = clamp(p.hx + (b.x - PITCH.w / 2) * 0.45 + dir * 60, 40, PITCH.w - 40);
    const ty = clamp(p.hy + (b.y - PITCH.h / 2) * 0.3, 40, PITCH.h - 40);
    moveToward(p, tx, ty, speed * 0.85, dt);
    return;
  }

  // Defending: the nearest outfield player presses the ball, the rest hold a
  // goal-side shape between the ball and their own goal.
  let nearest = true;
  for (const q of world.players) {
    if (q.team !== p.team || q.role === 'GK' || q === p) continue;
    if (dist2(q.x, q.y, b.x, b.y) < dist2(p.x, p.y, b.x, b.y)) {
      nearest = false;
      break;
    }
  }
  if (nearest) {
    const lead = 0.12;
    moveToward(p, b.x + b.vx * lead, b.y + b.vy * lead, speed * 1.02, dt);
  } else {
    const dir = TEAMS[p.team].attackDir;
    const tx = clamp(p.hx + (b.x - PITCH.w / 2) * 0.35 - dir * 30, 40, PITCH.w - 40);
    const ty = clamp(p.hy + (b.y - PITCH.h / 2) * 0.35, 40, PITCH.h - 40);
    moveToward(p, tx, ty, speed * 0.8, dt);
  }
}

function nearestOpponentDist(world, p) {
  let best = Infinity;
  for (const q of world.players) {
    if (q.team === p.team) continue;
    best = Math.min(best, Math.hypot(q.x - p.x, q.y - p.y));
  }
  return best;
}

// --- ball ----------------------------------------------------------------------

function shootAt(world, p, tx, ty, power) {
  const b = world.ball;
  const dx = tx - b.x;
  const dy = ty - b.y;
  const d = Math.hypot(dx, dy) || 1;
  const sp = PHYSICS.shootPower * power;
  b.vx = (dx / d) * sp;
  b.vy = (dy / d) * sp;
  b.spin = (world.rng() - 0.5) * 14;
  b.owner = -1;
  p.kickCd = 0.5;
  // The defending keeper reads the shot's line.
  world.shotAlert = { team: 1 - p.team, y: ty, at: world.clock };
  spawnPuff(world, b.x, b.y, 6);
  world.events.push(`shoot ${TEAMS[p.team].short} power=${power.toFixed(2)}`);
}

function passBall(world, p, tx, ty) {
  const b = world.ball;
  // Pick the best teammate: most forward and open, or towards the given point.
  let best = null;
  let bestScore = -Infinity;
  for (const q of world.players) {
    if (q.team !== p.team || q === p || q.role === 'GK') continue;
    let s;
    if (tx !== undefined) {
      s = -Math.hypot(q.x - tx, q.y - ty) + (q.x - p.x) * TEAMS[p.team].attackDir * 0.2;
    } else {
      const forward = (q.x - p.x) * TEAMS[p.team].attackDir;
      const openness = nearestOpponentDist(world, q);
      s = forward * 1.4 + openness - Math.hypot(q.x - p.x, q.y - p.y) * 0.4;
    }
    if (s > bestScore) {
      bestScore = s;
      best = q;
    }
  }
  if (!best) return;
  const lead = 0.28;
  const dx = best.x + best.vx * lead - b.x;
  const dy = best.y + best.vy * lead - b.y;
  const d = Math.hypot(dx, dy) || 1;
  const sp = Math.min(720, Math.max(420, d * 2.8));
  b.vx = (dx / d) * sp;
  b.vy = (dy / d) * sp;
  b.owner = -1;
  p.kickCd = 0.35;
  spawnPuff(world, b.x, b.y, 3);
}

function stepBall(world, dt) {
  const b = world.ball;
  if (b.owner >= 0) {
    // Dribble: the ball rides just ahead of its owner.
    const o = world.players[b.owner];
    const tx = o.x + o.dirX * PHYSICS.dribbleDistance;
    const ty = o.y + o.dirY * PHYSICS.dribbleDistance;
    b.vx = (tx - b.x) * 14;
    b.vy = (ty - b.y) * 14;
    b.x = tx;
    b.y = ty;
    b.spin += Math.hypot(o.vx, o.vy) * dt * 0.02;
    return;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const damp = Math.exp(-PHYSICS.ballFriction * dt);
  b.vx *= damp;
  b.vy *= damp;
  b.spin += Math.hypot(b.vx, b.vy) * dt * 0.004;
  if (Math.hypot(b.vx, b.vy) < 8) {
    b.vx = 0;
    b.vy = 0;
  }

  const inMouth = b.y > PITCH.h / 2 - PITCH.goalHalf && b.y < PITCH.h / 2 + PITCH.goalHalf;
  // Top and bottom walls always bounce.
  if (b.y < PHYSICS.ballRadius) {
    b.y = PHYSICS.ballRadius;
    b.vy = Math.abs(b.vy) * 0.72;
  } else if (b.y > PITCH.h - PHYSICS.ballRadius) {
    b.y = PITCH.h - PHYSICS.ballRadius;
    b.vy = -Math.abs(b.vy) * 0.72;
  }
  // Goal-line walls, except inside the mouth (where a goal or the net is).
  if (!inMouth) {
    if (b.x < PHYSICS.ballRadius) {
      b.x = PHYSICS.ballRadius;
      b.vx = Math.abs(b.vx) * 0.72;
    } else if (b.x > PITCH.w - PHYSICS.ballRadius) {
      b.x = PITCH.w - PHYSICS.ballRadius;
      b.vx = -Math.abs(b.vx) * 0.72;
    }
  }
  // Goal posts: two small circles at each mouth edge.
  for (const gx of [0, PITCH.w]) {
    for (const py of [PITCH.h / 2 - PITCH.goalHalf, PITCH.h / 2 + PITCH.goalHalf]) {
      const dx = b.x - gx;
      const dy = b.y - py;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < PHYSICS.ballRadius + 5) {
        const nx = dx / d;
        const ny = dy / d;
        const dot = b.vx * nx + b.vy * ny;
        if (dot < 0) {
          b.vx -= 2 * dot * nx;
          b.vy -= 2 * dot * ny;
          b.vx *= 0.8;
          b.vy *= 0.8;
        }
        b.x = gx + nx * (PHYSICS.ballRadius + 5);
        b.y = py + ny * (PHYSICS.ballRadius + 5);
      }
    }
  }
  // Goalkeeper save: a fast ball into the keeper's reach is parried away
  // instead of flying through him.
  const ballSpeedNow = Math.hypot(b.vx, b.vy);
  if (ballSpeedNow > 430) {
    for (const p of world.players) {
      if (p.role !== 'GK') continue;
      const gx = ownGoalX(p.team);
      const headingAtGoal = (gx === 0 && b.vx < 0) || (gx === PITCH.w && b.vx > 0);
      if (!headingAtGoal) continue;
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      if (d < PHYSICS.playerRadius + PHYSICS.ballRadius + 6) {
        // Parry it clear: back out and towards a wing, not at the shooter's feet.
        b.vx = -b.vx * 0.55 + (b.x - p.x) * 2;
        b.vy = b.vy * 0.5 + (b.y > PITCH.h / 2 ? 1 : -1) * (160 + world.rng() * 160);
        b.x = p.x + (b.x - p.x || 1) * 1.6;
        world.events.push(`save ${TEAMS[p.team].short} GK ${p.name}`);
        spawnPuff(world, b.x, b.y, 8);
        break;
      }
    }
  }
  // Loose-ball pickup: a slow ball near a player is trapped.
  if (Math.hypot(b.vx, b.vy) < 380) {
    for (let i = 0; i < world.players.length; i++) {
      const p = world.players[i];
      if (p.stealCd > 0) continue;
      if (dist2(p.x, p.y, b.x, b.y) < 22 * 22) {
        b.owner = i;
        break;
      }
    }
  }
}

function checkGoal(world) {
  const b = world.ball;
  const inMouth = b.y > PITCH.h / 2 - PITCH.goalHalf && b.y < PITCH.h / 2 + PITCH.goalHalf;
  if (!inMouth || b.owner >= 0) return false;
  if (b.x < -PHYSICS.ballRadius) {
    return onGoal(world, 1); // ball crossed the left line: team 1 (attacking left) scores
  }
  if (b.x > PITCH.w + PHYSICS.ballRadius) {
    return onGoal(world, 0);
  }
  return false;
}

function onGoal(world, scoringTeam) {
  const b = world.ball;
  world.score[scoringTeam] += 1;
  world.goalScorer = scoringTeam;
  world.lastEvent = `GOAL! ${TEAMS[scoringTeam].name} ${world.score[0]}-${world.score[1]}`;
  world.events.push(`goal ${TEAMS[scoringTeam].short} ${world.score[0]}-${world.score[1]} @${world.time.toFixed(1)}s half ${world.half}`);
  world.crowdExcite = 1;
  // Confetti burst over the goal that was scored in.
  const gx = scoringTeam === 0 ? PITCH.w : 0;
  spawnConfetti(world, gx, PITCH.h / 2, 90);
  spawnPuff(world, b.x, b.y, 10);
  // Net catch: stop the ball just inside the goal.
  b.vx *= 0.1;
  b.vy *= 0.1;
  b.x = clamp(b.x, -PITCH.goalDepth + 12, PITCH.w + PITCH.goalDepth - 12);
  setPhase(world, 'goal');
  return true;
}

// --- particles -------------------------------------------------------------------

function spawnPuff(world, x, y, n) {
  for (let i = 0; i < n; i++) {
    world.particles.push({
      kind: 'puff',
      x,
      y,
      vx: (world.rng() - 0.5) * 120,
      vy: (world.rng() - 0.5) * 120 - 30,
      life: 0.5,
      max: 0.5,
      size: 3 + world.rng() * 4,
    });
  }
}

function spawnConfetti(world, x, y, n) {
  const colors = ['#ffb020', '#ff5a5a', '#4fc3f7', '#a5d6a7', '#fff176', '#ff8a65'];
  for (let i = 0; i < n; i++) {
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
}

function updateParticles(world, dt) {
  for (const pt of world.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.kind === 'confetti') {
      pt.vy += 320 * dt;
      pt.rot += pt.vr * dt;
    } else {
      pt.vx *= 0.92;
      pt.vy *= 0.92;
    }
  }
  world.particles = world.particles.filter((pt) => pt.life > 0);
}

// --- helpers for the UI ------------------------------------------------------------

export function clockText(world) {
  const total = world.half === 1 ? world.time : MATCH.halfSeconds + world.time;
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function halfText(world) {
  if (world.phase === 'halftime') return 'HALF-TIME';
  if (world.phase === 'fulltime') return 'FULL-TIME';
  return world.half === 1 ? '1ST HALF' : '2ND HALF';
}

export function resultText(world) {
  if (world.score[0] > world.score[1]) return 'SENJA FC WIN!';
  if (world.score[1] > world.score[0]) return 'BIRU FC WIN!';
  return 'DRAW!';
}
