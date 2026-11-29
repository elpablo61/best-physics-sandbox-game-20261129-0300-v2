// parts.js — factories that turn a player's drag or click into live physics.
// Every factory welds onto nearby points (within WELD_RADIUS) so beams join
// into real structures instead of floating past each other. A part is a small
// record { kind, points, constraints, ... } that the renderer draws and the
// input layer grabs, erases and detonates.

import { addConstraint, addPoint, findPointNear, removePoint } from './physics.js';

export const WELD_RADIUS = 18;

let nextPartId = 1;

function newPart(kind, extra = {}) {
  return { id: nextPartId++, kind, points: [], constraints: [], dead: false, ...extra };
}

/** Reuse a nearby joint or plant a fresh point. `anchor` marks a builder's
 * joint: once it rests on the ground the solver holds it there. */
function joint(p, x, y, invM, r, anchor = false) {
  const near = findPointNear(p, x, y, WELD_RADIUS);
  if (near >= 0) {
    if (anchor) p.points[near].anchor = true;
    return near;
  }
  return addPoint(p, x, y, { invM, r, anchor });
}

function register(state, part) {
  state.parts.push(part);
  return part;
}

/** A chunky wooden beam. Snaps when stretched 28% past its length. */
export function makeBeam(state, x1, y1, x2, y2, opts = {}) {
  const anchor = opts.anchor ?? true;
  const p = state.physics;
  const a = joint(p, x1, y1, 0.35, 2, anchor);
  const b = joint(p, x2, y2, 0.35, 2, anchor);
  if (a === b) return null;
  const c = addConstraint(p, a, b, { stiff: 1, breakStrain: 1.28, kind: 'wood' });
  const part = newPart('beam', { x1, y1, x2, y2 });
  part.points = [a, b];
  part.constraints = [c];
  return register(state, part);
}

/** A thin light plank. Weaker than a beam: snaps at 18% stretch. */
export function makePlank(state, x1, y1, x2, y2, opts = {}) {
  const anchor = opts.anchor ?? true;
  const p = state.physics;
  const a = joint(p, x1, y1, 0.6, 2, anchor);
  const b = joint(p, x2, y2, 0.6, 2, anchor);
  if (a === b) return null;
  const c = addConstraint(p, a, b, { stiff: 1, breakStrain: 1.18, kind: 'plank' });
  const part = newPart('plank', { x1, y1, x2, y2 });
  part.points = [a, b];
  part.constraints = [c];
  return register(state, part);
}

/** A coil spring: soft, stretchy, great for catapults. */
export function makeSpring(state, x1, y1, x2, y2, opts = {}) {
  const anchor = opts.anchor ?? true;
  const p = state.physics;
  const a = joint(p, x1, y1, 0.5, 2, anchor);
  const b = joint(p, x2, y2, 0.5, 2, anchor);
  if (a === b) return null;
  const c = addConstraint(p, a, b, { stiff: 0.32, breakStrain: 2.2, kind: 'spring' });
  const part = newPart('spring', { x1, y1, x2, y2 });
  part.points = [a, b];
  part.constraints = [c];
  return register(state, part);
}

/** A rolling wheel. Drive keys spin every wheel that touches something. */
export function makeWheel(state, x, y) {
  const p = state.physics;
  const a = addPoint(p, x, y, { invM: 0.25, r: 24 });
  const part = newPart('wheel', { x, y, angle: 0 });
  part.points = [a];
  state.wheels.push(a);
  return register(state, part);
}

/** A heavy steel wrecking ball. Mass is what knocks towers down. */
export function makeBall(state, x, y) {
  const p = state.physics;
  const a = addPoint(p, x, y, { invM: 0.04, r: 30 });
  const part = newPart('ball', { x, y });
  part.points = [a];
  return register(state, part);
}

/** A boom keg. Click it (or call detonateBomb) and it goes up. */
export function makeBomb(state, x, y) {
  const p = state.physics;
  const a = addPoint(p, x, y, { invM: 0.15, r: 17 });
  const part = newPart('bomb', { x, y, fuse: 0 });
  part.points = [a];
  return register(state, part);
}

