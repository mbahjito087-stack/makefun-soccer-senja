// Senja Soccer — canvas rendering: dusk stadium, striped pitch, goals with nets,
// players, ball, particles, HUD scoreboard and all screen overlays. Pure canvas 2D,
// no images, no fonts from the network (system font stack only).
import { PITCH, TEAMS, COLORS, PHYSICS } from './config.js';
import { mulberry32, clamp } from './random.js';
import { clockText, halfText, resultText } from './world.js';

const MARGIN_X = 95; // room for the goals and the side stands
const MARGIN_Y = 62; // room for the top/bottom stands

// Crowd dots are generated once per seed and cached.
const crowdCache = new Map();
function crowdFor(seed) {
  if (crowdCache.has(seed)) return crowdCache.get(seed);
  const rng = mulberry32(seed * 7919 + 13);
  const dots = [];
  const palette = ['#ffd9a0', '#ff8a80', '#90caf9', '#fff176', '#f5f5f5', '#ce93d8', '#a5d6a7', '#ffccbc'];
  for (let i = 0; i < 1500; i++) {
    const top = rng() < 0.5;
    dots.push({
      x: rng() * (PITCH.w + MARGIN_X * 2),
      y: top ? rng() * (MARGIN_Y - 14) + 4 : PITCH.h + MARGIN_Y + 12 + rng() * (MARGIN_Y - 18),
      c: palette[Math.floor(rng() * palette.length)],
      r: 1.6 + rng() * 2.2,
      ph: rng() * Math.PI * 2,
      sp: 2 + rng() * 4,
    });
  }
  crowdCache.set(seed, dots);
  return dots;
}

export function computeView(cw, ch) {
  const sceneW = PITCH.w + MARGIN_X * 2;
  const sceneH = PITCH.h + MARGIN_Y * 2;
  const scale = Math.min(cw / sceneW, ch / sceneH);
  const ox = (cw - sceneW * scale) / 2;
  const oy = (ch - sceneH * scale) / 2;
  return { scale, ox, oy };
}

export function toWorld(view, sx, sy) {
  return {
    x: (sx - view.ox) / view.scale - MARGIN_X,
    y: (sy - view.oy) / view.scale - MARGIN_Y,
  };
}

export function render(ctx, canvas, world, ui) {
  // Layout in CSS pixels; the context is scaled by devicePixelRatio so text
  // and lines stay sharp on hidpi screens (and in headless screenshots).
  const dpr = ui.dpr || 1;
  const cw = canvas.width / dpr;
  const ch = canvas.height / dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const view = computeView(cw, ch);
  const t = ui.now;
  ctx.clearRect(0, 0, cw, ch);
  drawSky(ctx, cw, ch, view, t);
  ctx.save();
  ctx.translate(view.ox, view.oy);
  ctx.scale(view.scale, view.scale);
  ctx.translate(MARGIN_X, MARGIN_Y);
  drawStands(ctx, world, t);
  drawPitch(ctx, t);
  drawGoals(ctx);
  drawParticles(ctx, world);
  drawPlayers(ctx, world, ui, t);
  drawBall(ctx, world, t);
  ctx.restore();
  drawHud(ctx, cw, ch, world, ui);
  drawOverlays(ctx, cw, ch, world, ui, t);
}

function drawSky(ctx, cw, ch, view, t) {
  const g = ctx.createLinearGradient(0, 0, 0, ch);
  g.addColorStop(0, COLORS.skyTop);
  g.addColorStop(0.55, COLORS.skyMid);
  g.addColorStop(1, COLORS.skyHorizon);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cw, ch);
  // Low sun on the horizon.
  const sunX = cw * 0.82;
  const sunY = ch * 0.62;
  const sg = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
  sg.addColorStop(0, 'rgba(255, 214, 130, 0.95)');
  sg.addColorStop(0.25, 'rgba(255, 140, 66, 0.55)');
  sg.addColorStop(1, 'rgba(255, 122, 60, 0)');
  ctx.fillStyle = sg;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = '#ffe6b0';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
  ctx.fill();
  // Floodlight glows at the four corners of the scene.
  const sceneW = (PITCH.w + MARGIN_X * 2) * view.scale;
  const sceneH = (PITCH.h + MARGIN_Y * 2) * view.scale;
  const corners = [
    [view.ox + 30, view.oy + 8],
    [view.ox + sceneW - 30, view.oy + 8],
    [view.ox + 30, view.oy + sceneH - 8],
    [view.ox + sceneW - 30, view.oy + sceneH - 8],
  ];
  for (const [x, y] of corners) {
    const lg = ctx.createRadialGradient(x, y, 2, x, y, 120);
    lg.addColorStop(0, 'rgba(255, 250, 220, 0.5)');
    lg.addColorStop(1, 'rgba(255, 250, 220, 0)');
    ctx.fillStyle = lg;
    ctx.fillRect(x - 120, y - 120, 240, 240);
  }
}

