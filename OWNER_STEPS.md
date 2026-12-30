# Owner steps for MesterMaler 1.0

Only the steps that need your accounts, money, approval or a real device, in order.
Everything else is built and tested. Values you paste go in **one file,
`release.config.json`**, unless a step names a GitHub secret. After editing it, run
`npm run pages` and commit, and the build (`node scripts/release.js check prod`) tells you
what is still missing.

## 1. Decide the name (optional)

The app is "MesterMaler". To change it: `appName` in `release.config.json`, plus the logo text
in `index.html` (`menuTitle` and `splashTitle`: `brandMind` + `brandFill`). The check fails
until both agree. Check the name is free when creating the app (step 4).

## 2. Apple Developer: team ID and bundle ID

1. https://developer.apple.com/account → **Membership details** → copy the **Team ID**
   (10 characters) → `release.config.json` → `appleTeamId`.
2. **Certificates, Identifiers & Profiles → Identifiers → +** → App IDs → App →
   Description `MesterMaler`, Bundle ID **Explicit** `dk.deklogeugler.mestermaler` → Continue → Register.
   (No extra capabilities needed.)

## 3. Publisher details for the privacy and support pages

In `release.config.json` → `publisher`: `cvr`, `address` (one line, e.g.
`Street 1, 1234 City, Denmark`) and `contactEmail` (shown publicly). Then `npm run pages`
and commit `docs/`.

## 4. App Store Connect: create the app

https://appstoreconnect.apple.com → **Apps → + → New App**: Platform iOS, Name `MesterMaler`,
Primary language English (UK), Bundle ID `dk.deklogeugler.mestermaler`, SKU `mestermaler-ios`,
User access Full access.

## 5. App Store Connect API key (for the TestFlight workflow)

1. **Users and Access → Integrations → App Store Connect API → Team Keys → +**: name
   `GitHub Actions`, access **Admin** (needed for cloud-managed signing; App Manager fails with "Cloud signing permission error") → Generate → download `AuthKey_XXXX.p8`
   (only possible once). Note the **Key ID** and the **Issuer ID** shown above the list.
2. Add them to pnb-app's secrets:
   ```
   gh secret set ASC_KEY_ID --repo MartinDreyer/pnb-app        # paste the Key ID
   gh secret set ASC_ISSUER_ID --repo MartinDreyer/pnb-app     # paste the Issuer ID
   gh secret set ASC_KEY_P8 --repo MartinDreyer/pnb-app < ~/Downloads/AuthKey_XXXX.p8
   ```
   Then delete the downloaded `.p8` or keep it somewhere private.

## 6. EU trader status

App Store Connect → **Business → Agreements, Tax, and Banking → Compliance → Digital
Services Act** → declare **Trader**, with the company's phone and email (shown publicly
in the EU). Verification can take days to weeks, so do it early. The Free Apps agreement
is accepted automatically; no paid-apps agreement is needed for 1.0.

## 7. Publish the privacy and support pages

pnb-app on GitHub → **Settings → Pages** → Source **Deploy from a branch**, Branch `main`,
folder `/docs` → Save. After a minute, check both open:
https://martindreyer.github.io/pnb-app/privacy/ and https://martindreyer.github.io/pnb-app/support/
(Danish versions at `…/privacy/da/` and `…/support/da/`). If you use other URLs, put them
in `release.config.json` → `urls`.

## 8. First TestFlight build (Google's test ads, works before AdMob)

```
git switch main && git pull
git tag v1.0.0-testflight.1 && git push fork v1.0.0-testflight.1
```
Watch pnb-app → Actions → TestFlight upload. When the build shows in App Store Connect →
TestFlight, add yourself under **Internal Testing** and install it with the TestFlight app.
Run the device test list (step 14).

## 9. AdMob

https://apps.admob.com:
1. **Apps → Add app** → iOS → "listed on a supported app store?" **No** → name `MesterMaler`.
   Copy the **App ID** (`ca-app-pub-…~…`) → `release.config.json` → `admob.iosAppId`.
2. **Ad units → Add ad unit** three times: **Banner**, **Interstitial**, **Rewarded**
   (reward: 3, item `hints`). Copy each ID (`ca-app-pub-…/…`) → `admob.banner`,
   `admob.interstitial`, `admob.rewarded`.
