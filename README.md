# Wreck Yard — Tumbleworks Physics Sandbox

[![best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/elpablo61/best-physics-sandbox-game-20261129-0300-v2/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![entries](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/elpablo61/best-physics-sandbox-game-20261129-0300-v2/entries.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/elpablo61/best-physics-sandbox-game-20261129-0300-v2/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A complete, original 2D physics sandbox game that runs offline in a desktop
browser from static files — no network requests, no build step, no physics
library. Build towers, bridges and wild vehicles from beams, planks, wheels,
springs and crates, then smash them with steel balls and boom kegs, and
rebuild them stronger.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

- **Build:** pick Beam, Plank, Wheel, Spring or Crate in the toolbar (keys 1–9),
  drag on the yard to place parts. Parts weld to nearby joints, and wood snaps
  when stretched too far. A drag too short to build says so instead of placing
  a stub.
- **Drive:** put wheels under a chassis, then hold **A / D** (or ← / →).
- **Break:** drop a heavy ball, or plant a boom keg and click it to detonate.
- **Grab:** drag any part — grabbed by its middle, not just its corners — and
  fling it with your pointer's real release speed.
  **Space** pauses, **R** resets, **C** clears, **M** mutes.

## Yard Challenges

1. **Tower Takedown** — knock the golden star off the tower and onto the dirt.
   The tower stands perfectly still until something hits it.
2. **Bridge the Gap** — span the pit with beams and planks, then drive the cart
   to the green flag. A lighter bridge (fewer pieces) earns more stars.
3. **Sky Launch** — launch a crate up into the floating golden ring.
4. **Free Play** — no goal. Build the wildest machine you can, including the
   crane's swinging wrecking ball.

Each challenge pays up to 3 stars, 9 in total.

## How it works

A custom Verlet engine (`game/src/physics.js`): points with implicit velocity,
breakable distance constraints, circle collisions, and a ground polyline with
friction. Parts (`parts.js`), scenes (`scenes.js`), state and scoring
(`world.js`), rendering (`render.js`), input (`input.js`), synthesized WebAudio
effects (`audio.js`) and wiring (`main.js`) each live in their own file. The
whole game is static files under `game/`; `main.ts` copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with the
kit's `vendor/makefun-game.ts`.

## Screenshots

Four real renders of the game, in `screenshots/`: the tower mid-collapse, free
play with the cart and crane, the cart crossing a player-built bridge, and a
crate flying into the target ring.

## License

MIT — see `LICENSE`.
