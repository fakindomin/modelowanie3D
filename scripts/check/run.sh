#!/bin/sh
# Bundles a check against a Node copy of src/geom/manifold.ts (no Vite WASM import) and runs it.
# Usage: run.sh <check name: parts | geom> [arguments of the check]
set -e
cd "$(dirname "$0")"
name="$1"; shift
sed -e "/manifold.wasm?url/d" -e "s/const config: Record<string, unknown> = { locateFile: () => wasmUrl };/const config: Record<string, unknown> = {};/" -e "/wasmUrl.startsWith/d" ../../src/geom/manifold.ts > mshim.ts
node build.cjs "$name.ts" "$name.mjs"
node "$name.mjs" "$@"
