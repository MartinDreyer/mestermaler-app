# Releasing

How each repo ships, and what to do when something goes wrong. One-time setup that is still missing is in
[OWNER_STEPS.md](OWNER_STEPS.md).

## The flow

In all three repos: feature branch → pull request to `develop` → pull request from `develop` to `main`.
Direct pushes are refused, checks must be green, and `main` takes nothing but `develop`. That goes for urgent
fixes and for the owner too. If two repos change together, ship the database first, then the generator, then
the app.

| Repo | A merge to `main` | By hand |
|---|---|---|
| mestermaler-app | CI, then a TestFlight build with test ads (skipped if only Markdown changed) | A production build, by pushing a version tag |
| Generator | CI, then a Cloudflare deploy once that is [switched on](OWNER_STEPS.md#b-the-generator-on-cloudflare) | *Deploy to Cloudflare* |
| mestermaler-db | CI only | *Hosted migrations*: [show pending, or apply after approval](https://github.com/MartinDreyer/mestermaler-db#hosted-migrations) |

CI tests the app in WebKit and builds an unsigned iOS archive, tests the generator on a throwaway Supabase
and builds its Docker image, and applies every migration to an empty database.

## App versions

`release.config.json` is the one place for the version, bundle ID, publisher, addresses, Supabase connection
and ad IDs. `scripts/release.js` generates everything else from it and refuses a build if values are missing
or disagree. Build numbers are set from the time, so they always rise.

**After each App Store release, raise `version`** (for example to `1.1.1`) as the first change. Apple accepts no
more builds for a released version, so TestFlight uploads fail until you do.

### A production release

1. Everything in [IPAD_QA_CHECKLIST.md](IPAD_QA_CHECKLIST.md) works in the latest TestFlight build.
2. On `main`, `node scripts/release.js check prod` passes. It fails while any `REPLACE_ME` is left.
3. Tag the commit on `main` with exactly the version, and push the tag:
   ```
   git switch main && git pull
   git tag v1.1.0 && git push origin v1.1.0
   ```
   This is the only way to make a production build. The workflow refuses a tag that isn't on `main` or doesn't
   match the version.
4. When the build shows in App Store Connect (5–30 minutes), test it, add it to the version, write *What's New*
   (`release/app-store-listing.json`), and submit.

## Roll back

- **A bad build in review or TestFlight:** in App Store Connect, remove the build from the
  version (or expire it in TestFlight), fix, and upload a new build. Nothing reaches users
  until you release it.
- **A bad version already live:** Apple can't reinstall an older build. Fix forward: revert
  the change through `develop` to `main`, raise the version (e.g. 1.1.2), tag, and submit with a note asking
  for expedited review (App Store Connect → Contact Us → Request expedited review). If it
  is serious, pause the release or remove the app from sale under Pricing and Availability
  meanwhile.
- **A bad painting:** in Supabase → Table editor → `puzzles`, set its `status` to `draft`; the app
  stops showing it. If it's the active one, also close the gap in `rotation_schedule`: set the row's
  `active_until` to now and the next row's `active_from` to the same time. The weekly fill only adds
  puzzles at the end, so it doesn't do this for you.
- **A bad migration:** never `supabase db reset` the hosted project. Write a new migration
  that undoes the change, take it through `develop` to `main`, and run *Hosted migrations* → Apply.
- **A bad generator change:** revert it through `develop` to `main`. The next weekly run uses it. On
  Cloudflare, also run *Deploy to Cloudflare* if automatic deploys are off.

## A weekly run failed

You get a `schedule-alert` issue in the generator repo (and GitHub's failure email).

1. Open the run linked in the issue. Its summary says how many days are left and what went wrong. If
   Cloudflare does the filling, the details are in Cloudflare → `mestermaler-generator` → Logs, and you
   fill by hand with *Run preparation now* in the panel, or as in step 3.
2. Common causes:
   - **SMK or the network was down, or one image failed:** rerun (Actions → Weekly puzzle
     fill → Run workflow). Each run tries up to 3 paintings per week.
   - **"Set the SUPABASE_URL and SUPABASE_SECRET_KEY secrets" / 401:** the secret key was
     rotated or deleted. Update it (Rotate keys, below).
   - **Supabase project paused** (free plan, a week without activity): restore it in the
     Supabase dashboard, then rerun.
   - **"Only N days ahead" with no other error:** automation is off (`generator_config.enabled`)
     or the cadence changed. Re-enable in the admin panel or the table editor, then rerun.
   - **The workflow didn't run at all:** GitHub disables schedules in forks by default and in
     public repos idle for 60 days. The workflow re-enables itself each run; if it is shown
     as disabled, click *Enable workflow* (Actions → Weekly puzzle fill), then run it.
3. From your Mac instead: `cd mestermaler-generator/backend && npm ci && npm run fill`
   (uses `backend/.env`, i.e. the hosted project). It exits non-zero until the schedule is healthy.
4. Close the issue when a run is green.

Check what the app sees at any time: `node scripts/verify-content.js` in mestermaler-app.

## Rotate keys

| Key | Where it lives | How to rotate |
|---|---|---|
| Supabase **secret** key (`sb_secret_…`) | `SUPABASE_SECRET_KEY` in the generator's `backend/.env` and its GitHub environments `hosted-supabase` and `cloudflare` | Supabase → Project Settings → API Keys → create a new secret key; `gh secret set SUPABASE_SECRET_KEY --env hosted-supabase --repo MartinDreyer/mestermaler-generator` (paste it), and the same with `--env cloudflare`; update `backend/.env`; run *Weekly puzzle fill* and *Deploy to Cloudflare*; then delete the old key |
| Supabase **publishable** key (`sb_publishable_…`) | `release.config.json` (ships in the app) | Create a new one, put it in `release.config.json`, release a new app version, and delete the old key only after most users have updated (old builds stop loading puzzles) |
| Supabase database password | mestermaler-db → Environments → `production` → `SUPABASE_DB_PASSWORD` | Project Settings → Database → Reset database password, then update the secret |
| Supabase access token | mestermaler-db → `production` → `SUPABASE_ACCESS_TOKEN` | supabase.com/dashboard/account/tokens → generate new, update the secret, revoke the old |
| Read-only database user | mestermaler-db → `production-read` → `SUPABASE_READONLY_DB_URL` | In the SQL editor: `alter role migration_reader password '…'`, then update the secret |
| Cloudflare API token | generator → `cloudflare` → `CLOUDFLARE_API_TOKEN` | Cloudflare → Manage account → Account API tokens → Roll, then update the secret |
| App Store Connect API key | mestermaler-app → Settings → Secrets → `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` | App Store Connect → Users and Access → Integrations → generate a new team key with the **Admin** role (signing fails with less), update the three secrets, revoke the old key |
| Anthropic API key (optional) | generator `hosted-supabase` and `cloudflare` → `ANTHROPIC_API_KEY`, `backend/.env` | console.anthropic.com → API keys → create new, update, delete old |

If a secret is ever committed or printed somewhere public, rotate it immediately. The repos are public.
