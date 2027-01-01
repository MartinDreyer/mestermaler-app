# iPad checklist

Go through this by hand on a real iPad before a version goes to the App Store, and after larger changes
to `index.html` or `admob.js`. Use a TestFlight build: it has Google's test ads. Several past bugs
appeared only on real hardware. The boxes are a template, so don't commit them checked.

## Before you start

- [ ] `node scripts/verify-content.js` passes (hosted puzzles are complete, one is active)
- [ ] Delete the app from the iPad first, so you test a fresh install

## First launch

- [ ] Splash, then the menu, with no white flash. A few seconds of black on the very first launch is iOS checking the app
- [ ] In Denmark or the EEA: Google's consent form first, then Apple's tracking prompt, then ads. Test once accepting and once refusing
- [ ] Airplane mode on first launch: the offline screen appears, and **Try again** recovers when the network is back
- [ ] Works on a network other than home Wi-Fi

## Menu and archive

- [ ] Every thumbnail and the title are painted, not blank, also after coming back from a painting
- [ ] Recent paintings wrap into a grid, in portrait and landscape
- [ ] Older paintings open from the archive and keep separate progress
- [ ] Unfinished paintings show only a number and a percentage, finished ones their title. The archive's three filters work
- [ ] **About** > **Ad privacy choices** reopens the consent form
- [ ] **About** > **Privacy policy** opens the right page in Safari, in the device's language

## Moving between screens

- [ ] Home, archive and paintings cross-fade straight into each other: no green screen, logo or empty frames
- [ ] What you tap reacts at once. Opening a painting shows "Loading the painting …" right away, over the old
      screen, without blinking, and VoiceOver says it once
- [ ] The ad stays put and keeps its size through all of it. Turning the iPad loads one that fits
- [ ] Back leads to where the painting was opened from, with the archive's filter and scroll position kept
- [ ] The canvas doesn't change size after it appears

## Painting

- [ ] The wrong colour does nothing. The right one fills the region and lowers the count
- [ ] A finished colour moves to the end with a checkmark
- [ ] Pinch to zoom and pan are smooth, and the page itself doesn't zoom or bounce
- [ ] Hint moves to an unpainted region. After 3 hints, watching an ad gives 3 more
- [ ] Fill (almost) all leaves one region, and never finishes the painting by itself
- [ ] No message that the picture doesn't fit, in either orientation, when all of it is visible
- [ ] Rotating keeps the progress and refits the canvas, and the palette has the right height
- [ ] Force-quit halfway and reopen: the painted regions are still there

## Finishing

- [ ] The last region leads to a full-screen test ad, then the painting dissolves into the original, and its frame, plaque and facts appear, without anything jumping. A tap skips ahead
- [ ] Reopening a finished painting goes straight to the finished view, without an ad

## Language and accessibility

- [ ] Danish device: Danish. English or any other language: English. No cut-off text
- [ ] VoiceOver reads colours and buttons sensibly
- [ ] Larger text sizes don't break the layout

## Production build only

- [ ] Real ads appear after consent. Never tap them
