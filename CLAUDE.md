# CLAUDE.md

Guidance for Claude Code in this repo. Start with [README.md](README.md) for what the project is
and how the three repos fit together.

## Working rules

- **Branches:** feature branch → PR to `develop` → PR from `develop` to `main`, in all three repos.
  Branch rules enforce it. Merging to `main` here uploads a TestFlight build (test ads) unless only
  Markdown changed.
- **Never without the owner asking:** push a `v*` tag (that makes a production build), or change
  the hosted Supabase project.
- **Tracker:** `TODO.md` and `ROADMAP.md` here cover all three repos. They hold open work only.
  When something ships, delete its line; git has the history. When new work is agreed, add a line.
- **Docs:** each fact has one home (see the table in the README). Link to it instead of repeating it.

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

- `index.html`: the whole app. `admob.js`: ads and GDPR consent.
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
4. When all regions are done, `revealOriginalInWrap` shows the original with facts from SMK's API and,
   if the painting has one, an AI-written text (`paintings.ai_summary`).
5. Responses and images are cached, so a puzzle that has been opened before also works offline. With
   nothing cached, the app shows an offline or "no painting" screen.

## Easy to break

- **Unpainted thumbnails in WKWebView:** WebKit sometimes never paints parts of the menu although the
  DOM is right. The `translateZ(0)` layers on `.museumFrame`, `.menuTitle` and `.menuArchiveBtn` fix
  it. It doesn't show up in Chrome or in the simulator reliably, so check on a real iPad.
- **Layout after going back to the menu:** that navigation reloads the page, and WebKit can report an
  old window size. `wireViewportSizeSync` corrects it.
- **The reveal must not jump:** its box is sized from `reference_width`/`reference_height` before the
  photo loads.
- **`iosScheme` must stay the default.** Switching it to `https` broke all image loading on devices.
