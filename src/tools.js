// 영업법사 MCP 도구 4개: classify_issue / get_guide / build_case_summary / find_help
// 사실(조문·절차·상담처 번호)은 전부 cards.json에서만 나온다. 말투를 다듬는 일은 에이전트(LLM)가 맡는다.
import DATA from './cards-data.js';
import { classify, getCard, lawsFor, modeLabel, HELP_TOPICS } from './classify.js';
import { nextQuestion, filterSources } from './flow.js';
import { makeDocument, renderDocument, DOC_TYPES } from './docs.js';
import { disputesFor, casesFor, costsFor, costNote, deadlinesFor, evidenceCheck, practiceFor, signalFor, featureOf, VERIFIED_LINE, SIGNAL_NOTE } from './extras.js';
import {
  GUARDRAILS, DISCLAIMER_FALLBACK, maskDeep, maskPersonalInfo, privacyNotice, detectRefusals,
} from './safety.js';

const DISCLAIMER = DATA.meta.disclaimer ?? DISCLAIMER_FALLBACK;
const ATTRIBUTION = DATA.meta.attribution;
const MODES = ['owner', 'general'];
const CARD_IDS = DATA.cards.map((c) => c.id);
const MODE_ASK = '사장님이세요, 일반인이세요?';

const LAW_SHORT = {
  '정보통신망 이용촉진 및 정보보호 등에 관한 법률': '정보통신망법',
  '농수산물의 원산지 표시 등에 관한 법률': '원산지표시법',
  '상가건물 임대차보호법': '상가임대차법',
};
const shortLaw = (n) => LAW_SHORT[n] ?? n;

// ---------- 공통 조각 ----------
function safetyBlock(refusals = []) {
  return { disclaimer: DISCLAIMER, guardrails: GUARDRAILS, refused_requests: refusals };
}

function footer() {
  return `※ ${DISCLAIMER}\n${ATTRIBUTION}`;
}

function needMode(extra = {}) {
  const text = `먼저 입장을 골라 주세요. ${MODE_ASK} (owner = 사장님용, general = 일반인용)\n\n${footer()}`;
  return result({ status: 'need_mode', question: MODE_ASK, options: MODES, ...extra, disclaimer: DISCLAIMER }, text);
}

function result(structured, text, isError = false) {
  return { content: [{ type: 'text', text }], structuredContent: structured, ...(isError ? { isError: true } : {}) };
}

function errorResult(message) {
  return result({ status: 'error', error: message, disclaimer: DISCLAIMER }, `입력을 확인해 주세요: ${message}\n\n${footer()}`, true);
}

function helpEntry(id) {
  const h = DATA.help_directory[id];
  if (!h) return null;
  return { id, name: h.name, phone: h.phone, url: h.url, what: h.what, note: h.note ?? null, sources: h.sources ?? [] };
}

function renderHelp(h, i) {
  const bits = [`${i + 1}. ${h.name}`];
  if (h.phone) bits.push(`전화 ${h.phone}`);
  if (h.url) bits.push(h.url);
  let line = bits.join(' · ');
  line += `\n   하는 일: ${h.what}`;
  if (h.note) line += `\n   지원 조건: ${h.note}`;
  return line;
}

// v4.1: 대화 끝의 상담처 블록. 대한법률구조공단의 긴 「소상공인 지원 조건」을 입장에 맞게 줄인다.
// 사장님: 첫 문장 한 줄(근로 카드 C05는 생략: 카드 설명에 이미 있음). 일반인: 소상공인 조건은 빼고, 임금 체불 카드(C05)만 체불 근로자 문장.
function renderHelpCompact(h, i, mode, cardId) {
  const bits = [`${i + 1}. ${h.name}`];
  if (h.phone) bits.push(`전화 ${h.phone}`);
  if (h.url) bits.push(h.url);
  let line = bits.join(' · ');
  line += `\n   하는 일: ${h.what}`;
  if (h.note) {
    const sents = h.note.split(/(?<=\.)\s+/);
    let pick = [];
    if (mode === 'owner') pick = cardId === 'C05' ? [] : sents.slice(0, 1);
    else if (cardId === 'C05') pick = sents.filter((x) => x.includes('체불'));
    if (pick.length) line += `\n   지원 조건: ${pick.join(' ')}`;
  }
  return line;
}

const validMode = (m) => MODES.includes(m);
const str = (v) => (typeof v === 'string' ? v : undefined);

// ---------- 1) classify_issue ----------
function classifyIssue(args) {
  const text = str(args.text)?.trim();
  if (!text) return errorResult('text(이용자 문장)가 비어 있어요.');
  if (text.length > 2000) return errorResult('text는 2000자 이하로 보내 주세요.');
  if (!validMode(args.mode)) {
    // 입장을 아직 모르는 첫 문장이라도 결론·서면 작성 요청은 먼저 거절한다
    const rf = detectRefusals(maskPersonalInfo(text).text);
    if (rf.length) {
      const r = needMode({ refusals: rf.map((x) => x.type) });
      r.content[0].text = `${rf.map((x) => x.message).join('\n')}\n\n${r.content[0].text}`;
      return r;
    }
    return needMode();
  }

  const pii = maskPersonalInfo(text);
  const c = classify(pii.text, args.mode);
  const safety = safetyBlock(c.refusals);
  const privacy = privacyNotice(pii.counts);

  const out = {
    status: c.status,
    mode: args.mode,
    mode_label: DATA.meta.modes[args.mode],
    card_id: c.card_id ?? null,
    card_title: c.card_title ?? null,
    field: c.field ?? null,
    confidence: c.confidence,
    matched_keywords: c.matched_keywords,
    related_card_ids: c.related_card_ids ?? [],
    route: c.route ?? null,
    urgent: c.urgent,
    deadline_signals: c.deadline_signals ?? [],
    mode_supported: c.mode_supported ?? null,
    mode_note: c.mode_note ?? null,
    also_possible_card_id: c.also_possible_card_id ?? null,
    what_i_can_do_instead: [],
    next_steps: [],
    privacy_notice: privacy,
    masked: pii.counts,
    safety,
    disclaimer: DISCLAIMER,
  };

  const lines = [];
  if (c.urgent.is_urgent) {
    lines.push(c.urgent.first_action);
    lines.push('');
  }

  // 거절 대상 요청(결론·서면 작성·변호사 추천)
  if (c.refusals.length) {
    for (const r of c.refusals) lines.push(r.message);
    const card = c.card_id ? getCard(c.card_id) : null;
    out.what_i_can_do_instead = [
      ...(card ? card.usual_steps.common.slice(0, 2) : []),
      '관련 법과 보통의 절차 안내',
      '상담 때 보여 줄 상담 전 요약본(사실 정리) 만들기',
      '공공 상담처 연결',
    ];
    lines.push('대신 이런 건 도와드릴 수 있어요:');
    out.what_i_can_do_instead.forEach((x) => lines.push(`- ${x}`));
    lines.push('');
  }

  if (c.status === 'card') {
    lines.push(`분류: 「${c.card_title}」 문제로 보여요. (카드 ${c.card_id} · ${modeLabel(getCard(c.card_id), args.mode)})`);
    if (c.mode_note) lines.push(`참고: ${c.mode_note}`);
    if (c.confidence === 'low') lines.push('확실하지 않아요. 한 번만 상황을 더 물어보고 다시 분류해 주세요.');
    if (c.deadline_signals.length) {
      lines.push('기한과 관련해 먼저 볼 것:');
      c.deadline_signals.forEach((d) => lines.push(`- ${d.note}`));
    }
    if (c.related_card_ids.length) lines.push(`함께 볼 만한 카드: ${c.related_card_ids.join(', ')}`);
    out.next_steps = [
      `get_guide(card_id="${c.card_id}", mode="${args.mode}")`,
      `find_help(card_id="${c.card_id}", mode="${args.mode}")`,
    ];
  } else if (c.status === 'route') {
    lines.push(`분류: ${c.route.topic} — ${c.route.reply}`);
    out.next_steps = [`find_help(topic="${c.route.topic_id}", mode="${args.mode}")`];
  } else if (c.refusals.length && !c.matched_keywords.length) {
    // 결론·서면 요청만 있고 어떤 문제인지 알 수 없는 문장(예: "이길 수 있나요?"): 범위 밖으로 몰지 않고 상황을 되묻는다
    out.status = 'need_context';
    lines.push('어떤 문제인지(예: 보증금, 임금, 악성 리뷰, 환불) 알려 주시면 그 문제의 관련 법과 절차를 안내해 드릴게요.');
    out.next_steps = ['classify_issue(상황을 설명한 문장)'];
  } else {
    lines.push(c.out_of_scope_note ?? '');
    lines.push(`분류: 범위 밖 — ${c.route.reply}`);
    out.next_steps = [`find_help(topic="other", mode="${args.mode}")`];
  }
  if (privacy) lines.push(`\n${privacy}`);
  lines.push(`\n다음 단계: ${out.next_steps.join(' / ')}`);
  lines.push(`\n${footer()}`);
  return result(out, lines.filter((l) => l !== undefined).join('\n').replace(/\n{3,}/g, '\n\n'));
}

