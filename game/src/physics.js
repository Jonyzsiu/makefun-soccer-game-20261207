// Riverside Strikers — movement, dribbling, kicking and collisions.
// One clear job: the physics step. Pure functions over the world state,
// so the match can be simulated headlessly for the screenshot scenes.

import { BALL, PITCH, PLAYER, SHOOT, PASS, clamp, distance, goalCenter } from './config.js';

export function makePlayer(team, index, formation, seedOffset) {
  return {
    team: team.id,
    index,
    role: formation.role,
    formation,
    number: index + 1,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    faceX: team.id === 'home' ? 1 : -1,
    faceY: 0,
    stamina: 100,
    tackleTimer: 0,
    kickTimer: 0,
    hasBall: false,
    seedOffset,
  };
}

export function placeFormation(players, team, kickoffTeam) {
  // Formation fractions are measured from the team's own goal; flip x for
  // the away side so both teams line up facing each other.
  players.forEach((player) => {
    const slot = player.formation;
    const fx = team.id === 'home' ? slot.x : 1 - slot.x;
    player.x = PITCH.x + fx * PITCH.width;
    player.y = PITCH.y + slot.y * PITCH.height;
    player.vx = 0;
    player.vy = 0;
    player.stamina = 100;
    player.hasBall = false;
    player.faceX = team.id === 'home' ? 1 : -1;
    player.faceY = 0;
  });
  void kickoffTeam;
}

export function movePlayer(player, dx, dy, dt, sprinting) {
  const speed = player.hasBall
    ? PLAYER.dribbleSpeed
    : sprinting && player.stamina > 1
      ? PLAYER.sprintSpeed
      : PLAYER.walkSpeed;
  const len = Math.hypot(dx, dy);
  if (len > 0.001) {
    const nx = dx / len;
    const ny = dy / len;
    player.vx = nx * speed;
    player.vy = ny * speed;
    player.faceX = nx;
    player.faceY = ny;
  } else {
    player.vx = 0;
    player.vy = 0;
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  if (sprinting && len > 0.001) {
    player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
  } else {
    player.stamina = Math.min(100, player.stamina + PLAYER.sprintRegen * dt);
  }
  if (player.tackleTimer > 0) player.tackleTimer -= dt;
  if (player.kickTimer > 0) player.kickTimer -= dt;
  keepPlayerOnPitch(player);
}

export function keepPlayerOnPitch(player) {
  const m = PLAYER.radius;
  player.x = clamp(player.x, PITCH.x - PITCH.goalDepth + m, PITCH.x + PITCH.width + PITCH.goalDepth - m);
  player.y = clamp(player.y, PITCH.y + m, PITCH.y + PITCH.height - m);
}

export function separatePlayers(players) {
  // Cheap pairwise push-apart so players never stack on one spot.
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2;
      if (dist > 0.001 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        keepPlayerOnPitch(a);
        keepPlayerOnPitch(b);
      }
    }
  }
}

export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const decay = Math.max(0, 1 - BALL.friction * dt);
  ball.vx *= decay;
  ball.vy *= decay;
  if (Math.hypot(ball.vx, ball.vy) < BALL.stopSpeed) {
    ball.vx = 0;
    ball.vy = 0;
  }
  // Rolling trail for the renderer.
  ball.trail.unshift({ x: ball.x, y: ball.y });
  if (ball.trail.length > 14) ball.trail.pop();
}

// Keep the ball inside the pitch, except through a goal mouth. Returns
// 'goal-home' | 'goal-away' | 'out-side' | 'out-end' | null.
export function bounceBall(ball, onBounce) {
  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.height;
  const left = PITCH.x;
  const right = PITCH.x + PITCH.width;
  const goal = goalCenter({ attackX: right });
  const inMouth = ball.y > goal.top && ball.y < goal.bottom;

  if (ball.y < top + BALL.radius) {
    ball.y = top + BALL.radius;
    ball.vy = Math.abs(ball.vy);
    if (onBounce) onBounce();
    return 'out-side';
  }
  if (ball.y > bottom - BALL.radius) {
    ball.y = bottom - BALL.radius;
    ball.vy = -Math.abs(ball.vy);
    if (onBounce) onBounce();
    return 'out-side';
  }
  if (ball.x < left - PITCH.goalDepth) return 'goal-away';
  if (ball.x > right + PITCH.goalDepth) return 'goal-home';
  if (ball.x < left + BALL.radius && !inMouth) {
    ball.x = left + BALL.radius;
    ball.vx = Math.abs(ball.vx);
    if (onBounce) onBounce();
    return 'out-end';
  }
  if (ball.x > right - BALL.radius && !inMouth) {
    ball.x = right - BALL.radius;
    ball.vx = -Math.abs(ball.vx);
    if (onBounce) onBounce();
    return 'out-end';
  }
  return null;
}

