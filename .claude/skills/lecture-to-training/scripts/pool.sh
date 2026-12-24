#!/bin/sh
# Lists every sentence of the study contracts (CUAD "dev") with what the program says about it now. About 20 seconds.
# Usage: sh pool.sh <folder for the result>
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; cd "$HERE/../../../.."; mkdir -p "$1"
J=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
for i in 0 1 2 3 4 5; do "$J" src/language.js src/rules.js src/engine.js "$HERE/pool.js" -- $i 6 > "$1/pool$i" & done; wait
cat "$1"/pool[0-5] > "$1/pool.jsonl"; rm "$1"/pool[0-5]; wc -l < "$1/pool.jsonl"
