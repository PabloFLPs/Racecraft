// Page-weight budget, checked after `npm run build` (CI runs it). Gzip is what readers download.
//   node scripts/size-budget.ts
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const dist = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const BUDGET = {
  /** Any HTML page, gzipped. The heaviest is the Spa lab page (~48 KB with search and glossary). */
  htmlGzipKb: 50,
  /** Any JS chunk except the lazily loaded 3D scene, gzipped. */
  jsGzipKb: 80,
  /** The three.js scene, loaded only when the relief is on screen. */
  sceneGzipKb: 260,
} as const;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

const kb = (bytes: number): number => Math.round(bytes / 102.4) / 10;
const failures: string[] = [];
let heaviestHtml = { path: '', size: 0 };
for (const path of files(dist)) {
  const size = gzipSync(readFileSync(path)).length;
  const name = relative(dist, path);
  if (path.endsWith('.html')) {
    if (size > heaviestHtml.size) heaviestHtml = { path: name, size };
    if (kb(size) > BUDGET.htmlGzipKb) failures.push(`${name}: ${kb(size)} KB gz > ${BUDGET.htmlGzipKb} KB`);
  } else if (path.endsWith('.js')) {
    const limit = /Relief3D/.test(name) ? BUDGET.sceneGzipKb : BUDGET.jsGzipKb;
    if (kb(size) > limit) failures.push(`${name}: ${kb(size)} KB gz > ${limit} KB`);
  }
}
console.info(`Heaviest page: ${heaviestHtml.path} (${kb(heaviestHtml.size)} KB gz)`);
if (failures.length > 0) {
  console.error(`Size budget exceeded:\n- ${failures.join('\n- ')}`);
  process.exitCode = 1;
}
