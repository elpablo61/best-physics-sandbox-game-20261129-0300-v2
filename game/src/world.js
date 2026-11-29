// world.js — game state, the four challenges, scoring and effects.
// Pure logic: no DOM here, so the same step can run in a browser or in a
// headless Node probe. Sounds and particles leave as events the shell plays.

import { createPhysics, explode, stepPhysics, STEP } from './physics.js';
import { removePart } from './parts.js';
import { buildBridgeScene, buildFreeScene, buildSkyScene, buildTowerScene } from './scenes.js';

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 800;
export const GROUND_Y = 700;

export const CHALLENGES = {
  tower: {
    id: 'tower',
    title: 'Tower Takedown',
    blurb: 'Knock the golden star off the tower and onto the dirt.',
    hint: 'The star sits on top of the tower. Drop a heavy ball, swing the wrecking ball — or plant a boom keg at its base. When the star touches the ground, you win!',
  },
  bridge: {
    id: 'bridge',
    title: 'Bridge the Gap',
    blurb: 'Build a bridge over the pit, then drive the cart across it.',
    hint: 'A cart waits on the left cliff. Span the pit with beams and planks — wood snaps if it is stretched too far — then hold D to drive the cart to the green flag! A lighter bridge (fewer pieces) earns more stars.',
  },
  sky: {
    id: 'sky',
    title: 'Sky Launch',
    blurb: 'Launch a crate up into the floating ring.',
    hint: 'The golden ring floats high over the yard. Build a ramp or a spring launcher, or blast a crate skyward with a boom keg. Land the crate inside the ring!',
  },
  free: {
    id: 'free',
    title: 'Free Play',
    blurb: 'No goal. Build the wildest machine you can.',
    hint: 'The whole yard is yours. Build a tower, a catapult, a wobbly vehicle — then smash it and build it better. Stars come from the three challenges on the right.',
  },
};

export function createGame() {
  const state = {
    physics: createPhysics(),
    parts: [],
    wheels: [],
    cart: null,
    star: null,
    challenge: 'tower',
    stars: { tower: 0, bridge: 0, sky: 0 },
    ground: [],
    ring: null, // {x, y, r}
    flag: null, // {x, y}
    crane: null, // {x, y, ball} wrecking-ball crane in free play
    partsPlaced: 0,
    breaks: 0,
    bridgePieces: 0,
    skyCrates: 0,
    won: false,
    winAt: 0,
    time: 0,
    paused: false,
    muted: false,
    particles: [], // {x,y,vx,vy,life,maxLife,size,color,kind}
    shake: 0,
    toast: '',
    toastUntil: 0,
    banner: '',
    bannerUntil: 0,
    events: [], // sound/effect events for the shell, drained every step
    driveDir: 0, // -1 left, +1 right, from held keys
    autoDrive: 0, // staged scenes (screenshots) can drive the cart hands-free
  };
  selectChallenge(state, 'tower');
  return state;
}

export function totalStars(state) {
  return state.stars.tower + state.stars.bridge + state.stars.sky;
}

export function selectChallenge(state, id) {
  const builders = { tower: buildTowerScene, bridge: buildBridgeScene, sky: buildSkyScene, free: buildFreeScene };
  (builders[id] ?? buildTowerScene)(state);
  state.challenge = id;
  state.won = false;
  state.winAt = 0;
  state.bridgePieces = 0;
  state.skyCrates = 0;
  state.banner = `${CHALLENGES[id].title} — go!`;
  state.bannerUntil = state.time + 2.2;
}

export function resetChallenge(state) {
  const breaks = state.breaks;
  selectChallenge(state, state.challenge);
  state.breaks = breaks; // breaks are a career total, resets keep them
}

export function clearUserParts(state) {
  for (const part of [...state.parts]) {
    if (part.user) removePartSafe(state, part);
  }
  state.partsPlaced = 0;
}

function removePartSafe(state, part) {
  removePart(state, part);
}

export function showToast(state, text, seconds = 2.4) {
  state.toast = text;
  state.toastUntil = state.time + seconds;
}

export function showBanner(state, text, seconds = 2.6) {
  state.banner = text;
  state.bannerUntil = state.time + seconds;
}

export function burstParticles(state, x, y, n, color, speed = 260) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    state.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 120,
      life: 0,
      maxLife: 0.5 + Math.random() * 0.7,
      size: 2 + Math.random() * 4,
      color,
      kind: Math.random() < 0.3 ? 'spark' : 'debris',
    });
  }
  if (state.particles.length > 400) state.particles.splice(0, state.particles.length - 400);
}

