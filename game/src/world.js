// EMBERFORGE — the game's rules and state, with no drawing and no browser
// in it: the anvil, the falling drops, the hammer timing, the quench, the
// orders, the hazards, the score. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the
// world knowing about screens or sound. Nothing here allocates after
// createWorld returns.
import { ANVIL, BARREL, BOSS, CAT, CINDER, COMBO, CRUCIBLE, DRAFT, FIELD, LIVES, MODIFIERS, ORDER, PIECES, PIECE_TYPES, POOL_SIZE, POWERUP_TYPES, POWERUPS, RACK, SHELF, STEP, ZONES } from './config.js';

export const KIND_DROP = 0;
export const KIND_CINDER = 1;
export const KIND_POWERUP = 2;

export const EVENT_HIT = 1; // lost a life (burn or order timer)
export const EVENT_CATCH = 2; // a molten drop was caught on the anvil
export const EVENT_PERFECT = 4; // a PERFECT hammer
export const EVENT_GOOD = 8; // a GOOD hammer
export const EVENT_CRACK = 16; // a piece cracked (ring expired)
export const EVENT_QUENCH = 32; // a piece was quenched (good)
export const EVENT_QUENCH_PERFECT = 64; // a PERFECT quench (hot)
export const EVENT_CINDER_BONUS = 128; // a cinder caught and quenched fast
export const EVENT_ORDER = 256; // an order was cleared
export const EVENT_POWERUP = 512; // a power-up was caught
export const EVENT_CAT = 1024; // the cat batted a piece off
export const EVENT_BOUNCE = 2048; // a drop bounced off a cold anvil
export const EVENT_OVER = 4096; // game over

const GOOD_BAND = 0.45; // pressing while the ring is inside the outer 45% of its travel is GOOD
const WHIFF_COOLDOWN = 0.15; // seconds after a too-early hammer press before another press counts
const PIECE_COOL_TIME = 3.0; // seconds for a shaped piece to cool from 100 to 0 heat
const QUENCH_PERFECT_HEAT = 70; // quench while the piece is hotter than this = PERFECT
const QUENCH_GOOD_HEAT = 30; // quench while hotter than this = GOOD; below it the piece is cold

function zoneFor(orderN) {
  let zone = ZONES[0];
  for (const z of ZONES) if (orderN >= z.from) zone = z;
  return zone;
}

function pickModifier(random) {
  const roll = random();
  if (roll < 0.15) return 'rush';
  if (roll < 0.25) return 'perfect';
  if (roll < 0.4) return 'bulk';
  return 'none';
}

