// MCP JSON-RPC 처리. 세션을 쓰지 않는(stateless) 서버라서 Workers·Node 어디서나 같은 코드로 돈다.
// 두 세대를 모두 받는다:
//  - 구세대(2024-11-05 ~ 2025-11-25): initialize → notifications/initialized → tools/list, tools/call
//  - 신세대(2026-07-28): initialize 없이 요청마다 _meta에 프로토콜 버전, server/discover 지원, 결과에 resultType
import { listTools, callTool } from './tools.js';

export const SERVER_INFO = { name: 'yeongeop-beopsa', title: '영업법사', version: '0.1.0' };
export const MODERN_VERSIONS = ['2026-07-28'];
export const LEGACY_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
export const ALL_VERSIONS = [...MODERN_VERSIONS, ...LEGACY_VERSIONS];

const META_VERSION = 'io.modelcontextprotocol/protocolVersion';
const META_SERVER_INFO = 'io.modelcontextprotocol/serverInfo';

export const INSTRUCTIONS =
  '영업법사는 소상공인 사장님과 일반 이용자가 생활 속 법 문제를 쉬운 말로 알아보고, 상담 가기 전에 사실을 정리하도록 돕는 도구입니다. ' +
  '먼저 입장(owner=사장님용, general=일반인용)을 묻고, classify_issue → get_guide → (원하면) build_case_summary → find_help 순서로 호출하세요. ' +
  '법 조문·기한·전화번호는 도구가 준 내용만 사용합니다. 사건의 결론이나 승소 가능성은 말하지 않고, 고소장·소장 같은 법원·수사기관 서류는 쓰지 않고 내용증명·상담 요약본 같은 실무 문서는 들은 사실로만 만들며, 특정 변호사는 추천하지 않습니다. ' +
  '답변 끝에는 도구가 준 면책 문구를 붙입니다.';

export const err = (id, code, message, data) => ({
  jsonrpc: '2.0',
  id: id ?? null,
  error: { code, message, ...(data !== undefined ? { data } : {}) },
});
const ok = (id, result) => ({ jsonrpc: '2.0', id, result });

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** 요청이 신세대인지: params._meta에 프로토콜 버전이 있거나 헤더가 신세대 버전이면 신세대 */
export function eraOf(msg, headerVersion) {
  const metaV = msg?.params?._meta?.[META_VERSION];
  const v = metaV ?? headerVersion;
  if (v && MODERN_VERSIONS.includes(v)) return { era: 'modern', version: v };
  if (v && LEGACY_VERSIONS.includes(v)) return { era: 'legacy', version: v };
  if (v) return { era: 'unknown', version: v };
  return { era: 'legacy', version: null };
}

function withModern(result, extra = {}) {
  return {
    resultType: 'complete',
    ...result,
    ...extra,
    _meta: { ...(result._meta ?? {}), [META_SERVER_INFO]: { name: SERVER_INFO.name, version: SERVER_INFO.version } },
  };
}

/**
 * 한 개의 JSON-RPC 메시지를 처리한다.
 * 반환: { response } (요청) 또는 { accepted: true } (알림·응답은 본문 없이 202)
 */
export function handleMessage(msg, ctx) {
  if (!isObj(msg) || msg.jsonrpc !== '2.0') {
    return { response: err(isObj(msg) ? msg.id : null, -32600, 'Invalid Request') };
  }
  const hasId = Object.prototype.hasOwnProperty.call(msg, 'id') && msg.id !== null;

  // 응답 메시지(result/error)나 알림: 받아 두기만 한다
  if (!('method' in msg)) return { accepted: true };
  if (typeof msg.method !== 'string') return { response: err(msg.id, -32600, 'Invalid Request') };
  if (!hasId) return { accepted: true }; // notifications/initialized, notifications/cancelled 등

  const { id, method } = msg;
  const params = isObj(msg.params) ? msg.params : {};
  const { era, version } = eraOf(msg, ctx?.headerVersion);
  const modern = era === 'modern';

  if (era === 'unknown') {
    return {
      status: 400,
      response: err(id, -32022, 'Unsupported protocol version', { supported: ALL_VERSIONS, requested: version }),
    };
  }

  switch (method) {
    case 'initialize': {
      const requested = params.protocolVersion;
      const negotiated = LEGACY_VERSIONS.includes(requested) ? requested : LEGACY_VERSIONS[0];
      return {
        response: ok(id, {
          protocolVersion: negotiated,
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER_INFO,
          instructions: INSTRUCTIONS,
        }),
      };
    }
    case 'server/discover':
      return {
        response: ok(
          id,
          withModern(
            {
              supportedVersions: MODERN_VERSIONS,
              capabilities: { tools: {} },
              instructions: INSTRUCTIONS,
            },
            { ttlMs: 60_000, cacheScope: 'public' },
          ),
        ),
      };
    case 'ping':
      return { response: ok(id, {}) };
    case 'tools/list': {
      const base = { tools: listTools() };
      return { response: ok(id, modern ? withModern(base, { ttlMs: 60_000, cacheScope: 'public' }) : base) };
    }
    case 'tools/call': {
      const name = params.name;
      if (typeof name !== 'string') return { response: err(id, -32602, 'Invalid params: name is required') };
      if (params.arguments !== undefined && !isObj(params.arguments)) {
        return { response: err(id, -32602, 'Invalid params: arguments must be an object') };
      }
      let res;
      try {
        res = callTool(name, params.arguments ?? {}, ctx?.env);
      } catch (e) {
        // 내부 오류는 자세히 알리지 않는다(입력 내용이 로그·응답에 남지 않게)
        res = {
          content: [{ type: 'text', text: '도구를 실행하다 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.' }],
          isError: true,
        };
      }
      if (res === null) return { response: err(id, -32602, `Unknown tool: ${name}`) };
      return { response: ok(id, modern ? withModern(res) : res) };
    }
    case 'resources/list':
      return { response: ok(id, { resources: [] }) };
    case 'resources/templates/list':
      return { response: ok(id, { resourceTemplates: [] }) };
    case 'prompts/list':
      return { response: ok(id, { prompts: [] }) };
    default:
      return { status: modern ? 404 : undefined, response: err(id, -32601, `Method not found: ${method}`) };
  }
}
