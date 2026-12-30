# Measuring startup time

Open a painting with `?perf=1` in the address, for example
`http://127.0.0.1:5173/index.html?perf=1#puzzle=today`. When it is ready, an overlay in the corner shows how
long each step took, and the console has the same numbers as a CSV row. Fill in the device, browser
and notes, and add the row to `perf/BENCHMARKS.csv`.

On an iPad, connect Safari's web inspector to the app and run `location.search = '?perf=1'`.

| Column | Measures |
|---|---|
| `i18n_ms` | Loading the translations |
| `puzzle_fetch_ms` | Asking Supabase for the puzzle |
| `svg_load_ms` | Downloading the SVG |
| `svg_annotate_ms` | Matching every region to its colour number |
| `time_to_interactive_ms` | Everything, until you can paint |
