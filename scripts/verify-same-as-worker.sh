#!/bin/sh
# 컨테이너의 src·data가 Worker 소스와 글자까지 같은지 확인(다르면 종료 코드 1)
set -e
cd "$(dirname "$0")/.."
SRC=../mcp-server
rc=0
for f in app classify cards-data docs extras flow mcp safety tools; do cmp -s "$SRC/src/$f.js" "src/$f.js" || { echo "DIFF src/$f.js"; rc=1; }; done
cmp -s "$SRC/data/cards.json" data/cards.json || { echo "DIFF data/cards.json"; rc=1; }
[ $rc = 0 ] && echo "same as worker: 10 files identical"
exit $rc
