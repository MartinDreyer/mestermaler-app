# TODO

Open work for all three repos: this app, `mestermaler-db` and the generator. Delete a line when it ships.
Steps only the owner can do are in [OWNER_STEPS.md](OWNER_STEPS.md). Ideas without a decision are in
[ROADMAP.md](ROADMAP.md).

## Before release 1.0

- [ ] Make new App Store screenshots with the MesterMaler name; the current ones still say Mindfill. `node scripts/screenshots.js` timed out on 2026-12-30 waiting for the archive's thumbnails.
- [ ] Translate the tracking prompt (`NSUserTrackingUsageDescription`) into Danish with `InfoPlist.strings`.
- [ ] Generator: skip SMK images that show the back of a canvas ("verso") or a colour chart. Three of the first 24 paintings are affected (#5, #14 and #23 in `release/content-review.md`).

## Later

- [ ] AI-written painting texts: they start once `ANTHROPIC_API_KEY` is set (OWNER_STEPS.md, part B). Paintings that already exist need a small script to get one.
- [ ] Completion timer: from the first painted region to the last.
- [ ] "Download for offline play" in the archive, to prepare paintings before a trip.
