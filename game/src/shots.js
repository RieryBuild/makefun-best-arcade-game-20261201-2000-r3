// The screenshot scenes behind ?shot=cover|title|boss|gameover. Each one
// plays the real rules forward from a fresh world for a fixed number of
// steps, steered by a simple autopilot (chase the lowest drop, hammer in
// the band, rush to the barrel to quench, quench a burning cinder, stoke
// when the anvil is cold), so the frame is what a short game really looks
// like and the same seed always gives the same frame.
import { ANVIL, BARREL, CAT, FIELD, PIECES, STEP } from './config.js';
import { EVENT_OVER, KIND_CINDER, KIND_DROP, KIND_POWERUP } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = 1 / 30;

/** The autopilot's input for one step. It reads the world, not the screen. */
function autopilotInput(world) {
  const s = world.state;
  const input = {
    pointerX: s.anvil.x, space: false, spacePressed: false,
    left: false, right: false, pausePressed: false, restartPressed: false, mutePressed: false,
  };
  // A burning cinder: quench it NOW.
  if (s.cinderBurn) {
    input.spacePressed = true;
    return input;
  }
  const piece = s.piece;
  if (piece && piece.state === 'hot') {
    // Hammer when the ring is in the PERFECT band (or the GOOD band if the
    // ring is about to expire — a GOOD hammer beats a crack).
    const spec = PIECES[piece.type];
    const frac = piece.ringT / piece.ringDur;
    if (frac <= spec.perfect || piece.ringT <= 0.12) input.spacePressed = true;
    // Stay put under the piece while it is hot.
    input.pointerX = s.anvil.x;
    return input;
  }
  if (piece && piece.state === 'shaped') {
    // Rush to the barrel and quench while the piece is hot.
    input.pointerX = BARREL.x + BARREL.width / 2;
    const atBarrel = Math.abs(s.anvil.x - (BARREL.x + BARREL.width / 2)) < 60;
    if (atBarrel) input.spacePressed = true;
    return input;
  }
  // No piece: chase the lowest drop (or power-up), dodge cinders.
  let target = null;
  let targetY = -1;
  for (const item of s.items) {
    if (!item.active) continue;
    if (item.kind === KIND_CINDER) continue;
    if (item.y > targetY) { targetY = item.y; target = item; }
  }
  if (target) {
    // Lead a curving drop slightly.
    input.pointerX = target.x + (target.vx || 0) * 0.25;
  } else {
    input.pointerX = FIELD.width / 2;
  }
  // A cinder is about to land on the anvil: step aside.
  for (const item of s.items) {
    if (!item.active || item.kind !== KIND_CINDER) continue;
    const timeToAnvil = (ANVIL.y - item.y) / Math.max(60, item.vy);
    if (timeToAnvil < 0.35 && Math.abs(item.x - s.anvil.x) < ANVIL.width / 2 + 20) {
      input.pointerX = item.x < s.anvil.x ? s.anvil.x + 180 : s.anvil.x - 180;
    }
  }
  // Stoke when the anvil is getting cold — heat first, or the drops
  // bounce off. A drop more than ~1.5 s away is not urgent enough to
  // skip a stoke for.
  let urgent = false;
  for (const item of s.items) {
    if (!item.active || item.kind !== KIND_DROP) continue;
    const timeToAnvil = (ANVIL.y - item.y) / Math.max(60, item.vy);
    if (timeToAnvil < 1.5 && Math.abs(item.x - s.anvil.x) < 260) urgent = true;
  }
  if (s.anvil.heat < 55 && !urgent) input.space = true;
  input.pointerX = Math.max(ANVIL.width / 2, Math.min(FIELD.width - ANVIL.width / 2, input.pointerX));
  return input;
}

/** A reckless autopilot for the game-over scene: it chases drops and
 *  hammers in the GOOD band (so it scores a little), but it never quenches
 *  (the cat bats its pieces), never dodges cinders, and never stokes — a
 *  hurried player, caught out. */