export function createWorld(random) {
  const anvil = { x: FIELD.width / 2, vx: 0, heat: ANVIL.heatStart, stoking: false };
  const items = [];
  for (let i = 0; i < POOL_SIZE; i += 1) {
    items.push({ active: false, kind: KIND_DROP, type: 'sword', x: 0, y: 0, vx: 0, vy: 0, curve: 0, phase: 0, radius: 14, powerType: null });
  }
  const cat = { x: 300, dir: 1, leaping: false, leapT: 0, fromX: 300, toX: 300 };
  const state = {
    anvil, items, cat,
    piece: null, // { type, state: 'hot'|'shaped', ringT, ringDur, heat, catT }
    draft: { active: false, t: 0, nextIn: 6 },
    order: null, // { n, needed, done, timeLeft, total, modifier, isBoss, zone }
    nextOrder: null,
    score: 0, combo: 0, bestCombo: 0, lives: LIVES,
    piecesForged: 0, ordersCleared: 0, perfects: 0, goods: 0, cracks: 0,
    powerup: null, // { type, t }
    mithral: 0, // remaining auto-PERFECT charges
    apprenticeT: 0,
    bellowsT: 0, oilT: 0, tongsT: 0,
    elapsed: 0, spawnT: 0.6, cinderT: 7, powerupSpawned: false,
    flash: 0, shake: 0, over: false, whiffT: 0, displayed: [],
    cinderBurn: null, // { t } while a cinder burns on the anvil
    smithStrike: 0, // the Master Smith's hammer-raise after a boss PERFECT
  };

  function makeOrder(n) {
    const isBoss = n % BOSS.every === 0;
    let count = Math.min(ORDER.maxPieces, ORDER.basePieces + (n - 1) * ORDER.piecesPerOrder);
    if (isBoss) count += BOSS.piecesBonus;
    const modifier = pickModifier(random);
    const needed = {};
    for (let i = 0; i < count; i += 1) {
      const type = PIECE_TYPES[Math.floor(random() * PIECE_TYPES.length)];
      needed[type] = (needed[type] || 0) + 1;
    }
    let time = ORDER.baseTime + count * ORDER.timePerPiece;
    if (modifier === 'rush') time *= 0.5;
    if (modifier === 'bulk') time += 15;
    if (isBoss) time *= BOSS.timeScale;
    time = Math.max(ORDER.minTime, time);
    const zone = zoneFor(n);
    return { n, needed, done: {}, timeLeft: time, total: time, modifier, isBoss, zone };
  }

  function reset() {
    anvil.x = FIELD.width / 2;
    anvil.vx = 0;
    anvil.heat = ANVIL.heatStart;
    anvil.stoking = false;
    for (const item of items) item.active = false;
    state.piece = null;
    cat.x = 300;
    cat.dir = 1;
    cat.leaping = false;
    cat.leapT = 0;
    state.draft.active = false;
    state.draft.t = 0;
    state.draft.nextIn = 6;
    state.order = makeOrder(1);
    state.nextOrder = makeOrder(2);
    state.score = 0;
    state.combo = 0;
    state.bestCombo = 0;
    state.lives = LIVES;
    state.piecesForged = 0;
    state.ordersCleared = 0;
    state.perfects = 0;
    state.goods = 0;
    state.cracks = 0;
    state.powerup = null;
    state.mithral = 0;
    state.apprenticeT = 0;
    state.bellowsT = 0;
    state.oilT = 0;
    state.tongsT = 0;
    state.elapsed = 0;
    state.spawnT = 0.6;
    state.cinderT = 7;
    state.powerupSpawned = false;
    state.flash = 0;
    state.shake = 0;
    state.over = false;
    state.whiffT = 0;
    state.displayed = [];
    state.cinderBurn = null;
    state.smithStrike = 0;
  }

  function comboMultiplier() {
    return Math.min(COMBO.cap, 1 + state.combo * COMBO.perStep);
  }

  function orderMultiplier() {
    const m = state.order.modifier;
    if (m === 'rush') return 2;
    if (m === 'perfect') return 3;
    return 1;
  }

  function bellowsMultiplier() {
    return state.bellowsT > 0 ? 2 : 1;
  }

  function freeItem() {
    for (let i = 0; i < items.length; i += 1) if (!items[i].active) return items[i];
    return null;
  }

  function neededTypesLeft() {
    const out = [];
    for (const type of PIECE_TYPES) {
      const need = (state.order.needed[type] || 0) - (state.order.done[type] || 0);
      if (need > 0) out.push(type);
    }
    return out;
  }

  function spawnDrop() {
    const item = freeItem();
    if (item === null) return;
    // 70% of the time drop a piece the current order still needs.
    const needed = neededTypesLeft();
    let type;
    if (needed.length > 0 && random() < 0.7) type = needed[Math.floor(random() * needed.length)];
    else type = PIECE_TYPES[Math.floor(random() * PIECE_TYPES.length)];
    const zone = state.order.zone;
    item.active = true;
    item.kind = KIND_DROP;
    item.type = type;
    item.x = CRUCIBLE.x + (random() - 0.5) * CRUCIBLE.mouth + (random() - 0.5) * 160;
    item.x = Math.max(40, Math.min(FIELD.width - 40, item.x));
    item.y = CRUCIBLE.y + 10;
    item.vy = zone.dropSpeed * (0.9 + random() * 0.25);
    if (state.order.modifier === 'bulk') item.vy *= 0.8;
    if (state.order.isBoss) item.vy *= 1.15;
    if (state.bellowsT > 0) item.vy *= 1.35;
    item.vx = 0;
    item.curve = zone.curve * (random() < 0.5 ? -1 : 1);
    item.phase = random() * Math.PI * 2;
    item.radius = 14;
    item.powerType = null;
  }

  function spawnCinder() {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_CINDER;
    item.type = 'cinder';
    item.x = 60 + random() * (FIELD.width - 120);
    item.y = 40;
    item.vy = CINDER.speed * (0.9 + random() * 0.3);
    item.vx = (random() - 0.5) * 40;
    item.curve = 0;
    item.phase = 0;
    item.radius = 11;
    item.powerType = null;
  }

  function spawnPowerup() {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_POWERUP;
    item.type = 'powerup';
    item.powerType = POWERUP_TYPES[Math.floor(random() * POWERUP_TYPES.length)];
    item.x = 120 + random() * (FIELD.width - 240);
    item.y = 40;
    item.vy = 200;
    item.vx = 0;
    item.curve = 0;
    item.phase = 0;
    item.radius = 16;
  }

  function applyPowerup(type) {
    if (type === 'bellows') state.bellowsT = POWERUPS.bellows.duration;
    else if (type === 'oil') state.oilT = POWERUPS.oil.duration;
    else if (type === 'tongs') state.tongsT = POWERUPS.tongs.duration;
    else if (type === 'mithral') state.mithral = POWERUPS.mithral.charges;
    else if (type === 'apprentice') state.apprenticeT = POWERUPS.apprentice.duration;
    state.powerup = { type, t: type === 'mithral' ? 0 : (POWERUPS[type].duration || 0) };
  }

  function addScore(base) {
    const gained = Math.round(base * comboMultiplier() * orderMultiplier() * bellowsMultiplier());
    state.score += gained;
    return gained;
  }

  function resetCombo() {
    state.combo = 0;
  }

  function bumpCombo() {
    state.combo += 1;
    if (state.combo > state.bestCombo) state.bestCombo = state.combo;
  }

  function loseLife(events) {
    state.lives -= 1;
    resetCombo();
    state.shake = 0.35;
    if (state.lives <= 0) {
      state.over = true;
      return events | EVENT_HIT | EVENT_OVER;
    }
    return events | EVENT_HIT;
  }

  function displayPiece(type) {
    // A piece reaches the display rack: it counts toward the order.
    state.piecesForged += 1;
    state.displayed.push(type);
    if (state.displayed.length > 24) state.displayed.shift();
    const need = (state.order.needed[type] || 0) - (state.order.done[type] || 0);
    if (need > 0) {
      state.order.done[type] = (state.order.done[type] || 0) + 1;
    }
    // Order complete?
    let complete = true;
    for (const t of PIECE_TYPES) {
      if ((state.order.done[t] || 0) < (state.order.needed[t] || 0)) { complete = false; break; }
    }
    if (!complete) return 0;
    // Order cleared: base + time bonus, scaled by the modifier.
    let bonus = ORDER.clearBase + Math.round(state.order.timeLeft) * ORDER.timeBonusPerSecond;
    bonus = Math.round(bonus * orderMultiplier());
    state.score += bonus;
    state.ordersCleared += 1;
    const nextN = state.order.n + 1;
    state.order = state.nextOrder;
    state.nextOrder = makeOrder(nextN + 1);
    state.powerupSpawned = false;
    return EVENT_ORDER;
  }

  function hammerPiece() {
    // Returns the event bits for this hammer press, or 0 if nothing happened.
    const piece = state.piece;
    if (!piece || piece.state !== 'hot') return 0;
    if (state.whiffT > 0) return 0;
    const spec = PIECES[piece.type];
    const zone = state.order.zone;
    let ringDur = spec.ring * zone.timing;
    if (state.oilT > 0) ringDur *= 1.25; // quench oil widens the window (slower ring)
    const frac0 = piece.ringT / ringDur; // 1 = just caught, 0 = ring expired
    // The Apprentice (power-up): while active, every hammer lands PERFECT.
    const frac = state.apprenticeT > 0 ? 0 : frac0;
    // Mithral Dust: the hammer fires itself the moment the ring enters the
    // PERFECT band (handled in step); a manual press still works.
    if (frac <= spec.perfect) {
      // PERFECT
      const gained = addScore(spec.score * 3);
      state.perfects += 1;
      bumpCombo();
      piece.state = 'shaped';
      piece.heat = 100;
      piece.catT = CAT.patience;
      state.flash = 0.12;
      // The Master Smith answers a boss-order PERFECT with a hammer strike.
      if (state.order.isBoss) state.smithStrike = 0.35;
      return EVENT_PERFECT;
    }
    if (frac <= GOOD_BAND) {
      // GOOD (but a Perfect Commission order only counts PERFECT hammers)
      const gained = addScore(spec.score);
      state.goods += 1;
      if (state.order.modifier !== 'perfect') bumpCombo();
      else resetCombo();
      piece.state = 'shaped';
      piece.heat = 100;
      piece.catT = CAT.patience;
      return EVENT_GOOD;
    }
    // Too early: the hammer whiffs (a short cooldown stops spamming).
    state.whiffT = WHIFF_COOLDOWN;
    return 0;
  }

  function quenchPiece() {
    const piece = state.piece;
    if (!piece || piece.state !== 'shaped') return 0;
    // The anvil must be at the water barrel to quench.
    const centre = anvil.x;
    if (centre < BARREL.x - 10 || centre > BARREL.x + BARREL.width + 10) return 0;
    let events = 0;
    const heat = piece.heat;
    const type = piece.type;
    state.piece = null;
    if (heat > QUENCH_PERFECT_HEAT) {
      addScore(Math.round(PIECES[type].score * 0.5));
      bumpCombo();
      events |= EVENT_QUENCH_PERFECT;
    } else if (heat > QUENCH_GOOD_HEAT) {
      addScore(Math.round(PIECES[type].score * 0.25));
      events |= EVENT_QUENCH;
    } else {
      // Cold: the piece is only worth its hammer score, already paid.
      events |= EVENT_QUENCH;
    }
    events |= displayPiece(type);
    return events;
  }

  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.whiffT > 0) state.whiffT = Math.max(0, state.whiffT - dt);
    if (state.bellowsT > 0) state.bellowsT = Math.max(0, state.bellowsT - dt);
    if (state.oilT > 0) state.oilT = Math.max(0, state.oilT - dt);
    if (state.tongsT > 0) state.tongsT = Math.max(0, state.tongsT - dt);
    if (state.apprenticeT > 0) state.apprenticeT = Math.max(0, state.apprenticeT - dt);
    if (state.smithStrike > 0) state.smithStrike = Math.max(0, state.smithStrike - dt);
    if (state.powerup && state.powerup.t > 0) state.powerup.t = Math.max(0, state.powerup.t - dt);

    // --- anvil movement: accelerate toward the pointer (or arrow keys) ---
    const target = input.pointerX;
    const keyDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let desired = 0;
    if (keyDir !== 0) desired = keyDir * ANVIL.speed;
    else {
      const dx = target - anvil.x;
      desired = Math.max(-ANVIL.speed, Math.min(ANVIL.speed, dx * 8));
    }
    // Stoking (hold Space with no piece on the anvil) slows the anvil.
    const stoking = input.space && !state.piece && !harmless;
    anvil.stoking = stoking;
    if (stoking) desired *= ANVIL.stokeSlow;
    anvil.vx += (desired - anvil.vx) * Math.min(1, dt * 14);
    anvil.x += anvil.vx * dt;
    anvil.x = Math.max(ANVIL.width / 2, Math.min(FIELD.width - ANVIL.width / 2, anvil.x));

    // --- anvil heat: stoking reheats, drafts and work cool it ---
    if (stoking) anvil.heat = Math.min(ANVIL.heatMax, anvil.heat + ANVIL.stokeRate * dt);
    else anvil.heat = Math.max(0, anvil.heat - ANVIL.passiveCool * dt);
    // Cold draft: blows across, drains heat faster.
    if (state.draft.active) {
      state.draft.t -= dt;
      anvil.heat = Math.max(0, anvil.heat - ANVIL.draftDrain * dt);
      if (state.draft.t <= 0) {
        state.draft.active = false;
        state.draft.nextIn = DRAFT.gapMin + random() * (DRAFT.gapMax - DRAFT.gapMin);
      }
    } else {
      state.draft.nextIn -= dt;
      if (state.draft.nextIn <= 0 && !harmless) {
        state.draft.active = true;
        state.draft.t = DRAFT.duration;
      }
    }

    if (harmless) {
      // Title-screen backdrop: drops fall and vanish; nothing is caught,
      // scored, or lost. The anvil still slides for the backdrop.
      state.spawnT -= dt;
      if (state.spawnT <= 0) { spawnDrop(); state.spawnT = state.order.zone.spawn; }
      for (const item of items) {
        if (!item.active) continue;
        item.y += item.vy * dt;
        if (item.y > FIELD.groundY) item.active = false;
      }
      return 0;
    }
    if (state.over) return 0;

    // --- order timer ---
    state.order.timeLeft -= dt;
    if (state.order.timeLeft <= 0) {
      // The order's deadline passed: lose a life and move to the next order.
      state.order = state.nextOrder;
      state.nextOrder = makeOrder(state.order.n + 1);
      state.powerupSpawned = false;
      events = loseLife(events);
      if (state.over) return events;
    }

    // --- spawning ---
    state.spawnT -= dt;
    if (state.spawnT <= 0) {
      spawnDrop();
      let interval = state.order.zone.spawn;
      if (state.order.modifier === 'bulk') interval *= 1.2;
      if (state.order.isBoss) interval *= BOSS.spawnScale;
      state.spawnT = interval * (0.85 + random() * 0.3);
    }
    state.cinderT -= dt;
    if (state.cinderT <= 0) {
      spawnCinder();
      state.cinderT = 6 + random() * 5;
    }
    // One power-up per order, mid-order.
    if (!state.powerupSpawned && state.order.timeLeft < state.order.total * 0.55) {
      spawnPowerup();
      state.powerupSpawned = true;
    }

    // --- the piece on the anvil: ring, heat, cat ---
    const piece = state.piece;
    if (piece) {
      if (piece.state === 'hot') {
        const spec = PIECES[piece.type];
        let ringDur = spec.ring * state.order.zone.timing;
        if (state.oilT > 0) ringDur *= 1.25;
        piece.ringT -= dt;
        // Mithral Dust: auto-PERFECT the moment the ring enters the band.
        if (state.mithral > 0 && piece.ringT / ringDur <= spec.perfect) {
          state.mithral -= 1;
          events |= hammerPiece();
        } else if (piece.ringT <= 0) {
          // The ring expired: the piece cracks.
          state.piece = null;
          state.cracks += 1;
          resetCombo();
          events |= EVENT_CRACK;
        }
      } else {
        // Shaped: cooling, and the cat is watching.
        piece.heat = Math.max(0, piece.heat - (100 / PIECE_COOL_TIME) * dt);
        piece.catT -= dt;
        if (piece.catT <= 0) {
          // The cat leaps and bats the piece off the anvil.
          cat.leaping = true;
          cat.leapT = 0.4;
          cat.fromX = cat.x;
          cat.toX = anvil.x;
          state.piece = null;
          resetCombo();
          events |= EVENT_CAT;
        } else if (piece.heat <= 0) {
          // Cold: worth half its hammer score, already paid — it just
          // goes to the display rack.
          const type = piece.type;
          state.piece = null;
          events |= displayPiece(type);
        }
      }
    }

    // --- the cat walks the shelf; a leap animates toward the anvil ---
    if (cat.leaping) {
      cat.leapT -= dt;
      const f = 1 - Math.max(0, cat.leapT / 0.4);
      cat.x = cat.fromX + (cat.toX - cat.fromX) * f;
      if (cat.leapT <= 0) {
        cat.leaping = false;
        cat.x = Math.max(SHELF.x0, Math.min(SHELF.x1, cat.x));
        cat.dir = cat.x < FIELD.width / 2 ? 1 : -1;
      }
    } else {
      cat.x += cat.dir * CAT.speed * dt;
      if (cat.x > SHELF.x1) { cat.x = SHELF.x1; cat.dir = -1; }
      if (cat.x < SHELF.x0) { cat.x = SHELF.x0; cat.dir = 1; }
    }

    // --- hammer / quench presses ---
    if (input.spacePressed) {
      // One press, one action. The hammer takes it when the ring is in a
      // hittable band (or the Apprentice is active); otherwise a burning
      // cinder is quenched. A cinder must not steal a hammer that would
      // land, and a press must not whiff while a cinder burns.
      let handled = 0;
      if (piece && piece.state === 'shaped') {
        handled = quenchPiece();
      } else if (piece && piece.state === 'hot') {
        const spec = PIECES[piece.type];
        let ringDur = spec.ring * state.order.zone.timing;
        if (state.oilT > 0) ringDur *= 1.25;
        const inBand = piece.ringT / ringDur <= GOOD_BAND || state.apprenticeT > 0;
        if (inBand || !state.cinderBurn) handled = hammerPiece();
      }
      if (!handled && state.cinderBurn) {
        state.cinderBurn = null;
        addScore(CINDER.bonus);
        bumpCombo();
        events |= EVENT_CINDER_BONUS;
      } else {
        events |= handled;
      }
    }

    // --- falling items: fall, curve, land on the anvil or the ground ---
    const anvilTop = ANVIL.y - ANVIL.height / 2;
    const anvilLeft = anvil.x - ANVIL.width / 2;
    const anvilRight = anvil.x + ANVIL.width / 2;
    for (const item of items) {
      if (!item.active) continue;
      item.y += item.vy * dt;
      if (item.curve !== 0) {
        item.phase += dt * 2;
        item.x += Math.sin(item.phase) * item.curve * dt;
      }
      if (item.kind === KIND_POWERUP && state.tongsT > 0) {
        // Magnet tongs pull drops toward the anvil.
        const dx = anvil.x - item.x;
        item.x += Math.max(-260, Math.min(260, dx * 3)) * dt;
      } else if (item.kind === KIND_DROP && state.tongsT > 0) {
        const dx = anvil.x - item.x;
        item.x += Math.max(-260, Math.min(260, dx * 3)) * dt;
      }
      if (item.y >= FIELD.groundY) {
        item.active = false;
        continue;
      }
      // Reaching the anvil's height: does it land on the anvil?
      if (item.y + item.radius >= anvilTop && item.y - item.radius <= anvilTop + ANVIL.height) {
        const overlaps = item.x + item.radius > anvilLeft && item.x - item.radius < anvilRight;
        if (!overlaps) continue;
        if (item.kind === KIND_DROP) {
          if (anvil.heat < ANVIL.coldAt) {
            // A cold anvil: the drop bounces off, lost.
            item.active = false;
            events |= EVENT_BOUNCE;
            continue;
          }
          if (state.piece) {
            // The anvil is busy: the drop bounces off, lost.
            item.active = false;
            events |= EVENT_BOUNCE;
            continue;
          }
          // Caught: the drop becomes the piece on the anvil.
          const spec = PIECES[item.type];
          let ringDur = spec.ring * state.order.zone.timing;
          if (state.oilT > 0) ringDur *= 1.25;
          state.piece = { type: item.type, state: 'hot', ringT: ringDur, ringDur, heat: 100, catT: CAT.patience };
          item.active = false;
          events |= EVENT_CATCH;
        } else if (item.kind === KIND_CINDER) {
          // A cinder on the anvil: it burns. Press Space within the
          // window to quench it for a bonus; otherwise it costs a life
          // when the window expires (see the burning-cinder section below).
          item.active = false;
          state.cinderBurn = { t: CINDER.quenchWindow };
        } else if (item.kind === KIND_POWERUP) {
          item.active = false;
          applyPowerup(item.powerType);
          events |= EVENT_POWERUP;
        }
      }
    }

    // --- a burning cinder: the quench window ticks down ---
    if (state.cinderBurn) {
      state.cinderBurn.t -= dt;
      if (state.cinderBurn.t <= 0) {
        state.cinderBurn = null;
        events = loseLife(events);
        if (state.over) return events;
      }
    }

    return events;
  }

  reset();
  return { state, reset, step, zoneFor, makeOrder };
}
