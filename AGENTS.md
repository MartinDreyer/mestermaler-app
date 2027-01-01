# AGENTS.md

Rules and guidance for coding agents in this repo. Start with [README.md](README.md) for what the project
is and how the three repos fit together. `CLAUDE.md` only imports this file; make changes here.

## Shipping changes: always this way

1. Update `develop` and branch from it: `git switch develop && git pull && git switch -c <type>/<short-name>`
   (`feat/`, `fix/`, `docs/`, `chore/`).
2. Run the tests, and update the docs in the same branch (next section).
3. Open a PR to `develop` and wait for green checks.
4. To ship, open a PR from `develop` to `main`. **Merge it only when the owner has asked to ship.** Merging
   uploads a TestFlight build with test ads, unless only Markdown changed.

This also goes for urgent fixes and one-line changes. GitHub refuses direct pushes, and any PR to `main` that
isn't from `develop`. If something blocks you, fix the cause or tell the owner. Never bypass, weaken or
switch off a branch rule, a required check or a test. If several repos change together, ship the database
first, then the generator, then the app.

## Docs: part of every change

A change isn't done while a doc still describes the old behaviour. Before you open the PR:

- Search the Markdown files, workflow comments and `.env.example` files, in **all three repos**, for what
  you changed: commands, file names, settings, secrets, table columns, behaviour. Fix or delete what is no
  longer true. If another repo's docs need it, open a PR there too.
- Each fact has one home (see the table in the README). Link to it instead of repeating it.
- `TODO.md` and `ROADMAP.md` cover all three repos and hold open work only. Delete the line when something
  ships, and add one when new work is agreed. Steps only the owner can do go in `OWNER_STEPS.md`.
- Run the commands and open the links you add or change.
- Keep it short and in plain words. Describe how things are now; git has the history.
- In the PR description, say which docs you updated, or that none needed it.

## Never without the owner asking

- Push a `v*` tag: that makes a production build. How releases work is in [RELEASE.md](RELEASE.md).
- Change the hosted Supabase project.
- Put a secret in a file, a log or a PR. The repos are public.

## Commands

```
npm test                      # Playwright, WebKit at iPad size; the backend is mocked
npm run cap:sync              # dev build of www/ (local Supabase, test ads) into ios/ and android/
npm run cap:sync:testflight   # hosted Supabase, test ads
npm run ios:fresh             # clean install on a connected iPad, for paint bugs an update hides
npm run pages                 # regenerate docs/ after changing site/ or release.config.json
```

There is no build step or framework: edit `index.html` and reload.

## Where things are

- `index.html`: the whole app. `app.css`: all styling; every colour and type size is a token at the top.
  `thumbs.js`: draws and caches the small pictures of unfinished paintings. `admob.js`: ads and GDPR consent.
- `assets/`: fonts, logo and the owl. `redesign/`: the report, screenshots and check scripts from the
  redesign, and `harness/native-assets.js`, which draws the app icons and launch images. Not shipped.
- `config.js`: local development settings. Release builds don't use it; `scripts/release.js`
  generates theirs from `release.config.json`.
- `i18n/da.json`, `i18n/en.json`: all UI text. Both need the same keys. The app follows the
  device language and falls back to English; `LANG` in `config.js` overrides it.
- `docs/`: the live privacy and support site (GitHub Pages, from `main`). Generated from `site/`
  by `npm run pages`. Don't edit it by hand, and don't change its URLs: the App Store listing uses them.
- `www/`, `capacitor.config.json` and `ios/App/mindfill.generated.xcconfig` are generated too.
  ("Mindfill" is the app's old name, kept in a few internal names.)
- `android/` exists but isn't released: 1.0 is iPad only.

## How the app works

1. On load it asks Supabase's REST API for the `rotation_schedule` row whose window contains now,
   with its puzzle and painting. Row level security limits it to published puzzles.
2. It loads the puzzle's SVG from storage. Every region is a `<path>` filled with its target colour.
   `annotateSvg` looks that colour up in the puzzle's `palette`, stores the number on the path, and
   paints it white.
3. Tapping a region with the right colour selected restores the fill. Progress is saved per puzzle
   in `localStorage`.
4. When all regions are done, `revealOriginalInWrap` dissolves the painted version into the original, then
   shows its frame, plaque and facts from SMK's API and, if the painting has one, an AI-written text
   (`paintings.ai_summary`). Until then, nothing may show its title, artist or year, labels included.
5. The page is loaded once per launch. The studio lies at the bottom, and home, the archive and "Om" are opaque
   screens over it. `moveTo` shows the tapped button as pressed and prepares the next screen out of sight, then
   `swapScreens` cross-fades. Opening a painting always shows the loader (`#busy`), at once and for a minimum time.
   Other moves show it only after 300 ms of waiting. Everything a painting attaches or schedules belongs to its
   `visit` (`signal`, `later`) and ends when it is left.
6. Responses and images are cached, so a puzzle that has been opened before also works offline. With
   nothing cached, the app shows an offline or "no painting" screen.

## Easy to break

- **Unpainted thumbnails in WKWebView:** WebKit sometimes never paints parts of the menu although the
  DOM is right. The `translateZ(0)` layers on `.frame`, `.menuTitle` and `.menuArchiveBtn` fix
  it. It doesn't show up in Chrome or in the simulator reliably, so check on a real iPad.
- **Never navigate with a reload.** It throws away all loaded pictures, blanks the screen and loads a new ad.
  Use `moveTo`, and give every listener on a lasting element `{ signal: visit.signal }`. `tests/navigation.spec.js`
  checks this.
- **The ad banner is one native view for the app's whole life.** Each call to the plugin's `showBanner` replaces it
  with a new ad, so only `admob.js` decides when. Its space (`--banner-h`) is reserved from the start.
- **Layout at launch:** WebKit can report an old window size. `wireViewportSizeSync` corrects it.
- **The reveal must not jump:** its box is sized from `reference_width`/`reference_height` before the
  photo loads.
- **`iosScheme` must stay the default.** Switching it to `https` broke all image loading on devices.