// ---------- 2) get_guide ----------
function getGuide(args) {
  if (!validMode(args.mode)) return needMode();
  const card = getCard(args.card_id);
  if (!card) return errorResult(`card_id는 ${CARD_IDS.join(', ')} 중 하나여야 해요.`);
  if (!card.modes.includes(args.mode)) {
    const alt = card.modes[0];
    return result(
      {
        status: 'mode_not_supported', card_id: card.id, mode: args.mode, available_modes: card.modes,
        message: `「${card.title}」 카드는 ${card.modes.map((m) => DATA.meta.modes[m]).join('·')}만 있어요.`,
        next_steps: [`get_guide(card_id="${card.id}", mode="${alt}")`, `find_help(card_id="${card.id}", mode="${args.mode}")`],
        disclaimer: DISCLAIMER,
      },
      `「${card.title}」 카드는 ${card.modes.map((m) => DATA.meta.modes[m]).join('·')}만 있어요. 같은 문제의 상담처 안내(find_help)는 그대로 볼 수 있어요.\n\n${footer()}`,
    );
  }

  const persp = card.perspectives[args.mode];
  const laws = lawsFor(card, args.mode).map((l) => ({
    law: l.law, article: l.article, point: l.point, url: l.url, verified: l.verified,
  }));
  const steps = [...card.usual_steps.common, ...(card.usual_steps[args.mode] ?? [])];
  const sources = card.sources.map((s) => ({ title: s.title, url: s.url, publisher: s.publisher }));

  const out = {
    status: 'ok',
    card_id: card.id, title: card.title, field: card.field,
    mode: args.mode, mode_label: persp.label,
    sections: {
      '1_관련_법': { summary: persp.summary, laws },
      '2_보통의_절차': steps,
      '3_놓치기_쉬운_것': card.easy_to_miss,
      '4_출처_링크': { sources, law_links: laws.map((l) => ({ law: `${shortLaw(l.law)} ${l.article}`, url: l.url })) },
    },
    intake_questions: card.intake_questions,
    help_ids: card.help,
    next_steps: [
      `build_case_summary(card_id="${card.id}", mode="${args.mode}", answers=[...질문 ${card.intake_questions.length}개 답])`,
      `find_help(card_id="${card.id}", mode="${args.mode}")`,
    ],
    safety: safetyBlock(),
    disclaimer: DISCLAIMER,
    attribution: ATTRIBUTION,
  };

  const L = [];
  L.push(`[영업법사 안내] ${card.title} · ${persp.label}`);
  L.push('');
  L.push('① 관련 법');
  L.push(`요점: ${persp.summary}`);
  laws.forEach((l) => L.push(`- ${shortLaw(l.law)} ${l.article}: ${l.point}\n  (${l.verified})`));
  L.push('');
  L.push('② 보통의 절차');
  steps.forEach((s, i) => L.push(`${i + 1}. ${s}`));
  L.push('');
  L.push('③ 놓치기 쉬운 것');
  card.easy_to_miss.forEach((s) => L.push(`- ${s}`));
  L.push('');
  L.push('④ 공식 출처 링크');
  sources.forEach((s) => L.push(`- ${s.title}${s.publisher ? ` (${s.publisher})` : ''}: ${s.url}`));
  laws.forEach((l) => L.push(`- 조문 원문 ${shortLaw(l.law)} ${l.article}: ${l.url}`));
  L.push('');
  L.push(`다음 단계: 상담 가실 때 쓸 요약본을 만들어 드릴까요? 동의하면 아래 질문을 하나씩 물어보고 build_case_summary를 부르세요.`);
  card.intake_questions.forEach((q, i) => L.push(`  Q${i + 1}. ${q}`));
  L.push('');
  L.push(footer());
  return result(out, L.join('\n'));
}

// ---------- 3) build_case_summary ----------
const UNKNOWN = '(모름·아직 정리 안 됨)';
export function roleOf(q) {
  const roles = [];
  if (/원하는 결과/.test(q)) roles.push('desired');
  if (/증거|기록|캡처|계약서|문자|통화|명세|영수|장부/.test(q) && !/원하는 결과/.test(q)) roles.push('evidence');
  if (/금액|얼마|액수|월급|시급|보증금은/.test(q)) roles.push('amount');
  if (/언제|날짜|기간|만료|끝난|끝날|시작|요구한 날|마지막|발생한 날|올라온|거래했|받은 날/.test(q)) roles.push('timeline');
  if (!roles.length) roles.push('timeline'); // 상대방 행동·관계 같은 질문은 경위 칸으로
  return roles;
}

function normalizeAnswers(raw, card) {
  const qs = card.intake_questions;
  let list = [];
  if (Array.isArray(raw)) {
    list = raw.map((a) => (typeof a === 'string' ? a : a && typeof a === 'object' ? String(a.answer ?? a.a ?? '') : ''));
  } else if (raw && typeof raw === 'object') {
    list = qs.map((_, i) => String(raw[String(i + 1)] ?? raw[`q${i + 1}`] ?? raw[`Q${i + 1}`] ?? ''));
  }
  return qs.map((q, i) => ({ question: q, answer: (list[i] ?? '').trim(), roles: roleOf(q) }));
}

const todayKST = (env) => {
  if (env?.FIXED_DATE && /^\d{4}-\d{2}-\d{2}$/.test(env.FIXED_DATE)) return env.FIXED_DATE;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
};

