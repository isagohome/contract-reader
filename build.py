#!/usr/bin/env python3
"""Packs src/ into one self-contained file: "Contract Reader.html"."""
import base64, hashlib, json, pathlib

root = pathlib.Path(__file__).parent
read = lambda p: (root / p).read_text(encoding="utf-8")

sample = "const SAMPLE_LEASE = " + json.dumps(read("tests/samples/lease.txt")) + ";"
js = "\n'use strict';\n" + "\n".join([read("src/language.js"), read("src/rules.js"), read("src/situations.js"), read("src/model.js"), read("src/engine.js"), read("src/files.js"), read("src/clauses.js"), read("src/writer.js"), read("src/monodesign.js"), sample, read("src/writing.js"), read("src/app.js")])
assert "</script" not in js.lower()
# Only this exact script may run; the page's security policy names its fingerprint.
digest = "sha256-" + base64.b64encode(hashlib.sha256(js.encode()).digest()).decode()
html = read("src/template.html").replace("%%HASH%%", digest).replace("%%CSS%%", read("src/monodesign.css") + read("src/style.css")).replace("%%ICONS%%", read("src/icons.svg")).replace("%%JS%%", js)
(root / "Contract Reader.html").write_text(html, encoding="utf-8")
print(f"Built Contract Reader.html ({len(html) // 1024} KB)")
