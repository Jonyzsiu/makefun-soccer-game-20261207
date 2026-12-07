// Riverside Strikers — pitch, teams and tuning constants.
// One clear job: every number the rest of the game agrees on lives here.

export const VIEW = { width: 1280, height: 720 };

// The pitch, in canvas pixels. Goals sit on the left and right ends.
export const PITCH = {
  x: 110,
  y: 96,
  width: 1060,
  height: 528,
  goalDepth: 34,
  goalMouth: 190,
  lineWidth: 3,
};

export const MATCH_SECONDS = 120;
export const GOAL_CELEBRATION_SECONDS = 2.8;
export const KICKOFF_PAUSE_SECONDS = 0.9;

export const BALL = {
  radius: 8,
  friction: 0.35, // velocity lost per second while rolling
  maxSpeed: 640,
  dribbleGap: 20, // how far ahead of its carrier the ball sits
  stopSpeed: 6,
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 172,
  sprintSpeed: 238,
  dribbleSpeed: 158,
  sprintDrain: 20, // stamina per second while sprinting
  sprintRegen: 22, // stamina per second while not sprinting
  tackleCooldown: 1.4,
  kickCooldown: 0.35,
};

export const SHOOT = {
  minPower: 300,
  maxPower: 620,
  chargeSeconds: 0.7, // holding Space charges the shot up to this long
  range: 300, // AI shoots inside this distance to goal
};

export const PASS = {
  speed: 420,
  leadSeconds: 0.35, // pass leads a running receiver by this much
};

export const TEAMS = {
  home: {
    id: 'home',
    name: 'Riverside Blues',
    short: 'BLU',
    kit: '#2563eb',
    kitTrim: '#dbeafe',
    attackX: PITCH.x + PITCH.width, // attacks the right-hand goal
  },
  away: {
    id: 'away',
    name: 'Harbor Reds',
    short: 'RED',
    kit: '#dc2626',
    kitTrim: '#fee2e2',
    attackX: PITCH.x, // attacks the left-hand goal
  },
};

// 5-a-side formations: [x, y] as fractions of the pitch (0..1 across, 0..1 down),
// measured from the team's own goal, so the same table works for both sides.
export const FORMATION = [
  { role: 'goalkeeper', x: 0.05, y: 0.5 },
  { role: 'defender', x: 0.28, y: 0.24 },
  { role: 'defender', x: 0.28, y: 0.76 },
  { role: 'midfielder', x: 0.55, y: 0.5 },
  { role: 'striker', x: 0.76, y: 0.5 },
];

export const TEAM_SIZE = FORMATION.length;

export function goalCenter(team) {
  const mouth = PITCH.goalMouth;
  return {
    x: team.attackX,
    y: PITCH.y + PITCH.height / 2,
    top: PITCH.y + (PITCH.height - mouth) / 2,
    bottom: PITCH.y + (PITCH.height + mouth) / 2,
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}
