// Riverside Strikers — the match itself: phases, score, clock, restarts.
// One clear job: own the state machine. It takes one fixed step at a time
// and answers with the events that step caused, so the game loop (and the
// screenshot scenes) just feed it inputs and play its events.

import {
  BALL, FORMATION, GOAL_CELEBRATION_SECONDS, KICKOFF_PAUSE_SECONDS,
  MATCH_SECONDS, PITCH, PLAYER, TEAMS, TEAM_SIZE, clamp, distance,
} from './config.js';
import {
  bounceBall, dribble, makePlayer, movePlayer, nearestPlayer, placeFormation,
  separatePlayers, shootBall, passBall, stepBall, trapBall, tryTackle,
} from './physics.js';
import { stepAiPlayer } from './ai.js';
import { makeRng } from './rng.js';

export const PHASE_TITLE = 'title';
export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

export function createWorld(seed = 20261207) {
  const rng = makeRng(seed);
  const players = [];
  for (const [teamKey, team] of Object.entries(TEAMS)) {
    for (let i = 0; i < TEAM_SIZE; i += 1) {
      players.push(makePlayer(team, i, FORMATION[i], rng.range(0, 1000)));
    }
  }
  const world = {
    rng,
    players,
    ball: {
      x: PITCH.x + PITCH.width / 2,
      y: PITCH.y + PITCH.height / 2,
      vx: 0,
      vy: 0,
      owner: null,
      intended: null,
      lastTouch: 'home',
      trail: [],
    },
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    phase: PHASE_TITLE,
    phaseTimer: 0,
    time: 0, // match time run so far, for the possession shield
    kickoffTeam: 'home',
    controlled: null,
    goalScorer: null,
    lastGoalTeam: null,
    excitement: 0, // crowd energy 0..1, decays over time
    shots: { home: 0, away: 0 },
    events: [],
  };
  placeFormation(players.filter((p) => p.team === 'home'), TEAMS.home);
  placeFormation(players.filter((p) => p.team === 'away'), TEAMS.away);
  world.controlled = nearestPlayer(players, world.ball.x, world.ball.y, 'home');
  return world;
}

function teamPlayers(world, teamId) {
  return world.players.filter((p) => p.team === teamId);
}

function kickoff(world, teamId) {
  placeFormation(teamPlayers(world, 'home'), TEAMS.home);
  placeFormation(teamPlayers(world, 'away'), TEAMS.away);
  const striker = teamPlayers(world, teamId).find((p) => p.role === 'striker');
  // The kickoff taker stands on the centre spot with the ball at his feet,
  // not at his formation spot: the ball must never teleport to a player.
  striker.x = PITCH.x + PITCH.width / 2;
  striker.y = PITCH.y + PITCH.height / 2;
  world.ball.x = PITCH.x + PITCH.width / 2;
  world.ball.y = PITCH.y + PITCH.height / 2;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.trail = [];
  world.ball.owner = striker;
  world.ball.intended = null;
  world.ball.lastTouch = teamId;
  striker.hasBall = true;
  striker.faceX = teamId === 'home' ? 1 : -1;
  striker.faceY = 0;
  world.kickoffTeam = teamId;
  world.phase = PHASE_KICKOFF;
  world.phaseTimer = KICKOFF_PAUSE_SECONDS;
  world.controlled = teamId === 'home' ? striker : nearestPlayer(world.players, world.ball.x, world.ball.y, 'home');
  world.events.push({ type: 'kickoff', team: teamId });
}

export function startMatch(world) {
  world.score = { home: 0, away: 0 };
  world.clock = MATCH_SECONDS;
  world.shots = { home: 0, away: 0 };
  world.lastGoalTeam = null;
  world.goalScorer = null;
  world.excitement = 0.4;
  kickoff(world, 'home');
}

function awardGoal(world, teamId) {
  world.score[teamId] += 1;
  world.lastGoalTeam = teamId;
  world.goalScorer = world.ball.owner;
  world.phase = PHASE_GOAL;
  world.phaseTimer = GOAL_CELEBRATION_SECONDS;
  world.excitement = 1;
  world.ball.owner = null;
  world.events.push({ type: 'goal', team: teamId, score: { ...world.score } });
}

function restartThrowIn(world, side) {
  // side: 'top' | 'bottom'. The team that did not touch it last throws in.
  const teamId = world.ball.lastTouch === 'home' ? 'away' : 'home';
  const thrower = nearestPlayer(teamPlayers(world, teamId), world.ball.x, world.ball.y);
  world.ball.y = side === 'top' ? PITCH.y + BALL.radius + 2 : PITCH.y + PITCH.height - BALL.radius - 2;
  world.ball.x = clamp(world.ball.x, PITCH.x + 30, PITCH.x + PITCH.width - 30);
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.owner = thrower;
  thrower.hasBall = true;
  world.ball.intended = null;
  world.events.push({ type: 'throw-in', team: teamId });
}

