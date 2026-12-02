// EMBERFORGE — the browser entry: the canvas, the fixed-step loop, the
// screens, the sounds, the particles. It wires input + world + render
// together and nothing else. ?seed=N fixes the RNG; ?shot=<name> stages one
// screenshot scene and sets window.__shotReady when it is drawn.
import { ANVIL, BARREL, BEST_KEY, FIELD, PIECES, STEP } from './config.js';
import { createRandom } from './random.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { EVENT_BOUNCE, EVENT_CAT, EVENT_CATCH, EVENT_CINDER_BONUS, EVENT_CRACK, EVENT_GOOD, EVENT_HIT, EVENT_ORDER, EVENT_OVER, EVENT_PERFECT, EVENT_POWERUP, EVENT_QUENCH, EVENT_QUENCH_PERFECT, createWorld } from './world.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, drawGame } from './render.js';
import { createParticles } from './particles.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '7', 10);
const shotName = params.get('shot');

const random = createRandom(seed);
const world = createWorld(random);
const input = createInput(canvas);
const audio = createAudio();
const particles = createParticles(320);

let best = 0;
try { best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; } catch { best = 0; }

let screen = SCREEN_TITLE;
let time = 0;
let last = performance.now();
let acc = 0;
let prevRingFrac = null; // to ping when the ring enters the PERFECT band
let prevCinderBurn = false;
let emberT = 0;

// A debug hook for the playtest (and only the playtest): it reads the live
// world state and the current screen. Nothing in the game uses it. `state`
// is a getter so it always returns the current world state, even after a
// reset replaces it.
window.__emberforge = {
  get state() { return world.state; },
  get screen() { return screen; },
  get mode() {
    return screen === SCREEN_TITLE ? 'title' : screen === SCREEN_PLAY ? 'play' : screen === SCREEN_OVER ? 'over' : 'paused';
  },
};

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  canvas.style.width = innerWidth + 'px';
  canvas.style.height = innerHeight + 'px';
}
addEventListener('resize', resize);
resize();

function scaleCtx() {
  const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
  const ox = (canvas.width - FIELD.width * scale) / 2;
  const oy = (canvas.height - FIELD.height * scale) / 2;
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
}

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

