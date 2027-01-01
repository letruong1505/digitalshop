#!/bin/sh
# Dựng hướng dẫn 3D vào web/huongdan (three.js gộp sẵn, chạy không cần Internet).
# Cần Node 18+. Chạy trong thư mục tools/huongdan3d:  npm install && sh build.sh
set -e
cd "$(dirname "$0")"
OUT=../../web/huongdan
mkdir -p "$OUT"
npx esbuild src/guide.js --bundle --minify --format=iife --target=es2019 --legal-comments=none --outfile="$OUT/huongdan.js"
cp index.html "$OUT/index.html"
echo "Xong: $OUT/index.html, $OUT/huongdan.js"