function restartGoalKick(world, end) {
  // end: 'left' | 'right'. The defending team's goalkeeper restarts.
  const defending = end === 'left' ? 'home' : 'away';
  const keeper = teamPlayers(world, defending).find((p) => p.role === 'goalkeeper');
  const gx = end === 'left' ? PITCH.x + 70 : PITCH.x + PITCH.width - 70;
  world.ball.x = gx;
  world.ball.y = PITCH.y + PITCH.height / 2;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.owner = keeper;
  keeper.hasBall = true;
  keeper.x = gx;
  keeper.y = PITCH.y + PITCH.height / 2;
  world.ball.intended = null;
  world.events.push({ type: 'goal-kick', team: defending });
}

function updateControlled(world) {
  if (world.phase !== PHASE_PLAY && world.phase !== PHASE_KICKOFF) return;
  const ball = world.ball;
  if (ball.owner && ball.owner.team === 'home') {
    world.controlled = ball.owner;
    return;
  }
  if (ball.owner) return; // opponent has it: keep the closest chaser
  world.controlled = nearestPlayer(teamPlayers(world, 'home'), ball.x, ball.y);
}

function humanTurn(world, input, dt, charge) {
  const player = world.controlled;
  if (!player) return;
  const state = input.state;
  movePlayer(player, state.moveX, state.moveY, dt, state.sprint);
  if (!player.hasBall) return;
  if (state.passPressed && player.kickTimer <= 0) {
    // Click a teammate to pass to them; otherwise pass upfield, or toward
    // the clicked spot on the pitch.
    let receiver = null;
    if (state.click) {
      receiver = nearestPlayer(teamPlayers(world, 'home'), state.click.x, state.click.y);
      if (receiver === player) receiver = null;
    }
    if (!receiver) {
      const mates = teamPlayers(world, 'home').filter((p) => p !== player);
      receiver = mates
        .map((mate) => ({ mate, score: (player.team === 'home' ? mate.x - player.x : player.x - mate.x) - distance(player.x, player.y, mate.x, mate.y) * 0.3 }))
        .sort((a, b) => b.score - a.score)[0].mate;
    }
    passBall(world.ball, player, receiver);
    world.events.push({ type: 'pass', team: 'home' });
    return;
  }
  if (state.shootReleased && player.kickTimer <= 0) {
    // Release Space to shoot: the charge built up while holding decides
    // the power, so a tap is a placed pass-like shot and a hold is a drive.
    const power = shootBall(world.ball, player, charge);
    world.shots.home += 1;
    world.events.push({ type: 'shoot', team: 'home', power });
  }
}

// A driven shot on target is met by the keeper's gloves: parried wide, not
// caught. The keeper only gets there when roughly in the ball's path.
function tryGoalkeeperSave(world) {
  const ball = world.ball;
  if (ball.owner) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 300) return;
  for (const keeper of world.players.filter((p) => p.role === 'goalkeeper')) {
    const goalX = keeper.team === 'home' ? PITCH.x : PITCH.x + PITCH.width;
    const towardGoal = keeper.team === 'home' ? ball.vx < 0 : ball.vx > 0;
    if (!towardGoal) continue;
    if (Math.abs(ball.x - goalX) > 120) continue;
    if (distance(keeper.x, keeper.y, ball.x, ball.y) > PLAYER.radius + BALL.radius + 30) continue;
    // Where the ball will cross the goal line: the keeper only reaches a
    // shot aimed near where he stands. A hard-driven shot gives him no time
    // to get across, so his reach shrinks with the ball's speed; a shot
    // picked for the far corner beats him, however hard he dives.
    const t = (goalX - ball.x) / (ball.vx || 1);
    const yAtLine = ball.y + ball.vy * t;
    const reach = speed > 520 ? 14 : 22;
    if (Math.abs(yAtLine - keeper.y) > reach) continue;
    if (yAtLine < PITCH.y + (PITCH.height - PITCH.goalMouth) / 2
      || yAtLine > PITCH.y + (PITCH.height + PITCH.goalMouth) / 2) continue;
    ball.vx = -ball.vx * 0.55;
    ball.vy = (ball.y - keeper.y) * 6 + (ball.y < PITCH.y + PITCH.height / 2 ? -130 : 130);
    ball.lastTouch = keeper.team;
    world.events.push({ type: 'save', team: keeper.team });
    return;
  }
}