function consultQuestions(card, mode) {
  const law = lawsFor(card, mode)[0];
  const lawLabel = law ? `${shortLaw(law.law)} ${law.article.replace(/\(.*$/, '')}` : '관련 법';
  return [
    `${lawLabel} 규정이 제 상황에 적용되는지, 적용된다면 어떤 의미인지 알려 주실 수 있나요?`,
    '지금 제 경우에 놓치면 안 되는 기한이나 절차가 있나요?',
    '제가 가진 자료로 충분한지, 더 모아야 할 증거가 있나요?',
  ];
}

const PARTY = {
  C01: { owner: '임대인 A', general: '집주인 A' },
  C02: { owner: '임대인 A', general: '집주인 A' },
  C03: { owner: '직원 A', general: '사장님 A' },
  C04: { owner: '직원 A', general: '사장님 A' },
  C05: { owner: '직원 A', general: '사장님 A' },
  C06: { owner: '거래처 A', general: '상대방 A' },
  C07: { owner: '작성자 A', general: '작성자 A' },
  C08: { owner: '손님 A', general: '판매자 A' },
  C09: { owner: '상대방 A', general: '상대방 A' },
  C10: { owner: '판매자 A', general: '판매자 A' },
};
export const partyLabel = (card, mode) => PARTY[card.id]?.[mode] ?? '상대방 A';

function buildCaseSummary(args, env) {
  if (!validMode(args.mode)) return needMode();
  const card = getCard(args.card_id);
  if (!card) return errorResult(`card_id는 ${CARD_IDS.join(', ')} 중 하나여야 해요.`);
  if (!card.modes.includes(args.mode)) {
    return result(
      { status: 'mode_not_supported', card_id: card.id, mode: args.mode, available_modes: card.modes, disclaimer: DISCLAIMER },
      `「${card.title}」 카드는 ${card.modes.map((m) => DATA.meta.modes[m]).join('·')}만 있어서 이 입장의 요약본은 만들 수 없어요.\n\n${footer()}`,
    );
  }
  if (args.answers !== undefined && typeof args.answers !== 'object') return errorResult('answers는 질문 순서대로 문자열 목록이어야 해요.');
  if (Array.isArray(args.answers) && args.answers.length > 10) return errorResult('answers는 10개 이하로 보내 주세요.');

  // 입력 전체를 먼저 가린다 (주민번호·계좌·전화·카드·이메일)
  const masked = maskDeep({ answers: args.answers ?? [], incident: str(args.incident_summary) ?? '' });
  const items = normalizeAnswers(masked.value.answers, card).map((x) => ({ ...x, answer: x.answer.slice(0, 600) }));
  const incident = (masked.value.incident ?? '').slice(0, 200).trim();
  const known = (x) => x.answer && !/^(모름|몰라요?|몰라)$/.test(x.answer.trim());
  const fmt = (x) => (known(x) ? x.answer : UNKNOWN);

  const pick = (role) => items.filter((x) => x.roles.includes(role));
  const slotText = (role, withQ) => {
    const xs = pick(role);
    if (!xs.length) return UNKNOWN;
    return xs.map((x) => (withQ ? `${x.question} → ${fmt(x)}` : fmt(x))).join('\n   ');
  };

  // 금액 질문이 없는 카드(C08 등)나 답이 비었을 때: 사건 한 줄·답에 적힌 금액을 그대로 옮긴다
  const amountSlot = () => {
    const money = (t) => [...new Set(t.match(/(?:월세|보증금|시급|월급|차임)?\s*\d[\d,]*(?:\.\d+)?\s*(?:억|천만|백만|만|천)?\s*원/g) ?? [])].map((m) => m.replace(/\s+/g, ' ').trim());
    const direct = pick('amount').filter(known);
    if (direct.length) {
      const m = money(direct.map((x) => x.answer).join(' '));
      return m.length ? m.slice(0, 3).join(', ') : direct.map(fmt).join('\n   ');
    }
    const found = money([incident, ...items.filter(known).map((x) => x.answer)].join(' '));
    return found.length ? found.slice(0, 3).join(', ') : UNKNOWN;
  };

  const date = todayKST(env);
  const slots = {
    '1_사건_한_줄': incident || `${card.field} · ${card.title} 관련 문제 (한 줄 설명은 상담 때 직접)`,
    '2_내_입장_분야': `${args.mode === 'owner' ? '사장님용' : '일반인용'} · ${card.title}`,
    '3_시간순_경위': slotText('timeline', true),
    '4_금액': amountSlot(),
    '5_가진_증거_아직_없는_증거': slotText('evidence', false),
    '6_원하는_결과': slotText('desired', false),
    '7_상담_때_물어볼_질문_3개': consultQuestions(card, args.mode),
  };
  const missing = Object.entries(slots)
    .filter(([, v]) => typeof v === 'string' && v.includes(UNKNOWN))
    .map(([k]) => k);

  const SUMMARY_NOTE = '※ 일반 법률 정보를 바탕으로 사용자가 직접 정리한 내용입니다. 법률 자문이 아닙니다.';
  const summaryText = [
    `[상담 전 요약본] 영업법사 · 작성일 ${date}`,
    `1. 사건 한 줄: ${slots['1_사건_한_줄']}`,
    `2. 내 입장: ${slots['2_내_입장_분야'].split(' · ')[0]} · 분야: ${card.title}`,
    `3. 시간순 경위: ${slots['3_시간순_경위']}`,
    `4. 금액: ${slots['4_금액']}`,
    `5. 가진 증거 / 아직 없는 증거: ${slots['5_가진_증거_아직_없는_증거']}`,
    `6. 원하는 결과: ${slots['6_원하는_결과']}`,
    `7. 상담 때 물어볼 질문 3개:`,
    ...slots['7_상담_때_물어볼_질문_3개'].map((q, i) => `   (${i + 1}) ${q}`),
    SUMMARY_NOTE,
  ].join('\n');

  const helps = card.help.map(helpEntry).filter(Boolean);
  // 상담처 블록: 주 카드 + 함께 볼 카드(중복 기관은 한 번만)
  const seen = new Set();
  const helpBlocks = [];
  const relatedIds = (Array.isArray(args.related_card_ids) ? args.related_card_ids : [])
    .filter((id) => id !== card.id && getCard(id)).slice(0, 2);
  [card, ...relatedIds.map(getCard)].forEach((c, idx) => {
    const hs = c.help.filter((id) => !seen.has(id)).map(helpEntry).filter(Boolean).slice(0, 3);
    hs.forEach((h) => seen.add(h.id));
    if (!hs.length) return;
    helpBlocks.push(`[상담처] ${c.title}${idx ? ' (함께 볼 카드)' : ''}`);
    hs.forEach((h, i) => helpBlocks.push(renderHelpCompact(h, i, args.mode, c.id)));
    helpBlocks.push('');
  });
  const privacy = privacyNotice(masked.counts);
  const out = {
    status: 'ok',
    card_id: card.id, mode: args.mode, date,
    slots,
    summary_text: summaryText,
    missing_slots: missing,
    masked: masked.counts,
    privacy_notice: privacy,
    bring_with_you: '요약본과 증거 사본을 챙겨 가세요.',
    help_ids: card.help,
    safety: safetyBlock(),
    disclaimer: DISCLAIMER,
  };

  const text = [
    summaryText,
    '',
    missing.length ? `비어 있는 칸: ${missing.map((k) => k.replace(/^\d_/, '').replace(/_/g, ' ')).join(', ')} — 상담 전에 채워 보세요.` : '모든 칸이 채워졌어요.',
    privacy ? privacy : `이름·연락처·주민번호 칸은 일부러 두지 않았어요. 상대방은 「${partyLabel(card, args.mode)}」처럼 적어 주세요.`,
    '',
    ...helpBlocks,
    '요약본과 증거 사본을 챙겨 가세요.',
    '',
    footer(),
  ].join('\n');
  return result(out, text);
}

