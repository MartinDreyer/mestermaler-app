#!/bin/sh
# Rebuild mock-ups and their screenshots. Needs NODE_PATH pointing at node_modules.
cd "$(dirname "$0")/.." && node harness/build-mockups.js && mkdir -p mockups/shots
for p in home painting; do node harness/snap.js "$PWD/mockups/$p.html" "mockups/shots/$p-portrait.jpg" 820 1180 2; node harness/snap.js "$PWD/mockups/$p.html" "mockups/shots/$p-landscape.jpg" 1180 820 2; done
