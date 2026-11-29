// input.js — mouse and keyboard for the yard.
// Pointer positions are converted to world coordinates with the canvas scale
// (1280 / rect.width, 800 / rect.height). Grabbing measures the distance to
// the MIDDLE of a part, not just its corners, and a fling uses the pointer's
// real release velocity. A click on a bomb always wins the hit test and blows
// it up; a short build drag toasts instead of placing a stub.

import { detonateBomb, noteUserPiece, showToast } from './world.js';
import { makeBall, makeBeam, makeBomb, makeCrate, makePlank, makeSpring, makeWheel, pointerDistanceToPart, removePart } from './parts.js';

export const TOOLS = [
  { id: 'grab', key: '1', label: 'Grab', icon: '✋' },
  { id: 'beam', key: '2', label: 'Beam', icon: '🪵' },
  { id: 'plank', key: '3', label: 'Plank', icon: '▬' },
  { id: 'wheel', key: '4', label: 'Wheel', icon: '⭕' },
  { id: 'ball', key: '5', label: 'Ball', icon: '⚫' },
  { id: 'spring', key: '6', label: 'Spring', icon: '〰️' },
  { id: 'bomb', key: '7', label: 'Bomb', icon: '💣' },
  { id: 'crate', key: '8', label: 'Crate', icon: '📦' },
  { id: 'erase', key: '9', label: 'Erase', icon: '🧽' },
];

const MIN_BUILD_LEN = 40;