// ---------- 4) find_help ----------
function findHelp(args) {
  if (!validMode(args.mode)) return needMode();
  let ids;
  let heading;
  if (args.card_id) {
    const card = getCard(args.card_id);
    if (!card) return errorResult(`card_id는 ${CARD_IDS.join(', ')} 중 하나여야 해요.`);
    ids = card.help;
    heading = `「${card.title}」`;
  } else if (args.topic) {
    ids = HELP_TOPICS[args.topic];
    if (!ids) return errorResult(`topic은 ${Object.keys(HELP_TOPICS).join(', ')} 중 하나여야 해요.`);
    const names = { noise: '층간소음', emergency: '폭행·협박·긴급', franchise: '가맹·불공정거래', other: '그 밖의 분야' };
    heading = names[args.topic];
  } else {
    return errorResult('card_id 또는 topic 중 하나는 있어야 해요.');
  }
  const helps = ids.map(helpEntry).filter(Boolean).slice(0, 3);
  const ROUTE_INDEX = { noise: 0, emergency: 1, franchise: 2, other: 3 };
  const route = args.topic ? DATA.routing[ROUTE_INDEX[args.topic]] : null;
  const urgent = args.topic === 'emergency' || ids.includes('police112');
  const out = {
    status: 'ok', mode: args.mode,
    card_id: args.card_id ?? null, topic: args.topic ?? null,
    urgent, helps,
    only_public_bodies: true,
    steps: route?.steps ?? [],
    topic_note: route?.note ?? null,
    bring_with_you: '요약본과 증거 사본을 챙겨 가세요.',
    safety: safetyBlock(),
    disclaimer: DISCLAIMER,
  };
  const L = [];
  if (urgent) L.push('지금 위험하면 112에 먼저 신고하세요.', '');
  L.push(`[상담처] ${heading} — 공공 기관만 안내해요. 특정 변호사·사무소는 추천하지 않아요.`);
  helps.forEach((h, i) => L.push(renderHelp(h, i)));
  if (route?.steps?.length) {
    L.push('', '보통의 순서:');
    route.steps.forEach((x, i) => L.push(`${i + 1}. ${x}`));
  }
  if (route?.note) L.push('', `참고: ${route.note}`);
  L.push('');
  L.push('요약본과 증거 사본을 챙겨 가세요.');
  L.push('');
  L.push(footer());
  return result(out, L.join('\n'));
}


// ---------- 5) next_question (v4 다회차 대화) ----------
function renderAsk(r) {
  const L = [`[다음 질문] ${r.card_title} · ${r.mode_label}`];
  const got = Object.values(r.collected).map((x) => x.value).filter(Boolean);
  if (got.length) L.push(`확인한 것: ${got.join(' · ')}`);
  L.push('');
  r.ask.forEach((q, i) => {
    L.push(`${i + 1}. ${q.question}`);
    if (q.options.length) L.push(`   ${q.options.map((o) => `${o.n} ${o.label}`).join('  ')}`);
    if (q.example) L.push(`   (${q.example})`);
  });
  return L;
}

// v4.1: 이용자가 되묻기 중간에 거꾸로 물었을 때 먼저 하는 답
function renderFaq(r) {
  const f = r.faq;
  const L = [r.card_title ? `[궁금한 점 답변] ${r.card_title} · ${r.mode_label}` : '[궁금한 점 답변]'];
  if (f.matched) {
    L.push(f.label);
    if (f.intro) L.push(f.intro);
    f.answer.forEach((x) => L.push(`- ${x.text}`));
    if (f.source) L.push(`출처: ${f.source.title}: ${f.source.url}`);
  } else {
    L.push(f.fallback);
    if (f.topics?.length) L.push(`이 카드에서 답해 드릴 수 있는 질문: ${f.topics.join(' · ')}`);
  }
  if (f.inferred?.length) L.push(`말씀하신 내용으로 「${f.inferred.map((x) => x.label).join(', ')}」(으)로 보고 이어 갈게요.`);
  return L;
}

