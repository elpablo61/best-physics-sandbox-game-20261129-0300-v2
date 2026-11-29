// main.ts — the entrypoint: hands the game in to /output.
// Node 22, standard library only.
//
// The grader runs this twice in a sandbox: read-only /bot (this repository),
// a writable /output that is a mount point owned by root, cwd /, no network,
// 1 CPU, 1024 MB, 10 seconds. Two rules shape this file:
//
// 1. NEVER touch /output itself. It is a mount point: deleting, renaming or
//    chmod-ing it fails with EACCES and the run exits 1. Only its CONTENTS
//    are cleared, entry by entry, and files are written INSIDE it.
// 2. NEVER trust the working directory. The grader's cwd is /, not /bot, so
//    every path is built from import.meta.url, never from a relative path.
//
// What it does: copy game/ and screenshots/ into the output directory,
// require at least one screenshot, and write dossier.json exactly as
// buildDossier from vendor/makefun-game.ts writes it.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const gameSrc = join(repoDir, 'game');
const shotsSrc = join(repoDir, 'screenshots');

if (!existsSync(gameSrc)) throw new Error(`main.ts: no game/ in ${repoDir}`);
if (!existsSync(shotsSrc)) throw new Error(`main.ts: no screenshots/ in ${repoDir}`);

// The output directory itself is sacred (a mount point in the grader).
// Create it only when it does not exist yet (local runs); never remove,
// rename, move or chmod it.
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

// Clear only the CONTENTS of the output directory, one entry at a time.
for (const entry of readdirSync(outDir)) {
  rmSync(join(outDir, entry), { recursive: true, force: true });
}

cpSync(gameSrc, join(outDir, 'game'), { recursive: true });
cpSync(shotsSrc, join(outDir, 'screenshots'), { recursive: true });

const shots = readdirSync(join(outDir, 'screenshots')).filter((n) => !n.startsWith('.'));
if (shots.length < 1) throw new Error('main.ts: screenshots/ is empty — at least one screenshot is required');

writeFileSync(
  join(outDir, 'dossier.json'),
  buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
  }),
);

console.log(`main.ts: wrote ${shots.length} screenshot(s) + game/ + dossier.json to ${outDir}`);
