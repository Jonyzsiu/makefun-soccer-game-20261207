// Riverside Strikers — the entrypoint make.fun runs (Node 22, stdlib only).
// One clear job: hand the game in. It copies game/ and screenshots/ into the
// output directory and writes dossier.json there with buildDossier from the
// kit's library, so the sealed scorer reads exactly what the library wrote.
// It runs twice in the grader and both runs must write the same bytes, so
// it clears the output directory first: no stale file can leak into a run.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's own caps for this bounty: the dossier text cap, at most four
// screenshots of 256 KiB each, and the game tree's file, byte and path caps.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Clear only the entries inside the output directory, never the directory
// itself: in the grader /output is a mount point the program may not remove,
// rename or chmod (rmSync('/output') fails with EACCES and exits 1). The
// directory starts empty there, so this removes nothing on a fresh run and
// only stale entries on a rerun.
mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`dossier refused: ${error.limit ?? 'unknown'} — ${error.message}`);
    process.exit(1);
  }
  throw error;
}

console.log(`wrote ${out}/dossier.json`);
