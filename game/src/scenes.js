// scenes.js — the four starting yards, plus staged moments for screenshots.
// A scene resets the physics world, lays its ground polyline, and builds its
// set with the same factories the player uses, so every yard is a fair build.

import { addConstraint, addPoint, createPhysics, explode, findPointNear } from './physics.js';
import { makeBall, makeBeam, makeBomb, makeCart, makeCrate, makePlank, makeSpring, makeStar, removePart } from './parts.js';
import { CHALLENGES, GROUND_Y } from './world.js';

function freshState(state) {
  state.physics = createPhysics();
  state.parts = [];
  state.wheels = [];
  state.cart = null;
  state.star = null;
  state.ring = null;
  state.flag = null;
  state.crane = null;
  state.particles = [];
  state.shake = 0;
  state.autoDrive = 0;
  state.partsPlaced = 0;
}

/** Flat yard, wall to wall. Low friction: wheels roll, structures stand. */
function flatGround(state) {
  state.ground = [{ x1: 0, y1: GROUND_Y, x2: 1280, y2: GROUND_Y, fric: 0.15 }];
}

function flatBeam(state, x1, y1, x2, y2) {
  // Scene carpentry never anchors: only the player's own builds get held
  // by the ground, so towers and cranes settle instead of shearing.
  const part = makeBeam(state, x1, y1, x2, y2, { anchor: false });
  if (part) part.user = false;
  return part;
}

/** A rope between two live points: pulls only, never pushes. */
function rope(state, ax, ay, bx, by, rest) {
  const p = state.physics;
  const a = findPointNear(p, ax, ay, 18);
  const b = findPointNear(p, bx, by, 18);
  if (a < 0 || b < 0 || a === b) return -1;
  return addConstraint(p, a, b, { stiff: 1, breakStrain: 1.7, kind: 'rope', rest });
}

/**
 * Tower Takedown: a welded lattice tower, three posts by four storeys, with
 * the golden star perched on top. Every joint starts exactly at rest length,
 * so the tower stands perfectly still until something hits it.
 */
export function buildTowerScene(state) {
  freshState(state);
  flatGround(state);
  const posts = [900, 960, 1020];
  // Levels sit on the ground line minus the joints' radius (698, not 700),
  // so the tower starts exactly at rest instead of bouncing up as the
  // ground pushes its feet out of the dirt.
  const levels = [698, 608, 518, 428, 338];
  for (const x of posts) {
    for (let i = 0; i < levels.length - 1; i++) {
      flatBeam(state, x, levels[i], x, levels[i + 1]);
    }
  }
  for (let i = 1; i < levels.length; i++) {
    flatBeam(state, 900, levels[i], 960, levels[i]);
    flatBeam(state, 960, levels[i], 1020, levels[i]);
  }
  // Diagonals on EVERY storey turn the lattice into a rigid truss: a
  // rectangle with no diagonal is a four-bar linkage that shears and the
  // whole tower leans over on its own. Alternating V and inverted-V.
  flatBeam(state, 900, 698, 960, 608);
  flatBeam(state, 1020, 698, 960, 608);
  flatBeam(state, 900, 608, 960, 518);
  flatBeam(state, 1020, 608, 960, 518);
  flatBeam(state, 900, 518, 960, 428);
  flatBeam(state, 1020, 518, 960, 428);
  flatBeam(state, 900, 428, 960, 338);
  flatBeam(state, 1020, 428, 960, 338);
  const perch = findPointNear(state.physics, 960, 338, 18);
  makeStar(state, 960, 310, perch);
  // Toys for the player: a ball to throw and a keg for the base.
  const ball = makeBall(state, 200, 670);
  if (ball) ball.user = false;
  const bomb = makeBomb(state, 820, 683);
  if (bomb) bomb.user = false;
}

/**
 * Bridge the Gap: a pit in the ground, a cart on the left cliff, a green
 * flag on the right. The player spans the pit and drives across.
 */
export function buildBridgeScene(state) {
  freshState(state);
  state.ground = [
    { x1: 0, y1: GROUND_Y, x2: 560, y2: GROUND_Y, fric: 0.15 },
    { x1: 560, y1: GROUND_Y, x2: 560, y2: 800, fric: 0.2 },
    { x1: 560, y1: 800, x2: 720, y2: 800, fric: 0.15 },
    { x1: 720, y1: 800, x2: 720, y2: GROUND_Y, fric: 0.2 },
    { x1: 720, y1: GROUND_Y, x2: 1280, y2: GROUND_Y, fric: 0.15 },
  ];
  state.flag = { x: 830, y: GROUND_Y };
  const cart = makeCart(state, 430, 634);
  if (cart) cart.user = false;
  // No spare parts lying on the cart's path: a plank under a wheel fights
  // the ground collision and catapults the cart. The toolbar is the supply.
}

/**
 * Sky Launch: a golden ring floats high over the yard; crates, a ball and a
 * spring wait on the ground for the player to build a launcher.
 */