function drawStands(ctx, world, t) {
  // Stand bands above and below the pitch, with the crowd inside them.
  ctx.fillStyle = COLORS.stand;
  ctx.fillRect(-MARGIN_X, -MARGIN_Y, PITCH.w + MARGIN_X * 2, MARGIN_Y - 8);
  ctx.fillRect(-MARGIN_X, PITCH.h + 8, PITCH.w + MARGIN_X * 2, MARGIN_Y - 8);
  ctx.fillStyle = COLORS.standRoof;
  ctx.fillRect(-MARGIN_X, -MARGIN_Y, PITCH.w + MARGIN_X * 2, 10);
  ctx.fillRect(-MARGIN_X, PITCH.h + MARGIN_Y - 10, PITCH.w + MARGIN_X * 2, 10);
  // Side stands.
  ctx.fillStyle = COLORS.stand;
  ctx.fillRect(-MARGIN_X, 0, MARGIN_X - 8, PITCH.h);
  ctx.fillRect(PITCH.w + 8, 0, MARGIN_X - 8, PITCH.h);
  // Crowd dots, jumping with excitement after a goal.
  const dots = crowdFor(world.seed);
  const jump = world.crowdExcite;
  for (const d of dots) {
    const dy = jump > 0 ? -Math.abs(Math.sin(t * d.sp + d.ph)) * 7 * jump : 0;
    ctx.fillStyle = d.c;
    ctx.globalAlpha = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 0.7 + d.ph));
    ctx.beginPath();
    ctx.arc(d.x - MARGIN_X, d.y - MARGIN_Y, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Advertising boards along the touchlines.
  const boards = ['SENJA COLA', 'MAKE.FUN', 'BOLA SENJA', 'KICK OFF!', 'USDC CUP'];
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 5; i++) {
    const x = (i + 0.5) * (PITCH.w / 5);
    board(ctx, x, -14, boards[i], '#0e7490');
    board(ctx, x, PITCH.h + 14, boards[(i + 2) % boards.length], '#9d174d');
  }
}

function board(ctx, x, y, text, bg) {
  ctx.fillStyle = bg;
  ctx.fillRect(x - 62, y - 9, 124, 18);
  ctx.fillStyle = '#fff';
  ctx.fillText(text, x, y + 0.5);
}

function drawPitch(ctx, t) {
  // Mowing stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? COLORS.grassA : COLORS.grassB;
    ctx.fillRect((PITCH.w / stripes) * i, 0, PITCH.w / stripes + 1, PITCH.h);
  }
  // Subtle light sweep from the floodlights.
  const lg = ctx.createRadialGradient(PITCH.w / 2, PITCH.h / 2, 60, PITCH.w / 2, PITCH.h / 2, 620);
  lg.addColorStop(0, 'rgba(255,255,220,0.10)');
  lg.addColorStop(1, 'rgba(255,255,220,0)');
  ctx.fillStyle = lg;
  ctx.fillRect(0, 0, PITCH.w, PITCH.h);

  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = PITCH.lineWidth;
  ctx.fillStyle = COLORS.line;
  // Boundary.
  ctx.strokeRect(0, 0, PITCH.w, PITCH.h);
  // Halfway line and centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(PITCH.w / 2, 0);
  ctx.lineTo(PITCH.w / 2, PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.w / 2, PITCH.h / 2, 92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.w / 2, PITCH.h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes, arcs and spots, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 150), PITCH.h / 2 - 190, 150, 380);
    ctx.strokeRect(Math.min(x0, x0 + dir * 62), PITCH.h / 2 - 110, 62, 220);
    ctx.beginPath();
    ctx.arc(x0 + dir * 110, PITCH.h / 2, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc.
    ctx.beginPath();
    ctx.arc(x0 + dir * 110, PITCH.h / 2, 92, side === 0 ? -Math.PI / 3 : Math.PI * 0.66, side === 0 ? Math.PI / 3 : Math.PI * 1.33);
    ctx.stroke();
    // Corner arcs.
    for (const cy of [0, PITCH.h]) {
      ctx.beginPath();
      ctx.arc(x0, cy, 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  for (const side of [0, 1]) {
    const gx = side === 0 ? 0 : PITCH.w;
    const dir = side === 0 ? -1 : 1;
    const y0 = PITCH.h / 2 - PITCH.goalHalf;
    const y1 = PITCH.h / 2 + PITCH.goalHalf;
    // Net: translucent box behind the line.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(gx, gx + dir * PITCH.goalDepth), y0, PITCH.goalDepth, y1 - y0);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const x = gx + dir * (PITCH.goalDepth * i) / 6;
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y1);
      ctx.stroke();
    }
    for (let i = 1; i < 8; i++) {
      const y = y0 + ((y1 - y0) * i) / 8;
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx + dir * PITCH.goalDepth, y);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, y0);
    ctx.lineTo(gx + dir * PITCH.goalDepth, y0);
    ctx.lineTo(gx + dir * PITCH.goalDepth, y1);
    ctx.lineTo(gx, y1);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const py of [y0, y1]) {
      ctx.beginPath();
      ctx.arc(gx, py, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlayers(ctx, world, ui, t) {
  const controlled = ui.controlled;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    const team = TEAMS[p.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x + 3, p.y + 5, PHYSICS.playerRadius + 2, (PHYSICS.playerRadius + 2) * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled-player ring.
    if (i === controlled && world.phase === 'play') {
      const pulse = 1 + 0.12 * Math.sin(t * 6);
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, (PHYSICS.playerRadius + 7) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      // Little arrow above the controlled player.
      const ay = p.y - PHYSICS.playerRadius - 12 + Math.sin(t * 5) * 2;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, ay + 7);
      ctx.lineTo(p.x - 6, ay - 3);
      ctx.lineTo(p.x + 6, ay - 3);
      ctx.closePath();
      ctx.fill();
    }
    // Jersey.
    ctx.fillStyle = team.jersey;
    ctx.strokeStyle = team.jerseyDark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PHYSICS.playerRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Trim ring.
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PHYSICS.playerRadius - 4, 0, Math.PI * 2);
    ctx.stroke();
    // Head, offset towards the facing direction.
    ctx.fillStyle = team.skin[p.index % team.skin.length];
    ctx.beginPath();
    ctx.arc(p.x + p.dirX * 5, p.y + p.dirY * 5, 6.5, 0, Math.PI * 2);
    ctx.fill();
    // Shirt number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + 0.5);
  }
}

