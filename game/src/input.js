// Input: the mouse steers the anvil (the anvil accelerates toward the
// pointer), Space or click hammers (when a piece is on the anvil) or stokes
// (hold, when no piece is on the anvil). P pauses, R restarts, M mutes.
// The module keeps only the current pressed state; the world reads it each step.
export function createInput(canvas) {
  const state = {
    pointerX: 640,
    pointerDown: false,
    space: false,
    spacePressed: false, // edge: true for exactly one step after a press
    pausePressed: false,
    restartPressed: false,
    mutePressed: false,
    left: false,
    right: false,
  };

  function pointerToX(clientX) {
    const rect = canvas.getBoundingClientRect();
    return ((clientX - rect.left) / rect.width) * 1280;
  }

  canvas.addEventListener('pointermove', (event) => {
    state.pointerX = pointerToX(event.clientX);
  });
  canvas.addEventListener('pointerdown', (event) => {
    state.pointerX = pointerToX(event.clientX);
    state.pointerDown = true;
    state.spacePressed = true;
  });
  addEventListener('pointerup', () => {
    state.pointerDown = false;
  });
  addEventListener('keydown', (event) => {
    if (event.code === 'Space') {
      state.space = true;
      if (!event.repeat) state.spacePressed = true;
      event.preventDefault();
    }
    if (event.code === 'KeyP' && !event.repeat) state.pausePressed = true;
    if (event.code === 'KeyR' && !event.repeat) state.restartPressed = true;
    if (event.code === 'KeyM' && !event.repeat) state.mutePressed = true;
    if (event.code === 'ArrowLeft' || event.code === 'KeyA') state.left = true;
    if (event.code === 'ArrowRight' || event.code === 'KeyD') state.right = true;
  });
  addEventListener('keyup', (event) => {
    if (event.code === 'Space') state.space = false;
    if (event.code === 'ArrowLeft' || event.code === 'KeyA') state.left = false;
    if (event.code === 'ArrowRight' || event.code === 'KeyD') state.right = false;
  });

  /** The world calls this after each step to clear the one-step edges. */
  function endStep() {
    state.spacePressed = false;
    state.pausePressed = false;
    state.restartPressed = false;
    state.mutePressed = false;
  }

  return { state, endStep };
}
