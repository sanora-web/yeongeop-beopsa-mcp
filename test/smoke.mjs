// 컨테이너 기본 확인(의존성 없음): node test/smoke.mjs  (서버를 직접 띄워 시험. AUTH_TOKEN이 있으면 인증 동작도 본다)
import { spawn } from 'node:child_process';
const PORT = 19100 + Math.floor(Math.random() * 500);
const TOKEN = 'smoke-' + Math.random().toString(36).slice(2); // 시험용 임시 값(운영 비밀과 무관)
const srv = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(PORT), AUTH_TOKEN: TOKEN, FIXED_DATE: '2026-12-10' }, stdio: 'ignore' });
const B = `http://127.0.0.1:${PORT}`;
for (let i = 0; i < 50; i++) { try { if ((await fetch(`${B}/health`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
let fail = 0; const t = (n, c) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); if (!c) fail++; };
const rpc = (body, h = {}) => fetch(`${B}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...h }, body: JSON.stringify(body) });
try {
  const h = await (await fetch(`${B}/health`)).json();
  t('health ok, 도구 6개, 인증 bearer 표시, 비밀값 미노출', h.ok && h.tools.length === 6 && h.auth === 'bearer' && !JSON.stringify(h).includes(TOKEN));
  t('토큰 없으면 401', (await rpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).status === 401);
  const a = { Authorization: `Bearer ${TOKEN}` };
  t('Bearer로 tools/list 200', (await (await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, a)).json()).result.tools.length === 6);
  t('x-api-key로도 200', (await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/list' }, { 'x-api-key': TOKEN })).status === 200);
  const c = await (await rpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'classify_issue', arguments: { text: '알바생이 그만두면서 주휴수당을 안 줬다고 달래요', mode: 'owner' } } }, a)).json();
  t('classify_issue 호출', c.result.structuredContent.card_id === 'C04');
  t('GET /mcp는 405', (await fetch(`${B}/mcp`, { headers: a })).status === 405);
  t('64KB 넘는 본문 413', (await rpc({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'classify_issue', arguments: { text: 'x'.repeat(70000), mode: 'owner' } } }, a)).status === 413);
} finally { srv.kill(); }
process.exit(fail ? 1 : 0);