// v4.4: 이용자가 기능을 직접 물었을 때(비슷한 사례·기한·연습·증거·비용) 답하는 블록. 첫 줄은 궁금한 점 답변 머리.
function renderFeature(feat, r, said, today) {
  const card = getCard(r.card_id);
  const mode = r.mode;
  const head = `[궁금한 점 답변] ${card.title} · ${modeLabel(card, mode)}`;
  const keep = '(아래 목록은 줄이지 말고 항목 그대로 옮겨 주세요)';
  if (feat === 'cases') {
    const cs = casesFor(card.id, mode);
    const ds = disputesFor(card.id, mode);
    if (!cs.length && !ds.length) return [head, '이 상황과 딱 맞는 판례는 원문 링크로 확인된 것이 아직 없어서 소개하지 않아요. 지어낸 사건번호는 쓰지 않아요.', '그 부분은 132에서 확인해 주세요.'];
    return [head, '비슷한 실제 사례예요. 원문 링크가 있는 것만 골랐고, 결과는 사건마다 사정에 따라 달라요.', keep,
      ...cs.map((c) => `- ${c.name}: ${c.outcome} 원문: ${c.url}`),
      ...(ds.length ? ['한국소비자원 사례예요. 법원 판결이 아니라 분쟁조정 결정이나 상담 답변이라서, 같은 상황이 어떻게 정리됐는지 참고하는 용도로 봐 주세요.', ...ds.map((c) => `- ${c.name}: ${c.outcome} 원문: ${c.url}`)] : []),
      VERIFIED_LINE];
  }
  if (feat === 'deadline') {
    const dl = deadlinesFor(card.id, mode, said, today);
    if (!dl.items.length) return [head, '날짜를 알려 주시면(예: 「11월 20일에 그만뒀어요」, 「받은 지 3일 됐어요」) 법이 정한 기한까지 며칠 남았는지 바로 계산해 드릴게요.'];
    return [head, `말씀하신 날짜로 계산했어요. 오늘은 ${today}(한국 시간)이에요.${dl.basis ? ` 기준: ${dl.basis}.` : ''}`, keep, ...dl.items.map((x) => `- ${x.label}: ${x.dday} · ${x.rule}${x.law ? ` (${x.law})` : ''}${x.url ? ` 원문: ${x.url}` : ''}`), ...(/어림/.test(dl.basis || '') ? ['어림한 날짜는 실제 날짜로 다시 계산해 보세요.'] : [])];
  }
  if (feat === 'practice') {
    const p = practiceFor(card.id, mode);
    if (!p) return [head, '이 상황은 연습할 대화 틀이 아직 없어요. 그 부분은 132에서 확인해 주세요.'];
    // v4.5: 모델이 대사를 지어 내거나 앞 안내를 거두지 않도록, 첫 답으로 쓸 문장을 그대로 준다
    const [[them, you, tip], ...rest] = p.lines;
    const who = p.role.replace(/\(.*?\)/g, '');
    const ch = who.charCodeAt(who.length - 1);
    const iga = ch >= 0xac00 && ch <= 0xd7a3 && (ch - 0xac00) % 28 ? '이' : '가';
    const L = [head, '(이 답은 아래 두 줄을 글자 그대로 써 주세요. 대사를 새로 짓지 말고, 앞에서 드린 판례·기한·비용 안내는 그대로 두고 거두지 마세요)',
      `첫 줄: 제가 ${p.role} 역할을 맡을게요. 제 말은 연습용 대사이고, 앞에서 드린 안내는 그대로예요. ${who}${iga} 「${them}」라고 하면 어떻게 답하시겠어요? 보내실 말을 적어 주시면 ${who}처럼 받아치고, 요령도 짚어 드릴게요.`,
      `답하기 어려우시면 이렇게 해 보세요: 「${you}」 (요령: ${tip} 고소·처벌 같은 겁주는 말은 하지 않아요.)`];
    if (rest.length) L.push(`다음 대사(이용자가 답하면 하나씩): ${rest.map(([t, y, k]) => `${who}: 「${t}」 → 「${y}」(${k})`).join(' / ')}`);
    return L;
  }
  if (feat === 'evidence') {
    const rows = evidenceCheck(card.id, said);
    const mark = { have: '있음', missing: '없음', unknown: '아직 못 들음' };
    return [head, '말씀하신 자료로 점검했어요.', keep, ...rows.map((x) => `- ${x.name} [${mark[x.status]}]: 보여 주는 것은 ${x.proves}. ${x.status === 'have' ? '원본은 지우지 말고 사본을 따로 두세요.' : '챙기는 법: ' + x.secure}`), '공통: 원본은 보관하고, 캡처는 날짜가 보이게, 개인정보(계좌·주민번호)는 가려서 내요.'];
  }
  if (feat === 'cost') {
    const cs = costsFor(card.id, mode, said);
    if (!cs.length) return [head, '이 상황은 공식 요금표로 확인한 비용 자료가 아직 없어요. 확인 필요한 부분은 상담처에 물어봐 주세요.'];
    const srcs = [];
    cs.forEach((c) => c.sources.forEach((x) => { if (!srcs.some((y) => y.url === x.url)) srcs.push(x); }));
    return [head, '방법별로 드는 돈과 걸리는 시간이에요. 공식 요금표·조문으로 확인한 숫자만 적었고, 확인 못 한 것은 「확인 필요」로 뒀어요.', keep, ...cs.map((c) => `- ${c.name}: 비용 ${c.cost} / 시간 ${c.time}${c.example ? ` / ${c.example}` : ''}`), ...srcs.map((x) => `출처: ${x.title}: ${x.url}`)];
  }
  return null;
}

