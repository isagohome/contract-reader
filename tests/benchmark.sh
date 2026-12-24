#!/bin/sh
# The overall benchmark: five areas, scored on contracts the program never learned from. About a minute; nothing to install.
# Usage: sh tests/benchmark.sh          the honest score (contracts kept aside)
#        sh tests/benchmark.sh dev 4    every 4th practice contract, to compare or to look for faults
cd "$(dirname "$0")/.." || exit 1
split=${1:-test}; every=${2:-1}; out=$(mktemp -d) || exit 1; trap 'rm -r "$out"' EXIT
export split every out
# Many small parts, side by side, leaving two processor cores free.
cores=$(sysctl -n hw.ncpu); jobs=$((cores > 3 ? cores - 2 : 1))
{ for i in $(seq 0 23); do echo changes $i 24; done; for i in $(seq 0 11); do echo clauses $i 12; done; for i in 0 1 2 3; do echo logic $i 4; done; for i in 0 1; do echo topics $i 2; done; } |
xargs -P "$jobs" -L 1 sh -c '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc src/language.js src/rules.js src/situations.js src/model.js src/engine.js tests/benchmark.js -- "$0" "$split" "$1" "$2" "$every" > "$out/$0-$1.json" 2>&1 || echo "part $0 $1 failed" >&2'
python3 -I tests/benchmark-report.py "$out" "$split"
