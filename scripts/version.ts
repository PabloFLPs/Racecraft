// Version and CHANGELOG from git history (Conventional Commits). The history is the source of truth;
// package.json "version" and CHANGELOG.md are derived from it.
//   node scripts/version.ts            rewrite CHANGELOG.md and the version in package.json and package-lock.json
//   node scripts/version.ts --next     print the version the current HEAD has
//   node scripts/version.ts --check    fail if CHANGELOG.md, package.json or package-lock.json are out of date (CI)
//
// Bump rules: feat → minor · fix/perf → patch · anything else → no release.
// A "!" after the type (feat!:) or a "BREAKING CHANGE:" footer → major once 1.0.0 is reached;
// before 1.0.0 it bumps the minor, as SemVer allows for 0.x.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const SEPARATOR = '\u001e';
const FIELD = '\u001f';

interface Commit {
  readonly hash: string;
  readonly dateIso: string;
  readonly subject: string;
  readonly body: string;
}

type Bump = 'major' | 'minor' | 'patch' | null;

interface Release {
  readonly version: string;
  readonly date: string;
  readonly entries: readonly { readonly type: string; readonly scope: string | null; readonly text: string; readonly hash: string }[];
}

const SUBJECT = /^(\w+)(?:\(([^)]+)\))?(!)?: (.+)$/;
const SECTION: Readonly<Record<string, string>> = { feat: 'Features', fix: 'Fixes', perf: 'Performance' };

function commits(): Commit[] {
  const raw = execFileSync('git', ['log', '--reverse', `--format=%H${FIELD}%cI${FIELD}%s${FIELD}%b${SEPARATOR}`], { cwd: root, encoding: 'utf8' });
  return raw.split(SEPARATOR).map((chunk) => chunk.trim()).filter((chunk) => chunk !== '').map((chunk) => {
    const [hash = '', dateIso = '', subject = '', body = ''] = chunk.split(FIELD);
    return { hash, dateIso, subject, body };
  });
}

function bumpOf(commit: Commit, major: number): Bump {
  const match = SUBJECT.exec(commit.subject);
  if (match === null) return null;
  const breaking = match[3] === '!' || /^BREAKING CHANGE:/m.test(commit.body);
  if (breaking) return major >= 1 ? 'major' : 'minor';
  if (match[1] === 'feat') return 'minor';
  if (match[1] === 'fix' || match[1] === 'perf') return 'patch';
  return null;
}

function apply(version: readonly [number, number, number], bump: Exclude<Bump, null>): [number, number, number] {
  const [major, minor, patch] = version;
  if (bump === 'major') return [major + 1, 0, 0];
  if (bump === 'minor') return [major, minor + 1, 0];
  return [major, minor, patch + 1];
}

/** Calendar date in São Paulo (the author's time zone), not UTC. */
const localDate = (iso: string): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso));

export function history(all: readonly Commit[]): Release[] {
  let version: [number, number, number] = [0, 0, 0];
  const releases: Release[] = [];
  for (const commit of all) {
    const bump = bumpOf(commit, version[0]);
    if (bump === null) continue;
    version = apply(version, bump);
    const match = SUBJECT.exec(commit.subject);
    releases.push({
      version: version.join('.'),
      date: localDate(commit.dateIso),
      entries: [{ type: match?.[1] ?? 'chore', scope: match?.[2] ?? null, text: match?.[4] ?? commit.subject, hash: commit.hash.slice(0, 7) }],
    });
  }
  return releases;
}

function render(releases: readonly Release[]): string {
  const lines = [
    '# Changelog',
    '',
    'Generated from git history by `scripts/version.ts` (Conventional Commits). Do not edit by hand:',
    'write a good commit message instead, then run `npm run changelog`.',
    '',
  ];
  for (const release of [...releases].reverse()) {
    lines.push(`## ${release.version} — ${release.date}`, '');
    for (const [type, title] of Object.entries(SECTION)) {
      const entries = release.entries.filter((entry) => entry.type === type);
      if (entries.length === 0) continue;
      lines.push(`### ${title}`, '');
      for (const entry of entries) lines.push(`- ${entry.scope === null ? '' : `**${entry.scope}:** `}${entry.text} (${entry.hash})`);
      lines.push('');
    }
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

function main(): void {
  const args = new Set(process.argv.slice(2));
  const releases = history(commits());
  const next = releases.at(-1)?.version ?? '0.0.0';
  if (args.has('--next')) {
    console.info(next);
    return;
  }
  const changelogPath = join(root, 'CHANGELOG.md');
  const packagePath = join(root, 'package.json');
  const changelog = render(releases);
  const pkg = JSON.parse(readFileSync(packagePath, 'utf8')) as { version?: unknown };
  // npm stamps package.json's version into the lock (root and packages[""]) on every install, so the lock
  // carries the same version; otherwise every install leaves package-lock.json modified.
  const lockPath = join(root, 'package-lock.json');
  const lock = JSON.parse(readFileSync(lockPath, 'utf8')) as { version?: unknown; packages?: Record<string, { version?: unknown }> };
  const lockVersions = [lock.version, lock.packages?.['']?.version];
  if (args.has('--check')) {
    const problems = [
      readFileSync(changelogPath, 'utf8') === changelog ? null : 'CHANGELOG.md is out of date',
      pkg.version === next ? null : `package.json version is ${String(pkg.version)}, history says ${next}`,
      lockVersions.every((version) => version === next) ? null : `package-lock.json version is ${lockVersions.map(String).join(' / ')}, history says ${next}`,
    ].filter((problem): problem is string => problem !== null);
    if (problems.length > 0) {
      console.error(`${problems.join('\n')}\nRun: npm run changelog`);
      process.exitCode = 1;
    }
    return;
  }
  writeFileSync(changelogPath, changelog, 'utf8');
  writeFileSync(packagePath, `${JSON.stringify({ ...pkg, version: next }, null, 2)}\n`, 'utf8');
  const root0 = lock.packages?.[''];
  const packages = lock.packages === undefined ? undefined : { ...lock.packages, ...(root0 === undefined ? {} : { '': { ...root0, version: next } }) };
  writeFileSync(lockPath, `${JSON.stringify({ ...lock, version: next, ...(packages === undefined ? {} : { packages }) }, null, 2)}\n`, 'utf8');
  console.info(`v${next} · ${releases.length} release(s) → CHANGELOG.md`);
}

main();
