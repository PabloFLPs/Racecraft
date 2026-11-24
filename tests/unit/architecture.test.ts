// Layer rules from docs/architecture.md, enforced on every test run.
// core        → imports nothing outside src/core (no I/O, no framework, no npm packages)
// application → core only
// pipeline    → core, application, node:* (+ pdfjs-dist in the Chronon adapter only, ADR 0017)
// web (pages, components, islands, i18n, lib) → core, application types, npm packages; never pipeline
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const srcRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../src');

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return filesUnder(path);
    return /\.(ts|tsx|astro|mdx)$/.test(name) ? [path] : [];
  });
}

function importsOf(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  // import … from 'x' · export … from 'x' · import('x') · side-effect import 'x'
  const pattern = /(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s+['"]([^'"]+)['"]/gm;
  return [...source.matchAll(pattern)].map((match) => match[1] ?? match[2] ?? match[3] ?? '');
}

type Layer = 'core' | 'application' | 'pipeline' | 'web';

function layerOf(path: string): Layer {
  const top = relative(srcRoot, path).split(/[\\/]/)[0];
  if (top === 'core' || top === 'application' || top === 'pipeline') return top;
  return 'web';
}

/** The only npm packages the pipeline may use, each in one adapter (ADR 0017: PDF text; ADR 0018: GeoTIFF). */
const PIPELINE_PACKAGES = [
  { specifier: 'pdfjs-dist/legacy/build/pdf.mjs', file: 'pipeline/adapters/chronon-pdf.ts' },
  { specifier: 'geotiff', file: 'pipeline/adapters/dem-geotiff.ts' },
] as const;

function violation(file: string, specifier: string): string | null {
  const from = layerOf(file);
  const isRelative = specifier.startsWith('.');
  const target: Layer | 'external' | 'node' = specifier.startsWith('node:')
    ? 'node'
    : isRelative
      ? layerOf(resolve(dirname(file), specifier))
      : 'external';
  const allowed: Record<Layer, readonly string[]> = {
    core: ['core'],
    application: ['core', 'application'],
    pipeline: ['core', 'application', 'pipeline', 'node'],
    web: ['core', 'application', 'web', 'external'],
  };
  // Test files may use node: built-ins and vitest in any layer.
  const isTest = file.endsWith('.test.ts');
  // Two npm packages, each allowed in one pipeline adapter only. Everything else in the pipeline stays
  // dependency-free.
  const here = relative(srcRoot, file).split(/[\\/]/).join('/');
  if (from === 'pipeline' && PIPELINE_PACKAGES.some((entry) => entry.specifier === specifier && entry.file === here)) return null;
  if (isTest && (target === 'node' || specifier === 'vitest')) return null;
  return allowed[from].includes(target) ? null : `${relative(srcRoot, file)} (${from}) imports ${specifier} (${target})`;
}

describe('architecture boundaries', () => {
  const files = filesUnder(srcRoot);

  it('finds source files to check', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('keeps every import inside its allowed layers', () => {
    const violations = files.flatMap((file) => importsOf(file).map((specifier) => violation(file, specifier)).filter((v): v is string => v !== null));
    expect(violations).toEqual([]);
  });
});
