// Riverside Strikers — everything the eye sees, drawn on one canvas.
// One clear job: turn the world state into a frame. No game logic here:
// every number comes from the world, so a screenshot is the game itself.

import { BALL, PITCH, PLAYER, VIEW, clamp } from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_KICKOFF, PHASE_TITLE, formatClock, matchResult } from './world.js';
import { makeRng } from './rng.js';

const CROWD_COLORS = ['#f8fafc', '#fde68a', '#fca5a5', '#93c5fd', '#86efac', '#f9a8d4', '#fdba74'];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const rng = makeRng(99);
  const crowd = [];
  // Dots fill the stands on all four sides of the pitch.
  for (let i = 0; i < 900; i += 1) {
    const side = Math.floor(rng.next() * 4);
    let x;
    let y;
    if (side === 0) { x = rng.range(20, VIEW.width - 20); y = rng.range(14, PITCH.y - 22); }
    else if (side === 1) { x = rng.range(20, VIEW.width - 20); y = rng.range(PITCH.y + PITCH.height + 22, VIEW.height - 14); }
    else if (side === 2) { x = rng.range(14, PITCH.x - 46); y = rng.range(PITCH.y, PITCH.y + PITCH.height); }
    else { x = rng.range(PITCH.x + PITCH.width + 46, VIEW.width - 14); y = rng.range(PITCH.y, PITCH.y + PITCH.height); }
    crowd.push({ x, y, color: rng.pick(CROWD_COLORS), phase: rng.range(0, Math.PI * 2) });
  }

  function drawStands(time) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#334155';
    ctx.fillRect(8, 8, VIEW.width - 16, PITCH.y - 30);
    ctx.fillRect(8, PITCH.y + PITCH.height + 22, VIEW.width - 16, VIEW.height - PITCH.y - PITCH.height - 30);
    ctx.fillRect(8, PITCH.y - 22, PITCH.x - 54, PITCH.height + 44);
    ctx.fillRect(PITCH.x + PITCH.width + 46, PITCH.y - 22, VIEW.width - PITCH.x - PITCH.width - 54, PITCH.height + 44);
    return time;
  }

  function drawCrowd(world, time) {
    const bounce = world.excitement * 7;
    for (const dot of crowd) {
      const jump = Math.abs(Math.sin(time * 3 + dot.phase)) * bounce;
      ctx.fillStyle = dot.color;
      ctx.fillRect(dot.x - 2, dot.y - 2 - jump, 4, 4);
    }
  }

  function drawPitch() {
    const { x, y, width, height } = PITCH;
    // Mowing stripes.
    for (let i = 0; i < 10; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#22a355' : '#1f9a4e';
      ctx.fillRect(x + (width / 10) * i, y, width / 10, height);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = PITCH.lineWidth;
    ctx.strokeRect(x, y, width, height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(x + width / 2, y);
    ctx.lineTo(x + width / 2, y + height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + width / 2, y + height / 2, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + width / 2, y + height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and arcs, both ends.
    for (const side of [0, 1]) {
      const boxW = 150;
      const boxH = 300;
      const bx = side === 0 ? x : x + width - boxW;
      const by = y + (height - boxH) / 2;
      ctx.strokeRect(bx, by, boxW, boxH);
      const sixW = 62;
      const sixH = 176;
      const sx = side === 0 ? x : x + width - sixW;
      const sy = y + (height - sixH) / 2;
      ctx.strokeRect(sx, sy, sixW, sixH);
      const spotX = side === 0 ? x + 108 : x + width - 108;
      ctx.beginPath();
      ctx.arc(spotX, y + height / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      const arcX = side === 0 ? x + 108 : x + width - 108;
      const start = side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3;
      ctx.arc(arcX, y + height / 2, 62, start, start + (Math.PI * 2) / 3);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, a0] of [
      [x, y, 0], [x + width, y, Math.PI / 2],
      [x + width, y + height, Math.PI], [x, y + height, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawGoals() {
    const { x, y, width, height, goalDepth, goalMouth } = PITCH;
    const top = y + (height - goalMouth) / 2;
    for (const [gx, dir] of [[x, -1], [x + width, 1]]) {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(dir < 0 ? gx - goalDepth : gx, top, goalDepth, goalMouth);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 4;
      ctx.strokeRect(dir < 0 ? gx - goalDepth : gx, top, goalDepth, goalMouth);
      // Net mesh.
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      for (let ny = top + 12; ny < top + goalMouth; ny += 12) {
        ctx.beginPath();
        ctx.moveTo(dir < 0 ? gx - goalDepth : gx, ny);
        ctx.lineTo(dir < 0 ? gx : gx + goalDepth, ny);
        ctx.stroke();
      }
      for (let nx = 0; nx <= goalDepth; nx += 12) {
        ctx.beginPath();
        ctx.moveTo(dir < 0 ? gx - nx : gx + nx, top);
        ctx.lineTo(dir < 0 ? gx - nx : gx + nx, top + goalMouth);
        ctx.stroke();
      }
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(gx, top, 5, 0, Math.PI * 2);
      ctx.arc(gx, top + goalMouth, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(player, isControlled, time) {
    const kit = player.team === 'home' ? '#2563eb' : '#dc2626';
    const trim = player.team === 'home' ? '#dbeafe' : '#fee2e2';
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(player.x + 3, player.y + 9, PLAYER.radius, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (isControlled) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 6 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
      // Stamina bar under the controlled player.
      const w = 40;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(player.x - w / 2, player.y + PLAYER.radius + 9, w, 6);
      ctx.fillStyle = player.stamina > 25 ? '#4ade80' : '#f87171';
      ctx.fillRect(player.x - w / 2 + 1, player.y + PLAYER.radius + 10, (w - 2) * (player.stamina / 100), 4);
    }
    ctx.fillStyle = kit;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(player.x + player.faceX * (PLAYER.radius + 4), player.y + player.faceY * (PLAYER.radius + 4));
    ctx.stroke();
    // Shirt number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), player.x, player.y + 0.5);
    if (player.role === 'goalkeeper') {
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.fillText('GK', player.x, player.y - PLAYER.radius - 9);
    }
  }

  function drawBall(ball) {
    for (const spot of ball.trail) {
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, BALL.radius - 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 3, ball.y + 6, BALL.radius, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(world) {
    const barW = 560;
    const barH = 46;
    const barX = (VIEW.width - barW) / 2;
    const barY = 16;
    ctx.fillStyle = 'rgba(2,6,23,0.85)';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 10);
    ctx.fill();
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#93c5fd';
    ctx.fillText('BLU', barX + 62, barY + barH / 2);
    ctx.fillStyle = '#fca5a5';
    ctx.fillText('RED', barX + barW - 62, barY + barH / 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${world.score.home}  :  ${world.score.away}`, barX + barW / 2, barY + barH / 2 - 1);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(formatClock(world.clock), barX + barW / 2, barY + barH + 14);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Riverside Blues', 16, barY + 18);
    ctx.textAlign = 'right';
    ctx.fillText('Harbor Reds', VIEW.width - 16, barY + 18);
    ctx.textAlign = 'left';
    ctx.fillText('WASD move · Space shoot · X pass · Shift sprint', 16, VIEW.height - 12);
    ctx.textAlign = 'right';
    ctx.fillText('P pause · M mute', VIEW.width - 16, VIEW.height - 12);
  }

  function banner(text, sub, color) {
    ctx.fillStyle = 'rgba(2,6,23,0.72)';
    ctx.fillRect(0, VIEW.height / 2 - 78, VIEW.width, 156);
    ctx.fillStyle = color;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, VIEW.width / 2, VIEW.height / 2 - 18);
    if (sub) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '22px system-ui, sans-serif';
      ctx.fillText(sub, VIEW.width / 2, VIEW.height / 2 + 38);
    }
  }

  function drawTitle(world) {
    ctx.fillStyle = 'rgba(2,6,23,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.fillText('RIVERSIDE STRIKERS', VIEW.width / 2, 240);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText('5-a-side soccer · 2-minute match · first to the final whistle wins', VIEW.width / 2, 296);
    ctx.fillStyle = '#ffffff';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText('You are the Blues. Chase the ball, pass with X, shoot with Space.', VIEW.width / 2, 356);
    ctx.fillText('Hold Space to charge a shot · Shift to sprint (watch stamina)', VIEW.width / 2, 390);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('Press ENTER to kick off', VIEW.width / 2, 452);
    void world;
  }

  function drawChargeMeter(charge) {
    if (charge <= 0) return;
    const w = 220;
    const h = 14;
    const x = (VIEW.width - w) / 2;
    const y = VIEW.height - 52;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 7);
    ctx.fill();
    ctx.fillStyle = charge > 0.66 ? '#ef4444' : charge > 0.33 ? '#facc15' : '#4ade80';
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, (w - 4) * clamp(charge, 0, 1), h - 4, 5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHOT POWER', VIEW.width / 2, y - 8);
  }

  return {
    draw(world, time, charge = 0, paused = false) {
      drawStands(time);
      drawCrowd(world, time);
      drawPitch();
      drawGoals();
      // Draw order: defenders first so the ball and attackers sit on top.
      const sorted = world.players.slice().sort((a, b) => a.y - b.y);
      for (const player of sorted) {
        drawPlayer(player, player === world.controlled && world.phase !== PHASE_TITLE, time);
      }
      drawBall(world.ball);
      drawScoreboard(world);
      drawChargeMeter(charge);
      if (world.phase === PHASE_TITLE) drawTitle(world);
      else if (world.phase === PHASE_KICKOFF) banner('KICK OFF', world.kickoffTeam === 'home' ? 'Blues to start' : 'Reds to start', '#ffffff');
      else if (world.phase === PHASE_GOAL) {
        const team = world.lastGoalTeam === 'home' ? 'Riverside Blues' : 'Harbor Reds';
        banner('GOAL!', `${team} score · ${world.score.home} – ${world.score.away}`, '#facc15');
      } else if (world.phase === PHASE_FULLTIME) {
        banner('FULL TIME', `${matchResult(world)}  ${world.score.home} – ${world.score.away}   ·   Press ENTER for a rematch`, '#ffffff');
      }
      if (paused) banner('PAUSED', 'Press P to resume', '#ffffff');
    },
  };
}
