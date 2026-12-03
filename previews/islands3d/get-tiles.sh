#!/bin/sh
# Downloads the elevation tiles this preview reads (about 5 MB, not committed).
# Source: AWS Terrain Tiles (Terrarium format), public data with attribution:
# https://registry.opendata.aws/terrain-tiles/
# Run from anywhere: it saves into the tiles/ folder next to this script.
set -e
DIR="$(cd "$(dirname "$0")" && pwd)/tiles"
mkdir -p "$DIR"
cd "$DIR"

fetch() { # zoom, x from, x to, y from, y to
  for x in $(seq "$2" "$3"); do
    for y in $(seq "$4" "$5"); do
      f="$1-$x-$y.png"
      [ -s "$f" ] || curl -sf --max-time 30 -o "$f" "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/$1/$x/$y.png" &
    done
  done
  wait
}

fetch 8 238 243 132 136       # the whole Solomon Islands chain
fetch 11 1932 1936 1076 1079  # Honiara and the north Guadalcanal coast
echo "$(ls | wc -l | tr -d ' ') tiles in $DIR"
