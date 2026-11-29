// physics.js — a small Verlet point-and-constraint engine for Wreck Yard.
// No DOM, no network: pure simulation so it can be probed headlessly in Node.
// Points carry implicit velocity (current minus previous position). Distance
// constraints hold parts together and snap (break) when stretched too far.
// Collision: points against the ground polyline, circles against each other,
// and round points against the segments of beams, planks and crates.

export const GRAVITY = 1500; // px / s^2, tuned so a dropped ball feels heavy
export const STEP = 1 / 60;

export function createPhysics() {
  return {
    points: [], // {x,y,ox,oy,invM,r,ground,contact,dead}
    constraints: [], // {a,b,rest,stiff,breakStrain,broken,kind,dead}
    breaks: 0, // total constraints snapped so far
  };
}

export function addPoint(p, x, y, opts = {}) {
  const pt = {
    x, y, ox: x, oy: y,
    invM: opts.invM ?? 0.5, // 0 = pinned in place
    r: opts.r ?? 2, // collision radius (2 = a bare structural joint)
    ground: false, // touching the ground this step
    contact: false, // touching anything this step
    anchor: opts.anchor ?? false, // a builder's joint: may be held by the ground (see below)
    dead: false,
  };
  p.points.push(pt);
  return p.points.length - 1;
}

export function addConstraint(p, a, b, opts = {}) {
  const pa = p.points[a];
  const pb = p.points[b];
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const c = {
    a, b,
    rest: opts.rest ?? Math.hypot(dx, dy),
    stiff: opts.stiff ?? 1, // 1 = rigid, <1 = soft (springs)
    breakStrain: opts.breakStrain ?? 1.3, // snaps past this stretch ratio
    kind: opts.kind ?? 'wood', // wood | plank | rigid | axle | spring | rope | weld
    broken: false,
    dead: false,
  };
  p.constraints.push(c);
  return p.constraints.length - 1;
}

