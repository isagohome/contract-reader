#!/bin/sh
# Trains src/model.js again from the expert-marked "dev" contracts. Takes a few minutes; nothing leaves this computer.
set -e
cd "$(dirname "$0")/.."
J=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
T=$(mktemp -d)
for i in 0 1 2 3; do $J src/language.js src/rules.js src/engine.js tests/svm-train.js -- read $i 4 > "$T/s$i" & done; wait
cat "$T/s0" "$T/s1" "$T/s2" "$T/s3" > "$T/all"
for i in 0 1 2 3 4 5 6 7; do $J src/language.js src/rules.js src/engine.js tests/svm-train.js -- train "$T/all" $i 8 > "$T/m$i" & done; wait
python3 tests/svm-pack.py "$T"
rm -r "$T"
