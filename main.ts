import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const project = fileURLToPath(new URL('.', import.meta.url));
const destination = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const folders = ['game', 'screenshots'] as const;

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function contains(directory: string, path: string): boolean {
  const distance = relative(directory, path);
  return !isAbsolute(distance) && distance !== '..' && !distance.startsWith('..' + sep);
}

function checkOutputLocation(output: string): void {
  for (const folder of folders) {
    const source = join(project, folder);
    if (contains(source, output) || contains(output, project)) {
      throw new Error('Choose an output directory separate from the source trees.');
    }
  }
}

function assembleHeliosEntry(output: string): void {
  checkOutputLocation(output);
  const entry = buildDossier(project, caps);

  mkdirSync(output, { recursive: true });
  for (const folder of folders) {
    const source = join(project, folder);
    const target = join(output, folder);
    cpSync(source, target, { recursive: true, force: true });
  }

  const delivered = buildDossier(output, caps);
  if (Buffer.compare(entry, delivered) !== 0) {
    throw new Error('The copied entry differs from its source. Check for stale files in the output.');
  }
  writeFileSync(join(output, 'dossier.json'), delivered);
}

try {
  assembleHeliosEntry(destination);
} catch (problem) {
  if (problem instanceof DossierError) {
    const rule = problem.limit ?? 'entry layout';
    console.error('Helios Ring dossier rejected [' + rule + '] ' + problem.message);
  } else {
    const reason = problem instanceof Error ? problem.message : String(problem);
    console.error('Helios Ring packaging failed. ' + reason);
  }
  process.exitCode = 1;
}
