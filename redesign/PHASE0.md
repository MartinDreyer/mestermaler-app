# Phase 0 notes

How the app was before the redesign. Since then, changing screen no longer reloads the page; see `AGENTS.md`.

## Map (all in `index.html` unless noted)
- **Routes:** menu (no hash) and `#puzzle=<id|today>`. Every change of screen is a page reload behind the splash. The archive is an overlay on the menu; the reveal replaces the canvas in place.
- **Saved state (localStorage):** `pnb_progress_v1` = `{ [puzzleId]: { painted: number[], completed: boolean } }`, where the numbers are positions in the SVG's list of paintable paths. Never reorder paths. Also `pnb_hide_painted_numbers`, `pnb_show_progress_bar`, `pnb_zoom_hint_seen`, `pnb_swatch_hint_seen`, and `pnb_cache_*` for offline use.
- **Engine, do not touch:** `annotateSvg`, `wireCanvasInteractions`, `fitSvgToWrap`, `loadAndShow`.
- **Ads (`admob.js`):** banner on every screen (height in `--banner-h`), interstitial between the last region and the reveal, rewarded ad when the 3 hints are used up.

## Where the code differs from the brief
1. **No dissolve today.** The painted version is removed at once, and the photo fades in over an empty frame. Fading from the painted version has to be built.
2. **No statistics view.** The chart button only shows or hides the progress bar.
3. **"Show numbers"** is really "hide the number on regions already painted", and is on by default.
4. **English exists too.** The app follows the device language, so new text is needed in `da.json` and `en.json`.
5. **Titles are stored in English.** The year is not stored; it comes from SMK when a painting is opened.
6. **Colours are numbered from 0**, not 1.
7. **"SNYD" is visible to all users**, last in the palette.
8. **Some reveals include an AI-written text** when one exists (none do now). The brief does not mention it.
9. **No ad-free purchase** exists.

## Tools
Set `NODE_PATH` to the app's `node_modules`, then:
- `node redesign/harness/shoot.js redesign/after`: the real app, 11 states, both orientations, no network. It also checks that the saved-progress fixture is restored.
- `sh redesign/harness/mockshots.sh`: rebuilds the mock-ups and their pictures.
- `harness/data/` is a snapshot of the public puzzle data (21 MB). `harness/saved-progress.json` is the progress fixture.
