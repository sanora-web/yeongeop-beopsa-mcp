# 영업법사 MCP 서버 (컨테이너판)

Cloudflare Worker v4.6(`../mcp-server`)과 **같은 소스**(`src/*.js`, `data/cards.json`)를 Node 20+ 일반 HTTP 서버로 띄우는 포장입니다. `server.js`는 Node http ↔ Web Request/Response 변환만 하며 도구 논리는 없습니다. 의존 패키지 없음.

- Streamable HTTP: `POST /mcp` (무상태, 세션 없음). `GET /health`(상태, 비밀값 미노출). 빌더가 HTTP 도구만 받을 때를 위한 `POST /api/<도구 이름>`도 같이 있음.
- 도구 6개: classify_issue, get_guide, build_case_summary, find_help, next_question, make_document (읽기 전용, 이용자 문장 저장·로그 없음).

## 환경 변수
| 이름 | 기본 | 설명 |
|---|---|---|
| `PORT` | `8000` | 듣는 포트(플랫폼은 8080을 예약하므로 8000 사용. 플랫폼 환경 변수 화면에서는 PORT를 못 넣으니 기본값을 그대로 쓴다) |
| `HOST` | `0.0.0.0` | 바인드 주소 |
| `AUTH_TOKEN` | (없음) | 설정하면 `POST /mcp`, `/api/*`에 `Authorization: Bearer <값>` 또는 `x-api-key: <값>` 필요. 값은 코드·이미지에 넣지 않고 배포 화면의 환경 변수/시크릿으로만 넣는다. 비우면 인증 없음(공개 읽기 전용). Worker와 같은 규칙 |
| `ALLOWED_ORIGINS` | (모두 허용) | 쉼표로 구분한 허용 Origin |
| `CALL_LOG` | `1` | 도구 이름·방식·인증 종류만 stdout에 한 줄 기록(문장 본문 기록 없음). `0`이면 끔 |
| `FIXED_DATE` | (없음) | 시험용 고정 날짜 `YYYY-MM-DD`. 운영에서는 비운다 |

## 실행
```bash
node server.js                      # Node 20+, http://0.0.0.0:8000/mcp
docker build -t yeongeop-beopsa-mcp:4.6 .
docker run --rm -p 8000:8000 -e AUTH_TOKEN="$AUTH_TOKEN" yeongeop-beopsa-mcp:4.6
```
이미지: 다단계 빌드. 빌드 단계에서만 `node:24-alpine`을 쓰고, 최종 바탕은 `gcr.io/distroless/static-debian13:nonroot`에 node 실행 파일과 필요한 라이브러리(musl·libstdc++·libgcc)만 넣는다. npm/npx/corepack/yarn·셸·패키지 관리자 없음(취약점 검사 Critical 2건 cross-spawn·tar 제거). 비루트(65532), 비밀값 없음, HEALTHCHECK `/health`(셸 없이 node로 실행).

## 확인
```bash
npm test                    # 기본 확인(health·인증 401/200·도구 호출·413)
npm run verify              # src·data가 ../mcp-server 와 글자까지 같은지
sh scripts/run-parity-suite.sh                 # Worker용 시험 묶음 전체를 이 서버로 (Node 215·paraphrase 96·features 17·fixes 9·SDK)
node scripts/compare-outputs.mjs URL_A URL_B   # 두 서버(예: wrangler dev와 이 서버) 응답 본문 비교
```
소스 갱신: `../mcp-server`에서 고친 뒤 `sh scripts/sync-from-worker.sh`.
