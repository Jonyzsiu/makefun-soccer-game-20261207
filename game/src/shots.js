// Riverside Strikers — the screenshot scenes behind ?shot=start|play|goal|end.
// One clear job: stage a real match state for each screenshot. Each scene
// plays the real rules forward from a fresh world for a fixed time, steered
// by a simple autopilot on the human's side, so the frame is what a short
// game really looks like and the same seed always gives the same frame.

import { PHASE_FULLTIME, PHASE_GOAL, PHASE_PLAY, startMatch, stepWorld, forceGoal } from './world.js';
import { distance } from './config.js';

const STEP = 1 / 60;
const PLAY_SECONDS = 24;
const GOAL_LIMIT_SECONDS = 120;
const END_LIMIT_SECONDS = 300;

/** What the autopilot wants the controlled player to do this step. */
function autopilotInput(world) {
  const ball = world.ball;
  const me = world.controlled;
  const state = {
    moveX: 0, moveY: 0, sprint: false,
    shootHeld: false, shootPressed: false, passPressed: false,
    pausePressed: false, mutePressed: false, confirmPressed: false, click: null,
  };
  if (!me || world.phase !== PHASE_PLAY) return { state };
  if (me.hasBall) {
    // Run at the goal down the far channel, not straight at the keeper:
    // a diagonal approach opens the far corner to shoot at.
    const goal = { x: me.team === 'home' ? 1170 : 110, y: ball.y <= 360 ? 470 : 250 };
    const distGoal = distance(ball.x, ball.y, goal.x, 360);
    let nearestFoe = Infinity;
    for (const p of world.players) {
      if (p.team === me.team) continue;
      nearestFoe = Math.min(nearestFoe, distance(me.x, me.y, p.x, p.y));
    }
    if (distGoal < 260) {
      // Release to shoot with a charged shot.
      state.shootReleased = true;
      state.shootHeld = true;
    } else if (nearestFoe < 38) {
      state.passPressed = true;
    }
    const dx = goal.x - me.x;
    const dy = goal.y - me.y;
    const len = Math.hypot(dx, dy) || 1;
    state.moveX = dx / len;
    state.moveY = dy / len;
    state.sprint = distGoal > 200;
  } else {
    // Chase the ball, or the loose ball's landing spot.
    const dx = ball.x - me.x;
    const dy = ball.y - me.y;
    const len = Math.hypot(dx, dy) || 1;
    state.moveX = dx / len;
    state.moveY = dy / len;
    state.sprint = len > 90;
  }
  return { state };
}

function simulate(world, seconds, stopAt) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    // The autopilot's shots carry a 0.7 charge, as a human holding Space would.
    stepWorld(world, autopilotInput(world), STEP, 0.7);
    if (stopAt && stopAt(world)) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name
 * is start) and return the charge meter to draw (0 outside a shot).
 */
export function stageShot(name, world) {
  if (name === 'play') {
    startMatch(world);
    simulate(world, PLAY_SECONDS);
    return { charge: 0 };
  }
  if (name === 'goal') {
    startMatch(world);
    const scored = simulate(world, GOAL_LIMIT_SECONDS, (w) => w.phase === PHASE_GOAL);
    if (!scored) forceGoal(world, 'home');
    // Let the celebration run a beat so the banner and crowd are mid-cheer.
    simulate(world, 0.4);
    return { charge: 0 };
  }
  if (name === 'end') {
    startMatch(world);
    simulate(world, END_LIMIT_SECONDS, (w) => w.phase === PHASE_FULLTIME);
    if (world.phase !== PHASE_FULLTIME) {
      // Extremely defensive: a match that never ended still gets its
      // full-time frame by draining the clock directly.
      world.clock = 0;
      world.phase = PHASE_FULLTIME;
    }
    return { charge: 0 };
  }
  // 'start' (and anything unknown): the title screen over kickoff formation.
  return { charge: 0 };
}
