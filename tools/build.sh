#!/bin/sh
# Build a flashable module zip.
#   tools/build.sh            -> dist/primal-bootscript-<version>.zip
# Files in private/ (font.js, banner.jpg, banner-ksu.jpg) are optional overrides
# that are not part of the public repository; when present they are copied over
# the public defaults.
set -eu
cd "$(dirname "$0")/.."

version=$(sed -n 's/^version=//p' module/module.prop)
stage=dist/stage
out=dist/primal-bootscript-$version.zip

rm -rf dist
mkdir -p "$stage"
cp -R module/. "$stage/"

[ -f private/font.js ] && cp private/font.js "$stage/webroot/font.js"
[ -f private/banner.jpg ] && cp private/banner.jpg "$stage/banner.jpg"
[ -f private/banner-ksu.jpg ] && cp private/banner-ksu.jpg "$stage/banner-ksu.jpg"

find "$stage" -name '.DS_Store' -delete
(cd "$stage" && zip -qr -X "../../$out" .)
echo "built $out"
