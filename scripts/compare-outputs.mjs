// 두 서버(예: Worker `wrangler dev` 와 이 컨테이너)에 같은 요청 묶음을 보내 응답 본문·상태가 글자까지 같은지 본다.
// 사용: node scripts/compare-outputs.mjs http://127.0.0.1:A http://127.0.0.1:B   (둘 다 FIXED_DATE 같게 띄울 것)
const [A, B] = process.argv.slice(2);
const cards = ['C01','C02','C03','C04','C05','C06','C07','C08','C09','C10'];
const reqs = [];
let id = 0;
const call = (name, args) => ({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } });
reqs.push({ jsonrpc: '2.0', id: ++id, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'cmp', version: '1' } } }, { jsonrpc: '2.0', id: ++id, method: 'tools/list' });
for (const c of cards) for (const mode of ['owner', 'general']) {
  reqs.push(call('get_guide', { card_id: c, mode }), call('find_help', { card_id: c, mode }), call('build_case_summary', { card_id: c, mode, answers: ['가', '나'], incident_summary: '2만 원 사건' }));
  reqs.push(call('next_question', { card_id: c, mode, facts: ['그냥 다 알려줘요'], fast: true }), call('next_question', { card_id: c, mode, facts: ['도와주세요'] }));
  reqs.push(call('next_question', { card_id: c, mode, facts: ['그냥 다 알려줘요'], fast: true, user_question: '비슷한 판례 있어요?' }));
  for (const dt of ['notice', 'summary', 'evidence', 'message', 'petition']) reqs.push(call('make_document', { card_id: c, mode, doc_type: dt, facts: { incident: '손님이 받은 지 10일 지나 이상하다며 환불을 요구했고 저는 거절했어요', item: '물건(3만 원)', amount: '3만 원' } }));
  reqs.push(call('make_document', { card_id: c, mode, doc_type: 'complaint', request_text: '소장 써 주세요' }));
}
for (const text of ['월세를 올려 달래요', '윗집 층간소음 때문에 못 살겠어요', '고소장 써 줘', '월급을 두 달째 못 받았어요', '온라인으로 산 옷 반품이 안 돼요', '오늘 날씨 어때요']) for (const mode of ['owner', 'general']) reqs.push(call('classify_issue', { text, mode }));
reqs.push(call('get_guide', { card_id: 'C99', mode: 'owner' }), call('nope', {}), { jsonrpc: '2.0', method: 'notifications/initialized' }, [call('classify_issue', { text: '월급', mode: 'owner' })]);
async function send(base, body) {
  const r = await fetch(`${base}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18' }, body: JSON.stringify(body) });
  return `${r.status}\n${await r.text()}`;
}
let same = 0, diff = 0;
for (const q of reqs) {
  const [x, y] = [await send(A, q), await send(B, q)];
  if (x === y) same++; else { diff++; console.log('DIFF', JSON.stringify(q).slice(0, 120)); }
}
const [ha, hb] = await Promise.all([A, B].map(async (b) => { const j = await (await fetch(`${b}/health`)).json(); return JSON.stringify(j); }));
console.log(`요청 ${reqs.length}건: 같음 ${same}, 다름 ${diff}; /health ${ha === hb ? '같음' : '다름(auth 표시 등)'}`);
process.exit(diff ? 1 : 0);
