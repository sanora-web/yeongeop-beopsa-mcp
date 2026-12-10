// 규칙 기반 분류기: 카드 키워드(cards.json) + 보강 동의어를 길이 가중으로 센다. 무작위·모델 호출이 없다.
import DATA from './cards-data.js';
import { detectUrgent, detectRefusals } from './safety.js';

// 자주 틀리는 글자만 바로잡는다(법 내용이 아니라 이용자가 치는 말버릇).
const TYPOS = [['월셰', '월세'], ['월쎄', '월세'], ['월새', '월세'], ['보증근', '보증금'], ['환블', '환불'], ['환뷸', '환불'], ['계약선', '계약서'], ['주휴수단', '주휴수당']];
const norm = (s) => {
  let t = String(s ?? '').toLowerCase().replace(/\s+/g, '');
  for (const [a, b] of TYPOS) t = t.split(a).join(b);
  return t;
};

// cards.json 키워드에 더하는 말투 변형. 법 내용이 아니라 "이용자가 쓰는 말"만 늘린 것이다.
const EXTRA = {
  C01: ['월세올', '월세인상', '임대료인상', '임대료올', '차임증액', '증액', '인상', '계약갱신'],
  C02: ['보증금', '전세', '돌려받', '돌려주', '돌려줄', '계약이끝', '계약종료', '계약만료', '만기', '임차권', '나가야', '이사'],
  C03: ['계약서', '근로계약', '채용'],
  C04: ['주휴일', '주15시간', '쉬는날수당'],
  C05: ['월급', '급여', '알바비', '임금', '퇴직금', '그만두', '그만뒀', '체불', '못받', '정산'],
  C06: ['돈안줘', '안갚', '못받은돈', '돈을빌려', '떼였', '떼먹', '외상값', '결제안'],
  C07: ['거짓말', '허위', '악성', '후기', '댓글', '평점', '별점테러', '삭제요청', '블라인드'],
  C08: ['환불', '반품', '청약', '교환'],
  C09: ['가격표시', '표시위반', '위반통지'],
  C10: ['중고', '당근마켓', '번개', '중고나라', '송금', '안보내', '택배안', '안전결제', '직거래'],
};

// v4.3: 띄어쓰기를 지운 문장(norm)에 대는 말투 패턴. 키워드로는 못 잡는 「월세를 올려 달래요」 같은 어순을 잡는다.
// 카드 점수에 더해질 뿐이라 법 내용은 새로 만들지 않는다. [패턴, 가중치]
const PATTERNS = {
  C01: [
    [/(월세|임대료|차임|보증금)(을|를|이|가|은|는)?.{0,8}(올려|올리|올린|올렸|올라|올랐|오른|오르|올릴|인상|증액|높여|높이|뛰|뛴)/, 8],
    [/(보증금|월세|임대료|차임).{0,10}(더달|더내|더줘야|더올|추가로달|추가로내|더요구)/, 8],
    [/(집주인|건물주|임대인|주인).{0,12}(나가래|나가라|나가달|비워|빼라|빼달|재계약.{0,4}안)/, 6],
    [/(재계약|계약갱신|갱신).{0,8}(안해|안\s*해|거절|거부|못해|싫|안된|안\s*된|안\s*한)/, 6],
    [/(월세|임대료|차임).{0,6}(얼마나|몇퍼센트|%|퍼센트).{0,6}(올|인상)/, 3],
  ],
  C02: [
    [/(빼는데|뺐는데|뺐더니|나왔는데|이사.{0,4}(가는데|갔는데)).{0,20}(안줘|안주|못받|안돌려|못줘|못준|안나)/, 8],
    [/(집주인|건물주|임대인|주인).{0,10}(돈|보증).{0,8}(안줘|안주|안돌려|못준|못줘|없다)/, 7],
    [/(집주인|건물주|임대인).{0,10}(나가래|나가라|나가달|비워|빼라|빼달).{0,12}(계약.{0,3}(끝|만료))/, 5],
  ],
  C05: [
    [/(그만둔|그만뒀|퇴사|퇴직|나온지|그만두고).{0,24}(안들어|안줘|안줘요|안주|못받|안나와|안나온|입금이안|입금안)/, 8],
    [/(월급|급여|알바비|임금|페이).{0,8}(미뤄|미루|밀려|밀리|밀렸|늦게|안들어|안나와|안줘|안주|못받|떼)/, 7],
  ],
  C06: [
    [/(물건값|납품|대금|외상|거래처|물품대).{0,10}(안줘|안주|안들어|못받|밀려|밀렸|떼|안갚|안내)/, 7],
    [/(돈|현금|목돈).{0,8}빌려(줬|준|주었|드렸|줬는데)/, 7],
    [/(빌려간|빌려가서).{0,10}(안갚|안줘|연락|잠수|끊)/, 7],
  ],
  C07: [
    [/(욕|비방|악담|험담|뒷담|헛소문|거짓말|거짓글|허위).{0,8}(올라|올렸|써|썼|달렸|달려|퍼뜨|퍼져|적어|적었)/, 7],
    [/(인터넷|온라인|네이버|카페|커뮤니티|블로그|sns|인스타|배민|쿠팡|구글).{0,12}(욕|비방|험담|악담)/, 6],
    [/(리뷰|후기|댓글|글).{0,10}(안지워|안\s*지우|지워주|삭제|내려).{0,10}(신고|협박|고소)/, 6],
  ],
};