function drawBall(ctx, world, t) {
  const b = world.ball;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(b.x + 3, b.y + 5, PHYSICS.ballRadius + 1, (PHYSICS.ballRadius + 1) * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#263238';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(b.x, b.y, PHYSICS.ballRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Spinning pentagon dots.
  ctx.fillStyle = '#263238';
  for (let i = 0; i < 5; i++) {
    const a = b.spin + (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * 5.5, b.y + Math.sin(a) * 5.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles(ctx, world) {
  for (const pt of world.particles) {
    const alpha = clamp(pt.life / pt.max, 0, 1);
    if (pt.kind === 'confetti') {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = pt.color;
      ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2);
      ctx.restore();
    } else {
      ctx.globalAlpha = alpha * 0.5;
      ctx.fillStyle = '#e8f5e9';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (1 + (1 - alpha)), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, cw, ch, world, ui) {
  const w = 640;
  const h = 54;
  const x = (cw - w) / 2;
  const y = 10;
  ctx.fillStyle = COLORS.hudBg;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,176,32,0.6)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 12);
  ctx.stroke();
  ctx.textBaseline = 'middle';
  // Team names + score.
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillStyle = '#ffb020';
  ctx.textAlign = 'right';
  ctx.fillText('SENJA', x + 118, y + h / 2 + 1);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`${world.score[0]}  -  ${world.score[1]}`, x + w / 2, y + h / 2 + 1);
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillStyle = '#7db4ff';
  ctx.textAlign = 'left';
  ctx.fillText('BIRU', x + w - 178, y + h / 2 + 1);
  // Clock + half, right-aligned inside the bar.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(clockText(world), x + w - 16, y + h / 2 - 9);
  ctx.fillStyle = '#ffb020';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(halfText(world), x + w - 16, y + h / 2 + 11);
  // Shot power bar while charging.
  if (world.shotCharge > 0.01 && world.phase === 'play') {
    const bw = 220;
    const bx = (cw - bw) / 2;
    const by = ch - 34;
    ctx.fillStyle = 'rgba(12,10,24,0.8)';
    roundRect(ctx, bx - 8, by - 8, bw + 16, 22, 8);
    ctx.fill();
    ctx.fillStyle = '#263238';
    roundRect(ctx, bx, by - 2, bw, 10, 5);
    ctx.fill();
    const frac = world.shotCharge / 0.9;
    ctx.fillStyle = frac < 0.6 ? '#ffca28' : '#ff5722';
    roundRect(ctx, bx, by - 2, bw * frac, 10, 5);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHOT POWER — release SPACE', cw / 2, by - 14);
  }
  // Controls hint, bottom-left (fades after the match starts).
  if (world.phase === 'title' || world.time < 6) {
    ctx.fillStyle = 'rgba(12,10,24,0.72)';
    const hint = 'WASD / Arrows move · SPACE hold to shoot · X / Click to pass · SHIFT sprint · P pause';
    ctx.font = '13px system-ui, sans-serif';
    const tw = ctx.measureText(hint).width;
    roundRect(ctx, 12, ch - 30, tw + 20, 22, 8);
    ctx.fill();
    ctx.fillStyle = '#e8eaf6';
    ctx.textAlign = 'left';
    ctx.fillText(hint, 22, ch - 19);
  }
}

function drawOverlays(ctx, cw, ch, world, ui, t) {
  if (world.phase === 'title') drawTitle(ctx, cw, ch, world, t);
  else if (world.phase === 'goal') drawGoalBanner(ctx, cw, ch, world, t);
  else if (world.phase === 'halftime') drawCenterCard(ctx, cw, ch, 'HALF-TIME', `Senja ${world.score[0]} – ${world.score[1]} Biru`, 'Second half kicks off soon…');
  else if (world.phase === 'fulltime') drawFullTime(ctx, cw, ch, world);
  else if (ui.paused) drawCenterCard(ctx, cw, ch, 'PAUSED', 'Take a breather', 'Press P to resume · R to restart');
}

function dim(ctx, cw, ch, alpha) {
  ctx.fillStyle = `rgba(8, 6, 20, ${alpha})`;
  ctx.fillRect(0, 0, cw, ch);
}

function drawTitle(ctx, cw, ch, world, t) {
  dim(ctx, cw, ch, 0.45);
  const cx = cw / 2;
  const cy = ch * 0.42;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb020';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('★  A SUNSET DERBY UNDER THE LIGHTS  ★', cx, cy - 108);
  // Big title with a warm glow.
  ctx.save();
  ctx.shadowColor = '#ff7a1a';
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText('SENJA SOCCER', cx, cy - 52);
  ctx.restore();
  ctx.fillStyle = '#ffe0b2';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Senja FC  vs  Biru FC  ·  5-a-side  ·  2 × 90 seconds', cx, cy - 16);
  const pulse = 0.65 + 0.35 * Math.sin(t * 4);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('▶  Press ENTER or click to kick off', cx, cy + 30);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#cfd8dc';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Move: WASD / Arrows   ·   Shoot: hold SPACE   ·   Pass: X or click   ·   Sprint: SHIFT', cx, cy + 62);
  ctx.fillText('You control the Senja player nearest the ball — the ring shows who.', cx, cy + 84);
}

function drawGoalBanner(ctx, cw, ch, world, t) {
  const cx = cw / 2;
  const cy = ch * 0.36;
  const team = TEAMS[world.goalScorer];
  const scale = 1 + 0.12 * Math.sin(Math.min(world.phaseTime * 6, Math.PI));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.shadowColor = team.jersey;
  ctx.shadowBlur = 30;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 72px system-ui, sans-serif';
  ctx.fillText('GOOOL!', 0, 0);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.fillStyle = team.jersey;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`${team.name} scores!`, cx, cy + 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`Senja ${world.score[0]}  –  ${world.score[1]} Biru`, cx, cy + 86);
}

function drawCenterCard(ctx, cw, ch, title, line1, line2) {
  dim(ctx, cw, ch, 0.45);
  const cx = cw / 2;
  const cy = ch / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillText(title, cx, cy - 20);
  ctx.fillStyle = '#ffe0b2';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(line1, cx, cy + 24);
  ctx.fillStyle = '#cfd8dc';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(line2, cx, cy + 54);
}

function drawFullTime(ctx, cw, ch, world) {
  dim(ctx, cw, ch, 0.55);
  const cx = cw / 2;
  const cy = ch * 0.44;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb020';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('★  FULL-TIME  ★', cx, cy - 96);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 56px system-ui, sans-serif';
  ctx.fillText(resultText(world), cx, cy - 36);
  ctx.fillStyle = '#ffe0b2';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`Senja FC  ${world.score[0]}  –  ${world.score[1]}  Biru FC`, cx, cy + 12);
  ctx.fillStyle = '#cfd8dc';
  ctx.font = '16px system-ui, sans-serif';
  const verdict =
    world.score[0] > world.score[1]
      ? 'The sunset belongs to Senja tonight.'
      : world.score[1] > world.score[0]
        ? 'Biru take the derby. Demand a rematch!'
        : 'Honours even under the lights.';
  ctx.fillText(verdict, cx, cy + 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press R or click to play again', cx, cy + 84);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
