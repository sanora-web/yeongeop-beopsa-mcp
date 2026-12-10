// Streamable HTTP 전송 계층. Web 표준 Request/Response만 써서 Cloudflare Workers와 Node(20+)에서 그대로 돈다.
import { handleMessage, err, ALL_VERSIONS, SERVER_INFO, MODERN_VERSIONS } from './mcp.js';
import { listTools, callTool } from './tools.js';

const MAX_BODY = 64 * 1024;

function cors(env, origin) {
  const allowed = (env?.ALLOWED_ORIGINS ?? '*').trim();
  const h = {
    'Access-Control-Allow-Origin': allowed === '*' || !origin ? '*' : origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers':
      'content-type, accept, authorization, x-api-key, mcp-protocol-version, mcp-session-id, mcp-method, mcp-name, last-event-id',
    'Access-Control-Expose-Headers': 'mcp-session-id',
    'Access-Control-Max-Age': '600',
  };
  return h;
}

function json(status, body, env, origin, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...cors(env, origin),
      ...extra,
    },
  });
}

function originAllowed(env, origin) {
  const allowed = (env?.ALLOWED_ORIGINS ?? '*').trim();
  if (allowed === '*' || !origin) return true; // Origin이 없으면(브라우저가 아닌 클라이언트) 통과
  return allowed.split(',').map((s) => s.trim()).includes(origin);
}

function authorized(env, request) {
  const token = env?.AUTH_TOKEN; // 쓰지 않으면 비워 둔다(심사용 공개 엔드포인트는 인증 없음)
  if (!token) return true;
  // 빌더·클라이언트마다 헤더 이름이 달라서 Bearer 토큰과 x-api-key 둘 다 받는다
  return request.headers.get('authorization') === `Bearer ${token}` || request.headers.get('x-api-key') === token;
}

// 호출 확인용 로그: 도구 이름·방식·상태만 남긴다. 이용자 문장(본문)은 절대 기록하지 않는다.
// 로그는 `wrangler tail`로만 실시간으로 보이고 저장되지 않는다(observability 꺼짐). CALL_LOG=1 일 때만 동작.
function logCall(env, request, fields) {
  if (env?.CALL_LOG !== '1') return;
  const h = request.headers;
  const auth = h.get('x-api-key') ? 'x-api-key' : h.get('authorization') ? 'bearer' : 'none';
  const ua = (h.get('user-agent') ?? '').slice(0, 60);
  console.log(JSON.stringify({ t: 'call', auth, ua, ...fields }));
}

export async function handleRequest(request, env = {}) {
  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors(env, origin) });
  }
  if (!originAllowed(env, origin)) {
    return json(403, err(null, -32600, 'Forbidden: invalid Origin'), env, origin);
  }

  // 상태 확인(사람이 브라우저로 열어 보는 용도)
  if (request.method === 'GET' && (path === '/' || path === '/health')) {
    return json(
      200,
      {
        ok: true,
        service: SERVER_INFO.title,
        version: SERVER_INFO.version,
        mcp_endpoint: '/mcp',
        rest_endpoints: listTools().map((t) => `/api/${t.name}`),
        transport: 'streamable-http (POST, stateless)',
        protocol_versions: ALL_VERSIONS,
        tools: listTools().map((t) => t.name),
        auth: env?.AUTH_TOKEN ? 'bearer' : 'none',
      },
      env, origin,
    );
  }

  // 빌더가 MCP 대신 HTTP 도구(OpenAPI)만 받을 때 쓰는 얇은 REST 어댑터: POST /api/<도구 이름>  (본문 = 도구 인자 JSON)
  if (path.startsWith('/api/')) {
    if (request.method !== 'POST') return json(405, { error: 'POST only' }, env, origin, { Allow: 'POST, OPTIONS' });
    if (!authorized(env, request)) { logCall(env, request, { kind: 'rest', status: 401 }); return json(401, { error: 'unauthorized' }, env, origin, { 'WWW-Authenticate': 'Bearer' }); }
    const name = path.slice(5);
    logCall(env, request, { kind: 'rest', tool: name.slice(0, 40) });
    let args;
    try {
      const raw = await request.text();
      if (raw.length > MAX_BODY) return json(413, { error: 'payload too large' }, env, origin);
      args = raw ? JSON.parse(raw) : {};
    } catch {
      return json(400, { error: 'invalid JSON' }, env, origin);
    }
    let res = null;
    try { res = callTool(name, args, env); } catch { return json(500, { error: 'tool failed' }, env, origin); }
    if (res === null) return json(404, { error: `unknown tool: ${name}` }, env, origin);
    return json(res.isError ? 422 : 200, { text: res.content[0].text, ...res.structuredContent }, env, origin);
  }

  if (path !== '/mcp' && path !== '/') {
    return json(404, { error: 'not found', hint: 'MCP 엔드포인트는 POST /mcp 입니다.' }, env, origin);
  }

  // MCP 엔드포인트: POST만 받는다. (GET 스트림·세션 종료 DELETE는 지원하지 않는다 → 405)
  if (request.method !== 'POST') {
    return json(405, err(null, -32600, 'Method not allowed: use POST'), env, origin, { Allow: 'POST, OPTIONS' });
  }
  if (!authorized(env, request)) {
    logCall(env, request, { kind: 'mcp', status: 401 });
    return json(401, err(null, -32600, 'Unauthorized'), env, origin, { 'WWW-Authenticate': 'Bearer' });
  }

  const len = Number(request.headers.get('content-length') ?? 0);
  if (len > MAX_BODY) return json(413, err(null, -32600, 'Payload too large'), env, origin);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return json(413, err(null, -32600, 'Payload too large'), env, origin);

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(400, err(null, -32700, 'Parse error'), env, origin);
  }

  const headerVersion = request.headers.get('mcp-protocol-version') ?? undefined;
  const mcpMethod = request.headers.get('mcp-method') ?? undefined;
  const ctx = { env, headerVersion };

  // 헤더로 알린 버전이 우리가 모르는 값이면 400 (사양)
  if (headerVersion && !ALL_VERSIONS.includes(headerVersion)) {
    return json(400, err(null, -32022, 'Unsupported protocol version', { supported: ALL_VERSIONS, requested: headerVersion }), env, origin);
  }

  const isBatch = Array.isArray(body);
  const messages = isBatch ? body : [body];
  if (isBatch && messages.length === 0) return json(400, err(null, -32600, 'Invalid Request'), env, origin);

  // 신세대: Mcp-Method 헤더가 있으면 본문과 같아야 한다
  if (!isBatch && mcpMethod && body && typeof body.method === 'string' && mcpMethod !== body.method) {
    return json(400, err(body.id ?? null, -32020, 'Header mismatch', { header: 'Mcp-Method', header_value: mcpMethod, body_value: body.method }), env, origin);
  }

  const responses = [];
  let status;
  for (const m of messages) {
    logCall(env, request, { kind: 'mcp', method: String(m?.method ?? '').slice(0, 40), tool: m?.method === 'tools/call' ? String(m?.params?.name ?? '').slice(0, 40) : undefined });
    const r = handleMessage(m, ctx);
    if (r.response) responses.push(r.response);
    if (r.status && !status) status = r.status;
  }

  if (!responses.length) {
    return new Response(null, { status: 202, headers: cors(env, origin) }); // 알림만 온 경우
  }
  if (isBatch) return json(200, responses, env, origin);
  return json(status ?? 200, responses[0], env, origin);
}

export { MODERN_VERSIONS };
