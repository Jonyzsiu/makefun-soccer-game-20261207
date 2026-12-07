// Riverside Strikers — team AI: positioning, pressing, passing, shooting.
// One clear job: decide where every non-controlled player runs and what the
// AI ball carrier does. The human's team uses the same positioning brain;
// only the controlled player takes keyboard orders instead.

import { PITCH, SHOOT, clamp, distance, goalCenter } from './config.js';

function attackGoal(teamId) {
  return teamId === 'home'
    ? goalCenter({ attackX: PITCH.x + PITCH.width })
    : goalCenter({ attackX: PITCH.x });
}

function ownGoal(teamId) {
  return teamId === 'home'
    ? goalCenter({ attackX: PITCH.x })
    : goalCenter({ attackX: PITCH.x + PITCH.width });
}

// Where a player should stand: its formation spot, shifted toward the ball
// the closer the ball is to its own half, so the team shapes around play.
export function homePosition(player, ball, teamId) {
  const slot = player.formation;
  const flip = teamId === 'home' ? 1 : -1;
  const baseX = PITCH.x + (teamId === 'home' ? slot.x : 1 - slot.x) * PITCH.width;
  const baseY = PITCH.y + slot.y * PITCH.height;
  if (player.role === 'goalkeeper') {
    const goal = ownGoal(teamId);
    const track = clamp(ball.y, goal.top + 30, goal.bottom - 30);
    const out = clamp(distance(ball.x, ball.y, goal.x, goal.y), 0, 150) / 150;
    return {
      x: goal.x + flip * (14 + out * 46),
      // Track the ball's height loosely: a keeper glued to the ball's line
      // covers every central shot, so he holds closer to the middle and a
      // well-placed finish to the far corner beats him.
      y: goal.y + (track - goal.y) * 0.7,
    };
  }
  const pull = 0.34;
  const ballPullX = (ball.x - (PITCH.x + PITCH.width / 2)) * pull;
  const ballPullY = (ball.y - (PITCH.y + PITCH.height / 2)) * pull * 0.7;
  return {
    x: clamp(baseX + ballPullX, PITCH.x + 20, PITCH.x + PITCH.width - 20),
    y: clamp(baseY + ballPullY, PITCH.y + 20, PITCH.y + PITCH.height - 20),
  };
}

function moveToward(player, tx, ty, dt, movePlayer, sprint) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 6) {
    movePlayer(player, 0, 0, dt, false);
    return;
  }
  // Sprint until tackle range: a presser who drops to a walk at 60px never
  // catches a dribbler, so the chase only ends at contact distance.
  movePlayer(player, dx / dist, dy / dist, dt, sprint && dist > 34);
}

