# MesterMaler

A paint-by-numbers game for the iPad, built around paintings from SMK, the National Gallery
of Denmark. Each painting is divided into numbered regions. You pick a colour, tap the regions
with that number, and when the last one is filled the original painting appears with facts about
it. A new painting comes every week, and earlier ones stay in the archive.

It is one web page (`index.html`, plain HTML, CSS and JavaScript) wrapped as an iOS app with
[Capacitor](https://capacitorjs.com).

## The three repos

| Repo | What it does |
|---|---|
| **pnb-app** (this one) | The app. Reads the current painting from the database. Also holds the shared docs for all three repos. |
| [pnb-database](https://github.com/MartinDreyer/pnb-database) | The Supabase project: tables, access rules, file storage. |
| [paintbynumbersgenerator-master](https://github.com/MartinDreyer/paintbynumbersgenerator-master) | Turns SMK paintings into puzzles and keeps the weekly schedule filled. |

## Run it

The app needs a Supabase with an active puzzle. [DEV_SETUP.md](DEV_SETUP.md) sets up all three
repos on your machine. After that:

```
python3 -m http.server 5173      # then open http://127.0.0.1:5173/index.html
npm test                         # WebKit tests at iPad size, no Supabase needed
```

## Change it and ship it

Every change goes feature branch → pull request to `develop` → pull request from `develop` to
`main`. GitHub refuses anything else in all three repos, also for urgent fixes. A merge to `main`
in this repo uploads a TestFlight build with test ads. Production builds are made only by a version
tag. See [RELEASE.md](RELEASE.md).

## Docs

| File | For |
|---|---|
| [DEV_SETUP.md](DEV_SETUP.md) | Running everything locally |
| [RELEASE.md](RELEASE.md) | How each repo ships, rolling back, failed weekly runs, rotating keys |
| [OWNER_STEPS.md](OWNER_STEPS.md) | What only the owner can do, and hasn't done yet |
| [IPAD_QA_CHECKLIST.md](IPAD_QA_CHECKLIST.md) | Checking a build by hand on an iPad |
| [PERFORMANCE.md](PERFORMANCE.md) | Measuring startup time |
| [TODO.md](TODO.md), [ROADMAP.md](ROADMAP.md) | Open work and direction, for all three repos |
| [release/](release/app-store-listing.md) | App Store texts and answers, and the review of the paintings |
