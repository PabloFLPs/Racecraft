# Deploy

The site is static (`output: 'static'`) and lives at https://racecraft-page.vercel.app. It needs
`data/`, which is gitignored (ADR 0003), so Vercel can't build it from the repository alone. GitHub
Actions builds it instead and uploads the result.

## How it works

`.github/workflows/ci.yml`, one job:

1. Restore `.cache/` from the Actions cache, then `npm run data` (downloads only what is missing).
2. `npm run check`, `changelog:check`.
3. Build. On `main`, with the three secrets set, the build runs through the Vercel CLI
   (`vercel pull` + `vercel build --prod`): the same `astro build`, with the project's settings, and the
   output copied to `.vercel/output/`. Elsewhere it is a plain `npm run build`.
4. `npm run size`, Playwright e2e + axe against that `dist/`.
5. On `main` only: `vercel deploy --prebuilt --prod`. Any earlier failure stops the job, so nothing
   untested ships. The deployment URL goes to the run's summary.

When it runs: every push to `main` (deploys), every pull request (checks only), Mondays and Thursdays
at 09:23 UTC (deploys; picks up new race weekends and keeps the `.cache/` entry inside GitHub's
7-day eviction window), and by hand from the Actions tab ("Run workflow").

`vercel.json` turns off Vercel's own Git deployments (`git.deploymentEnabled: false`): those builds
have no `data/` and would publish an empty site.

## One-time setup (owner)

GitHub needs three repository secrets (Settings → Secrets and variables → Actions → New repository
secret):

| Secret | Where to get it |
| --- | --- |
| `VERCEL_TOKEN` | vercel.com → Account Settings → Tokens → Create, scoped to the account or team that owns the project |
| `VERCEL_ORG_ID` | `orgId` written by `npx vercel link` in the repo: in `.vercel/project.json`, or in `.vercel/repo.json` (`projects[0].orgId`) with newer CLIs |
| `VERCEL_PROJECT_ID` | `projectId` in `project.json`, or `projects[0].id` in `repo.json` (also Project → Settings → General) |

`.vercel/` and `.env*` (the link also writes `.env.local`) are gitignored. Until all three secrets exist the workflow skips the Vercel steps and runs
as a plain check, so pushing before the setup is safe.

## Redoing it

- **Lost local copy:** nothing to redo for the deploy. The secrets live in GitHub, `vercel.json` and
  the workflow live in the repository. Clone, `npm ci`, `npm run data` (needs the network; `.cache/`
  starts empty) to work locally.
- **Expired or leaked token:** create a new one in Vercel, replace `VERCEL_TOKEN` in GitHub, revoke the old.
- **New Vercel project** (deleted, or moved to another account): Vercel → Add New → Project → import the
  GitHub repository (the Astro preset and its defaults are enough; the Git builds stay off because of
  `vercel.json`). Replace `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`, then Actions → CI → Run workflow.
  If the address changes, change `site` in `astro.config.ts` too (share images, canonical links).

## Limits

- First run: `.cache/` is empty, so every source is downloaded from GitHub's runners (TracingInsights,
  Chronon, the OpenStreetMap API, the AWS bucket). If one of them refuses those IPs, `npm run data`
  fails and nothing deploys; the failure is named in the log and in `data/report.json`. After one
  success the cache carries the files.
- GitHub turns off scheduled workflows after 60 days without activity in the repository; a push or a
  manual run turns them back on.
- New Stock Car rounds are not automatic: their PDFs are listed by hand in
  `src/pipeline/source/chronon.ts`.