function stepPlay(world, input, dt, chargeSeconds) {
  world.time += dt;
  const actions = { movePlayer, shootBall, passBall };
  humanTurn(world, input, dt, chargeSeconds);
  for (const player of world.players) {
    stepAiPlayer(player, world, dt, actions, world.controlled);
  }
  separatePlayers(world.players);

  const ball = world.ball;
  const prevOwner = ball.owner;
  if (ball.owner) {
    dribble(ball, ball.owner);
    ball.lastTouch = ball.owner.team;
  } else {
    stepBall(ball, dt);
    trapBall(ball, world.players);
    tryGoalkeeperSave(world);
  }
  if (ball.owner && ball.owner !== prevOwner) ball.ownerAt = world.time;
  // A player who has just won the ball gets a brief shield: no instant
  // re-tackle, so possession actually changes hands instead of pinballing.
  const shielded = ball.owner && world.time - (ball.ownerAt ?? -99) < 0.3;
  // Tackles: any opponent touching the carrier can win it.
  if (ball.owner && !shielded) {
    const ownerBeforeTackles = ball.owner;
    let tackled = false;
    for (const player of world.players) {
      if (player.team === ball.owner.team || player === world.controlled) continue;
      if (tryTackle(player, ball.owner, ball)) {
        world.events.push({ type: 'tackle', team: player.team });
        tackled = true;
        break;
      }
    }
    // The controlled player tackles by running into the carrier, but not
    // in the same step another tackle already landed: no instant re-steal.
    const ctrl = world.controlled;
    if (!tackled && ball.owner && ctrl && ball.owner.team !== 'home') {
      if (tryTackle(ctrl, ball.owner, ball)) world.events.push({ type: 'tackle', team: 'home' });
    }
    if (ball.owner && ball.owner !== ownerBeforeTackles) ball.ownerAt = world.time;
  }
  const result = bounceBall(ball, () => world.events.push({ type: 'bounce' }));
  if (result === 'goal-home') awardGoal(world, 'home');
  else if (result === 'goal-away') awardGoal(world, 'away');
  else if (result === 'out-side') restartThrowIn(world, ball.y < PITCH.y + PITCH.height / 2 ? 'top' : 'bottom');
  else if (result === 'out-end') restartGoalKick(world, ball.x < PITCH.x + PITCH.width / 2 ? 'left' : 'right');

  world.clock = Math.max(0, world.clock - dt);
  if (world.clock <= 0 && world.phase === PHASE_PLAY) {
    world.phase = PHASE_FULLTIME;
    world.phaseTimer = 0;
    world.ball.owner = null;
    world.events.push({ type: 'full-time', score: { ...world.score } });
  }
  world.excitement = Math.max(0, world.excitement - dt * 0.12);
  updateControlled(world);
}

// Advance the match one fixed step. `input` is the live input object (or a
// stub with .state for headless simulation); chargeSeconds is how long the
// human has held Space. Returns the events this step caused.
export function stepWorld(world, input, dt, chargeSeconds = 0) {
  world.events = [];
  if (world.phase === PHASE_TITLE) {
    // Idle sway behind the title screen: players hold formation, ball rests.
    return world.events;
  }
  if (world.phase === PHASE_KICKOFF) {
    world.phaseTimer -= dt;
    if (world.phaseTimer <= 0) {
      world.phase = PHASE_PLAY;
      world.events.push({ type: 'whistle', blasts: 1 });
    }
    return world.events;
  }
  if (world.phase === PHASE_GOAL) {
    world.phaseTimer -= dt;
    // Ball rests in the net while the crowd cheers.
    if (world.phaseTimer <= 0) {
      kickoff(world, world.lastGoalTeam === 'home' ? 'away' : 'home');
    }
    return world.events;
  }
  if (world.phase === PHASE_FULLTIME) return world.events;
  stepPlay(world, input, dt, chargeSeconds);
  return world.events;
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// Test / screenshot helper: put the ball in the net for `teamId` and run the
// normal goal flow, so a staged scene shows a real goal celebration.
export function forceGoal(world, teamId) {
  const goalX = teamId === 'home' ? PITCH.x + PITCH.width + 4 : PITCH.x - 4;
  world.ball.x = goalX;
  world.ball.y = PITCH.y + PITCH.height / 2;
  world.ball.vx = 0;
  world.ball.vy = 0;
  awardGoal(world, teamId);
}

export function matchResult(world) {
  if (world.score.home > world.score.away) return 'Riverside Blues win!';
  if (world.score.away > world.score.home) return 'Harbor Reds win!';
  return "It's a draw!";
}
