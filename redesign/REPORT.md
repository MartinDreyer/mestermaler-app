# MesterMaler redesign: report

Logo A, the 6 that is a painter's palette.
Screens: `after/{portrait,landscape}`, `after/offline`. The original app is in `before/`, with the same numbering.
Titles and artists in the screenshots are real. The year (1901), period and technique come from my stand-in for SMK's API.

## What changed

- **Home:** the week's painting under a lamp with one action (Begynd, Mal videre, Se billedet), the newest paintings, the archive button and "Om".
- **Archive:** filters Alle, I gang, Færdige. "Færdige" has bigger pictures in warmer light. This week's painting joins once it is begun.
- **Frames:** four designs, picked from the painting's id, so a painting always has the same one. Brass plaques show number and status; title, artist and year only when finished.
- **Small pictures:** drawn from the painting's own regions with your progress in colour, and kept on the device.
- **Painting:** dark toolbar with overall percent, easel, paint tray with dabs of paint, remaining count and checkmarks. The tray is at the side in landscape.
- **Unveiling:** the numbers fade, the painted version dissolves into the original, then frame, plaque and facts. A tap skips. Reopening goes straight to the end.
- **Om**, loading, empty, error and offline screens, with the owl. New app icon and launch screens (iOS and Android).
- **Files:** `app.css` (all styling), `thumbs.js`, `assets/`. `AGENTS.md`, `IPAD_QA_CHECKLIST.md` and the tests are updated. `museum/` moved to `assets/retired/`. `logo.png` is no longer used or shipped, and can be deleted.

## Done when

| | Evidence |
|---|---|
| Every screen, both orientations | 29 screenshots per orientation in `after/`, all reviewed. `before/` has every state the old app had; "Om", the archive filters, the empty states and "Vis kun billedet" are new |
| No emoji or symbols as icons | Search of the UI files: one hit, `× close` in the developer-only performance overlay |
| Colours and sizes from tokens | `app.css` has none outside `:root`. In the code, the only literals are the engine's white, black and red used as working values while `thumbs.js` traces outlines, and the developer overlay |
| Red rule | Checked by eye. Red is only the dab in the logo; the owl has its own coral and is never on a screen with the logo |
| Danish text | Listed below; 49 texts are untouched |
| No spoilers | 48 titles and artists searched in all text and labels, none found. Also a permanent test |
| Saved progress | All 8 paintings in the fixture restore the same regions; the stored value is byte-identical |
| Start, paint, leave, resume, finish | Passed with real taps, no console errors |
| Engine, storage, ads, consent | 64 functions byte-identical, including all engine and progress functions. `admob.js` has no diff. In `main` only presentation changed (`python3 redesign/harness/diff-functions.py main`) |
| Network off | Fonts, icons and pictures show, both after earlier use and on a first launch |
| `npx cap sync ios` | Succeeds in this worktree (development profile), with a temporary link to the main checkout's `node_modules`. The link made it write other plugin paths to `Package.swift`, so that file was restored |

Repeat with `npm test`, `node redesign/harness/verify.js` and `node redesign/harness/shoot.js redesign/after` (rarer states: `shoot-states.js`).
`node redesign/harness/flow.js <outDir> [landscape]` films moving between the screens, frame by frame.
The harness scripts need a local copy of the published paintings in `redesign/harness/data`, which is not in git because of its size.

## New screens and their nearest original

These did not exist in the old app, so no true "before" can be made.

| New (`after/`) | Nearest original (`before/`) |
|---|---|
| 12-about | 01-home, where the privacy links were |
| 02b, 02c, 02d, 02e: archive filters and empty lists | 02-archive, one unfiltered list |
| 09b-painting-alone | 09-completion-end |
| 08a to 08c: stages of the unveiling | 08-completion-dissolve |
| 01b, 05b: with space for the ad | 01-home, 05-statistics-colour-selected |
| 01c-home-featured-finished | 01-home |
| 04b-palette-end | 04-half-finished |

## Danish text

Changed:

| Before | Now |
|---|---|
| Et nyt billede tilføjes hver uge. | Et nyt billede tilføjes hver uge |
| #17 / Maleri #17 | Nr. 17 |
| Gå til arkivet → | Gå til arkivet (with a drawn arrow) |
| Indlæser… / Indlæser dagens billede… | Henter billedet … |
| Valgt: ingen | Vælg en farve |
| Valgt: 5 | Farve 5 |
| ✨ Skrevet af AI (med websøgning) … | Skrevet af AI (med websøgning) … |
| MesterMaler kræver internetforbindelse for at hente nye billeder. | Billedet kunne ikke hentes. Tjek din internetforbindelse, og prøv igen. |

New: "42 % malet", "Begynd", "Mal videre", "Se billedet", "Alle", "Færdige", "1 færdigt billede", "5 færdige billeder", "Du har ingen billeder i gang.", "Du har ingen færdige billeder endnu.", "12 tilbage", "Til arkivet", "Vis kun billedet", "Luk", "Om", "Billederne", "Fra De Kloge Ugler", and:

- I MesterMaler maler du kendte billeder efter tal. Vælg en farve, og tryk på de felter, der har samme tal.
- Når alle felter er malet, ser du det rigtige billede og kan læse om det.
- Billederne og oplysningerne om dem kommer fra SMK – Statens Museum for Kunst. Billederne er fri for ophavsret.

Removed: "Aktivt billede", "Tidligere billeder", "Vælg en farve, og tryk på felterne", and the texts about loading facts. English follows the same changes.

## Departures from the brief, and facts that differ from it

- The hint badge is gold, not red.
- Plaques use SMK's Danish titles, because our own are in English. Without an answer from SMK, our English title shows.
- "SNYD" stays, since the brief doesn't mention it. Consider hiding it before release.
- The privacy links are now one tap away, in "Om". Three tests got that extra tap; what they check is the same.
- There was no statistics view; the button shows the progress bar, as before. The percent is always visible.
- There is no ad-free purchase in the code, so none is shown.
- The splash is shorter: 1.9 seconds instead of 3, on the first launch only.
- The logo's name is text in Josefin Sans in the app. There is no drawn vector file of the full wordmark yet.

## Not run, and docs

- Docs in all three repos were checked. `mestermaler-db` and `mestermaler-generator` describe only tables, the SVG format and SMK's API, which are unchanged, so they needed no edits. Here, `AGENTS.md`, `IPAD_QA_CHECKLIST.md` and a comment in `scripts/ios-fresh.sh` were updated.
- `scripts/release.js` checks the logo text in `index.html`. That check is unchanged; the new logo keeps the markup it looks for. The TestFlight and production profiles were not run.

## Test on a real iPad

Everything here was tested in WebKit on a Mac, not on an iPad.

1. All frames and pictures get painted, also after returning from a painting (the known WKWebView bug).
2. The unveiling is smooth with a 19 MB photo, and follows correctly after the full-screen ad.
3. Scrolling the archive while the small pictures are drawn for the first time.
4. The banner's distance to the tray, and both consent buttons in "Om", with real test ads.
5. The step from the launch screen to the splash, the app icon, VoiceOver, larger text and reduced motion.

## Worth knowing: storage

The app has always kept a copy of each drawing in `localStorage`. With all 21 paintings opened it holds about 5.2 million
characters, close to what WebKit allows. Progress still saved correctly in my test, but a failed save would be silent.
Storage was off limits here, so I changed nothing. I recommend a separate fix.
