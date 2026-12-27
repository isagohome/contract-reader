#!/bin/sh
# Runs the tests with the JavaScript engine that ships with macOS. Nothing to install.
cd "$(dirname "$0")" || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
READER="src/language.js src/rules.js src/situations.js src/model.js src/engine.js src/files.js"
OUT=$(mktemp -d) || exit 1
trap 'rm -rf "$OUT"' EXIT
# The parts do not depend on each other, so they run at the same time.
"$JSC" $READER tests/engine.test.js -- "$@" > "$OUT/1" 2>&1 & A=$!
"$JSC" src/language.js src/rules.js src/engine.js tests/wording.js > "$OUT/2" 2>&1 & B=$!
"$JSC" $READER src/clauses.js src/writer.js tests/writer.test.js -- 0/3 > "$OUT/3" 2>&1 & C=$!
"$JSC" $READER src/clauses.js src/writer.js tests/writer.test.js -- 1/3 > "$OUT/4" 2>&1 & D=$!
"$JSC" $READER src/clauses.js src/writer.js tests/writer.test.js -- 2/3 > "$OUT/5" 2>&1 & E=$!
BAD=0
for P in $A $B $C $D $E; do wait $P || BAD=1; done
cat "$OUT/1" "$OUT/2" "$OUT/3" "$OUT/4" "$OUT/5"
exit $BAD
