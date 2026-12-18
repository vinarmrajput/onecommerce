#!/bin/sh
set -eu
cd "$(dirname "$0")"
zip -q -FS public/OneCommerce.zip README.md package.json server.js business.js seed.js test/*.js public/*.js public/*.woff2 public/*.css public/*.html public/*.svg public/*.txt
unzip -t public/OneCommerce.zip | tail -2
