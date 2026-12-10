// v5.1 문서 만들기: 대화에서 들은 사실을 채운 실무 형식 문서(내용증명·상담 요약본·증거 목록표·문자·조정/진정 신청 문안).
// 카드의 조문·절차·상담처 범위 안에서만 쓰고, 모르는 칸은 [ ]로 남긴다. 법원·수사기관 제출 서류 본문은 쓰지 않는다.
import DATA from './cards-data.js';
import { getCard, lawsFor, modeLabel } from './classify.js';
import { maskDeep } from './safety.js';

export const DOC_TYPES = ['notice', 'summary', 'evidence', 'message', 'petition', 'complaint'];
export const DOC_NAMES = { notice: '내용증명', summary: '상담 요약본', evidence: '증거 목록표', message: '상대에게 보낼 문자·메일', petition: '조정·진정 신청서에 옮겨 적을 문안', complaint: '법원·수사기관 제출 서류' };
const COURT_RE = /(고소장|고발장|소장|지급\s*명령\s*신청서|답변서|진술서|준비서면|항소장|고소|고발)/;
const BEGIN = '━━━━━━━━━━ 문서 시작 ━━━━━━━━━━';
const END = '━━━━━━━━━━ 문서 끝 ━━━━━━━━━━';
const LAW_SHORT = { '정보통신망 이용촉진 및 정보보호 등에 관한 법률': '정보통신망법', '농수산물의 원산지 표시 등에 관한 법률': '원산지표시법', '상가건물 임대차보호법': '상가임대차법' };
const short = (n) => LAW_SHORT[n] ?? n;

function specOf(card, mode) {
  const d = DATA.flow?.docs?.[card.id];
  return d?.[mode] ?? d?.common ?? null;
}
const s = (v, n = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : '');

// v4.6: 도구를 부르는 쪽이 경위(timeline)를 안 넘겨도, 이용자가 말한 사건 문장(incident·request_text 등)에서
// 들은 사실만 뽑아 경위 칸을 채운다. 말하지 않은 날짜·내용은 지어내지 않고 [ ] 칸으로 남긴다. 지금은 환불·반품 카드(C08)만.
export function heardTimeline(cardId, mode, text) {
  if (cardId !== 'C08' || !text) return [];
  const t = String(text).replace(/\s+/g, ' ');
  const d = /받은\s*지\s*(?:약\s*)?(\d{1,3})\s*일/.exec(t) ?? /받고\s*(?:나서\s*)?(\d{1,3})\s*일/.exec(t) ?? /(\d{1,3})\s*일\s*(?:이\s*)?지(?:나|난)/.exec(t);
  const days = d?.[1];
  const recv = /받(?:은|았|아|고)|도착/.test(t);
  const defect = /이상|하자|불량|고장|파손|깨졌|다르다|다른/.test(t);
  const asked = /(?:환불|반품|취소)[^.]{0,12}(?:요구|요청|원했|원해|해\s*달|하겠|하고\s*싶)/.test(t) || /(?:요구|요청)[^.]{0,6}(?:환불|반품)/.test(t);
  const refused = /거절|거부|안\s*(?:된다|된대|해\s*준|해주)|불가/.test(t);
  const owner = mode === 'owner';
  const out = [];
  if (recv) out.push({ date: '', event: owner ? '구매자가 상품을 받음' : '제가 상품을 받음' });
  if (asked || (owner && defect)) {
    out.push({ date: '', event: owner
      ? `구매자가 ${defect ? '상품에 이상이 있다는 이유로 ' : ''}환불을 요구${days ? `(상품을 받은 지 약 ${days}일이 지난 때)` : ''}`
      : '제가 반품·환불을 요청' });
  }
  if (refused) out.push({ date: '', event: owner ? '사장님이 환불 요구를 거절' : '판매자가 반품·환불이 불가하다며 거절' });
  return out;
}

