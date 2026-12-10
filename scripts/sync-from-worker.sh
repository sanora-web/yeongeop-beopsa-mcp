#!/bin/sh
# Worker(../mcp-server)의 소스·데이터를 글자 그대로 복사한다. 논리는 여기서 고치지 않는다(고칠 때는 ../mcp-server에서 고치고 다시 실행).
set -e
cd "$(dirname "$0")/.."
SRC=../mcp-server
for f in app classify cards-data docs extras flow mcp safety tools; do cp "$SRC/src/$f.js" "src/$f.js"; done
cp "$SRC/data/cards.json" data/cards.json
echo "synced from $SRC ($(sha256sum src/tools.js | cut -c1-12))"
