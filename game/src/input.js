// Riverside Strikers — keyboard and mouse input.
// One clear job: turn keys and clicks into one tidy input state per frame.
// WASD / arrows move, Space shoots (hold to charge), X passes, Shift sprints,
// P pauses, M mutes, Enter starts / restarts. A mouse click on the pitch
// passes toward that spot; clicking a teammate passes to them.

export function createInput(canvas) {
  const keys = new Set();
  const state = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    shootHeld: false,
    shootPressed: false,
    shootReleased: false,
    passPressed: false,
    pausePressed: false,
    mutePressed: false,
    confirmPressed: false,
    click: null, // {x, y} in canvas pixels, consumed by the game loop
    pointer: { x: 0, y: 0 },
  };

  function recomputeMove() {
    const left = keys.has('KeyA') || keys.has('ArrowLeft');
    const right = keys.has('KeyD') || keys.has('ArrowRight');
    const up = keys.has('KeyW') || keys.has('ArrowUp');
    const down = keys.has('KeyS') || keys.has('ArrowDown');
    state.moveX = (right ? 1 : 0) - (left ? 1 : 0);
    state.moveY = (down ? 1 : 0) - (up ? 1 : 0);
    if (state.moveX !== 0 && state.moveY !== 0) {
      const len = Math.hypot(state.moveX, state.moveY);
      state.moveX /= len;
      state.moveY /= len;
    }
    state.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space') {
      state.shootHeld = true;
      state.shootPressed = true;
    }
    if (event.code === 'KeyX') state.passPressed = true;
    if (event.code === 'KeyP' || event.code === 'Escape') state.pausePressed = true;
    if (event.code === 'KeyM') state.mutePressed = true;
    if (event.code === 'Enter') state.confirmPressed = true;
    recomputeMove();
  });

  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    if (event.code === 'Space') {
      state.shootHeld = false;
      state.shootReleased = true;
    }
    recomputeMove();
  });

  window.addEventListener('blur', () => {
    keys.clear();
    state.shootHeld = false;
    recomputeMove();
  });

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    state.pointer.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    state.pointer.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    state.click = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  });

  return {
    state,
    // Edge-triggered flags are cleared once the game has read them.
    endFrame() {
      state.shootPressed = false;
      state.shootReleased = false;
      state.passPressed = false;
      state.pausePressed = false;
      state.mutePressed = false;
      state.confirmPressed = false;
      state.click = null;
    },
  };
}
