// 영업법사 MCP 서버 컨테이너 진입점(Node 20+). 도구·응답은 Worker v4.6과 같은 src/app.js를 그대로 쓰고,
// 여기서는 Node http ↔ Web 표준 Request/Response 변환만 한다(논리 없음).
//   PORT        기본 8000 (플랫폼은 8080 예약)
//   HOST        기본 0.0.0.0 (컨테이너 안에서 바깥 접속을 받으려면 필요)
//   AUTH_TOKEN  설정하면 POST /mcp·/api/* 에 `Authorization: Bearer <값>` 또는 `x-api-key: <값>` 필요(값은 로그·응답에 안 나온다). 비우면 인증 없음.
//   ALLOWED_ORIGINS 쉼표 목록(비우면 모두 허용), CALL_LOG 기본 1(도구 이름·방식만 stdout, 이용자 문장은 기록 안 함)
//   FIXED_DATE  시험용(YYYY-MM-DD). 운영에서는 비운다.
import { createServer } from 'node:http';
import { handleRequest } from './src/app.js';

const port = Number(process.env.PORT ?? 8000);
const host = process.env.HOST ?? '0.0.0.0';
const env = { ...process.env, CALL_LOG: process.env.CALL_LOG ?? '1' };
const MAX_READ = 256 * 1024; // app.js의 한도(64KB)보다 훨씬 넉넉하게만 읽고, 더 크면 읽다 끊는다

const server = createServer(async (req, res) => {
  try {
    const chunks = [];
    let size = 0;
    for await (const c of req) {
      size += c.length;
      if (size > MAX_READ) { res.writeHead(413, { 'content-type': 'application/json' }); res.end('{"error":"payload too large"}'); req.destroy(); return; }
      chunks.push(c);
    }
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const request = new Request(`http://${req.headers.host ?? `${host}:${port}`}${req.url}`, {
      method: req.method,
      headers: req.headers,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
    });
    const response = await handleRequest(request, env);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end('{"error":"internal"}');
  }
});
server.keepAliveTimeout = 65_000;
server.listen(port, host, () => console.log(`영업법사 MCP 서버: http://${host}:${port}/mcp (auth: ${env.AUTH_TOKEN ? 'bearer' : 'none'})`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
