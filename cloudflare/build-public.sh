#!/usr/bin/env bash
# Collects the static files into cloudflare/public/. Works from any directory (repo root or cloudflare/).
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "$here/.." && pwd)"
out="$here/public"
rm -rf "$out"; mkdir -p "$out"
cp "$root/landing/index.html" "$out/index.html"
cp "$root/skill/skill.md" "$out/skill.md"
cp "$root/skill/SEED.md" "$out/SEED.md"
cp "$here/llms.txt" "$out/llms.txt"
echo "public/ ready:"; ls -l "$out"
