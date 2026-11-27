// Prints one line for $GITHUB_OUTPUT: `key=tracinginsights-<hash>`, a hash of the latest commit of every
// TracingInsights season repo Racecraft reads (SEASONS in calendar.ts). CI's hourly probe compares it with
// the key saved after the last deploy: same key, nothing new upstream, no rebuild.
//   node scripts/upstream-head.ts
// Uses `git ls-remote` (no GitHub API, so no rate limit). A season repo that does not answer fails the run.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { SEASONS } from '../src/pipeline/source/calendar.ts';

const heads = SEASONS.map((year) => {
  const url = `https://github.com/TracingInsights/${year}`;
  const line = execFileSync('git', ['ls-remote', url, 'HEAD'], { encoding: 'utf8', timeout: 60_000 }).trim();
  const sha = line.split(/\s+/)[0] ?? '';
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`No HEAD commit from ${url} (got "${line}")`);
  console.error(`${year}: ${sha}`);
  return `${year}:${sha}`;
});

const hash = createHash('sha256').update(heads.join('\n')).digest('hex').slice(0, 16);
process.stdout.write(`key=tracinginsights-${hash}\n`);
