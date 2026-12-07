// Senja Soccer — configuration: pitch, teams, match rules, visuals.
// All values are in pitch units (the pitch is 1080 x 680); rendering scales them.
export const PITCH = {
  w: 1080,
  h: 680,
  goalDepth: 46,
  goalHalf: 82, // half-height of the goal mouth
  lineWidth: 3,
};

export const MATCH = {
  halfSeconds: 90, // two 90-second halves = a 3-minute match
  goalCelebrateSeconds: 3.0,
  halftimeSeconds: 5.0,
  kickoffCountdownSeconds: 0, // kickoff is instant
};

export const PHYSICS = {
  playerRadius: 15,
  playerSpeed: 235, // units per second
  sprintSpeed: 315,
  playerAccel: 1800,
  ballRadius: 9,
  ballFriction: 1.15, // exponential damping per second while rolling
  ballMaxSpeed: 980,
  dribbleDistance: 26, // ball sits this far ahead of its owner
  stealDistance: 24,
  stealCooldown: 0.45,
  shootPower: 880,
  passPower: 560,
  shotChargeMax: 0.9, // seconds of hold for a full-power shot
};

// Two original clubs. Senja FC (sunset orange) attacks left-to-right in half 1;
// Biru FC (deep blue) attacks right-to-left. They swap ends at half-time.
export const TEAMS = [
  {
    id: 'senja',
    name: 'Senja FC',
    short: 'SEN',
    jersey: '#ff7a1a',
    jerseyDark: '#c85a00',
    trim: '#fff3e0',
    shorts: '#20242e',
    skin: ['#f2c79b', '#c98d5f', '#8a5a33', '#f0c08a'],
    attackDir: 1, // +1 attacks the right-hand goal
  },
  {
    id: 'biru',
    name: 'Biru FC',
    short: 'BIR',
    jersey: '#2f6df6',
    jerseyDark: '#1d49b8',
    trim: '#dbeafe',
    shorts: '#101828',
    skin: ['#f2c79b', '#c98d5f', '#8a5a33', '#e8b88a'],
    attackDir: -1,
  },
];

// Formation anchors, as fractions of the pitch (x along attack direction,
// y across). 5-a-side: goalkeeper, two defenders, a midfielder, a forward.
export const FORMATION = [
  { role: 'GK', x: 0.055, y: 0.5 },
  { role: 'DF', x: 0.22, y: 0.28 },
  { role: 'DF', x: 0.22, y: 0.72 },
  { role: 'MF', x: 0.42, y: 0.5 },
  { role: 'FW', x: 0.6, y: 0.5 },
];

export const PLAYER_NAMES = [
  ['Raka', 'Dimas', 'Bima', 'Arka', 'Fajar'],
  ['Nara', 'Tegar', 'Yuda', 'Seno', 'Lukman'],
];

export const NUMBERS = [1, 4, 5, 8, 9];

// Dusk-stadium palette (the "senja" look): orange horizon, violet sky.
export const COLORS = {
  skyTop: '#241447',
  skyMid: '#6b2d6e',
  skyHorizon: '#ff7a3c',
  stand: '#1c1530',
  standRoof: '#120d20',
  grassA: '#3f9e4d',
  grassB: '#379144',
  line: 'rgba(255,255,255,0.92)',
  hudBg: 'rgba(12,10,24,0.82)',
  hudText: '#ffffff',
  accent: '#ffb020',
};