export function buildSkyScene(state) {
  freshState(state);
  flatGround(state);
  state.ring = { x: 820, y: 300, r: 46 };
  const c1 = makeCrate(state, 300, 669);
  if (c1) c1.user = false;
  const c2 = makeCrate(state, 372, 669);
  if (c2) c2.user = false;
  const ball = makeBall(state, 150, 670);
  if (ball) ball.user = false;
  const spring = makeSpring(state, 520, 694, 580, 656);
  if (spring) spring.user = false;
}

/**
 * Free Play: a cart, stacked planks with a star on top, crates, a ball, a
 * spring, and a little A-frame crane with a swinging wrecking ball.
 */
export function buildFreeScene(state) {
  freshState(state);
  flatGround(state);
  const cart = makeCart(state, 300, 634);
  if (cart) cart.user = false;
  // A little crate stack with a loose star on top (crates weld corner to
  // corner, so the stack stands; planks left floating would just fall).
  const s1 = makeCrate(state, 765, 669);
  const s2 = makeCrate(state, 765, 607);
  for (const c of [s1, s2]) if (c) c.user = false;
  const star = makeStar(state, 765, 560);
  if (star) star.user = false;
  const c1 = makeCrate(state, 480, 669);
  const c2 = makeCrate(state, 548, 669);
  for (const c of [c1, c2]) if (c) c.user = false;
  const ball = makeBall(state, 150, 670);
  if (ball) ball.user = false;
  const spring = makeSpring(state, 900, 694, 960, 656);
  if (spring) spring.user = false;
  // A-frame crane: two legs, a tie beam, a mast, a jib held by a tie rope,
  // and a wrecking ball hanging from the jib on a rope. Wide feet keep it
  // upright even when the ball swings.
  flatBeam(state, 1000, 700, 1120, 320);
  flatBeam(state, 1240, 700, 1120, 320);
  flatBeam(state, 1057, 520, 1183, 520);
  flatBeam(state, 1120, 320, 1120, 210); // mast
  flatBeam(state, 1120, 320, 1010, 320); // jib
  rope(state, 1120, 210, 1010, 320, Math.hypot(110, 110)); // tie rope
  const wreck = makeBall(state, 1010, 470);
  if (wreck) {
    wreck.user = false;
    wreck.kind = 'wreckball';
  }
  rope(state, 1010, 320, 1010, 470, 150);
  state.crane = { x: 1120, y: 320 };
}

/** Give a live point a velocity (px/s) by shifting its previous position. */
function launchPoint(state, idx, vx, vy) {
  const pt = state.physics.points[idx];
  if (!pt) return;
  pt.ox = pt.x - vx / 60;
  pt.oy = pt.y - vy / 60;
}

/**
 * Stage a screenshot moment with the real factories and the real physics,
 * then say how long to let it run before the shutter. The caller waits
 * `waitMs` of live game time and screenshots the page.
 */
export function stageShot(state, name) {
  // A staged shot sets its own challenge directly (no selectChallenge), so
  // it must name its own banner — and keep it short, so the banner has
  // faded by the time the shutter fires.
  const stageBanner = (id) => {
    state.challenge = id;
    state.banner = `${CHALLENGES[id].title} — go!`;
    state.bannerUntil = state.time + 1.0;
  };
  if (name === 'tower-collapse') {
    buildTowerScene(state);
    stageBanner('tower');
    const ball = makeBall(state, 960, 40);
    if (ball) ball.user = false;
    return { waitMs: 6500 };
  }
  if (name === 'free-play') {
    buildFreeScene(state);
    stageBanner('free');
    const ball = makeBall(state, 620, 180);
    if (ball) {
      ball.user = false;
      launchPoint(state, ball.points[0], 260, 60);
    }
    return { waitMs: 1400 };
  }
  if (name === 'bridge-crossing') {
    buildBridgeScene(state);
    stageBanner('bridge');
    const b1 = makeBeam(state, 545, 692, 640, 692);
    const b2 = makeBeam(state, 640, 692, 745, 692);
    for (const b of [b1, b2]) {
      if (b) {
        b.user = true;
        state.partsPlaced++;
        state.bridgePieces++;
      }
    }
    state.autoDrive = 1;
    return { waitMs: 7500 };
  }
  if (name === 'sky-launch') {
    buildSkyScene(state);
    stageBanner('sky');
    const crate = makeCrate(state, 820, 669);
    if (crate) {
      crate.user = true;
      state.partsPlaced++;
      state.skyCrates++;
    }
    const bomb = makeBomb(state, 820, 694);
    if (bomb) {
      bomb.user = true;
      // Light it at once: the crate goes up, the shutter catches it at the ring.
      const pt = state.physics.points[bomb.points[0]];
      state.events.push(...explode(state.physics, pt.x, pt.y, 300, 1800));
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 200 + Math.random() * 320;
        state.particles.push({
          x: pt.x, y: pt.y,
          vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120,
          life: 0, maxLife: 0.5 + Math.random() * 0.7,
          size: 2 + Math.random() * 4,
          color: i % 2 ? '#ff9a3c' : '#ffd23c',
          kind: 'spark',
        });
      }
      state.shake = 14;
      removePart(state, bomb);
    }
    return { waitMs: 520 };
  }
  return { waitMs: 500 };
}