const ROUTES = [
  { id: 'noise', routingIndex: 0, extra: ['소음', '쿵쿵', '뛰는', '층간'] },
  { id: 'emergency', routingIndex: 1, extra: [], emergencyOnly: true },
  { id: 'franchise', routingIndex: 2, extra: ['가맹점', '가맹계약'], patterns: [[/(본사|본부|가맹).{0,12}(강제|강매|억지|떠넘|사라고|사야|의무로)/, 8], [/(본사|본부).{0,6}(갑질|횡포)/, 8]] },
];

const OUT_OF_SCOPE_WORDS = [
  '이혼', '양육', '상속', '유언', '세금', '종합소득세', '부가세', '부가가치세', '세무',
  '피의자', '구속', '수사받', '재판중', '의료사고', '교통사고', '특허', '저작권', '회생', '파산', '보험금',
];

const DEADLINE_TRIGGER =
  /(이사|퇴직|그만두|그만뒀|만료|끝났|끝나|기한|언제까지|통보|통지|독촉|소멸|시효|며칠|다음\s*달|이번\s*달)/;
const DEADLINE_ENTRY = /(\d+일|\d+개월|\d+년|이전|전에|이사|기간|시효|소멸|기한)/;

function scoreKeywords(textN, keywords) {
  let score = 0;
  const hit = [];
  for (const kw of keywords) {
    const k = norm(kw);
    if (k && textN.includes(k)) {
      score += k.length;
      hit.push(kw);
    }
  }
  return { score, hit };
}

function scorePatterns(textN, patterns = []) {
  let score = 0;
  const hit = [];
  for (const [re, w] of patterns) {
    const m = re.exec(textN);
    if (m) {
      score += w;
      hit.push(m[0].slice(0, 20));
    }
  }
  return { score, hit };
}

export function getCard(id) {
  return DATA.cards.find((c) => c.id === id) ?? null;
}

export function modeLabel(card, mode) {
  return card?.perspectives?.[mode]?.label ?? DATA.meta.modes[mode];
}

export function lawsFor(card, mode) {
  return card.laws.filter((l) => l.mode === mode || l.mode === 'both');
}

function deadlineSignals(card, text) {
  if (!card || !DEADLINE_TRIGGER.test(text)) return [];
  const trig = DEADLINE_TRIGGER.exec(text)[1];
  return card.easy_to_miss
    .filter((e) => DEADLINE_ENTRY.test(e))
    .slice(0, 2)
    .map((note) => ({ signal: trig, note }));
}

// 퇴직 이야기가 섞인 주휴수당 문의: 연결 카드(C05)의 '퇴직 후 14일' 기한 문장을 카드 그대로 가져온다
function relatedDeadline(related, text) {
  if (!related.includes('C05') || !/(그만|퇴직|퇴사)/.test(text)) return [];
  const c5 = getCard('C05');
  const note = c5?.easy_to_miss.find((e) => /14일/.test(e));
  return note ? [{ signal: '퇴직', note, from_card: 'C05' }] : [];
}

