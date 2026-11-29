// render.js — everything the player sees, drawn on one 1280x800 canvas.
// Sky, hills, dirt, the parts themselves (wood grain, steel shine, gold
// star), particles, the target ring, the flag, and the build ghost. No DOM
// reads here except the canvas context it is handed.

import { GROUND_Y, WORLD_HEIGHT, WORLD_WIDTH } from './world.js';

const CLOUDS = [
  { x: 80, y: 90, s: 1.1, v: 6 },
  { x: 330, y: 150, s: 0.8, v: 4 },
  { x: 620, y: 70, s: 1.3, v: 7 },
  { x: 980, y: 130, s: 0.9, v: 5 },
  { x: 1150, y: 60, s: 0.7, v: 8 },
];

function starPath(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function woodBeam(ctx, ax, ay, bx, by, half, base, dark) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const nx = -dy / len;
  const ny = dx / len;
  const grad = ctx.createLinearGradient(ax + nx * half, ay + ny * half, ax - nx * half, ay - ny * half);
  grad.addColorStop(0, base);
  grad.addColorStop(0.5, dark);
  grad.addColorStop(1, base);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(ax + nx * half, ay + ny * half);
  ctx.lineTo(bx + nx * half, by + ny * half);
  ctx.lineTo(bx - nx * half, by - ny * half);
  ctx.lineTo(ax - nx * half, ay - ny * half);
  ctx.closePath();
  ctx.fill();
  // Grain line down the middle.
  ctx.strokeStyle = 'rgba(90, 50, 10, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();
  // Bolts at the joints.
  for (const [jx, jy] of [[ax, ay], [bx, by]]) {
    ctx.fillStyle = '#5d3a17';
    ctx.beginPath();
    ctx.arc(jx, jy, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8b06a';
    ctx.beginPath();
    ctx.arc(jx, jy, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSky(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
  grad.addColorStop(0, '#7ec3ee');
  grad.addColorStop(0.55, '#a8d8f5');
  grad.addColorStop(0.78, '#d8ecf7');
  grad.addColorStop(1, '#eef7ee');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  // Sun with a soft halo.
  const sun = ctx.createRadialGradient(1120, 90, 8, 1120, 90, 90);
  sun.addColorStop(0, 'rgba(255, 244, 180, 0.95)');
  sun.addColorStop(0.35, 'rgba(255, 230, 120, 0.55)');
  sun.addColorStop(1, 'rgba(255, 230, 120, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(1010, -20, 220, 220);
  ctx.fillStyle = '#ffdf6b';
  ctx.beginPath();
  ctx.arc(1120, 90, 34, 0, Math.PI * 2);
  ctx.fill();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  for (const c of CLOUDS) {
    const x = ((c.x + state.time * c.v) % 1400) - 60;
    const y = c.y;
    const s = c.s;
    ctx.beginPath();
    ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
    ctx.arc(x + 24 * s, y - 8 * s, 18 * s, 0, Math.PI * 2);
    ctx.arc(x + 48 * s, y, 20 * s, 0, Math.PI * 2);
    ctx.arc(x + 22 * s, y + 8 * s, 18 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rolling green hills behind the dirt.
  ctx.fillStyle = '#8ecb6a';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(180, 620, 420, GROUND_Y);
  ctx.quadraticCurveTo(640, 640, 860, GROUND_Y);
  ctx.quadraticCurveTo(1080, 625, 1280, GROUND_Y);
  ctx.lineTo(1280, GROUND_Y);
  ctx.closePath();
  ctx.fill();
}

function drawGround(ctx, state) {
  // Dirt from the ground polyline down.
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(0, GROUND_Y, WORLD_WIDTH, WORLD_HEIGHT - GROUND_Y);
  ctx.fillStyle = '#7a4c28';
  for (let x = 20; x < WORLD_WIDTH; x += 90) {
    ctx.fillRect(x, GROUND_Y + 34 + ((x * 7) % 40), 46, 5);
  }
  // Grass lip along the flat parts (never across the pit).
  ctx.fillStyle = '#5da244';
  if (state.challenge === 'bridge') {
    ctx.fillRect(0, GROUND_Y - 4, 560, 8);
    ctx.fillRect(720, GROUND_Y - 4, 560, 8);
  } else {
    ctx.fillRect(0, GROUND_Y - 4, WORLD_WIDTH, 8);
  }
  // Pit walls: darken the inside of the gap.
  if (state.challenge === 'bridge') {
    ctx.fillStyle = '#5d3a1e';
    ctx.fillRect(560, GROUND_Y, 160, 100);
    ctx.fillStyle = '#4a2d16';
    ctx.fillRect(560, 770, 160, 30);
  }
  // Traffic cones at the yard edges.
  for (const x of [70, 1210]) {
    ctx.fillStyle = '#e8542f';
    ctx.beginPath();
    ctx.moveTo(x - 12, GROUND_Y - 2);
    ctx.lineTo(x, GROUND_Y - 30);
    ctx.lineTo(x + 12, GROUND_Y - 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - 8, GROUND_Y - 18, 16, 5);
  }
}

function drawRing(ctx, state) {
  const ring = state.ring;
  if (!ring) return;
  const pulse = 1 + Math.sin(state.time * 3) * 0.06;
  ctx.save();
  ctx.shadowColor = '#ffd23c';
  ctx.shadowBlur = 22;
  ctx.strokeStyle = '#ffd23c';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(ring.x, ring.y, ring.r * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#8a6d00';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TARGET RING', ring.x, ring.y - ring.r - 14);
}

function drawFlag(ctx, state) {
  const flag = state.flag;
  if (!flag) return;
  ctx.strokeStyle = '#3c2a18';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(flag.x, flag.y);
  ctx.lineTo(flag.x, flag.y - 64);
  ctx.stroke();
  const wave = Math.sin(state.time * 5) * 4;
  ctx.fillStyle = '#37b24d';
  ctx.beginPath();
  ctx.moveTo(flag.x, flag.y - 64);
  ctx.quadraticCurveTo(flag.x + 22, flag.y - 60 + wave, flag.x + 40, flag.y - 52);
  ctx.lineTo(flag.x, flag.y - 42);
  ctx.closePath();
  ctx.fill();
}

function drawPart(ctx, state, part) {
  const p = state.physics;
  if (part.dead) return;
  const pts = part.points.map((i) => p.points[i]);
  if (pts.some((pt) => !pt || pt.dead)) return;
  if (part.kind === 'beam' || part.kind === 'plank') {
    const [a, b] = pts;
    if (part.kind === 'beam') woodBeam(ctx, a.x, a.y, b.x, b.y, 7, '#d29a55', '#a06a2c');
    else woodBeam(ctx, a.x, a.y, b.x, b.y, 5, '#e6bd7d', '#c08a45');
    return;
  }
  if (part.kind === 'spring') {
    const [a, b] = pts;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const nx = len === 0 ? 0 : -dy / len;
    const ny = len === 0 ? 0 : dx / len;
    ctx.strokeStyle = '#8d9aa8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const coils = 7;
    for (let i = 0; i <= coils * 2; i++) {
      const t = i / (coils * 2);
      const off = (i % 2 === 0 ? 1 : -1) * 9;
      const x = a.x + dx * t + nx * off * (i === 0 || i === coils * 2 ? 0 : 1);
      const y = a.y + dy * t + ny * off * (i === 0 || i === coils * 2 ? 0 : 1);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    return;
  }
  if (part.kind === 'wheel') {
    const w = pts[0];
    part.angle = (part.angle ?? 0) + ((w.x - w.ox) / 24) * 0.9;
    ctx.fillStyle = '#22252b';
    ctx.beginPath();
    ctx.arc(w.x, w.y, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a4f58';
    ctx.beginPath();
    ctx.arc(w.x, w.y, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c8ccd4';
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const a = part.angle + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.moveTo(w.x, w.y);
      ctx.lineTo(w.x + Math.cos(a) * 13, w.y + Math.sin(a) * 13);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath();
    ctx.arc(w.x, w.y, 4, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (part.kind === 'ball' || part.kind === 'wreckball') {
    const b = pts[0];
    const grad = ctx.createRadialGradient(b.x - 10, b.y - 12, 4, b.x, b.y, 30);
    grad.addColorStop(0, '#e8ecf2');
    grad.addColorStop(0.45, '#9aa2b0');
    grad.addColorStop(1, '#565d6b');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(b.x - 11, b.y - 13, 6, 0, Math.PI * 2);
    ctx.fill();
    if (part.kind === 'wreckball') {
      ctx.fillStyle = '#ffd23c';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WRECK', b.x, b.y + 4);
    }
    return;
  }
  if (part.kind === 'bomb') {
    const b = pts[0];
    ctx.fillStyle = '#1d1d22';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3a3a42';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 12, 0.4, Math.PI * 1.5);
    ctx.stroke();
    ctx.strokeStyle = '#c98a4b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(b.x + 8, b.y - 14);
    ctx.quadraticCurveTo(b.x + 16, b.y - 24, b.x + 10, b.y - 28);
    ctx.stroke();
    const flick = Math.random() * 3;
    ctx.fillStyle = '#ffb03c';
    ctx.beginPath();
    ctx.arc(b.x + 10, b.y - 28, 3 + flick, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (part.kind === 'crate') {
    const [a, b, c, d] = pts;
    ctx.fillStyle = '#d29a55';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8a5a20';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(c.x, c.y);
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(d.x, d.y);
    ctx.stroke();
    ctx.strokeStyle = '#6b4213';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.stroke();
    return;
  }
  if (part.kind === 'star') {
    const s = pts[0];
    ctx.save();
    ctx.shadowColor = '#ffd23c';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffd23c';
    starPath(ctx, s.x, s.y, 17);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff3b0';
    starPath(ctx, s.x, s.y, 8);
    ctx.fill();
    return;
  }
  if (part.kind === 'cart') {
    const [a, b, c, d] = pts;
    ctx.fillStyle = '#e8542f';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c23a1d';
    ctx.fillRect(Math.min(a.x, d.x), Math.min(a.y, b.y) - 2, Math.abs(b.x - a.x), 5);
    // Little pennant on the cart.
    const topX = (a.x + b.x) / 2;
    const topY = Math.min(a.y, b.y);
    ctx.strokeStyle = '#3c2a18';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.lineTo(topX, topY - 26);
    ctx.stroke();
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath();
    ctx.moveTo(topX, topY - 26);
    ctx.lineTo(topX + 18, topY - 21);
    ctx.lineTo(topX, topY - 16);
    ctx.closePath();
    ctx.fill();
  }
}

function drawParticles(ctx, state) {
  for (const pt of state.particles) {
    const alpha = 1 - pt.life / pt.maxLife;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = pt.color;
    if (pt.kind === 'spark') {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, ghost) {
  if (!ghost || !ghost.active) return;
  ctx.save();
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = ghost.valid ? 'rgba(255, 210, 60, 0.9)' : 'rgba(232, 84, 47, 0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ghost.x1, ghost.y1);
  ctx.lineTo(ghost.x2, ghost.y2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (ghost.valid) {
    const len = Math.hypot(ghost.x2 - ghost.x1, ghost.y2 - ghost.y1);
    ctx.fillStyle = '#1d2733';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(len)} px`, (ghost.x1 + ghost.x2) / 2, (ghost.y1 + ghost.y2) / 2 - 12);
  }
  ctx.restore();
}

/** Draw one frame. `ghost` is the in-progress build drag, if any. */
export function render(ctx, state, ghost) {
  ctx.save();
  if (state.shake > 0.3) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawSky(ctx, state);
  drawGround(ctx, state);
  drawRing(ctx, state);
  drawFlag(ctx, state);
  // Ropes first (under everything), then solid parts.
  const p = state.physics;
  ctx.strokeStyle = '#7a5a34';
  ctx.lineWidth = 2;
  for (const c of p.constraints) {
    if (c.dead || c.broken || c.kind !== 'rope') continue;
    const a = p.points[c.a];
    const b = p.points[c.b];
    if (!a || !b || a.dead || b.dead) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (const part of state.parts) {
    if (part.kind === 'cart') continue;
    drawPart(ctx, state, part);
  }
  // Wheels are parts too, but the cart draws its body last so wheels sit under it.
  if (state.cart) drawPart(ctx, state, state.cart);
  drawParticles(ctx, state);
  drawGhost(ctx, ghost);
  ctx.restore();
}
