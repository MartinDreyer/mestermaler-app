# Releasing MesterMaler

How the release machinery works, and what to do when something goes wrong. The one-time
setup (accounts, keys, values to paste) is in [OWNER_STEPS.md](OWNER_STEPS.md).

## The pieces

| Piece | Where | What it does |
|---|---|---|
| `release.config.json` | pnb-app | The only place for app name, bundle ID, version, team, publisher, URLs, Supabase URL + publishable key, AdMob IDs |
| `scripts/release.js` | pnb-app | `sync <dev\|testflight\|prod>` generates `www/config.js`, `capacitor.config.json`, `ios/App/mindfill.generated.xcconfig` (read by Info.plist and the Xcode project) and `docs/` (privacy/support pages); `check` refuses missing or mismatched values |
| CI | each repo, `.github/workflows/ci.yml` | pnb-app: WebKit iPad tests + unsigned iOS archive. Generator: tests on a throwaway Supabase. pnb-database: all migrations on an empty database |
| TestFlight upload | pnb-app `testflight.yml` | A `v*` tag builds, signs and uploads |
| Weekly fill | generator `weekly-fill.yml` | Mondays 06:17 UTC, keeps the schedule ≥ 21 days ahead, opens a `schedule-alert` issue on trouble |
| Migration deploy | pnb-database `deploy.yml` | After a merge to main touching migrations, waits for your approval, then `supabase db push` |

## Make a release

1. Bump `version` in `release.config.json` (e.g. `1.0.1`). Build numbers are set by the
   build itself (UTC `YYMMDDHHmm`), so they always increase.
2. Merge to `main` with CI green.
3. Test build with Google's test ads: `git tag v1.0.1-testflight.1 && git push fork v1.0.1-testflight.1`.
   Production build with real ads: `git tag v1.0.1 && git push fork v1.0.1`.
   The workflow refuses a tag that doesn't match the version, and a production build
   while any `REPLACE_ME` remains.
4. Wait for the build in App Store Connect → TestFlight (Apple processes it for 5–30 minutes).
   Test it on the iPad (the list at the end of OWNER_STEPS.md).
5. In App Store Connect, add the build to the new version, fill in *What's New*
   (`release/app-store-listing.json`), and submit for review.

Build locally instead: `npm run cap:sync:prod`, then
`ASC_KEY_ID=… ASC_ISSUER_ID=… ASC_KEY_PATH=~/AuthKey_….p8 scripts/ios-archive.sh prod upload`,
or open `ios/App/App.xcodeproj` in Xcode and use Product → Archive.

## Roll back

- **A bad build in review or TestFlight:** in App Store Connect, remove the build from the
  version (or expire it in TestFlight), fix, and upload a new build. Nothing reaches users
  until you release it.
- **A bad version already live:** Apple can't reinstall an older build. Fix forward: revert
  the change on `main`, bump the version (e.g. 1.0.2), tag, and submit with a note asking
  for expedited review (App Store Connect → Contact Us → Request expedited review). If it
  is serious, pause the release or remove the app from sale under Pricing and Availability
  meanwhile.
- **A bad painting:** in Supabase → Table editor → `puzzles`, set its `status` to `draft`.
  If it's the active one, also move its `rotation_schedule` row's `active_until` to now
  and run the weekly fill by hand (below) so the next one takes over. The app falls back
  to cached puzzles while offline.
- **A bad migration:** never `supabase db reset` the hosted project. Write a new migration
  that undoes the change, open a PR (CI applies it to an empty database), merge, and
  approve the deploy job.
- **A bad generator change:** revert the commit on `main`; the next weekly run uses it.

## A weekly run failed

You get a `schedule-alert` issue in the generator repo (and GitHub's failure email).

1. Open the run linked in the issue. The *Fill the schedule* step's summary says how many
   days are left and what went wrong.
2. Common causes:
   - **SMK or the network was down, or one image failed:** rerun (Actions → Weekly puzzle
     fill → Run workflow). Each run tries up to 3 paintings per week.
   - **"Set the SUPABASE_URL and SUPABASE_SECRET_KEY secrets" / 401:** the secret key was
     rotated or deleted. Update it (Rotating keys, below).
   - **Supabase project paused** (free plan, a week without activity): restore it in the
     Supabase dashboard, then rerun.
   - **"Only N days ahead" with no other error:** automation is off (`generator_config.enabled`)
     or the cadence changed. Re-enable in the admin panel or the table editor, then rerun.
   - **The workflow didn't run at all:** GitHub disables schedules in forks by default and in
     public repos idle for 60 days. The workflow re-enables itself each run; if it is shown
     as disabled, click *Enable workflow* (Actions → Weekly puzzle fill), then run it.
3. From your Mac instead: `cd paintbynumbersgenerator-master/backend && npm ci && npm run fill`
   (uses `backend/.env`, i.e. the hosted project). It exits non-zero until the schedule is healthy.
4. Close the issue when a run is green.

Check what the app sees at any time: `node scripts/verify-content.js` in pnb-app.

## Rotate keys

| Key | Where it lives | How to rotate |
|---|---|---|
| Supabase **secret** key (`sb_secret_…`) | generator `backend/.env`, generator repo → Settings → Environments → `hosted-supabase` → `SUPABASE_SECRET_KEY` | Supabase → Project Settings → API Keys → create a new secret key; `gh secret set SUPABASE_SECRET_KEY --env hosted-supabase --repo MartinDreyer/paintbynumbersgenerator-master` (paste it); update `backend/.env`; run the weekly fill by hand; then delete the old key |
| Supabase **publishable** key (`sb_publishable_…`) | `release.config.json` (ships in the app) | Create a new one, put it in `release.config.json`, release a new app version, and delete the old key only after most users have updated (old builds stop loading puzzles) |
| Legacy `anon` / `service_role` keys | not used | Disable them under API Keys once the TestFlight build works |
| Supabase database password | pnb-database → Environments → `production` → `SUPABASE_DB_PASSWORD` | Project Settings → Database → Reset database password, then update the secret |
| Supabase access token | pnb-database → `production` → `SUPABASE_ACCESS_TOKEN` | supabase.com/dashboard/account/tokens → generate new, update the secret, revoke the old |
| App Store Connect API key | pnb-app → Settings → Secrets → `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` | App Store Connect → Users and Access → Integrations → generate a new key, update the three secrets, revoke the old key |
| Anthropic API key (optional) | generator `hosted-supabase` → `ANTHROPIC_API_KEY`, `backend/.env` | console.anthropic.com → API keys → create new, update, delete old |

If a secret is ever committed or printed somewhere public, rotate it immediately. The repos are public.