export function makeDocument(args, ctx) {
  const card = getCard(args.card_id);
  const mode = args.mode;
  if (!card) return { error: 'card_id를 확인해 주세요.' };
  if (!card.modes.includes(mode)) return { error: `이 카드는 ${card.modes.join(', ')} 입장만 있어요.` };
  const spec = specOf(card, mode);
  const masked = maskDeep({ facts: args.facts ?? {}, req: s(args.request_text) });
  const f = masked.value.facts && typeof masked.value.facts === 'object' && !Array.isArray(masked.value.facts) ? masked.value.facts : {};
  const req = masked.value.req ?? '';
  const party = ctx.partyLabel(card, mode);
  const help = card.help.map(ctx.helpEntry).filter(Boolean);
  let type = args.doc_type;
  const wantsCourt = type === 'complaint' || COURT_RE.test(req);
  const blanks = [];
  const fill = (v, label) => { const x = s(v); if (x) return x; if (!blanks.includes(label)) blanks.push(label); return `[${label}]`; };
  const laws = lawsFor(card, mode).slice(0, 3);
  const lawLines = laws.map((l) => `- ${short(l.law)} ${l.article}: ${l.point}`);
  // 날짜 칸: 비었거나 [날짜]처럼 뭉뚱그려 오면 사건에 맞게 [받은 날]·[요구한 날]처럼 나눈다
  const DATE_KEYS = [[/받/, '받은 날'], [/요구|요청|항의/, '요구한 날'], [/거절|거부|불가/, '거절한 날'], [/보냈|보냄|발송|배송했/, '보낸 날'], [/계약/, '계약한 날'], [/입금|송금|빌려/, '준 날'], [/퇴사|그만/, '퇴사한 날'], [/연락|문자|통화/, '연락한 날']];
  const usedLabels = [];
  const dateLabel = (raw, ev, i) => {
    const t = s(raw, 40).replace(/^\[|\]$/g, '').trim();
    if (t && !/^(날짜|일시|미상|모름|미정|\?+)$/.test(t) && !/^날짜\d*$/.test(t)) return raw && /^\[.*\]$/.test(s(raw, 40)) ? s(raw, 40) : s(raw, 40);
    let best = null;
    if (/거절|거부/.test(ev)) best = { index: -1, lab: '거절한 날' };   // 「환불 요구를 거절」은 요구한 날이 아니라 거절한 날
    else for (const [re, lab] of DATE_KEYS) { const m = re.exec(ev); if (m && (!best || m.index < best.index)) best = { index: m.index, lab }; }
    let lab = best?.lab ?? `날짜${i + 1}`;
    if (usedLabels.includes(lab)) lab = `${lab}${i + 1}`;
    usedLabels.push(lab);
    return fill('', lab);
  };
  // 발신인 시점: 내용증명은 「발신인」, 문자는 「저」로 쓴다(3인칭 「사장님이」 방지)
  const meWord = (spec?.me ?? '').split('(')[0].trim();
  const JOSA = '(께서는|께서|이|가|은|는|을|를|의|도)?';
  const meAlt = meWord.length >= 2 ? meWord : '';
  const noticeRe = mode === 'owner'
    ? new RegExp(`(?:가게\\s*)?(?:사장님${meAlt ? `|${meAlt}` : ''})${JOSA}`, 'g')
    : new RegExp(`(?:제가|내가|본인이|저는)${meAlt ? `|(?:${meAlt})${JOSA}` : ''}`, 'g');
  const firstRe = new RegExp(`(?:가게\\s*)?(?:사장님${meAlt ? `|${meAlt}` : ''})(께서는|께서|이|가|은|는|을|를|의|도|과|와)?`, 'g');
  const JMAP = { 께서는: '은', 께서: '이', 이: '이', 가: '이', 은: '은', 는: '은', 을: '을', 를: '을', 의: '의', 도: '도' };
  const asSender = (t, how) => (how === 'notice'
    ? t.replace(noticeRe, (m, j) => `발신인${/^(제가|내가|본인이)/.test(m) ? '이' : m === '저는' ? '은' : JMAP[j] ?? ''}`)
    : how === 'first' && mode === 'owner' ? t.replace(firstRe, (_m, j) => ({ 은: '저는', 는: '저는', 이: '제가', 가: '제가', 께서: '제가', 께서는: '저는', 을: '저를', 를: '저를', 의: '제', 도: '저도' }[j ?? ''] ?? '저')) : t);
  const evOf = (x) => s(x.event, 200);
  const isGenericDate = (d) => { const t = s(d, 40).replace(/^\[|\]$/g, '').trim(); return !t || /^(날짜|일시|미상|모름|미정|\?+)$/.test(t) || /^날짜\d*$/.test(t); };
  // 한 줄에 요구와 거절이 같이 들어오면(예: 「환불 요구, 판매자가 환불 거절」) 날짜가 다르므로 둘로 나눈다
  const given = (Array.isArray(f.timeline) ? f.timeline : []).filter((y) => y && typeof y === 'object').slice(0, 12);
  const heard = given.some((x) => s(x.event)) ? [] : heardTimeline(card.id, mode, [f.incident, f.goal, f.demand, req].map((v) => s(v, 400)).join(' '));
  const rawTl = [];
  for (const x of (heard.length ? heard : given)) {
    const ev = s(x.event, 200);
    const m = (isGenericDate(x.date) || /^\[[^\]]+\]$/.test(s(x.date, 40).trim())) ? /^(.+?)\s*[,，]\s*(.*(?:거절|거부).*)$/.exec(ev) : null;
    if (m && !/거절|거부/.test(m[1]) && m[1].length >= 4) { rawTl.push({ date: x.date, event: m[1] }, { date: '', event: m[2] }); } else rawTl.push(x);
  }
  rawTl.splice(12);
  const timeline = rawTl.map((x, i) => ({ date: dateLabel(x.date, evOf(x), i), event: fill(x.event, '있었던 일') }));
  if (!timeline.length) timeline.push({ date: fill('', '날짜'), event: fill('', '있었던 일') });
  const endDot = (t) => (/[.!?。]$|[\]\)]$/.test(t) ? t : `${t}.`);
  const evIn = (Array.isArray(f.evidence) ? f.evidence : []).slice(0, 10).map((e) => (typeof e === 'string' ? { name: s(e, 80), have: true } : { name: s(e?.name, 80), have: e?.have !== false && e?.have !== '없음', purpose: s(e?.purpose, 120) })).filter((e) => e.name);
  const evidence = [];
  for (const e of evIn) {
    const d = (spec?.evidence ?? []).find(([n]) => n.split(/[·(\s]/)[0] && (e.name.includes(n.split(/[·(\s]/)[0]) || n.includes(e.name)));
    evidence.push({ name: e.name, purpose: e.purpose || (d ? d[1] : fill('', `${e.name}의 입증 취지`)), have: e.have ? '있음' : '없음' });
  }
  for (const [n, p] of spec?.evidence ?? []) if (!evidence.some((e) => e.name.includes(n.split(/[·(\s]/)[0]) || n.includes(e.name))) evidence.push({ name: n, purpose: p, have: '확인 필요' });
  const me = spec?.me || modeLabel(card, mode);
  const other = spec?.other || party;
  const sender = () => fill(f.sender, '발신인 성함');
  const recipient = () => fill(f.recipient, '수신인 성함');
  const item = s(f.item); const amount0 = s(f.amount);
  const amount = amount0 && !item.includes(amount0) ? amount0 : '';   // 「택배로 보낸 물건(3만 원)」에 금액이 이미 있으면 두 번 쓰지 않는다
  const demandText = s(f.demand) || (spec?.notice_ask && /교환/.test([f.incident, f.goal, req].map((v) => s(v, 400)).join(' ')) ? '환불 대신 같은 상품으로 교환해 드리는 방법으로 정리하고 싶습니다.' : '');
  const deadline = () => fill(f.deadline, '회신 기한(날짜)');
  const dateLine = () => fill(f.date, '작성 날짜');
  const evRows = evidence.map((e, i) => `증 제${i + 1}호증 | ${e.name} | ${e.purpose} | ${e.have}`);

  const build = {
    notice: () => [
      '내 용 증 명', '',
      `제목: ${spec.subject}`, '',
      `수신인: ${recipient()} (${other})`, `  주소: ${fill(f.recipient_address, '수신인 주소')}`,
      `발신인: ${sender()} (${me})`, `  주소: ${fill(f.sender_address, '발신인 주소')}`, '',
      `1. ${spec.intro}`, '',
      '2. 사실관계',
      ...(item || amount ? [`  대상: ${item || fill('', '대상(상품·계약 등)')}${amount ? ` / 금액: ${amount}` : ''}`] : []),
      ...timeline.map((t, i) => `  ${'가나다라마바사아자차카타'[i]}. ${t.date} ${asSender(t.event, 'notice')}`), '',
      '3. 관련 규정', ...(spec.notice_laws ?? lawLines).map((x) => (spec.notice_laws ? `  - ${x}` : `  ${x}`)), '',
      '4. 요청 사항', `  ${endDot(asSender(demandText || spec.demand, 'notice'))}`, ...(spec.notice_ask ? [`  ${spec.notice_ask}`] : []), `  회신 기한: ${deadline()}까지`, '',
      `5. ${spec.after}`, '',
      `${dateLine()}`, `발신인 ${sender()} (서명 또는 인)`,
    ],
    summary: () => [
      `상담 요약본 (${help.map((h) => (h.phone ? `${h.name}(${h.phone})` : h.name)).join(' · ')} 상담용)`, '',
      `1. 당사자: 나 – ${me} / 상대 – ${other}(${party})`,
      `2. 사건 한 줄: ${fill(f.incident, '사건 한 줄')}`,
      '3. 경위(날짜순)', '  날짜 | 있었던 일', ...timeline.map((t) => `  ${t.date} | ${t.event}`),
      ...(item || amount ? [`4. 대상·금액: ${item || '-'}${amount ? ` / ${amount}` : amount0 ? '' : ` / ${fill('', '금액')}`}`] : [`4. 대상·금액: ${fill('', '금액')}`]),
      '5. 쟁점(상담 때 확인할 것)', ...(spec?.issues ?? []).map((x) => `  - ${x}`),
      '6. 관련 조문', ...lawLines.map((x) => `  ${x}`),
      '7. 증거', ...evidence.map((e) => `  - ${e.name}: ${e.have}`),
      `8. 원하는 해결: ${fill(f.goal, '원하는 해결')}`,
      '9. 물어볼 질문', ...(spec?.questions ?? []).map((q, i) => `  (${i + 1}) ${q}`),
      '', '※ 일반 법률 정보를 바탕으로 이용자가 정리한 상담용 자료입니다. 법률 자문이 아닙니다.',
    ],
    evidence: () => [
      `증거 목록 (${card.title})`, '', '번호 | 자료 | 입증 취지 | 보유', ...evRows, '',
      '※ 「확인 필요」는 아직 있는지 모르는 자료입니다. 원본은 그대로 두고 사본·캡처를 준비하세요.',
    ],
    message: () => [
      `${fill(f.recipient, '받는 분')}님, 안녕하세요. ${sender()}입니다.`,
      `${item ? `${item}` : fill('', '대상(상품·계약 등)')}${amount ? `(${amount})` : ''} 건으로 연락드립니다.`,
      '진행 경과는 아래와 같습니다.',
      ...timeline.map((t) => `- ${t.date} ${asSender(t.event, 'first')}`),
      endDot(asSender(demandText, 'first') || (spec?.demand ? spec.demand.replace('서면(문자·메일 포함)으로 ', '').replace('서면(문자 포함)으로 ', '') : fill('', '요청할 내용'))),
      `${deadline()}까지 답을 주시면 감사하겠습니다. 주고받은 내용은 기록으로 남겨 두겠습니다.`,
    ],
    petition: () => [
      `${spec.agency} ${spec.petition_kind} – 신청서에 옮겨 적을 문안`, '',
      `신청인: ${sender()} (${me})`, `상대방(피신청인): ${recipient()} (${other})`, '',
      '신청 취지', `  ${spec.aim}${s(f.goal) ? ` 신청인이 바라는 해결: ${s(f.goal)}` : ''}`, '',
      '신청 이유(사실관계)', ...(item || amount ? [`  대상: ${item || '-'}${amount ? ` / 금액: ${amount}` : ''}`] : []), ...timeline.map((t, i) => `  ${i + 1}. ${t.date} ${t.event}`), '',
      '증거', ...evidence.filter((e) => e.have === '있음').map((e, i) => `  증 제${i + 1}호증 ${e.name}`), ...(evidence.some((e) => e.have === '있음') ? [] : ['  [가진 증거]']), '',
      '※ 기관 서식에 옮겨 적는 용도의 문안입니다. 제출은 신청인 본인이 기관 누리집·방문으로 합니다.',
    ],
  };

  const allowed = spec?.types ?? [];
  if (wantsCourt) {
    const name = (COURT_RE.exec(req) ?? [])[1]?.replace(/\s+/g, ' ') ?? '고소장·소장·지급명령 신청서';
    const docName = /^(고소|고발)$/.test(name) ? `${name}장` : name;
    const alt = ['summary', 'evidence'].filter((t) => allowed.includes(t));
    const docs = alt.map((t) => ({ type: t, name: DOC_NAMES[t], lines: build[t]() }));
    return { status: 'refused', card, mode, refusal: `${docName} 같은 법원·수사기관 제출 서류는 대신 써 드릴 수 없어요. 그 일은 변호사 같은 자격 있는 전문가의 영역이에요. 대신 상담 때 바로 내밀 수 있는 상담 요약본과 증거 목록을 만들어 드릴게요. 대한법률구조공단(132)에서 이 자료로 상담받으실 수 있어요.`, docs, blanks, laws, masked: masked.counts };
  }
  if (!DOC_TYPES.includes(type)) return { error: `doc_type은 ${DOC_TYPES.join(', ')} 중 하나여야 해요.` };
  if (!allowed.includes(type)) {
    return { status: 'not_available', card, mode, doc_type: type, available: allowed.map((t) => ({ type: t, name: DOC_NAMES[t] })), laws: [] };
  }
  const lines = build[type]();
  return { status: 'ok', card, mode, docs: [{ type, name: DOC_NAMES[type], lines, ...(type === 'notice' && spec?.note ? { note: spec.note } : {}) }], blanks, laws: type === 'evidence' || type === 'message' ? [] : laws, masked: masked.counts };
}

export function renderDocument(r) {
  const L = [];
  if (r.status === 'refused') L.push(r.refusal, '');
  if (r.status === 'not_available') {
    L.push(`이 사건에는 「${DOC_NAMES[r.doc_type]}」 대신 아래 문서를 만들어 드릴 수 있어요.`, ...r.available.map((a) => `- ${a.name} (${a.type})`));
    return L;
  }
  for (const d of r.docs) {
    L.push(`${d.name} 초안 · ${r.card.title}`, BEGIN, ...d.lines, END, '');
  }
  const found = [];
  for (const d of r.docs) for (const m of d.lines.join('\n').matchAll(/\[([^\]\n]{1,40})\]/g)) if (!found.includes(m[1])) found.push(m[1]);
  r.blanks = found;
  L.push(r.blanks.length ? `채워 주실 칸: ${r.blanks.join(', ')}` : '채워 주실 칸: 없음(보내기 전 사실과 다른 곳이 없는지만 확인해 주세요)');
  for (const d of r.docs) if (d.note) L.push(`※ ${d.note}`);
  L.push('이 문서는 대화에서 들은 사실로 만든 초안이에요. 보내거나 내기 전에 사실과 다른 곳이 없는지 확인하시고, 개별 사건의 판단은 변호사나 관계 기관(132 등)에서 확인해 주세요.');
  if (r.laws?.length) { L.push('', '근거 조문 원문:'); r.laws.forEach((l) => L.push(`- ${short(l.law)} ${l.article}: ${l.url}`)); }
  return L;
}
