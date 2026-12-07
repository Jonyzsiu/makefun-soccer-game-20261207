// Riverside Strikers — the game loop and wiring.
// One clear job: own the frame. It reads input, steps the world on a fixed
// clock, plays each event's sound, and draws. With ?shot= in the URL it
// stages one screenshot scene instead and draws a single frame.

import { VIEW, SHOOT } from './config.js';
import { createWorld, stepWorld, startMatch, PHASE_TITLE, PHASE_FULLTIME, PHASE_PLAY } from './world.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createSoundBank } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') || '20261207', 10) || 20261207;
const shot = params.get('shot');

const world = createWorld(seed);
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const sounds = createSoundBank();

let paused = false;
let chargeSeconds = 0;
let lastTime = performance.now();

function playEvents(events) {
  for (const event of events) {
    if (event.type === 'goal') {
      sounds.cheer(true);
      sounds.whistle(1);
    } else if (event.type === 'shoot') {
      sounds.kick(event.power || 0.7);
    } else if (event.type === 'pass') {
      sounds.pass();
    } else if (event.type === 'bounce' || event.type === 'save') {
      sounds.bounce();
    } else if (event.type === 'tackle') {
      sounds.kick(0.3);
    } else if (event.type === 'whistle') {
      sounds.whistle(event.blasts || 1);
    } else if (event.type === 'full-time') {
      sounds.whistle(3);
      sounds.cheer(false);
    } else if (event.type === 'kickoff') {
      sounds.whistle(1);
    }
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const state = input.state;

  if (state.mutePressed) {
    const muted = sounds.toggleMute();
    document.getElementById('mute-note').textContent = muted ? 'Muted (M to unmute)' : '';
  }
  if (state.pausePressed && world.phase === PHASE_PLAY) paused = !paused;

  if (state.confirmPressed) {
    sounds.unlock();
    if (world.phase === PHASE_TITLE || world.phase === PHASE_FULLTIME) {
      startMatch(world);
      paused = false;
    }
  }

  if (!paused && world.phase !== PHASE_TITLE) {
    // Hold Space to charge a shot; release fires it.
    if (state.shootHeld && world.controlled && world.controlled.hasBall) {
      chargeSeconds = Math.min(SHOOT.chargeSeconds, chargeSeconds + dt);
    }
    const events = stepWorld(world, input, dt, chargeSeconds / SHOOT.chargeSeconds);
    playEvents(events);
    if (!state.shootHeld) chargeSeconds = 0;
  }

  const charge = world.controlled && world.controlled.hasBall ? chargeSeconds / SHOOT.chargeSeconds : 0;
  renderer.draw(world, now / 1000, charge, paused);
  input.endFrame();
  requestAnimationFrame(frame);
}

if (shot) {
  // Screenshot mode: stage the scene once and draw one frame. No loop, no
  // audio, no input — the still frame is the deliverable. The page notes
  // sit below the canvas and would clip at a 720px window, so hide them.
  document.querySelectorAll('.note').forEach((note) => {
    note.style.display = 'none';
  });
  const staged = stageShot(shot, world);
  renderer.draw(world, 1.25, staged.charge || 0, false);
  document.title = `Riverside Strikers — ${shot}`;
} else {
  requestAnimationFrame(frame);
}