export function detonateBomb(state, bombPart) {
  const p = state.physics;
  const idx = bombPart.points[0];
  const pt = p.points[idx];
  if (!pt || pt.dead) return;
  const { x, y } = pt;
  const events = explode(p, x, y, 300, 1800);
  state.events.push(...events);
  burstParticles(state, x, y, 26, '#ff9a3c', 420);
  burstParticles(state, x, y, 14, '#ffd23c', 520);
  state.shake = Math.max(state.shake, 14);
  removePart(state, bombPart);
}

function stepParticles(state, dt) {
  for (const pt of state.particles) {
    pt.life += dt;
    pt.vy += 900 * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.y > GROUND_Y - 2) { pt.y = GROUND_Y - 2; pt.vy *= -0.35; pt.vx *= 0.7; }
  }
  state.particles = state.particles.filter((pt) => pt.life < pt.maxLife);
}

/** One fixed step of the whole game. `input` is {left, right} drive keys. */
export function stepGame(state, input = {}) {
  if (state.paused) return [];
  const dt = STEP;
  state.time += dt;
  state.driveDir = state.autoDrive || (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const physEvents = stepPhysics(state.physics, state.ground, {
    dt,
    driveDir: state.driveDir,
    wheels: state.wheels,
  });
  for (const e of physEvents) {
    state.events.push(e);
    if (e.type === 'snap') {
      state.breaks++;
      burstParticles(state, e.x, e.y, 8, '#c98a4b', 200);
      state.shake = Math.max(state.shake, 4);
    }
    if (e.type === 'boom') state.shake = Math.max(state.shake, 14);
  }
  stepParticles(state, dt);
  state.shake = Math.max(0, state.shake - 30 * dt);
  checkGoals(state);
  return state.events.splice(0);
}

function checkGoals(state) {
  if (state.won) return;
  if (state.challenge === 'tower' && state.star) {
    const pt = state.physics.points[state.star.points[0]];
    if (pt && !pt.dead && pt.y >= GROUND_Y - 16) {
      state.stars.tower = 3;
      win(state, 'Tower down! The star hit the dirt. ★★★');
    }
    return;
  }
  if (state.challenge === 'bridge' && state.cart) {
    const c = cartCenter(state);
    if (c && c.x > 790 && c.y < 760) {
      // A jump across the pit with no bridge at all still counts — one star.
      state.stars.bridge = state.bridgePieces === 0 ? 1 : state.bridgePieces <= 6 ? 3 : 2;
      win(state, `Across the gap! Bridge the Gap: ${'★'.repeat(state.stars.bridge)}${'☆'.repeat(3 - state.stars.bridge)}`);
    }
    return;
  }
  if (state.challenge === 'sky' && state.ring) {
    for (const part of state.parts) {
      if (part.kind !== 'crate' || part.dead) continue;
      const c = partCenter(state, part);
      if (c && Math.hypot(c.x - state.ring.x, c.y - state.ring.y) < state.ring.r) {
        state.stars.sky = state.skyCrates <= 2 ? 3 : state.skyCrates <= 4 ? 2 : 1;
        win(state, `Ringed it! Sky Launch: ${'★'.repeat(state.stars.sky)}${'☆'.repeat(3 - state.stars.sky)}`);
        return;
      }
    }
  }
}

function win(state, message) {
  state.won = true;
  state.winAt = state.time;
  state.events.push({ type: 'ding' });
  showBanner(state, message, 4);
  const c = state.challenge === 'sky' && state.ring
    ? { x: state.ring.x, y: state.ring.y }
    : state.star ? partCenter(state, state.star) : { x: 640, y: 300 };
  if (c) burstParticles(state, c.x, c.y, 40, '#ffd23c', 380);
}

export function cartCenter(state) {
  return state.cart ? partCenter(state, state.cart) : null;
}

export function partCenter(state, part) {
  const p = state.physics;
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (const idx of part.points) {
    const pt = p.points[idx];
    if (!pt || pt.dead) continue;
    sx += pt.x;
    sy += pt.y;
    n++;
  }
  return n === 0 ? null : { x: sx / n, y: sy / n };
}

/** Count a fresh user-built piece toward the bridge's lightness score. */
export function noteUserPiece(state, kind) {
  state.partsPlaced++;
  if (state.challenge === 'bridge' && (kind === 'beam' || kind === 'plank')) state.bridgePieces++;
  if (state.challenge === 'sky' && kind === 'crate') state.skyCrates++;
}
