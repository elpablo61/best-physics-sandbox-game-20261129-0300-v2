// main.js — wires the yard together: canvas, loop, HUD, toolbar and panel.
// The game runs on a fixed 60 Hz step so a moment plays the same every time.
// A `?shot=<name>` hash stages a screenshot moment; `window.__wreckyard`
// exposes the live state for play-testing and screenshots.

import { createAudio } from './audio.js';
import { createInput, TOOLS } from './input.js';
import { render } from './render.js';
import { stageShot } from './scenes.js';
import { CHALLENGES, clearUserParts, createGame, resetChallenge, selectChallenge, stepGame, totalStars } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const state = createGame();
const audio = createAudio();
const input = createInput(canvas, state, {
  onSound: (name) => audio.play(name),
  onTool: () => audio.play('click'),
  onPause: (paused) => setPauseLabel(paused),
  onReset: () => doReset(),
  onClear: () => doClear(),
  onMute: (muted) => setMuteLabel(muted),
});

// ---- HUD ---------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const toolbarEl = $('toolbar');
const panelEl = $('challenge-list');
const statsEl = $('stats');
const hintEl = $('challenge-hint');
const toastEl = $('toast');
const bannerEl = $('banner');
const fpsEl = $('fps');

function buildToolbar() {
  toolbarEl.innerHTML = '';
  for (const tool of TOOLS) {
    const b = document.createElement('button');
    b.className = 'tool';
    b.dataset.tool = tool.id;
    b.innerHTML = `<span class="tool-icon">${tool.icon}</span><span class="tool-label">${tool.label}</span><span class="tool-key">${tool.key}</span>`;
    b.addEventListener('click', () => {
      input.tool = tool.id;
      markTool();
      audio.unlock();
      audio.play('click');
    });
    toolbarEl.appendChild(b);
  }
  markTool();
}

function markTool() {
  for (const b of toolbarEl.querySelectorAll('.tool')) {
    b.classList.toggle('active', b.dataset.tool === input.tool);
  }
}

function buildPanel() {
  panelEl.innerHTML = '';
  for (const id of ['tower', 'bridge', 'sky']) {
    const c = CHALLENGES[id];
    const card = document.createElement('div');
    card.className = 'challenge-card';
    card.id = `challenge-${id}`;
    card.innerHTML = `<div class="challenge-head"><span class="challenge-title">${c.title}</span><span class="challenge-stars"></span></div><div class="challenge-blurb">${c.blurb}</div>`;
    card.addEventListener('click', () => select(id));
    panelEl.appendChild(card);
  }
  const freeRow = document.createElement('div');
  freeRow.className = 'challenge-buttons';
  for (const id of ['free', 'tower', 'bridge', 'sky']) {
    const b = document.createElement('button');
    b.className = 'challenge-btn';
    b.dataset.challenge = id;
    b.textContent = CHALLENGES[id].title;
    b.addEventListener('click', () => select(id));
    freeRow.appendChild(b);
  }
  panelEl.appendChild(freeRow);
  refreshPanel();
}

function select(id) {
  selectChallenge(state, id);
  audio.unlock();
  audio.play('click');
  refreshPanel();
}

function refreshPanel() {
  for (const id of ['tower', 'bridge', 'sky']) {
    const card = $(`challenge-${id}`);
    if (!card) continue;
    const stars = state.stars[id];
    card.querySelector('.challenge-stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    card.classList.toggle('done', stars > 0);
    card.classList.toggle('active', state.challenge === id);
  }
  for (const b of panelEl.querySelectorAll('.challenge-btn')) {
    b.classList.toggle('active', b.dataset.challenge === state.challenge);
  }
  hintEl.textContent = CHALLENGES[state.challenge].hint;
}

function setPauseLabel(paused) {
  $('btn-pause').textContent = paused ? '▶ Resume' : '⏸ Pause';
}

function setMuteLabel(muted) {
  $('btn-sound').textContent = muted ? '🔇 Muted' : '🔊 Sound';
}

function doReset() {
  resetChallenge(state);
  audio.play('click');
  refreshPanel();
}

function doClear() {
  clearUserParts(state);
  audio.play('click');
}

$('btn-pause').addEventListener('click', () => {
  state.paused = !state.paused;
  setPauseLabel(state.paused);
});
$('btn-reset').addEventListener('click', doReset);
$('btn-clear').addEventListener('click', doClear);
$('btn-sound').addEventListener('click', () => {
  state.muted = !state.muted;
  audio.setMuted(state.muted);
  setMuteLabel(state.muted);
});
document.addEventListener('pointerdown', () => audio.unlock(), { once: true });

buildToolbar();
buildPanel();

// ---- Loop ---------------------------------------------------------------
let last = performance.now();
let acc = 0;
let frames = 0;
let fpsTime = 0;
let fps = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  acc += dt;
  let steps = 0;
  while (acc >= 1 / 60 && steps < 4) {
    const events = stepGame(state, input.drive());
    for (const e of events) {
      if (e.type === 'thud') audio.play('thud', e.strength ?? 0.5);
      else if (e.type === 'snap') audio.play('snap');
      else if (e.type === 'boom') audio.play('boom');
      else if (e.type === 'ding') audio.play('ding');
    }
    acc -= 1 / 60;
    steps++;
  }
  if (steps === 4) acc = 0;
  render(ctx, state, input.ghost);
  // HUD text, throttled to every frame but cheap.
  statsEl.textContent = `⭐ ${totalStars(state)} / 9 • 🧱 ${state.partsPlaced} parts • 💥 ${state.breaks} breaks`;
  toastEl.textContent = state.time < state.toastUntil ? state.toast : '';
  toastEl.classList.toggle('show', state.time < state.toastUntil);
  const bannerOn = state.time < state.bannerUntil;
  bannerEl.textContent = bannerOn ? state.banner : '';
  bannerEl.classList.toggle('show', bannerOn);
  if (state.won) refreshPanel();
  frames++;
  fpsTime += dt;
  if (fpsTime >= 0.5) {
    fps = Math.round(frames / fpsTime);
    frames = 0;
    fpsTime = 0;
    fpsEl.textContent = `${fps} fps`;
  }
}

requestAnimationFrame(frame);

// ---- Screenshot staging & test hooks ------------------------------------
function stageFromHash() {
  const m = /[#&]shot=([a-z-]+)/.exec(location.hash);
  if (m) {
    const { waitMs } = stageShot(state, m[1]);
    window.__wreckyard.shotWaitMs = waitMs;
    refreshPanel();
  }
  const c = /[#&]challenge=([a-z]+)/.exec(location.hash);
  if (c && CHALLENGES[c[1]]) select(c[1]);
}

window.__wreckyard = {
  state,
  input,
  selectChallenge: (id) => { select(id); },
  stageShot: (name) => {
    const r = stageShot(state, name);
    refreshPanel();
    return r;
  },
  stepGame: (inputState) => stepGame(state, inputState ?? {}),
  step: (n) => { for (let i = 0; i < n; i++) stepGame(state, {}); },
  shotWaitMs: 0,
};

stageFromHash();
