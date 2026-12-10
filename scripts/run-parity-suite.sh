#!/bin/sh
# Worker용 시험 묶음(../mcp-server/test)을 컨테이너의 src·server.js로 돌린다. 임시 폴더 ../mcp-container-testroot 를 만든다(저장소에는 포함 안 됨).
set -e
cd "$(dirname "$0")/.."
R=../mcp-container-testroot
rm -rf "$R"; mkdir -p "$R/src"
cp -r ../mcp-server/test "$R/test"; cp ../mcp-server/package.json "$R/"; ln -s "$(cd ../mcp-server && pwd)/node_modules" "$R/node_modules"
cp -r data "$R/data"; cp server.js "$R/server.js"; cp src/*.js "$R/src/"
echo "import '../server.js';" > "$R/src/node.js"   # 시험이 띄우는 src/node.js 자리에 컨테이너 진입점을 둔다
cd "$R"
node test/run.mjs | tail -1
node test/paraphrase-cases.mjs | tail -1
node test/features-v44.mjs | tail -1
node test/fixes-v46.mjs | tail -1
npm run -s test:sdk | tail -1