3. **Privacy & messaging → European regulations → Create message** → app MesterMaler,
   languages Danish and English, include the "Manage options" button → **Publish**.
   Until this exists, the live app shows no ads.
4. Optional: **Privacy & messaging → IDFA explainer** message (shown before Apple's prompt).
5. Payments: complete the payment profile (business, De Kloge Ugler ApS, bank account).

Never tap your own live ads. Use TestFlight builds with test ads for testing.

## 10. Supabase deploy secrets (for migrations)

pnb-database on GitHub → **Settings → Environments → production → Add secret**:
- `SUPABASE_ACCESS_TOKEN`: https://supabase.com/dashboard/account/tokens → Generate new token.
- `SUPABASE_DB_PASSWORD`: the database password from when the project was created (or reset
  it under Project Settings → Database).
The `SUPABASE_PROJECT_REF` variable is already set. Each migration deploy then waits for
you to click **Review deployments → Approve** on the run.

## 11. Alerts and optional AI texts

- GitHub → paintbynumbersgenerator-master → **Watch → Custom → Issues**, so `schedule-alert`
  issues reach you (they are also assigned to you).
- Optional AI painting blurbs: `gh secret set ANTHROPIC_API_KEY --env hosted-supabase --repo MartinDreyer/paintbynumbersgenerator-master`.
  Review the texts before launch if you do.

## 12. Review the paintings

Open `release/contact-sheet.jpg` and `release/content-review.md`. Replace any you don't want
(how: content-review.md). The age-rating answers in `release/app-store-listing.md` assume
#8, #9 and #12 stay.

## 13. Production build and submission

1. `node scripts/release.js check prod` must pass (all `REPLACE_ME` filled), then commit and merge.
2. `git tag v1.0.0 && git push fork v1.0.0`, and wait for the build in TestFlight. Test it (step 14).
3. App Store Connect → the app → **1.0 Prepare for Submission**, for English (UK) and Danish:
   subtitle, promotional text, description, keywords from `release/app-store-listing.json`
   (`node scripts/check-listing.js` prints the lengths); screenshots from
   `release/screenshots/en` and `release/screenshots/da` (13-inch iPad display).
4. **App Information:** category Games → Puzzle, privacy policy URL and support URL from
   `release.config.json`, content rights, age rating (answers in `release/app-store-listing.md`).
5. **App Privacy:** the answers in `release/app-store-listing.md` → Publish.
6. **Pricing and Availability:** Free.
7. **App Review Information:** no sign-in required; paste `reviewNotes` from the listing
   file; your contact details.
8. Choose the build → **Add for Review → Submit**.

Optional at launch: upgrade Supabase to Pro (daily backups, never paused). After the
TestFlight build works, disable the legacy `anon`/`service_role` keys (Supabase → Project
Settings → API Keys).

## 14. Real-device test list (iPad, TestFlight build)

Run `IPAD_QA_CHECKLIST.md` (it says 5 hints; the app gives 3 plus rewarded ads), and:

- [ ] Fresh install (delete the app first), in Denmark/EEA: Google's consent form appears first, then Apple's tracking prompt, then ads. Test once accepting and once refusing.
- [ ] Menu → **Ad privacy choices** reopens the consent form.
- [ ] Menu → **Privacy policy** opens the right page in Safari, in the device language.
- [ ] Device language Danish → Danish UI; English → English; e.g. German → English.
- [ ] Airplane mode on first launch → offline screen; turn it off → **Try again** recovers.
- [ ] Complete a painting (Hint, then the last region) → interstitial (test ad) → reveal of the original and the SMK facts.
- [ ] Back to the menu: thumbnails are painted, not blank; progress status is right.
- [ ] Archive: older paintings open and save progress separately.
- [ ] Rewarded ad for extra hints works; hint count goes up by 3.
- [ ] Rotate portrait/landscape on the menu and in a painting.
- [ ] On a network other than home Wi-Fi (e.g. mobile hotspot): today's painting loads.
- [ ] Production build only: real ads show after consent; never tap them.