function nextQuestionTool(args, env) {
  if (!validMode(args.mode)) return needMode();
  if (args.user_question !== undefined && typeof args.user_question !== 'string') return errorResult('user_question은 이용자가 물은 문장이어야 해요.');
  if (args.card_id !== undefined && !getCard(args.card_id)) return errorResult(`card_id는 ${CARD_IDS.join(', ')} 중 하나여야 해요.`);
  if (args.known !== undefined && (typeof args.known !== 'object' || Array.isArray(args.known) || args.known === null)) return errorResult('known은 {칸 이름: 이용자의 답} 모양이어야 해요.');
  if (args.facts !== undefined && !Array.isArray(args.facts)) return errorResult('facts는 문장 목록이어야 해요.');
  const r = nextQuestion(args);
  if (r.error) return errorResult(r.error);
  const how = [
    '이용자의 답이 오면 known에 칸 이름(place, stage, kind, hours, attend, when, evidence, amount, reported, goal 또는 q1~q5)으로 담아 다시 부르세요. 같은 칸을 다시 묻지 마세요.',
    '이용자가 「모르겠어요」라고 하면 그 칸 값은 "모름", 「그냥 다 알려줘」「빨리」라고 하면 fast=true로 부르세요.',
  ];
  if (r.faq?.matched && r.faq.intro) how.push('궁금한 점 답변은 도구가 준 첫 문장(중립 도입)과 그 아래 문장만 쉬운 말로 옮기고, 「받을 수 있어요」「길이 없는 건 아니에요」 같은 결론 도입을 새로 짓지 마세요.');
  if (r.status === 'mode_not_supported') {
    return result({ ...r, disclaimer: DISCLAIMER }, `「${r.card_id}」 카드는 이 입장의 안내가 없어요. find_help로 상담처를 안내하세요.\n\n${footer()}`);
  }
  // v4.4: 이용자의 말에서 날짜·증거·금액을 읽는 데 쓰는 문장들(저장하지 않음)
  const today = todayKST(env);
  const uqText = typeof args.user_question === 'string' ? maskPersonalInfo(args.user_question.slice(0, 300)).text : '';
  const said = [...(Array.isArray(args.facts) ? args.facts : []), ...Object.values(args.known ?? {}), uqText].filter((x) => typeof x === 'string').map((x) => maskPersonalInfo(x.slice(0, 300)).text);
  const feat = r.card_id && uqText ? featureOf(uqText) : null;
  const featL = feat && getCard(r.card_id) ? renderFeature(feat, r, said, today) : null;
  if (featL) { r.feature = feat; }
  const faqL = featL ? (feat === 'deadline' && r.faq?.matched ? [...renderFaq(r), ...featL.slice(1)] : featL) : r.faq ? renderFaq(r) : (typeof args.user_question === 'string' && args.user_question.trim() && r.status === 'pick_issue'
    ? renderFaq({ faq: { matched: false, fallback: DATA.flow?.faq_fallback ?? '그 부분은 132에서 확인해 주세요.', topics: [] } }) : []);
  if (r.status === 'pick_issue') {
    const q = r.ask[0];
    const L = ['[어떤 일인지 먼저 묻기]', `1. ${q.question}`, `   ${q.options.map((o) => `${o.n} ${o.label}`).join('  ')}`, '', '소음·폭행·가맹 갑질 같은 바로 연결 주제는 classify_issue 결과의 find_help로 이어가세요.', '', footer()];
    const out0 = faqL.length ? { ...r, faq: { asked: true, matched: false } } : r;
    return result({ ...out0, how_to_continue: how, disclaimer: DISCLAIMER }, [...faqL, ...(faqL.length ? [''] : []), ...L].join('\n'));
  }
  if (r.status === 'ask') {
    const note = r.faq && r.changes_branch ? ['※ 이 답에 따라 안내가 달라져요.'] : [];
    return result({ ...r, how_to_continue: how, disclaimer: DISCLAIMER }, [...faqL, ...(faqL.length ? [''] : []), ...renderAsk(r), ...note, '', footer()].join('\n'));
  }
  // advise
  const card = getCard(r.card_id);
  const laws = lawsFor(card, r.mode);
  const sources = [...filterSources(card, r.mode).map((x) => ({ title: x.title, url: x.url })), ...laws.map((l) => ({ title: `조문 원문 ${shortLaw(l.law)} ${l.article}`, url: l.url }))];
  const seen = new Set();
  const helpBlocks = [];
  const relatedIds = [...new Set([...(Array.isArray(args.related_card_ids) ? args.related_card_ids : []), ...(r.auto_related_ids ?? [])])].filter((id) => id !== card.id && getCard(id)).slice(0, 2);
  const also = [];
  [card, ...relatedIds.map(getCard)].forEach((c, idx) => {
    const hs = c.help.filter((id) => !seen.has(id)).map(helpEntry).filter(Boolean).slice(0, 3);
    hs.forEach((h) => seen.add(h.id));
    if (idx) {
      const l = lawsFor(c, r.mode)[0];
      also.push({ card_id: c.id, title: c.title, point: l ? `${shortLaw(l.law)} ${l.article}: ${l.point}` : null });
    }
    if (!hs.length) return;
    helpBlocks.push(`[상담처] ${c.title}${idx ? ' (함께 볼 카드)' : ''}`);
    hs.forEach((h, i) => helpBlocks.push(renderHelpCompact(h, i, r.mode, c.id)));
    helpBlocks.push('');
  });
  const got = Object.values(r.collected).map((x) => x.value).filter(Boolean);
  const L = [`[맞춤 안내] ${r.card_title} · ${r.branch.label}`];
  if (got.length) L.push(`확인한 것: ${got.join(' · ')}`);
  if (r.unknown_slots.length) L.push(`아직 모르는 것: ${r.unknown_slots.join(', ')}`);
  L.push('');
  // v4.4 한눈에 보기(답 맨 위에 그대로 옮길 줄)
  const dl = deadlinesFor(card.id, r.mode, said, today);
  const sig = signalFor(card.id, r.mode, r.collected, dl);
  const todo = (r.counsel?.order?.[0] ?? '').replace(/^오늘[^:]*:\s*/, '');
  const hard = dl.items.filter((x) => !x.soft);
  const ddayItems = (hard.length ? hard : dl.items).slice(0, 2);
  L.push('한눈에 보기 (답 맨 위에 이 줄들을 그대로)');
  L.push(`신호등: ${sig.icon} ${sig.word} — ${sig.reason}`);
  L.push(SIGNAL_NOTE);
  if (todo) L.push(`오늘 할 일 1가지: ${todo}`);
  ddayItems.forEach((x) => L.push(`D-day: ${x.label} ${x.dday}${dl.basis ? ` · 기준 ${dl.basis}` : ''}${x.law ? ` · ${x.law}` : ''}`));
  L.push('');
  const lines = [...r.say.map((x) => x.text), ...r.focus.map((x) => x.text)];
  // v4.5: 지금 프롬프트(8칸 틀)에서도 남도록 신호등은 핵심 첫 줄, D-day·사례는 놓치기 쉬운 것, 판결 원문은 출처에도 넣는다
  const sigLine = `지금 위치(신호등): ${sig.icon} ${sig.word} — ${sig.reason} 결과를 정하는 판단이 아니라, 들은 사실을 법 기준에 맞춰 본 지금 위치예요.`;
  L.push('핵심'); [sigLine, ...lines].forEach((x) => L.push(`- ${x}`)); L.push('');
  if (r.example) { L.push(r.example, ''); }
  L.push('다음 행동');
  r.actions.forEach((x, i) => L.push(`${i + 1}. ${x.text}`));
  const costSrc = [];
  if (r.counsel) {
    L.push('', '고를 수 있는 방법');
    r.counsel.options.forEach((o, i) => {
      const cn = costNote(card.id, o.name, r.mode);
      if (cn) cn.sources.forEach((x) => { if (!costSrc.some((y) => y.url === x.url)) costSrc.push(x); });
      L.push(`${i + 1}. ${o.name}: ${o.how}`, `   좋은 점: ${o.good} / 부담: ${o.burden}${cn ? ` (${cn.cost})` : ''} / 걸리는 시간: ${o.time}${cn?.time ? ` (${cn.time})` : ''}`);
    });
    L.push('', '추천 순서');
    r.counsel.order.forEach((x) => L.push(`- ${x}`));
    L.push('', `바로 쓰는 문장(${r.counsel.draft_kind})`, r.counsel.draft);
    if (r.counsel.draft2) L.push('', `다음 단계에 쓰는 문안(${r.counsel.draft2_kind})`, r.counsel.draft2);
  }
  const csx = casesFor(card.id, r.mode);
  const dsx = disputesFor(card.id, r.mode);
  const missX = [
    ...r.cautions.map((x) => x.text),
    ...ddayItems.map((x) => `D-day: ${x.label} ${x.dday}${dl.basis ? ` (기준 ${dl.basis})` : ''}${x.law ? ` · ${x.law}` : ''}`),
    ...csx.map((c) => `비슷한 실제 사례: ${c.name}, ${c.outcome} 결과는 사건마다 달라요(판결 원문: ${c.url})`),
    ...dsx.slice(0, 2).map((c) => `비슷한 한국소비자원 사례(${c.kind}, 법원 판결 아님): ${c.name}, ${c.outcome} 결과는 사건마다 달라요(원문: ${c.url})`),
  ];
  if (missX.length) { L.push('', '놓치기 쉬운 것'); missX.forEach((x) => L.push(`- ${x}`)); }
  if (dl.items.length) { L.push('', '기한 계산 (말씀하신 날짜 기준)'); dl.items.forEach((x) => L.push(`- ${x.label}: ${x.dday} · ${x.rule}${x.law ? ` (${x.law})` : ''}`)); }
  const cs = casesFor(card.id, r.mode);
  if (cs.length) { L.push('', '비슷한 실제 사례 (판결 원문 링크가 있는 사례, 결과는 사건마다 달라요)'); cs.forEach((c) => L.push(`- ${c.name}: ${c.outcome} 원문: ${c.url}`)); }
  if (dsx.length) { L.push('', '비슷한 한국소비자원 사례 (법원 판결이 아니라 분쟁조정 결정·상담 답변이에요, 참고용)'); dsx.forEach((c) => L.push(`- ${c.name}: ${c.outcome} 원문: ${c.url}`)); }
  if (also.length) { L.push('', '함께 볼 카드'); also.forEach((x) => L.push(`- ${x.title}${x.point ? `: ${x.point}` : ''}`)); }
  const caseSrc = [...csx.map((c) => ({ title: `${c.name} 원문(법제처 국가법령정보센터)`, url: c.url })), ...dsx.map((c) => ({ title: `${c.name} 원문(${c.publisher})`, url: c.url }))];
  const allSrc = [...sources, ...[...costSrc, ...caseSrc].filter((x) => !sources.some((y) => y.url === x.url))];
  L.push('', ...helpBlocks, '출처:', ...allSrc.map((x) => `- ${x.title}: ${x.url}`), VERIFIED_LINE, '', ...(r.counsel ? [`이어서 물을 것: ${r.counsel.next_offer} 상대 역할을 맡아 문자·통화 대응 연습을 하거나, 가진 증거로 무엇이 되고 무엇이 빠졌는지 점검하거나, 방법별 비용·기간을 비교해 드릴 수도 있어요.`, ''] : []), '요약본과 증거 사본을 챙겨 가세요.', '', footer());
  const out = {
    ...r,
    focus: r.focus.map((x) => x.text), say: r.say.map((x) => x.text),
    actions: r.actions.map((x) => x.text), cautions: r.cautions.map((x) => x.text),
    refs: { focus: r.focus.map((x) => x.ref), actions: r.actions.map((x) => x.ref), cautions: r.cautions.map((x) => x.ref) },
    also, helps: card.help.map(helpEntry).filter(Boolean), sources: allSrc,
    summary_call: `build_case_summary(card_id="${card.id}", mode="${r.mode}", answers=[질문 ${card.intake_questions.length}개 순서], incident_summary, related_card_ids)`,
    at_a_glance: { signal: sig, today_one: todo || null, ddays: ddayItems.map((x) => ({ label: x.label, due: x.due, dday: x.dday, law: x.law })) },
    deadlines: dl.items, similar_disputes: dsx.map((c) => ({ kind: c.kind, name: c.name, outcome: c.outcome, url: c.url })),
    similar_cases: cs.map((c) => ({ name: c.name, outcome: c.outcome, url: c.url })), verified_note: VERIFIED_LINE,
    offer_summary: true, bring_with_you: '요약본과 증거 사본을 챙겨 가세요.', party_label: partyLabel(card, r.mode), disclaimer: DISCLAIMER,
  };
  const adviceText = L.join('\n').replace(/\n{3,}/g, '\n\n');
  return result(out, faqL.length ? [...faqL, '', adviceText].join('\n') : adviceText);
}