export function nearestPlayer(players, x, y, teamId) {
  let best = null;
  let bestDist = Infinity;
  for (const player of players) {
    if (teamId && player.team !== teamId) continue;
    const d = distance(player.x, player.y, x, y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

// The ball sticks to its carrier, a step ahead in the direction faced.
export function dribble(ball, carrier) {
  ball.x = carrier.x + carrier.faceX * BALL.dribbleGap;
  ball.y = carrier.y + carrier.faceY * BALL.dribbleGap;
  ball.vx = carrier.vx * 0.9;
  ball.vy = carrier.vy * 0.9;
}

export function shootBall(ball, carrier, charge) {
  const team = carrier.team === 'home' ? { attackX: PITCH.x + PITCH.width } : { attackX: PITCH.x };
  const goal = goalCenter(team);
  // Aim at the goal mouth, nudged by the direction the shooter faces so a
  // player running wide can pick a corner instead of the centre. A
  // deterministic wobble from the ball's spot means long shots sometimes
  // miss the frame entirely instead of always finding the keeper's hands.
  const aimY = clamp(
    goal.y + carrier.faceY * 55 + Math.sin(ball.x * 0.13 + ball.y * 0.29) * 30,
    goal.top + 6,
    goal.bottom - 6,
  );
  const dx = goal.x - ball.x;
  const dy = aimY - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  const power = SHOOT.minPower + (SHOOT.maxPower - SHOOT.minPower) * clamp(charge, 0, 1);
  ball.vx = (dx / len) * power;
  ball.vy = (dy / len) * power;
  carrier.kickTimer = PLAYER.kickCooldown;
  carrier.hasBall = false;
  ball.owner = null;
  ball.lastKicker = carrier;
  ball.kickX = ball.x;
  ball.kickY = ball.y;
  return power / SHOOT.maxPower;
}

export function passBall(ball, carrier, receiver) {
  const leadX = receiver.x + receiver.vx * PASS.leadSeconds;
  const leadY = receiver.y + receiver.vy * PASS.leadSeconds;
  const dx = leadX - ball.x;
  const dy = leadY - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  const dist = Math.min(len, 520);
  ball.vx = (dx / len) * (PASS.speed * (0.7 + 0.5 * (dist / 520)));
  ball.vy = (dy / len) * (PASS.speed * (0.7 + 0.5 * (dist / 520)));
  carrier.kickTimer = PLAYER.kickCooldown;
  carrier.hasBall = false;
  ball.owner = null;
  ball.intended = receiver;
  ball.lastKicker = carrier;
  ball.kickX = ball.x;
  ball.kickY = ball.y;
}

// A defender close to the carrier with a live tackle wins the ball.
export function tryTackle(defender, carrier, ball) {
  if (defender.tackleTimer > 0 || carrier.kickTimer > 0) return false;
  if (distance(defender.x, defender.y, carrier.x, carrier.y) > PLAYER.radius * 2 + 6) return false;
  defender.tackleTimer = PLAYER.tackleCooldown;
  carrier.hasBall = false;
  ball.owner = defender;
  defender.hasBall = true;
  ball.vx = defender.vx * 0.5;
  ball.vy = defender.vy * 0.5;
  return true;
}

// A loose ball is trapped by the first player who reaches it. A driven
// shot is too hot to trap: it must be saved or it goes in.
export function trapBall(ball, players) {
  if (ball.owner) return ball.owner;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 320) return null; // too hot to trap; let it run
  // The player who just kicked it cannot trap it again until it has
  // travelled clear of the kick spot, or a shot would die at his feet.
  const nearKickSpot = ball.lastKicker
    && distance(ball.x, ball.y, ball.kickX ?? ball.x, ball.kickY ?? ball.y) < 50;
  const sorted = players.slice().sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y));
  const near = sorted.find((p) => !(nearKickSpot && p === ball.lastKicker));
  if (near && distance(near.x, near.y, ball.x, ball.y) < PLAYER.radius + BALL.radius + 4) {
    ball.owner = near;
    near.hasBall = true;
    ball.intended = null;
    ball.vx = 0;
    ball.vy = 0;
    return near;
  }
  return null;
}
