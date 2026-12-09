#!/usr/bin/env bash
# Collects the static files into cloudflare/public/. Run from the repo root: bash cloudflare/build-public.sh
set -euo pipefail
out=cloudflare/public
rm -rf "$out"; mkdir -p "$out"
cp landing/index.html "$out/index.html"
cp skill/skill.md "$out/skill.md"
cp skill/SEED.md "$out/SEED.md"
cp cloudflare/llms.txt "$out/llms.txt"
echo "public/ ready:"; ls -l "$out"
