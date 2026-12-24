#!/bin/sh
# Runs the tests with the JavaScript engine that ships with macOS. Nothing to install.
cd "$(dirname "$0")" || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
"$JSC" src/language.js src/rules.js src/situations.js src/model.js src/engine.js src/files.js tests/engine.test.js -- "$@" || exit 1
"$JSC" src/language.js src/rules.js src/engine.js tests/wording.js
