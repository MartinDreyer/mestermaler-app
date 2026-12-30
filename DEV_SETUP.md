# Run everything locally

The generator writes puzzles to Supabase, and the app reads them. So start Supabase first, then make
a puzzle, then open the app. Clone the three repos next to each other:

```
work/
├── mestermaler-app/
├── mestermaler-db/
└── mestermaler-generator/
```

You need Docker Desktop, the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started)
(`brew install supabase/tap/supabase`), Node.js 22.19 or newer, and Python 3.

## 1. Supabase

```
cd mestermaler-db
supabase start     # the first run downloads images
supabase status    # prints the URL and keys
```

Ports, and how to work with the schema, are in the
[mestermaler-db README](https://github.com/MartinDreyer/mestermaler-db#readme).

## 2. The generator

```
cd mestermaler-generator/backend
npm ci
cp .env.example .env.local     # first time only
```

In `.env.local`, set `SUPABASE_URL=http://127.0.0.1:54331` and `SUPABASE_SECRET_KEY` to the secret key
from `supabase status`. Keep `.env` for the hosted project, so the two don't get mixed up. Then either:

```
npm run dev:local                                   # admin panel on http://127.0.0.1:4000
DOTENV_CONFIG_PATH=.env.local npm run fill          # or: fill the schedule 21 days ahead
```

In the panel: pick a painting, generate, then publish it with dates that include today. *Run
preparation now* does all of that with a random painting.

## 3. The app

```
cd mestermaler-app
npm install
python3 -m http.server 5173    # then open http://127.0.0.1:5173/index.html
```

`config.js` points at the local Supabase through this Mac's network name, so other devices on the same
Wi-Fi can open the page too. On another machine, change `SUPABASE_URL` in it.

For the iOS app: `npm run cap:sync:testflight`, then `npx cap open ios` and run it from Xcode. Use that
command and not `cap:sync`, because an installed app can't reach a Supabase on your network.

## If something fails

| Problem | Cause |
|---|---|
| `supabase start` fails or hangs | Docker isn't running, or another project uses the same ports (`docker ps`) |
| The app says there is no painting | No published puzzle covers today: do step 2 |
| The app can't reach Supabase | `SUPABASE_URL` in `config.js` doesn't match this machine |
| `npm ci` fails on `canvas` | There's no prebuilt binary for your Node version: use Node 22, or `brew install pkg-config cairo pango libpng jpeg giflib librsvg pixman` |