function nearestOpponentToBall(players, ball, teamId) {
  let best = null;
  let bestDist = Infinity;
  for (const player of players) {
    if (player.team === teamId) continue;
    const d = distance(player.x, player.y, ball.x, ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return { player: best, dist: bestDist };
}

function bestPassTarget(carrier, teammates) {
  // The teammate furthest upfield who is not tightly marked, preferring
  // one ahead of the carrier; falls back to the nearest teammate.
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    if (mate === carrier) continue;
    const forward = carrier.team === 'home' ? mate.x - carrier.x : carrier.x - mate.x;
    const dist = distance(carrier.x, carrier.y, mate.x, mate.y);
    const score = forward * 1.4 - dist * 0.4;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// What the AI does with the ball: shoot in range, pass when pressed, else
// dribble at the goal. Returns 'shoot' | 'pass' | null.
export function decideCarrierMove(carrier, world, dt, actions) {
  const { ball, players } = world;
  const goal = attackGoal(carrier.team);
  const distGoal = distance(ball.x, ball.y, goal.x, goal.y);
  const press = nearestOpponentToBall(players, ball, carrier.team);
  const pressed = press.player && press.dist < 38;

  // Shoot only when set: a carrier who has just received the ball dribbles
  // first, so shots come from built moves rather than every touch.
  const settled = world.time - (ball.ownerAt ?? -99) >= 0.6;
  if (settled && distGoal < SHOOT.range && carrier.kickTimer <= 0) {
    const power = actions.shootBall(ball, carrier, 0.55 + world.rng.next() * 0.3);
    world.events.push({ type: 'shoot', team: carrier.team, power });
    return 'shoot';
  }
  if (pressed && carrier.kickTimer <= 0) {
    const teammates = players.filter((p) => p.team === carrier.team);
    const target = bestPassTarget(carrier, teammates);
    if (target) {
      actions.passBall(ball, carrier, target);
      world.events.push({ type: 'pass', team: carrier.team });
      return 'pass';
    }
  }
  // Dribble: toward the goal, steering away from the nearest presser.
  let tx = goal.x;
  let ty = goal.y + (ball.y - goal.y) * 0.4;
  if (press.player) {
    const awayX = ball.x - press.player.x;
    const awayY = ball.y - press.player.y;
    const len = Math.hypot(awayX, awayY) || 1;
    tx = ball.x + (awayX / len) * 60 + (goal.x - ball.x) * 0.25;
    ty = ball.y + (awayY / len) * 60;
  }
  const dx = tx - carrier.x;
  const dy = ty - carrier.y;
  const len = Math.hypot(dx, dy) || 1;
  actions.movePlayer(carrier, dx / len, dy / len, dt, false);
  return null;
}

// One AI step for a single player. `controlled` is the human's player (or
// null while the scene autopilot drives everyone).
export function stepAiPlayer(player, world, dt, actions, controlled) {
  const { ball, players } = world;
  if (player === controlled) return;
  if (player.role === 'goalkeeper' && !player.hasBall) {
    const spot = homePosition(player, ball, player.team);
    const goal = ownGoal(player.team);
    // Rush out when a loose ball rolls close to goal, or when an opponent
    // carries it into the box: a keeper who stays on the line gets walked in on.
    const ballNear = distance(ball.x, ball.y, goal.x, goal.y) < 190 && !ball.owner;
    const carrierNear = ball.owner && ball.owner.team !== player.team
      && distance(ball.owner.x, ball.owner.y, goal.x, goal.y) < 200;
    if (ballNear) {
      moveToward(player, ball.x, ball.y, dt, actions.movePlayer, false);
    } else if (carrierNear) {
      // Cut the angle: step out toward a point between the carrier and the
      // goal, never onto the carrier himself — a keeper who charges the ball
      // blocks every shot by standing on its line.
      const rx = ball.owner.x + (goal.x - ball.owner.x) * 0.3;
      const ry = ball.owner.y + (goal.y - ball.owner.y) * 0.3;
      moveToward(player, rx, ry, dt, actions.movePlayer, true);
    } else {
      moveToward(player, spot.x, spot.y, dt, actions.movePlayer, false);
    }
    return;
  }
  if (player.hasBall) {
    decideCarrierMove(player, world, dt, actions);
    return;
  }
  const carrier = ball.owner;
  if (!carrier) {
    // Loose ball: the nearest two of the team chase it, the rest hold shape.
    const mates = players.filter((p) => p.team === player.team && p.role !== 'goalkeeper');
    const sorted = mates.slice().sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y));
    const chaser = sorted[0] === player || sorted[1] === player;
    if (chaser) {
      moveToward(player, ball.x, ball.y, dt, actions.movePlayer, true);
    } else {
      const spot = homePosition(player, ball, player.team);
      moveToward(player, spot.x, spot.y, dt, actions.movePlayer, false);
    }
    return;
  }
  if (carrier.team === player.team) {
    // Teammate has it: make a forward run into space.
    const spot = homePosition(player, ball, player.team);
    const forward = player.team === 'home' ? 70 : -70;
    moveToward(player, spot.x + forward, spot.y, dt, actions.movePlayer, false);
    return;
  }
  // Opponent has it: the nearest two press, the rest drop goal-side.
  const mates = players.filter((p) => p.team === player.team && p.role !== 'goalkeeper');
  const sorted = mates.slice().sort((a, b) => distance(a.x, a.y, carrier.x, carrier.y) - distance(b.x, b.y, carrier.x, carrier.y));
  const presser = sorted[0] === player || sorted[1] === player;
  if (presser) {
    moveToward(player, carrier.x, carrier.y, dt, actions.movePlayer, true);
  } else {
    const goal = ownGoal(player.team);
    const spot = homePosition(player, ball, player.team);
    moveToward(player, (spot.x + goal.x) / 2, (spot.y + goal.y) / 2, dt, actions.movePlayer, false);
  }
}