function reactToEvents(events) {
  const s = world.state;
  const ax = s.anvil.x;
  const ay = ANVIL.y - 30;
  if (events & EVENT_CATCH) {
    audio.tick();
    particles.burst(ax, ay, 6, '#ffb347', 120, 0.4, 2, 300);
  }
  if (events & EVENT_PERFECT) {
    audio.clang(true);
    audio.ping();
    particles.burst(ax, ay, 26, '#ffd54a', 260, 0.6, 3, 320);
    particles.burst(ax, ay, 10, '#ffffff', 180, 0.4, 2, 200);
  }
  if (events & EVENT_GOOD) {
    audio.clang(false);
    particles.burst(ax, ay, 12, '#ffb347', 180, 0.5, 2, 300);
  }
  if (events & EVENT_CRACK) {
    audio.crack();
    particles.burst(ax, ay, 10, '#8b93a3', 140, 0.5, 2, 260);
  }
  if (events & EVENT_QUENCH_PERFECT) {
    audio.hiss();
    audio.ping();
    particles.steam(BARREL.x + BARREL.width / 2, BARREL.y, 16);
    particles.burst(ax, ay, 14, '#bfe3ff', 160, 0.5, 2, 200);
  }
  if (events & EVENT_QUENCH) {
    audio.hiss();
    particles.steam(BARREL.x + BARREL.width / 2, BARREL.y, 10);
  }
  if (events & EVENT_CINDER_BONUS) {
    audio.sizzle();
    particles.burst(ax, ay, 16, '#ff8a65', 200, 0.5, 2, 260);
  }
  if (events & EVENT_HIT) {
    audio.thud();
    particles.burst(ax, ay, 18, '#ff3b30', 220, 0.6, 3, 300);
  }
  if (events & EVENT_CAT) {
    audio.meow();
  }
  if (events & EVENT_POWERUP) {
    audio.power();
    particles.burst(ax, ay, 14, '#ffd54a', 200, 0.6, 2, 200);
  }
  if (events & EVENT_ORDER) {
    audio.fanfare();
    particles.burst(640, 200, 30, '#ffd54a', 260, 0.8, 3, 240);
  }
  if (events & EVENT_OVER) {
    audio.gameOver();
    if (s.score > best) {
      best = s.score;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* private mode */ }
    }
    setStatus(`Game over. Final score ${s.score}.`);
  }
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt;

  // Ambient embers rising from the fire pit.
  emberT -= dt;
  if (emberT <= 0) {
    particles.embers(640, 690, 2);
    emberT = 0.12;
  }

  if (screen === SCREEN_TITLE) {
    // The title backdrop: drops fall, nothing is caught or scored.
    acc += dt;
    while (acc >= STEP) {
      world.step(STEP, { pointerX: 640 + Math.sin(time * 0.4) * 300, space: false, spacePressed: false, left: false, right: false, pausePressed: false, restartPressed: false, mutePressed: false }, true);
      acc -= STEP;
    }
    if (input.state.spacePressed || input.state.pointerDown) {
      audio.unlock();
      audio.startFire();
      world.reset();
      screen = SCREEN_PLAY;
      setStatus('Playing. Catch the molten drops, hammer at the white ring, quench at the barrel.');
    }
  } else if (screen === SCREEN_PLAY) {
    // The perfect-timing ping: the ring just entered the PERFECT band.
    const piece = world.state.piece;
    if (piece && piece.state === 'hot') {
      const spec = PIECES[piece.type];
      const frac = piece.ringT / piece.ringDur;
      if (prevRingFrac !== null && prevRingFrac > spec.perfect && frac <= spec.perfect) audio.ping();
      prevRingFrac = frac;
    } else {
      prevRingFrac = null;
    }
    // A cinder just landed on the anvil: warn the player.
    if (world.state.cinderBurn && !prevCinderBurn) audio.sizzle();
    prevCinderBurn = !!world.state.cinderBurn;

    // One-shot actions are read BEFORE the step loop: the loop clears them
    // (endStep) after each step, so reading them after it would lose a
    // pause or restart pressed on that frame.
    if (input.state.pausePressed) {
      screen = SCREEN_PAUSED;
      input.endStep();
    } else if (input.state.mutePressed) {
      audio.toggleMute();
      input.endStep();
    } else if (input.state.restartPressed) {
      world.reset();
      input.endStep();
    } else {
      acc += dt;
      while (acc >= STEP) {
        const events = world.step(STEP, input.state, false);
        reactToEvents(events);
        input.endStep();
        particles.step(STEP);
        acc -= STEP;
        if (world.state.over) {
          screen = SCREEN_OVER;
          break;
        }
      }
    }
  } else if (screen === SCREEN_PAUSED) {
    if (input.state.pausePressed || input.state.spacePressed || input.state.pointerDown) {
      screen = SCREEN_PLAY;
      input.endStep();
    }
    if (input.state.restartPressed) {
      world.reset();
      screen = SCREEN_PLAY;
      input.endStep();
    }
  } else if (screen === SCREEN_OVER) {
    if (input.state.restartPressed || input.state.spacePressed || input.state.pointerDown) {
      audio.unlock();
      world.reset();
      screen = SCREEN_PLAY;
      setStatus('Playing. Catch the molten drops, hammer at the white ring, quench at the barrel.');
      input.endStep();
    }
  }

  scaleCtx();
  drawGame(ctx, world, screen, best, particles, time);
  if (!shotName) requestAnimationFrame(frame);
}

// A screenshot scene: stage it, draw it once, and tell the shot pipeline
// the frame is ready. No game loop runs for a shot.
if (shotName) {
  const staged = stageShot(shotName, world, random);
  screen = staged.screen;
  if (staged.best > best) best = staged.best;
  // Let the particles settle for a few frames so the shot is not empty.
  for (let i = 0; i < 3; i += 1) particles.step(STEP);
  scaleCtx();
  drawGame(ctx, world, screen, best, particles, staged.time || 0);
  window.__shotReady = true;
  // From a staged game-over scene, R / click starts a real game at once.
  if (staged.screen === SCREEN_OVER) {
    const restart = () => {
      audio.unlock();
      world.reset();
      screen = SCREEN_PLAY;
      setStatus('Playing. Catch the molten drops, hammer at the white ring, quench at the barrel.');
      requestAnimationFrame(frame);
    };
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyR' || e.code === 'Enter' || e.code === 'Space') restart();
    }, { once: true });
    canvas.addEventListener('pointerdown', restart, { once: true });
  }
} else {
  setStatus('EMBERFORGE. Click to play.');
  requestAnimationFrame(frame);
}