/** A wooden crate: four corners, braced with diagonals, hard to deform. */
export function makeCrate(state, cx, cy, size = 62) {
  const p = state.physics;
  const h = size / 2;
  const corners = [
    joint(p, cx - h, cy - h, 0.5, 5),
    joint(p, cx + h, cy - h, 0.5, 5),
    joint(p, cx + h, cy + h, 0.5, 5),
    joint(p, cx - h, cy + h, 0.5, 5),
  ];
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
  const cons = edges.map(([a, b]) =>
    addConstraint(p, corners[a], corners[b], { stiff: 1, breakStrain: 1.5, kind: 'rigid' }));
  const part = newPart('crate', { cx, cy, size });
  part.points = corners;
  part.constraints = cons;
  return register(state, part);
}

/** The golden star. Light, and welded to its perch until something jolts it. */
export function makeStar(state, x, y, perchPoint = -1) {
  const p = state.physics;
  const a = addPoint(p, x, y, { invM: 1.0, r: 14 });
  const part = newPart('star', { x, y });
  part.points = [a];
  if (perchPoint >= 0) {
    const c = addConstraint(p, a, perchPoint, {
      stiff: 1, breakStrain: 1.12, kind: 'weld', rest: Math.hypot(x - p.points[perchPoint].x, y - p.points[perchPoint].y),
    });
    part.constraints = [c];
  }
  state.star = part;
  return register(state, part);
}

/**
 * The little red cart: a rigid chassis on two driven wheels.
 * Axles are short and strong so driving never tears the wheels off.
 */
export function makeCart(state, cx, cy) {
  const p = state.physics;
  const hw = 66;
  const hh = 15;
  const corners = [
    addPoint(p, cx - hw, cy - hh, { invM: 0.3, r: 4 }),
    addPoint(p, cx + hw, cy - hh, { invM: 0.3, r: 4 }),
    addPoint(p, cx + hw, cy + hh, { invM: 0.3, r: 4 }),
    addPoint(p, cx - hw, cy + hh, { invM: 0.3, r: 4 }),
  ];
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
  const cons = edges.map(([a, b]) =>
    addConstraint(p, corners[a], corners[b], { stiff: 1, breakStrain: 1.5, kind: 'chassis' }));
  const wheels = [];
  for (const [wx, anchor] of [[cx - 44, 3], [cx + 44, 2]]) {
    // The wheel sits 3 px clear of the chassis belly so it never overlaps
    // the chassis's own collision envelope (which would shove it every step).
    const w = addPoint(p, wx, cy + hh + 27, { invM: 0.25, r: 24 });
    wheels.push(w);
    state.wheels.push(w);
    cons.push(addConstraint(p, w, corners[anchor], { stiff: 1, breakStrain: 1.8, kind: 'axle' }));
  }
  const part = newPart('cart', { cx, cy, angle: 0 });
  part.points = [...corners, ...wheels];
  part.constraints = cons;
  part.wheels = wheels;
  state.cart = part;
  return register(state, part);
}

/** Remove a part and all of its physics from the world. */
export function removePart(state, part) {
  if (!part || part.dead) return;
  part.dead = true;
  for (const idx of part.points) {
    // A point shared by a living part must stay: only kill lone points.
    const shared = state.parts.some((other) => !other.dead && other !== part && other.points.includes(idx));
    if (!shared) removePoint(state.physics, idx);
  }
  for (const c of part.constraints) {
    state.physics.constraints[c].dead = true;
  }
  state.wheels = state.wheels.filter((w) => !part.points.includes(w));
  if (state.cart === part) state.cart = null;
  if (state.star === part) state.star = null;
}

/** Distance from a pointer to a part (0 = touching it), for grab hit-testing. */
export function pointerDistanceToPart(state, part, x, y) {
  const p = state.physics;
  if (part.dead) return Infinity;
  if (part.kind === 'beam' || part.kind === 'plank' || part.kind === 'spring') {
    const a = p.points[part.points[0]];
    const b = p.points[part.points[1]];
    if (!a || !b || a.dead || b.dead) return Infinity;
    return distToSegment(x, y, a.x, a.y, b.x, b.y);
  }
  // Circles and boxes: distance to the nearest live point, minus its body.
  let best = Infinity;
  for (const idx of part.points) {
    const pt = p.points[idx];
    if (!pt || pt.dead) continue;
    const d = Math.hypot(pt.x - x, pt.y - y) - pt.r;
    if (d < best) best = d;
  }
  return best;
}

export function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}
