// EMBERFORGE — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it
// to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, groundY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const LIVES = 3;

/** The anvil slides along the bottom. Heat is its lifeblood: below the cold
 *  threshold, molten drops bounce off instead of being caught. */
export const ANVIL = {
  width: 160,
  height: 34,
  y: 640,
  speed: 560,
  stokeSlow: 0.55, // movement multiplier while stoking the fire
  heatMax: 100,
  heatStart: 80,
  coldAt: 30, // below this the anvil is COLD and drops bounce off
  stokeRate: 55, // heat per second while holding stoke
  draftDrain: 8, // heat per second while a cold draft blows
  passiveCool: 1.0, // heat per second lost just by working
};

/** The crucible hangs at the top-centre and drips molten drops. */
export const CRUCIBLE = { x: 640, y: 64, mouth: 90 };

/** The water barrel (quench) at the right end and the display rack (finished
 *  pieces) at the left end. Both are fixed zones the anvil visits. */
export const BARREL = { x: 1130, y: 596, width: 96, height: 96 };
export const RACK = { x: 90, y: 596, width: 110, height: 96 };

/** The cat's shelf near the top. The cat walks it and watches the anvil. */
export const SHELF = { y: 132, x0: 180, x1: 1100 };

/** A forged piece. `ring` is how long the hammer timing ring takes to shrink
 *  (seconds); `perfect` is the width of the PERFECT band as a fraction of the
 *  ring's travel (the rest is GOOD, outside both is a CRACK). `score` is the
 *  base score for a GOOD hammer; PERFECT pays 3x. */
export const PIECES = {
  sword: { ring: 1.1, perfect: 0.18, score: 100, label: 'Sword' },
  shield: { ring: 1.3, perfect: 0.22, score: 120, label: 'Shield' },
  horseshoe: { ring: 1.0, perfect: 0.16, score: 90, label: 'Horseshoe' },
  dagger: { ring: 0.8, perfect: 0.12, score: 140, label: 'Dagger' },
  crown: { ring: 1.6, perfect: 0.30, score: 110, label: 'Crown' },
  chain: { ring: 1.2, perfect: 0.20, score: 100, label: 'Chain' },
};
export const PIECE_TYPES = ['sword', 'shield', 'horseshoe', 'dagger', 'crown', 'chain'];

/** The three forge zones, by order (wave) number. Each changes the drop
 *  speed, the spawn rate, the hammer timing scale, and the fire palette. */
export const ZONES = [
  { name: 'Apprentice Hearth', from: 1, dropSpeed: 220, spawn: 1.15, timing: 1.15, curve: 0, fire: '#ff7a1a', glow: '#ffb347', ember: '#ff9d00' },
  { name: 'Master Forge', from: 4, dropSpeed: 285, spawn: 0.92, timing: 1.0, curve: 0, fire: '#e83c0c', glow: '#ff5a2a', ember: '#ff6b35' },
  { name: 'Runefire', from: 7, dropSpeed: 345, spawn: 0.78, timing: 0.85, curve: 90, fire: '#a832ff', glow: '#c86bff', ember: '#d98cff' },
];

/** Orders (waves). `pieces` is how many the order asks for (grows with the
 *  order, capped); `time` is the order's time limit in seconds. */
export const ORDER = {
  basePieces: 3,
  piecesPerOrder: 1,
  maxPieces: 12,
  baseTime: 45,
  timePerPiece: 6,
  minTime: 30,
  clearBase: 150,
  timeBonusPerSecond: 10,
};

/** Order modifiers, drawn per order. Rush: 2x score, half the time.
 *  Perfect: every hammer must be PERFECT, 3x score. Bulk: 10+ pieces,
 *  crucible 20% slower. */
export const MODIFIERS = ['rush', 'perfect', 'bulk', 'none'];

/** Combo: each consecutive PERFECT/GOOD hammer or perfect quench adds one.
 *  Score multiplier is 1 + combo * 0.1, capped at 3x. A crack, a burn, or
 *  a cat bat resets it. A missed drop does NOT reset it (only the hammer
 *  going wrong does). */
export const COMBO = { perStep: 0.1, cap: 3 };

/** Hazards. Cinders fall like drops; a cinder on the anvil burns unless
 *  quenched within `quenchWindow` seconds (then it is a cinder bonus).
 *  Drafts blow across and drain anvil heat. The cat bats a piece that has
 *  sat unhammered for `catPatience` seconds. */
export const CINDER = { speed: 300, quenchWindow: 0.5, bonus: 60 };
export const DRAFT = { duration: 4, gapMin: 12, gapMax: 18 };
export const CAT = { patience: 2.0, speed: 90 };

/** Power-ups. One falls per order, mid-order, at random. */
export const POWERUPS = {
  bellows: { label: 'Bellows', duration: 10 },
  oil: { label: 'Quench Oil', duration: 8 },
  tongs: { label: 'Magnet Tongs', duration: 8 },
  mithral: { label: 'Mithral Dust', charges: 3 },
  apprentice: { label: 'Apprentice', duration: 8 },
};
export const POWERUP_TYPES = ['bellows', 'oil', 'tongs', 'mithral', 'apprentice'];

/** The Master Smith visits every 5th order: a big commission with a tight
 *  deadline and a faster crucible. */
export const BOSS = { every: 5, piecesBonus: 4, timeScale: 0.7, spawnScale: 0.7 };

/** How many falling things can exist at once; the pool is allocated once, at boot. */
export const POOL_SIZE = 64;

export const PALETTE = {
  backdrop: '#1a0f08',
  wall: '#241610',
  wallDark: '#170d07',
  floor: '#2e1a0e',
  fire: '#ff7a1a',
  glow: '#ffb347',
  ember: '#ff9d00',
  steel: '#3a3f4a',
  steelLight: '#6b7280',
  brass: '#d4a017',
  brassLight: '#f2c94c',
  water: '#2a7fff',
  waterDark: '#164a9e',
  wood: '#6b4423',
  woodDark: '#4a2c14',
  text: '#fff3e0',
  muted: '#c9a37e',
  danger: '#ff3b30',
  perfect: '#ffffff',
  good: '#ffd54a',
  panel: '#2a1a10',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'emberforge.best';
