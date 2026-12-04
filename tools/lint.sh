#!/bin/sh
# Lint the WebUI. The scripts in module/webroot/js share one global scope, so
# they are concatenated (in index.html order) and checked as a single file; that
# way undefined names and duplicate declarations across files are caught.
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
sed -n 's#.*<script src="\(js/[a-z]*\.js\)".*#\1#p' module/webroot/index.html |
  while read -r f; do cat "module/webroot/$f"; done > "$tmp/bundle.js"
cp eslint.config.js "$tmp/"
(cd "$tmp" && eslint bundle.js)
for f in module/bin/pbsr module/*.sh module/META-INF/com/google/android/update-binary; do
  sh -n "$f"
done
echo "lint ok"