/** Nearest live point within `radius` of (x, y), or -1. Used to weld parts. */
export function findPointNear(p, x, y, radius) {
  let best = -1;
  let bestD = radius * radius;
  for (let i = 0; i < p.points.length; i++) {
    const pt = p.points[i];
    if (pt.dead || pt.invM === 0) continue;
    const dx = pt.x - x;
    const dy = pt.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/** Half-thickness of a segment, by constraint kind, for collision. */
function halfThick(kind) {
  if (kind === 'wood') return 7;
  if (kind === 'plank') return 5;
  if (kind === 'rigid') return 4;
  if (kind === 'chassis') return 6;
  return 0; // spring / rope / axle / weld have no body to collide with
}

function solveConstraint(p, c) {
  const pa = p.points[c.a];
  const pb = p.points[c.b];
  if (pa.dead || pb.dead) return;
  let dx = pb.x - pa.x;
  let dy = pb.y - pa.y;
  let dist = Math.hypot(dx, dy);
  if (dist === 0) return;
  if (c.kind === 'rope' && dist <= c.rest) return; // rope only pulls, never pushes
  const diff = (dist - c.rest) / dist;
  // A builder's joint resting on the ground is anchored: the solver may not
  // drag it. (Its own gravity, drive and collisions still move it.) This is
  // what keeps a player-built bridge from dragging its ends off the cliffs
  // as its middle sags — but it applies only to builder's joints: a tall
  // truss with anchored feet shears instead of settling, so scene parts
  // (tower, crane, crates) never anchor.
  const ia = pa.ground && pa.anchor ? 0 : pa.invM;
  const ib = pb.ground && pb.anchor ? 0 : pb.invM;
  const w = ia + ib;
  if (w === 0) return;
  const fa = (ia / w) * diff * c.stiff;
  const fb = (ib / w) * diff * c.stiff;
  pa.x += dx * fa;
  pa.y += dy * fa;
  pb.x -= dx * fb;
  pb.y -= dy * fb;
}

/**
 * Push a round point out of a ground segment. The ground is a one-sided
 * surface: the solid sits on one side of the polyline, and anything on that
 * side is pushed back out along the segment's "out" normal (dy, -dx) — so a
 * point that sinks a hair below a flat floor is pushed UP, never dragged
 * through it. Near a segment's ends (a cliff corner) the push is radial
 * from the endpoint instead, so a wheel rolling up to a cliff edge is not
 * shoved sideways into the pit.
 */
function collideGroundPoint(pt, seg, events) {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const len = Math.hypot(dx, dy);
  if (len === 0) return false;
  const t = ((pt.x - seg.x1) * dx + (pt.y - seg.y1) * dy) / (len * len);
  const clamped = Math.max(0, Math.min(1, t));
  const cx = seg.x1 + dx * clamped;
  const cy = seg.y1 + dy * clamped;
  // "Out" normal: the sky side of a polyline walked with the solid below it.
  const onx = dy / len;
  const ony = -dx / len;
  let nx, ny, push;
  if (clamped > 0 && clamped < 1) {
    const d = (pt.x - cx) * onx + (pt.y - cy) * ony;
    // Contact only near the surface: on the air side within the radius, or
    // at most a radius deep on the solid side. A point far on the solid
    // side (a wheel on the cliff top beside a pit wall) belongs to another
    // surface — this wall must not shove it sideways into the pit.
    if (d >= pt.r || d <= -pt.r) return false;
    nx = onx;
    ny = ony;
    push = pt.r - d;
  } else {
    let vx = pt.x - cx;
    let vy = pt.y - cy;
    let dist = Math.hypot(vx, vy);
    if (dist >= pt.r) return false;
    if (dist === 0) { vx = onx; vy = ony; dist = 1; } else { vx /= dist; vy /= dist; }
    nx = vx;
    ny = vy;
    push = pt.r - dist;
  }
  pt.x += nx * push;
  pt.y += ny * push;
  // Friction: bleed off the tangential velocity along the surface.
  const vx = pt.x - pt.ox;
  const vy = pt.y - pt.oy;
  const tx = -ny;
  const ty = nx;
  const tv = vx * tx + vy * ty;
  const fric = seg.fric ?? 0.15;
  pt.ox += tx * tv * fric;
  pt.oy += ty * tv * fric;
  // Static stick: a point barely creeping along the surface stays put.
  // Without this, a bridge's ends slide off the cliffs grain by grain as
  // its middle sags. Wheels get a small stick (they must roll free); a
  // structural joint gets a strong one (it must stay where it was put).
  const vx2 = pt.x - pt.ox;
  const vy2 = pt.y - pt.oy;
  const vt2 = vx2 * tx + vy2 * ty;
  const stick = pt.r >= 14 ? 0.5 : 2.0;
  if (Math.abs(vt2) < stick) {
    const vn2 = vx2 * nx + vy2 * ny;
    pt.ox = pt.x - vn2 * nx;
    pt.oy = pt.y - vn2 * ny;
  }
  // A hard landing is a thud the world can hear.
  const impact = -(vx * nx + vy * ny);
  if (impact > 260 && events) events.push({ type: 'thud', strength: Math.min(1, impact / 900) });
  pt.contact = true;
  if (ny < -0.5) pt.ground = true;
  return true;
}

/** Push a round point out of a beam/plank/crate segment (two-way, mass weighted). */
function collideSegmentPoint(p, pt, c) {
  const h = halfThick(c.kind);
  if (h === 0) return;
  const pa = p.points[c.a];
  const pb = p.points[c.b];
  if (pa.dead || pb.dead) return;
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return;
  let t = ((pt.x - pa.x) * dx + (pt.y - pa.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = pa.x + dx * t;
  const cy = pa.y + dy * t;
  let nx = pt.x - cx;
  let ny = pt.y - cy;
  const need = pt.r + h;
  let dist = Math.hypot(nx, ny);
  if (dist >= need) return;
  if (dist === 0) { nx = 0; ny = -1; dist = 1; } else { nx /= dist; ny /= dist; }
  const push = need - dist;
  // Split the correction between the point and the segment ends, by mass.
  // A grounded builder's joint is anchored: the ground bears the load, so
  // the rolling wheel takes the push instead of shoving the beam off the
  // cliff it rests on.
  const ia = pa.ground && pa.anchor ? 0 : pa.invM;
  const ib = pb.ground && pb.anchor ? 0 : pb.invM;
  const wSum = pt.invM + ia + ib;
  if (wSum === 0) return;
  const kp = (pt.invM / wSum) * push;
  const ka = (ia / wSum) * push * (1 - t);
  const kb = (ib / wSum) * push * t;
  pt.x += nx * kp;
  pt.y += ny * kp;
  pa.x -= nx * ka;
  pa.y -= ny * ka;
  pb.x -= nx * kb;
  pb.y -= ny * kb;
  pt.contact = true;
  if (ny < -0.5) pt.ground = true;
  // A little friction along the beam, so a star resting on one does not
  // roll off on its own — but light enough that a driven wheel still rolls.
  const vx = pt.x - pt.ox;
  const vy = pt.y - pt.oy;
  const tx = -ny;
  const ty = nx;
  const tv = vx * tx + vy * ty;
  pt.ox += tx * tv * 0.06;
  pt.oy += ty * tv * 0.06;
  const vx2 = pt.x - pt.ox;
  const vy2 = pt.y - pt.oy;
  const vt2 = vx2 * tx + vy2 * ty;
  if (Math.abs(vt2) < 0.3) {
    const vn2 = vx2 * nx + vy2 * ny;
    pt.ox = pt.x - vn2 * nx;
    pt.oy = pt.y - vn2 * ny;
  }
}

export function stepPhysics(p, ground, opts = {}) {
  const dt = opts.dt ?? STEP;
  const iterations = opts.iterations ?? 9;
  const events = [];
  const gdt = GRAVITY * dt * dt;

  // 1. Integrate (Verlet) with a whisper of air drag.
  // Contact flags are left alone here: the drive step below reads last
  // step's flags, and they are reset just before this step's collisions.
  for (const pt of p.points) {
    if (pt.dead || pt.invM === 0) continue;
    const vx = (pt.x - pt.ox) * 0.999;
    const vy = (pt.y - pt.oy) * 0.999;
    pt.ox = pt.x;
    pt.oy = pt.y;
    pt.x += vx;
    pt.y += vy + gdt;
  }

  // 2. Drive: powered wheels rolling on something get a push.
  if (opts.driveDir && opts.wheels) {
    const accel = (opts.driveAccel ?? 2600) * dt * dt;
    for (const wi of opts.wheels) {
      const w = p.points[wi];
      if (!w || w.dead) continue;
      if (!w.contact && !w.ground) continue;
      const vx = w.x - w.ox;
      if (opts.driveDir > 0 && vx > 4.4) continue; // top speed ~265 px/s
      if (opts.driveDir < 0 && vx < -4.4) continue;
      w.ox -= opts.driveDir * accel;
    }
  }

  // 3. Relax constraints, several passes, then collide, then relax again.
  for (let it = 0; it < iterations; it++) {
    for (const c of p.constraints) {
      if (c.dead || c.broken) continue;
      solveConstraint(p, c);
    }
  }
  for (const pt of p.points) {
    if (pt.dead || pt.invM === 0) continue;
    pt.ground = false;
    pt.contact = false;
  }
  for (const pt of p.points) {
    if (pt.dead || pt.invM === 0) continue;
    for (const seg of ground) collideGroundPoint(pt, seg, thudSink(events));
  }
  // Circles against each other (round points only: r >= 14).
  const rounds = [];
  for (let i = 0; i < p.points.length; i++) {
    const pt = p.points[i];
    if (!pt.dead && pt.r >= 14) rounds.push(i);
  }
  for (let i = 0; i < rounds.length; i++) {
    for (let j = i + 1; j < rounds.length; j++) {
      const a = p.points[rounds[i]];
      const b = p.points[rounds[j]];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const need = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= need * need || d2 === 0) continue;
      const dist = Math.sqrt(d2);
      const push = (need - dist) / dist;
      const w = a.invM + b.invM;
      if (w === 0) continue;
      const fa = (a.invM / w) * push;
      const fb = (b.invM / w) * push;
      a.x -= dx * fa;
      a.y -= dy * fa;
      b.x += dx * fb;
      b.y += dy * fb;
      a.contact = true;
      b.contact = true;
    }
  }
  // Round points against beam / plank / crate segments.
  for (let pi = 0; pi < p.points.length; pi++) {
    const pt = p.points[pi];
    if (pt.dead || pt.r < 8) continue;
    for (const c of p.constraints) {
      if (c.dead || c.broken) continue;
      if (c.a === pi || c.b === pi) continue;
      collideSegmentPoint(p, pt, c);
    }
  }
  // Pin the world edges: nothing leaves the yard sideways or below.
  for (const pt of p.points) {
    if (pt.dead) continue;
    if (pt.x < pt.r) { pt.x = pt.r; }
    if (pt.x > 1280 - pt.r) { pt.x = 1280 - pt.r; }
    if (pt.y > 800 - pt.r) { pt.y = 800 - pt.r; pt.ground = true; }
  }

  // 4. Break check: a constraint stretched past its strain snaps.
  for (const c of p.constraints) {
    if (c.dead || c.broken) continue;
    const pa = p.points[c.a];
    const pb = p.points[c.b];
    if (pa.dead || pb.dead) continue;
    const dist = Math.hypot(pb.x - pa.x, pb.y - pa.y);
    if (dist > c.rest * c.breakStrain) {
      c.broken = true;
      p.breaks++;
      events.push({ type: 'snap', kind: c.kind, x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 });
    }
  }
  return events;
}

// Only the first hard landing per step reports a thud, so a settling
// tower stays quiet instead of drumming every frame.
function thudSink(events) {
  return events.length === 0 ? events : null;
}

/**
 * Blast: radial impulse plus forced snaps near the middle, with an upward
 * lift so a keg under a crate really does launch it skyward (a purely
 * radial blast pushes the crate's low corners down and cancels the lift).
 * `power` is the launch speed (px/s) at the centre, falling off with distance.
 */
export function explode(p, x, y, radius, power) {
  const events = [];
  for (const pt of p.points) {
    if (pt.dead || pt.invM === 0) continue;
    const dx = pt.x - x;
    const dy = pt.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) continue;
    const fall = 1 - dist / radius;
    const speed = power * (0.35 + 0.65 * fall);
    const nx = dist === 0 ? 0 : dx / dist;
    const ny = dist === 0 ? -1 : dy / dist;
    // Add velocity (px/s) by shifting the previous position.
    pt.ox -= nx * speed * STEP;
    pt.oy -= ny * speed * STEP;
    // Upward lift: the blast throws things up as well as out.
    pt.oy += power * 0.55 * fall * STEP;
  }
  for (const c of p.constraints) {
    if (c.dead || c.broken) continue;
    if (c.kind === 'rigid' || c.kind === 'chassis' || c.kind === 'axle') continue;
    const pa = p.points[c.a];
    const pb = p.points[c.b];
    const mx = (pa.x + pb.x) / 2;
    const my = (pa.y + pb.y) / 2;
    if (Math.hypot(mx - x, my - y) < radius * 0.55) {
      c.broken = true;
      p.breaks++;
      events.push({ type: 'snap', kind: c.kind, x: mx, y: my });
    }
  }
  events.push({ type: 'boom', x, y, radius });
  return events;
}

/** Soft-delete a point and every constraint touching it. */
export function removePoint(p, idx) {
  const pt = p.points[idx];
  if (!pt) return;
  pt.dead = true;
  for (const c of p.constraints) {
    if (c.a === idx || c.b === idx) c.dead = true;
  }
}