function recklessInput(world) {
  const s = world.state;
  const input = {
    pointerX: s.anvil.x, space: false, spacePressed: false,
    left: false, right: false, pausePressed: false, restartPressed: false, mutePressed: false,
  };
  if (s.cinderBurn) return input; // never quenches a burning cinder
  if (s.piece && s.piece.state === 'hot') {
    // Hammer late, in the GOOD band (never the PERFECT band).
    const frac = s.piece.ringT / s.piece.ringDur;
    if (frac <= 0.4 && frac > 0.2) input.spacePressed = true;
    input.pointerX = s.anvil.x;
    return input;
  }
  // Shaped: never rushes to the barrel (the cat gets it).
  let target = null;
  let targetY = -1;
  for (const item of s.items) {
    if (!item.active || item.kind !== KIND_DROP) continue;
    if (item.y > targetY) { targetY = item.y; target = item; }
  }
  input.pointerX = target ? target.x : FIELD.width / 2;
  return input;
}

function playFor(world, seconds, pilot) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, pilot(world), false);
    if (events & EVENT_OVER) break;
  }
}

// Play step by step until `stopWhen` is true (checked after each step) or
// `maxSeconds` elapse. Returns true if it stopped on the condition.
function playUntil(world, maxSeconds, pilot, stopWhen) {
  const steps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, pilot(world), false);
    if (events & EVENT_OVER) return false;
    if (stopWhen && stopWhen(world)) return true;
  }
  return false;
}

// True while a hot piece's timing ring is in the visible band (frac 0.25–
// 0.45): the white PERFECT band is just ahead, so the frame shows the
// signature ring instead of a piece already shaped.
function ringInBand(world) {
  const piece = world.state.piece;
  if (!piece || piece.state !== 'hot') return false;
  const spec = PIECES[piece.type];
  let ringDur = spec.ring * world.state.order.zone.timing;
  if (world.state.oilT > 0) ringDur *= 1.25;
  const frac = piece.ringT / ringDur;
  return frac <= 0.45 && frac >= 0.25;
}

/**
 * Set `world` to the named scene and return the screen to draw over it,
 * the best score to show, and a time value for the frame's animations.
 * Scenes: cover (active play, order 2), title, boss (order 5, Master
 * Smith), gameover. Any other name is the title.
 */
export function stageShot(name, world, random) {
  world.reset();
  if (name === 'title' || !name) {
    for (let i = 0; i < 5 / STEP; i += 1) {
      world.step(STEP, { pointerX: 640, space: false, spacePressed: false, left: false, right: false, pausePressed: false, restartPressed: false, mutePressed: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0, time: 2.5 };
  }
  if (name === 'gameover') {
    // Play recklessly until the forge cools (or 150 s, whichever first).
    for (let i = 0; i < 150 / STEP; i += 1) {
      const events = world.step(STEP, recklessInput(world), false);
      if (events & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: world.state.score, time: 1.2 };
  }
  if (name === 'boss') {
    // The Master Smith's visit: order 5, a big commission with a tight
    // deadline. Set it directly (a shot-only staging shortcut) and play
    // it smart, so the frame shows the boss order, not the fast-forward.
    // End on a hot piece with the timing ring visible, so the frame shows
    // the ring AND the Smith (not a piece already shaped).
    world.state.order = world.makeOrder(5);
    world.state.nextOrder = world.makeOrder(6);
    world.state.powerupSpawned = false;
    playFor(world, 8, autopilotInput);
    if (!playUntil(world, 15, autopilotInput, ringInBand)) playFor(world, 5, autopilotInput);
    return { screen: SCREEN_PLAY, best: world.state.score, time: 3.4 };
  }
  // cover: active play in order 2, with drops, a hot piece, and the cat.
  // Reach order 2, then stop on a hot piece with the timing ring in the
  // visible band, so the cover shows the signature ring.
  playUntil(world, 30, autopilotInput, (w) => w.state.order && w.state.order.n >= 2);
  if (!playUntil(world, 15, autopilotInput, ringInBand)) playFor(world, 5, autopilotInput);
  return { screen: SCREEN_PLAY, best: world.state.score, time: 4.1 };
}

export { CAT, SAMPLE };