export function createInput(canvas, state, hooks) {
  const input = {
    tool: 'grab',
    keys: new Set(),
    ghost: { active: false, x1: 0, y1: 0, x2: 0, y2: 0, valid: false },
    grab: null, // {point, part, offsetX, offsetY}
    dragStart: null,
    moved: 0,
    pointerTrail: [], // {x, y, t} for fling velocity
    pointer: { x: 0, y: 0, down: false },
  };

  function toWorld(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * 1280) / rect.width,
      y: ((e.clientY - rect.top) * 800) / rect.height,
    };
  }

  function nearestPart(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const part of state.parts) {
      if (part.dead) continue;
      const d = pointerDistanceToPart(state, part, x, y);
      if (d < bestD) { bestD = d; best = part; }
    }
    return best;
  }

  function nearestBomb(x, y) {
    let best = null;
    let bestD = 30;
    for (const part of state.parts) {
      if (part.dead || part.kind !== 'bomb') continue;
      const pt = state.physics.points[part.points[0]];
      if (!pt || pt.dead) continue;
      const d = Math.hypot(pt.x - x, pt.y - y) - pt.r;
      if (d < bestD) { bestD = d; best = part; }
    }
    return best;
  }

  function trackPointer(x, y) {
    const now = performance.now();
    input.pointerTrail.push({ x, y, t: now });
    while (input.pointerTrail.length > 6) input.pointerTrail.shift();
  }

  function releaseVelocity() {
    const trail = input.pointerTrail;
    if (trail.length < 2) return { vx: 0, vy: 0 };
    const a = trail[0];
    const b = trail[trail.length - 1];
    const dt = Math.max(1, b.t - a.t) / 1000;
    return { vx: (b.x - a.x) / dt, vy: (b.y - a.y) / dt };
  }

  function pointerDown(e) {
    canvas.setPointerCapture?.(e.pointerId);
    const { x, y } = toWorld(e);
    input.pointer = { x, y, down: true };
    input.moved = 0;
    input.pointerTrail = [{ x, y, t: performance.now() }];
    input.dragStart = { x, y };
    // A bomb always wins the hit test: clicking one blows it up.
    const bomb = nearestBomb(x, y);
    if (bomb) {
      input.pendingBomb = bomb;
      return;
    }
    if (input.tool === 'grab') {
      const part = nearestPart(x, y, 30);
      if (part) {
        // Grab the closest live point of that part.
        let bestIdx = -1;
        let bestD = Infinity;
        for (const idx of part.points) {
          const pt = state.physics.points[idx];
          if (!pt || pt.dead) continue;
          const d = Math.hypot(pt.x - x, pt.y - y);
          if (d < bestD) { bestD = d; bestIdx = idx; }
        }
        if (bestIdx >= 0) {
          const pt = state.physics.points[bestIdx];
          input.grab = { point: bestIdx, part, offsetX: pt.x - x, offsetY: pt.y - y };
        }
      }
      return;
    }
    if (input.tool === 'erase') {
      const part = nearestPart(x, y, 30);
      if (part && part.kind !== 'star' && part !== state.cart) {
        removePart(state, part);
        hooks.onSound?.('pop');
      }
      return;
    }
    if (input.tool === 'beam' || input.tool === 'plank' || input.tool === 'spring') {
      input.ghost = { active: true, x1: x, y1: y, x2: x, y2: y, valid: false };
      return;
    }
    // One-click spawns.
    if (input.tool === 'wheel') {
      const part = makeWheel(state, x, y);
      if (part) { part.user = true; noteUserPiece(state, 'wheel'); hooks.onSound?.('pop'); }
    } else if (input.tool === 'ball') {
      const part = makeBall(state, x, y);
      if (part) { part.user = true; noteUserPiece(state, 'ball'); hooks.onSound?.('pop'); }
    } else if (input.tool === 'bomb') {
      const part = makeBomb(state, x, y);
      if (part) { part.user = true; noteUserPiece(state, 'bomb'); hooks.onSound?.('pop'); }
    } else if (input.tool === 'crate') {
      const part = makeCrate(state, x, y);
      if (part) { part.user = true; noteUserPiece(state, 'crate'); hooks.onSound?.('pop'); }
    }
  }

  function pointerMove(e) {
    const { x, y } = toWorld(e);
    input.pointer = { x, y, down: input.pointer.down };
    trackPointer(x, y);
    if (input.dragStart) {
      input.moved = Math.max(input.moved, Math.hypot(x - input.dragStart.x, y - input.dragStart.y));
    }
    if (input.ghost.active && input.dragStart) {
      input.ghost.x2 = x;
      input.ghost.y2 = y;
      input.ghost.valid = Math.hypot(x - input.ghost.x1, y - input.ghost.y1) >= MIN_BUILD_LEN;
    }
    if (input.grab) {
      const pt = state.physics.points[input.grab.point];
      if (pt && !pt.dead) {
        // Drag the point with the pointer, hard enough to throw with.
        const tx = x + input.grab.offsetX;
        const ty = y + input.grab.offsetY;
        pt.x += (tx - pt.x) * 0.55;
        pt.y += (ty - pt.y) * 0.55;
        pt.ox = pt.x;
        pt.oy = pt.y;
      }
    }
  }

  function pointerUp(e) {
    const { x, y } = toWorld(e);
    input.pointer.down = false;
    // Click (no real drag) on a bomb: detonate it.
    if (input.pendingBomb && input.moved < 8) {
      detonateBomb(state, input.pendingBomb);
      hooks.onSound?.('boom');
      input.pendingBomb = null;
      input.dragStart = null;
      return;
    }
    input.pendingBomb = null;
    if (input.grab) {
      // Fling with the pointer's real release velocity.
      const { vx, vy } = releaseVelocity();
      const pt = state.physics.points[input.grab.point];
      if (pt && !pt.dead) {
        const speed = Math.hypot(vx, vy);
        if (speed > 40) {
          const cap = Math.min(speed, 1400);
          const k = cap / speed;
          pt.ox = pt.x - vx * k / 60;
          pt.oy = pt.y - vy * k / 60;
        }
      }
      input.grab = null;
    }
    if (input.ghost.active && input.dragStart) {
      const len = Math.hypot(x - input.ghost.x1, y - input.ghost.y1);
      if (len < MIN_BUILD_LEN) {
        showToast(state, 'Too short — drag a longer piece to build!');
      } else {
        const { x1, y1 } = input.ghost;
        let part = null;
        if (input.tool === 'beam') part = makeBeam(state, x1, y1, x, y);
        else if (input.tool === 'plank') part = makePlank(state, x1, y1, x, y);
        else if (input.tool === 'spring') part = makeSpring(state, x1, y1, x, y);
        if (part) {
          part.user = true;
          noteUserPiece(state, input.tool);
          hooks.onSound?.('pop');
        }
      }
      input.ghost.active = false;
    }
    input.dragStart = null;
  }

  function keyDown(e) {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    input.keys.add(k);
    const tool = TOOLS.find((t) => t.key === e.key);
    if (tool) {
      input.tool = tool.id;
      hooks.onTool?.(tool.id);
    }
    if (k === ' ') { state.paused = !state.paused; hooks.onPause?.(state.paused); e.preventDefault(); }
    if (k === 'r') { hooks.onReset?.(); }
    if (k === 'c') { hooks.onClear?.(); }
    if (k === 'm') { state.muted = !state.muted; hooks.onMute?.(state.muted); }
  }

  function keyUp(e) {
    input.keys.delete(e.key.toLowerCase());
  }

  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);

  input.drive = () => ({
    left: input.keys.has('a') || input.keys.has('arrowleft'),
    right: input.keys.has('d') || input.keys.has('arrowright'),
  });

  return input;
}