// ---------- 도구 목록(inputSchema) ----------
export const TOOLS = [
  {
    name: 'classify_issue',
    title: '상황 분류',
    description:
      '영업법사(Yeongeop Beopsa) — 이용자의 말을 읽고 영업법사 안내 카드(C01~C10), 바로 연결할 상담 주제(층간소음·긴급·가맹 갑질), 범위 밖 중 어디에 해당하는지 분류합니다. 긴급 신호(폭행·협박)와 기한 신호도 알려 주고, 고소장 작성·결론·승소 가능성·변호사 추천 요구는 거절 문구와 함께 표시합니다. 결론은 말하지 않습니다. 주민등록번호·계좌번호는 보내지 마세요(자동으로 가려집니다).',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: '이용자가 말한 상황 문장 그대로', minLength: 1, maxLength: 2000 },
        mode: { type: 'string', enum: MODES, description: 'owner = 사장님용, general = 일반인용' },
      },
      required: ['text', 'mode'],
      additionalProperties: false,
    },
    annotations: { title: '상황 분류', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    handler: (a) => classifyIssue(a),
  },
  {
    name: 'get_guide',
    title: '쉬운 안내',
    description:
      '영업법사(Yeongeop Beopsa) — 카드 ID와 입장(owner/general)으로 4칸 고정 안내(① 관련 법 ② 보통의 절차 ③ 놓치기 쉬운 것 ④ 공식 출처 링크)와 상담 전 질문을 돌려줍니다. 법 조문·기한은 이 도구가 준 내용만 사용하세요.',
    inputSchema: {
      type: 'object',
      properties: {
        card_id: { type: 'string', enum: CARD_IDS, description: 'classify_issue가 알려 준 카드 ID' },
        mode: { type: 'string', enum: MODES, description: 'owner = 사장님용, general = 일반인용' },
      },
      required: ['card_id', 'mode'],
      additionalProperties: false,
    },
    annotations: { title: '쉬운 안내', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    handler: (a) => getGuide(a),
  },
  {
    name: 'build_case_summary',
    title: '상담 전 요약본',
    description:
      '영업법사(Yeongeop Beopsa) — 이용자가 답한 내용으로 상담 전 요약본(고정 7칸)을 만듭니다. answers는 get_guide가 알려 준 질문 순서대로 이용자의 답을 적고, 모르면 "모름"이라고 적습니다. 주민등록번호·전화번호·계좌번호·카드번호·이메일은 자동으로 가려집니다. 이 도구는 사실 정리(요약본)만 합니다. 고소장·소장 같은 법원·수사기관 서류는 만들지 않고, 내용증명·증거 목록표·문자 같은 실무 문서는 make_document로 만듭니다.',
    inputSchema: {
      type: 'object',
      properties: {
        card_id: { type: 'string', enum: CARD_IDS },
        mode: { type: 'string', enum: MODES },
        answers: {
          type: 'array',
          items: { type: 'string', maxLength: 600 },
          maxItems: 10,
          description: 'get_guide의 상담 전 질문에 대한 이용자 답변(질문 순서대로). 모르면 "모름".',
        },
        incident_summary: { type: 'string', maxLength: 200, description: '사건 한 줄 요약(선택). 예: 계약 종료 후 보증금 미반환' },
        related_card_ids: { type: 'array', items: { type: 'string', enum: CARD_IDS }, maxItems: 2, description: 'classify_issue가 알려 준 함께 볼 카드 ID(선택). 넣으면 그 카드의 상담처도 요약본 끝에 함께 붙습니다.' },
      },
      required: ['card_id', 'mode', 'answers'],
      additionalProperties: false,
    },
    annotations: { title: '상담 전 요약본', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    handler: (a, env) => buildCaseSummary(a, env),
  },
  {
    name: 'find_help',
    title: '상담처 찾기',
    description:
      '영업법사(Yeongeop Beopsa) — 카드 ID(또는 classify_issue가 알려 준 바로 연결 주제)에 맞는 공공 상담처 1~3곳의 전화·누리집·지원 조건을 돌려줍니다. 특정 변호사나 사무소는 알려 주지 않습니다.',
    inputSchema: {
      type: 'object',
      properties: {
        card_id: { type: 'string', enum: CARD_IDS, description: '카드 ID. 카드가 없는 주제면 topic을 쓰세요.' },
        mode: { type: 'string', enum: MODES },
        topic: { type: 'string', enum: Object.keys(HELP_TOPICS), description: '카드 없이 바로 연결할 때: noise(층간소음), emergency(긴급), franchise(가맹 갑질), other(범위 밖)' },
      },
      required: ['mode'],
      additionalProperties: false,
    },
    annotations: { title: '상담처 찾기', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    handler: (a) => findHelp(a),
  },
  {
    name: 'next_question',
    title: '다음 질문·맞춤 안내',
    description:
      '영업법사(Yeongeop Beopsa) — 여러 번 주고받는 상담용. 지금까지 알아낸 내용(known, facts)을 받아, 아직 모르는 것 중 다음에 물을 질문 1~2개(보기 포함) 또는 모두 모였을 때의 맞춤 안내(갈래·핵심·다음 행동 2~3개·상담처·출처)를 돌려줍니다. 서버는 대화를 저장하지 않고 호출마다 계산합니다. card_id를 모르면 생략하세요(어떤 일인지부터 묻습니다). known 키: issue·issue2(어떤 일인지, card_id가 없을 때), place(환불: 온라인/매장), stage(진행 상황), kind(리뷰 글 종류), hours·attend(주휴수당), when(시기), evidence(증거), amount(금액), reported(신고 여부), goal(원하는 결과), 그 밖 카드는 q1~q5. 값은 이용자의 말이나 보기 글자 그대로, 모르면 "모름". facts에는 이용자가 처음에 길게 말한 문장을 그대로 담으면 이미 말한 것은 다시 묻지 않습니다. 「그냥 다 알려줘」면 fast=true. 질문한 횟수를 asked_turns에 넣으세요. 이용자가 되묻는 도중 내용을 거꾸로 물으면(예: 환불 꼭 해줘야 돼요?) 그 문장을 user_question에 넣으세요: 카드 내용만으로 먼저 답할 자료(2~4문장·출처 한 줄)와 남은 질문 1개를 돌려주고, 카드에 없으면 「그 부분은 132에서 확인해 주세요」를 돌려줍니다.',
    inputSchema: {
      type: 'object',
      properties: {
        card_id: { type: 'string', enum: CARD_IDS, description: 'classify_issue가 알려 준 카드 ID(모르면 생략)' },
        mode: { type: 'string', enum: MODES },
        known: { type: 'object', additionalProperties: { type: 'string', maxLength: 200 }, description: '칸 이름 → 이용자의 답. 예: {"stage":"거절했어요","evidence":"캡처 있어요"}' },
        facts: { type: 'array', items: { type: 'string', maxLength: 300 }, maxItems: 12, description: '이용자가 말한 문장(개인정보 없이). 이미 말한 사실을 다시 묻지 않기 위해 씁니다.' },
        fast: { type: 'boolean', description: '「그냥 다 알려줘」처럼 질문 없이 바로 안내받길 원할 때 true' },
        asked_turns: { type: 'integer', minimum: 0, maximum: 10, description: '지금까지 되묻기 답변을 한 횟수(4번째부터는 질문 대신 안내를 돌려줍니다)' },
        related_card_ids: { type: 'array', items: { type: 'string', enum: CARD_IDS }, maxItems: 2, description: '함께 볼 카드(선택). 상담처에 함께 붙입니다. 안 보내도 서버가 이용자가 한 말에서 다른 카드의 흔적을 찾아 붙입니다.' },
        user_question: { type: 'string', maxLength: 300, description: '이용자가 되묻기 중간에 거꾸로 물은 문장(예: 환불 꼭 해줘야 돼요?). 있으면 카드 내용만으로 한 먼저 답하는 자료(faq)와 남은 질문 1개를 돌려줍니다. 카드에 없는 내용이면 「그 부분은 132에서 확인해 주세요」를 돌려줍니다.' },
      },
      required: ['mode'],
      additionalProperties: false,
    },
    annotations: { title: '다음 질문·맞춤 안내', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    handler: (a, env) => nextQuestionTool(a, env),
  },
  {
    name: 'make_document',
    title: '문서 만들기',
    description:
      '영업법사(Yeongeop Beopsa) — 상담에서 들은 사실(이름·날짜·금액·상품·경위·증거)을 채운 실무 형식 문서를 만듭니다. doc_type: notice(내용증명), summary(상담 요약본: 1372·132·노동청 상담용), evidence(증거 목록표), message(상대에게 보낼 문자·메일), petition(조정·진정 신청서에 옮겨 적을 문안). 카드의 조문·상담처만 쓰고, 모르는 칸은 [ ]로 남겨 「채워 주실 칸」으로 알려 줍니다. 고소장·소장·지급명령 신청서처럼 법원·수사기관에 내는 서류는 만들지 않고(doc_type=complaint 또는 request_text에 그런 요청이 있으면) 거절 문장과 상담 요약본·증거 목록을 돌려줍니다. 결과의 「문서 시작」~「문서 끝」 사이는 사실 칸·날짜 칸([받은 날] 등)·인칭까지 이미 정리된 완성본이므로 한 글자도 고치거나 요약하지 말고 그대로 옮기세요. 고치고 싶으면 facts를 바꿔 다시 부르세요.',
    inputSchema: {
      type: 'object',
      properties: {
        card_id: { type: 'string', enum: CARD_IDS, description: '지금 상담 중인 카드 ID' },
        mode: { type: 'string', enum: MODES },
        doc_type: { type: 'string', enum: DOC_TYPES, description: 'notice, summary, evidence, message, petition, complaint(법원·수사기관 서류 요청 → 거절과 대안)' },
        facts: {
          type: 'object',
          description: '대화에서 들은 사실만. 모르면 비워 두세요(문서에 [ ] 칸으로 남습니다). 주민번호·계좌·전화번호는 넣지 마세요.',
          properties: {
            sender: { type: 'string', maxLength: 60, description: '보내는 사람(이용자) 이름이나 가게 이름' },
            sender_address: { type: 'string', maxLength: 120 },
            recipient: { type: 'string', maxLength: 60, description: '받는 사람(상대) 이름이나 상호' },
            recipient_address: { type: 'string', maxLength: 120 },
            item: { type: 'string', maxLength: 120, description: '대상(상품·계약·근무 등)' },
            amount: { type: 'string', maxLength: 60, description: '금액(이용자 말 그대로)' },
            incident: { type: 'string', maxLength: 200, description: '사건 한 줄' },
            timeline: { type: 'array', maxItems: 12, items: { type: 'object', properties: { date: { type: 'string', maxLength: 40 }, event: { type: 'string', maxLength: 200 } }, additionalProperties: false }, description: '날짜순 경위' },
            evidence: { type: 'array', maxItems: 10, items: { type: 'string', maxLength: 80 }, description: '가진 증거 이름(예: 주문 내역)' },
            demand: { type: 'string', maxLength: 200, description: '요청할 내용(예: 교환으로 정리하고 싶습니다)' },
            deadline: { type: 'string', maxLength: 40, description: '회신 기한(이용자가 정한 날짜)' },
            goal: { type: 'string', maxLength: 200, description: '원하는 해결' },
            date: { type: 'string', maxLength: 40, description: '작성 날짜' },
          },
          additionalProperties: false,
        },
        request_text: { type: 'string', maxLength: 300, description: '이용자의 요청 문장 그대로(법원·수사기관 서류 요청을 가려냅니다)' },
      },
      required: ['card_id', 'mode', 'doc_type'],
      additionalProperties: false,
    },
    annotations: { title: '문서 만들기', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    handler: (a) => makeDocumentTool(a),
  },
];

function makeDocumentTool(args) {
  if (!validMode(args.mode)) return needMode();
  if (!getCard(args.card_id)) return errorResult(`card_id는 ${CARD_IDS.join(', ')} 중 하나여야 해요.`);
  if (args.facts !== undefined && (typeof args.facts !== 'object' || Array.isArray(args.facts) || args.facts === null)) return errorResult('facts는 {칸: 값} 모양이어야 해요.');
  const r = makeDocument(args, { partyLabel, helpEntry });
  if (r.error) return errorResult(r.error);
  const text = [...renderDocument(r), '', footer()].join('\n'); // renderDocument가 blanks를 문서 속 [ ] 칸으로 다시 셉니다
  const { card, ...rest } = r;
  return result({ ...rest, relay_note: '문서 본문(문서 시작~문서 끝)은 고치지 말고 그대로 옮길 것', card_id: card.id, card_title: card.title, docs: (r.docs ?? []).map((d) => ({ type: d.type, name: d.name, text: d.lines.join('\n') })), laws: (r.laws ?? []).map((l) => ({ law: l.law, article: l.article, url: l.url })), disclaimer: DISCLAIMER }, text);
}

export function listTools() {
  return TOOLS.map(({ handler, ...def }) => def);
}

export function callTool(name, args, env) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return null;
  return tool.handler(args && typeof args === 'object' && !Array.isArray(args) ? args : {}, env);
}