/** 사용자 문장 → 카드 / 바로 연결 주제 / 범위 밖. mode는 owner|general. */
// v4.1: 문장 속 다른 카드의 흔적을 찾는다(next_question이 「함께 볼 카드」를 스스로 찾을 때 쓴다). classify()는 건드리지 않는다.
export function scoreCards(text) {
  const textN = norm(text);
  return DATA.cards
    .map((c) => {
      const k = scoreKeywords(textN, [...c.keywords, ...(EXTRA[c.id] ?? [])]);
      const p = scorePatterns(textN, PATTERNS[c.id]);
      return { id: c.id, score: k.score + p.score, hit: [...k.hit, ...p.hit] };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

export function classify(text, mode) {
  const textN = norm(text);
  const urgentWord = detectUrgent(text);
  const urgent = urgentWord
    ? {
        is_urgent: true,
        signals: [urgentWord],
        first_action: '지금 위험하면 112에 먼저 신고하세요.',
        help_ids: ['police112'],
      }
    : { is_urgent: false, signals: [], first_action: null, help_ids: [] };

  // 카드 점수
  const cardScores = DATA.cards
    .map((c) => {
      const kws = [...c.keywords, ...(EXTRA[c.id] ?? [])];
      const k = scoreKeywords(textN, kws);
      const p = scorePatterns(textN, PATTERNS[c.id]);
      return { id: c.id, score: k.score + p.score, hit: [...k.hit, ...p.hit] };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const best = cardScores[0] ?? null;

  // 바로 연결 주제 점수
  let bestRoute = null;
  for (const r of ROUTES) {
    if (r.emergencyOnly) continue;
    const base = DATA.routing[r.routingIndex].keywords;
    const k = scoreKeywords(textN, [...base, ...r.extra]);
    const p = scorePatterns(textN, r.patterns);
    const score = k.score + p.score;
    const hit = [...k.hit, ...p.hit];
    if (score > 0 && (!bestRoute || score > bestRoute.score)) bestRoute = { ...r, score, hit };
  }
  const oosHit = scoreKeywords(textN, OUT_OF_SCOPE_WORDS);

  const base = { mode, urgent, refusals: detectRefusals(text), matched_keywords: [] };

  // 1) 긴급은 카드보다 앞선다(카드 점수가 이보다 크면 카드를 주되 긴급 안내를 맨 위에 둔다)
  if (urgent.is_urgent && (!best || best.score <= urgentWord.length + 1)) {
    const r = DATA.routing[1];
    return {
      ...base,
      status: 'route',
      route: { topic_id: 'emergency', topic: r.topic, reply: r.reply, help_ids: r.help },
      card_id: null,
      also_possible_card_id: best?.id ?? null,
      confidence: 'high',
      matched_keywords: [urgentWord],
    };
  }

  // 2) 바로 연결 주제(층간소음·가맹 갑질)
  if (bestRoute && (!best || bestRoute.score >= best.score)) {
    const r = DATA.routing[bestRoute.routingIndex];
    return {
      ...base,
      status: 'route',
      route: { topic_id: bestRoute.id, topic: r.topic, reply: r.reply, help_ids: r.help },
      card_id: null,
      confidence: bestRoute.score >= 4 ? 'high' : 'medium',
      matched_keywords: bestRoute.hit,
    };
  }

  // 3) 카드
  if (best && !(oosHit.score > best.score)) {
    const card = getCard(best.id);
    const supported = card.modes.includes(mode);
    const related = cardScores.slice(1, 3).map((x) => x.id);
    if (best.id === 'C04' && !related.includes('C05') && /(그만|퇴직|퇴사)/.test(text)) related.push('C05');
    return {
      ...base,
      status: 'card',
      card_id: card.id,
      card_title: card.title,
      field: card.field,
      mode_supported: supported,
      mode_note: supported
        ? null
        : `이 카드는 ${card.modes.map((m) => DATA.meta.modes[m]).join('·')}만 있어요. 같은 상담처 안내는 그대로 볼 수 있어요.`,
      confidence: best.score >= 6 ? 'high' : best.score >= 3 ? 'medium' : 'low',
      matched_keywords: best.hit,
      related_card_ids: related.slice(0, 2),
      deadline_signals: [...deadlineSignals(card, text), ...relatedDeadline(related, text)],
    };
  }

  // 4) 범위 밖
  const r = DATA.routing[3];
  return {
    ...base,
    status: 'out_of_scope',
    card_id: null,
    route: { topic_id: 'other', topic: oosHit.hit[0] ?? r.topic, reply: r.reply, help_ids: r.help },
    out_of_scope_note: oosHit.score
      ? null
      : '제가 가진 안내 자료 밖의 질문이에요.',
    confidence: 'low',
    matched_keywords: oosHit.hit,
  };
}

export const HELP_TOPICS = {
  noise: ['noise'],
  emergency: ['police112'],
  franchise: ['unfair_sbiz'],
  other: ['klac'],
};
