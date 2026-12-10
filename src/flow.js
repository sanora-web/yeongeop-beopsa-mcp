// 다회차 대화용 무상태 규칙 엔진: next_question 도구가 쓴다.
// 대화 상태는 서버에 저장하지 않는다. 호출할 때마다 에이전트가 지금까지 알아낸 내용(known, facts)을 넘기고,
// 서버는 "아직 모르는 것 중 다음에 물을 질문 1~2개" 또는 "맞춤 안내"를 규칙으로만 계산해 돌려준다(난수·시계·저장 없음).
// 갈래·질문·보기는 cards.json의 flow에 있고, 안내 문장은 카드 안의 문장을 가리키는 참조로만 만든다.
import DATA from './cards-data.js';
import { getCard, lawsFor, modeLabel, scoreCards } from './classify.js';
import { maskDeep } from './safety.js';

const MODES = ['owner', 'general'];
const FLOW = DATA.flow ?? null;
const LAW_SHORT = {
  '정보통신망 이용촉진 및 정보보호 등에 관한 법률': '정보통신망법',
  '농수산물의 원산지 표시 등에 관한 법률': '원산지표시법',
  '상가건물 임대차보호법': '상가임대차법',
};
const shortLaw = (n) => LAW_SHORT[n] ?? n;
const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦'];
export const KNOWN_KEYS = ['place', 'stage', 'kind', 'hours', 'attend', 'when', 'evidence', 'amount', 'reported', 'goal', 'issue', 'issue2', 'q1', 'q2', 'q3', 'q4', 'q5'];
const MONEY = /\d[\d,]*(?:\.\d+)?\s*(?:억|천만|백만|만|천)?\s*원/;
const MONEY_ALL = /(?:월세|보증금|시급|월급|차임)?\s*\d[\d,]*(?:\.\d+)?\s*(?:억|천만|백만|만|천)?\s*원/g;
const UNKNOWN_RE = /^(?:모름|몰라요?|몰라|잘모르겠어요|잘모르겠습니다|모르겠어요|모르겠습니다|패스|기억안나요|기억안남|skip)$/;

export const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, '').replace(/[「」『』"'`.,!?~…·()]/g, '');
const pickMode = (x, mode) => (x && typeof x === 'object' && !Array.isArray(x) && ('owner' in x || 'general' in x) ? x[mode] ?? x.owner ?? x.general : x);
const optLabel = (o, mode) => pickMode(o.label, mode);
const optVisible = (o, mode) => !o.modes || o.modes.includes(mode);

// ---------- 보기 맞추기 ----------
// direct=true: 이용자의 짧은 답(「① 거절했어요」「없어요」)을 이 칸의 보기에 맞춘다. false: 이용자가 처음에 길게 쓴 문장(facts)에서 찾는다.
function matchOption(slot, mode, text, direct) {
  const t = norm(text);
  if (!t || !slot.options) return null;
  const opts = slot.options.filter((o) => optVisible(o, mode));
  if (direct) {
    const m = /^([①-⑦])|^(\d)(?:번|[).]|$)/.exec(String(text).trim());
    if (m) {
      const idx = m[1] ? CIRCLED.indexOf(m[1]) : Number(m[2]) - 1;
      if (opts[idx]) return opts[idx];
    }
    for (const o of opts) if (norm(o.id) === t || norm(optLabel(o, mode)) === t) return o;
  }
  for (const o of opts) {
    if (o.re?.some((r) => new RegExp(r).test(t))) return o;
    if (o.kw?.some((k) => t.includes(norm(k)))) return o;
  }
  if (direct) {
    for (const o of opts) {
      const lab = norm(optLabel(o, mode));
      if (lab.length >= 3 && (t.includes(lab) || (t.length >= 3 && lab.includes(t)))) return o;
    }
    for (const o of opts) if (o.ans?.some((k) => t === norm(k) || t.startsWith(norm(k)) || (norm(k).length >= 3 && t.includes(norm(k))))) return o;
  }
  return null;
}

const condOk = (cond, state, mode) => Object.entries(cond ?? {}).every(([k, allowed]) => {
  if (k === 'mode') return pickList(allowed).includes(mode);
  const st = state[k];
  return !!st && st.status !== 'missing' && pickList(allowed).includes(st.option);
});
const pickList = (x) => (Array.isArray(x) ? x : [x]);

function slotsFor(card, mode) {
  const f = FLOW?.cards?.[card.id];
  if (f) return { generic: false, ...f, slots: f.slots.filter((s) => !s.modes || s.modes.includes(mode)) };
  // 흐름 데이터가 없는 카드(C06·C09·C10): 카드의 상담 전 질문을 순서대로 하나씩
  return {
    generic: true,
    slots: card.intake_questions.map((q, i) => ({ id: `q${i + 1}`, ask: q, free: true })),
    tweaks: [],
    branches: [{ id: 'default', when: {}, label: card.title, focus: ['law.0'], actions: ['steps.common.0', 'steps.common.1', 'steps.common.2', 'steps.mode.0', 'steps.mode.1'], cautions: ['miss.0'] }],
  };
}

// ---------- 답 읽기 ----------
function readAnswers(spec, mode, known, facts) {
  const raw = {};
  for (const slot of spec.slots) {
    const v = known[slot.id];
    if (typeof v === 'string' && v.trim()) {
      const t = norm(v);
      if (UNKNOWN_RE.test(t)) { raw[slot.id] = { status: 'unknown', option: 'unknown', value: '모름' }; continue; }
      if (slot.kind === 'amount') { raw[slot.id] = { status: 'answered', option: 'given', value: v.trim().slice(0, 80) }; continue; }
      let o = matchOption(slot, mode, v, true);
      let viaFacts = false;
      if (!o && slot.options) {   // v4.1: 이용자가 길게 쓴 말이 보기에 안 맞으면, 처음에 한 말(facts)에서 찾아 본다
        for (const f of facts) { o = matchOption(slot, mode, f, false); if (o) { viaFacts = true; break; } }
      }
      raw[slot.id] = { status: 'answered', option: o?.id ?? (slot.options ? 'other' : 'given'), value: o ? optLabel(o, mode) : v.trim().slice(0, 120), raw: o ? undefined : v.trim().slice(0, 120), ...(viaFacts ? { from: 'facts' } : {}) };
      continue;
    }
    // facts에서 찾기: 보기에 키워드가 있는 칸과 금액 칸만
    for (const f of facts) {
      if (slot.kind === 'amount') {
        const m = String(f).match(MONEY_ALL);
        if (m) { raw[slot.id] = { status: 'answered', option: 'given', value: [...new Set(m.map((x) => x.replace(/\s+/g, ' ').trim()))].slice(0, 3).join(', '), from: 'facts' }; break; }
        continue;
      }
      if (!slot.options) continue;
      const o = matchOption(slot, mode, f, false);
      if (o) { raw[slot.id] = { status: 'answered', option: o.id, value: optLabel(o, mode), from: 'facts' }; break; }
    }
  }
  // 칸 순서대로 켜진 칸 정하기(앞 칸의 답에 따라 켜지는 칸이 있다)
  const state = {};
  const active = [];
  for (const slot of spec.slots) {
    const on = !slot.if || condOk(slot.if, { ...raw, ...state }, mode);
    const r = raw[slot.id];
    if (on) {
      active.push(slot);
      state[slot.id] = r ?? { status: 'missing' };
    } else if (r) {
      state[slot.id] = { ...r, inactive: true };
    }
  }
  return { state, active };
}

// ---------- 참조 풀기 ----------
// v4.2: 카드 문장을 쉬운 말로 풀어 쓴 것(flow.easy)으로 바꾼다. 못 찾으면 카드 문장 그대로.
const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const EASY_RE = FLOW?.easy && Object.keys(FLOW.easy).length ? new RegExp(Object.keys(FLOW.easy).sort((x, y) => y.length - x.length).map(escRe).join('|'), 'g') : null;
const easyText = (t) => (EASY_RE ? t.replace(EASY_RE, (m) => FLOW.easy[m]) : t);
function resolveRef(card, mode, ref) {
  const r = resolveRefRaw(card, mode, ref);
  return r ? { ...r, text: easyText(r.text) } : r;
}
function resolveRefRaw(card, mode, ref) {
  if (ref === 'persp') { const p = card.perspectives[mode]; return p ? { text: p.summary, ref } : null; }
  const ps = /^persp\.s\.(\d+)$/.exec(ref);
  if (ps) {
    const p = card.perspectives[mode];
    const parts = p ? p.summary.split(/(?<=[다요])\.\s+/) : [];
    const t = parts[Number(ps[1])];
    return t ? { text: /[.!?]$/.test(t) ? t : `${t}.`, ref } : null;
  }
  if (ref === 'persp.last') { const p = card.perspectives[mode]; const parts = p ? p.summary.split(/(?<=[다요])\.\s+/) : []; return parts.length ? { text: parts[parts.length - 1], ref } : null; }
  const m = /^(law|steps\.common|steps\.mode|miss)\.(\d+)$/.exec(ref);
  if (!m) return null;
  const n = Number(m[2]);
  let text;
  if (m[1] === 'law') { const l = lawsFor(card, mode)[n]; text = l ? `${shortLaw(l.law)} ${l.article}: ${l.point}` : undefined; }
  else if (m[1] === 'steps.common') text = card.usual_steps.common[n];
  else if (m[1] === 'steps.mode') text = (card.usual_steps[mode] ?? [])[n];
  else text = card.easy_to_miss[n];
  return text ? { text, ref } : null;
}

function pickBranch(spec, mode, state) {
  return spec.branches.find((b) => (!b.mode || b.mode === mode) && condOk(b.when, state, mode));
}

function compose(card, mode, spec, state, branch) {
  const seen = new Set();
  const take = (refs, out) => {
    for (const r of refs ?? []) {
      const x = resolveRef(card, mode, r);
      if (x && !seen.has(x.text)) { seen.add(x.text); out.push(x); }
    }
  };
  const focus = []; const actions = []; const cautions = [];
  const tweaks = (spec.tweaks ?? []).filter((t) => (!t.mode || t.mode === mode) && condOk(t.when, state, mode));
  // 이용자가 답한 것에 따라 붙는 항목이 먼저
  tweaks.forEach((t) => take(t.actions, actions));
  take(branch.actions, actions);
  tweaks.forEach((t) => take(t.focus, focus));
  take(branch.focus, focus);
  take(branch.focus_mode?.[mode], focus);
  tweaks.forEach((t) => take(t.cautions, cautions));
  take(branch.cautions, cautions);
  const say = (branch.say ?? []).map((s) => ({ text: s.text, ref: s.from }));
  const exs = FLOW?.examples?.[card.id] ?? [];
  // v4.2.1: 이용자가 이미 알려 준 사실과 어긋나는 예시는 쓰지 않는다. absent = 그 칸을 아직 모를 때만, text가 비어 있으면 예시를 빼는 규칙.
  const unknown = (k) => { const st = state[k]; return !st || st.status === 'missing' || st.inactive; };
  const ex = exs.find((e) => (!e.mode || e.mode === mode) && condOk(e.when, state, mode) && (e.absent ?? []).every(unknown));
  return { focus: focus.slice(0, 3), actions: actions.slice(0, 3), cautions: cautions.slice(0, 2), say, ...(ex && ex.text ? { example: ex.text } : {}), ...counselFor(card, mode) };
}

// v5: 상담 의견(고를 수 있는 방법·추천 순서·바로 쓰는 문장). 카드의 절차·상담처 범위 안에서 만든 자료만 쓴다.
export function counselFor(card, mode) {
  const byMode = FLOW?.counsel?.[card.id];
  const c = byMode?.[mode] ?? byMode?.common;
  if (!c) return {};
  return { counsel: {
    options: c.options.map(([name, how, good, burden, time]) => ({ name, how, good, burden, time })),
    order: c.order, draft_kind: c.draft_kind, draft: c.draft, ...(c.draft2 ? { draft2_kind: c.draft2_kind, draft2: c.draft2 } : {}),
    next_offer: '상대가 답이 없거나 거절하면 어떻게 할지도 같이 정리해 드릴까요?',
  } };
}

// ---------- 입구(카드를 아직 못 정함) ----------
function resolveEntry(mode, known, facts) {
  const str = (v) => (typeof v === 'string' ? v : '');
  const find = (spec, key) => {
    for (const t of [str(known[key]), ...facts].filter((x) => norm(x))) {
      const o = matchOption({ options: spec.options }, mode, t, t === known[key]);
      if (o) return o;
    }
    return null;
  };
  const entry = FLOW.entry[mode];
  const o1 = find(entry, 'issue');
  if (!o1) return { pick: { menu: 'entry', question: entry.question, options: entry.options } };
  if (o1.card) return { card_id: o1.card };
  const menu = FLOW.menus[o1.menu][mode];
  const o2 = find(menu, 'issue2');
  if (!o2) return { pick: { menu: o1.menu, question: menu.question, options: menu.options } };
  return { card_id: o2.card };
}

// ---------- v4.1: 이용자의 거꾸로 묻기(FAQ) ----------
const FAQ_MAX = 4;
function sourceExcluded(card, mode) {
  const ex = FLOW?.cards?.[card.id]?.source_filter?.[mode]?.exclude ?? [];
  return (title) => ex.some((x) => title.includes(x));
}
export function filterSources(card, mode) {
  const bad = sourceExcluded(card, mode);
  return card.sources.filter((x) => !bad(x.title));
}
export function faqTopics(card, mode) {
  return (FLOW?.faq?.[card.id] ?? []).filter((f) => f.variants.some((v) => !v.mode || v.mode === mode)).map((f) => f.label);
}
function answerFaq(card, mode, state, qNorm) {
  const list = FLOW?.faq?.[card.id] ?? [];
  const fallback = FLOW?.faq_fallback ?? '그 부분은 132에서 확인해 주세요.';
  const topics = faqTopics(card, mode);
  let best = null;
  for (const f of list) {
    const hits = f.kw.filter((k) => qNorm.includes(norm(k)));
    if (!hits.length) continue;
    const score = hits.length * 100 + hits.reduce((a, k) => a + norm(k).length, 0);
    if (!best || score > best.score) best = { f, score };
  }
  if (!best) return { matched: false, fallback, topics };
  const variant = best.f.variants.find((v) => (!v.mode || v.mode === mode) && condOk(v.when, state, mode));
  if (!variant) return { matched: false, fallback, topics };
  const answer = [];
  const seen = new Set();
  for (const r of variant.refs) {
    const x = resolveRef(card, mode, r);
    if (x && !seen.has(x.text)) { seen.add(x.text); answer.push(x); }
  }
  for (const t of variant.say ?? []) answer.push({ text: t, ref: 'say' });
  if (!answer.length) return { matched: false, fallback, topics };
  const lawIdx = variant.refs.map((r) => /^law\.(\d+)$/.exec(r)).find(Boolean);
  let source;
  if (lawIdx) {
    const l = lawsFor(card, mode)[Number(lawIdx[1])];
    if (l) source = { title: `조문 원문 ${shortLaw(l.law)} ${l.article}`, url: l.url };
  }
  if (!source) { const fs = filterSources(card, mode); const c = fs[variant.src ?? 0] ?? fs[0]; if (c) source = { title: c.title, url: c.url }; }
  const intro = best.f.intro || `${best.f.label}는 법에 이렇게 안내돼 있어요.`;
  return { matched: true, id: best.f.id, label: best.f.label, intro, answer: answer.slice(0, FAQ_MAX), source: source ?? null, topics };
}

// 다른 카드의 흔적(함께 볼 카드)을 이용자가 한 말에서 스스로 찾는다
const AUTO_RELATED_MIN = 2;
function findRelated(card, mode, texts) {
  const joined = texts.filter(Boolean).join(' ');
  if (!joined.trim()) return [];
  return scoreCards(joined)
    .filter((x) => x.id !== card.id && x.score >= AUTO_RELATED_MIN && getCard(x.id)?.modes.includes(mode))
    .slice(0, 2).map((x) => x.id);
}

function branchSlots(spec) {
  const set = new Set();
  for (const b of [...(spec.branches ?? []), ...(spec.tweaks ?? [])]) for (const k of Object.keys(b.when ?? {})) if (k !== 'mode') set.add(k);
  return set;
}

// ---------- 본체 ----------
export function nextQuestion(args) {
  if (!FLOW) return { error: 'flow 데이터가 없어요.' };
  const mode = args.mode;
  const m = maskDeep({ known: args.known ?? {}, facts: args.facts ?? [] });
  const known = m.value.known && typeof m.value.known === 'object' && !Array.isArray(m.value.known) ? m.value.known : {};
  const facts0 = (Array.isArray(m.value.facts) ? m.value.facts : []).filter((x) => typeof x === 'string').slice(0, 12).map((x) => x.slice(0, 300));
  const uqRaw = typeof args.user_question === 'string' ? args.user_question.trim().slice(0, 300) : '';
  const uq = uqRaw ? String(maskDeep({ q: uqRaw }).value.q ?? '') : '';
  const facts = uq ? [...facts0, uq] : facts0;   // 질문 속 말(「퇴사하면」 등)도 칸을 정하는 단서로 쓴다
  const ignoredKeys = Object.keys(known).filter((k) => !KNOWN_KEYS.includes(k));

  let cardId = args.card_id;
  let resolvedFrom = null;
  if (!cardId) {
    const e = resolveEntry(mode, known, facts);
    if (e.pick) return { status: 'pick_issue', mode, menu: e.pick.menu, ask: [{ slot: 'issue', question: e.pick.question, options: e.pick.options.map((o, i) => ({ n: CIRCLED[i], id: o.id, label: o.label })), free: false }], masked: m.counts, ignored_keys: ignoredKeys };
    cardId = e.card_id; resolvedFrom = 'issue';
  }
  const card = getCard(cardId);
  if (!card) return { error: `card_id는 ${DATA.cards.map((c) => c.id).join(', ')} 중 하나여야 해요.` };
  if (!card.modes.includes(mode)) return { status: 'mode_not_supported', card_id: card.id, mode, available_modes: card.modes };

  const spec = slotsFor(card, mode);
  const { state, active } = readAnswers(spec, mode, known, facts);
  let faq = null;
  if (uq) {
    const before = readAnswers(spec, mode, known, facts0).state;
    const inferred = active.filter((sl) => state[sl.id].status !== 'missing' && before[sl.id]?.status === 'missing' && sl.options)
      .map((sl) => ({ slot: sl.id, label: state[sl.id].value }));
    faq = { asked: true, ...answerFaq(card, mode, state, norm(uq)), inferred };
  }
  const missing = active.filter((s) => state[s.id].status === 'missing');
  const answered = active.filter((s) => state[s.id].status !== 'missing');
  const turns = Number.isInteger(args.asked_turns) ? args.asked_turns : 0;
  const cap = FLOW.turn_cap ?? 4;
  const reason = args.fast === true ? 'fast' : turns >= cap ? 'turn_cap' : missing.length === 0 ? 'complete' : null;

  const base = {
    card_id: card.id, card_title: card.title, mode, mode_label: modeLabel(card, mode), resolved_card_from: resolvedFrom,
    generic: spec.generic, masked: m.counts, ignored_keys: ignoredKeys,
    collected: Object.fromEntries(active.filter((s) => state[s.id].status !== 'missing').map((s) => [s.id, { value: state[s.id].value, option: state[s.id].option }])),
  };

  if (!reason) {
    const asks = missing.slice(0, FLOW.per_turn_questions_max ?? 2).map((s) => ({
      slot: s.id,
      question: pickMode(s.ask, mode),
      options: (s.options ?? []).filter((o) => optVisible(o, mode)).map((o, i) => ({ n: CIRCLED[i], id: o.id, label: optLabel(o, mode) })),
      free: !!s.free || !s.options,
      example: s.example ?? null,
    }));
    if (faq) {   // 질문에 먼저 답하는 턴은 되묻기를 1개만 한다
      const only = asks.slice(0, 1);
      const bs = branchSlots(spec);
      return { ...base, status: 'ask', ask: only, progress: { answered: answered.length, remaining: missing.length }, asked_turns: turns, faq, changes_branch: bs.has(only[0]?.slot) };
    }
    return { ...base, status: 'ask', ask: asks, progress: { answered: answered.length, remaining: missing.length }, asked_turns: turns };
  }

  const branch = pickBranch(spec, mode, state);
  const adv = compose(card, mode, spec, state, branch);
  return {
    ...base, status: 'advise', reason,
    branch: { id: branch.id, label: branch.label },
    unknown_slots: missing.map((s) => s.id),
    ...adv,
    progress: { answered: answered.length, remaining: missing.length },
    auto_related_ids: findRelated(card, mode, [...facts, ...Object.values(known).filter((x) => typeof x === 'string')]),
    ...(faq ? { faq } : {}),
  };
}

// 시험·점검용: 데이터 점검에 쓰는 내부 함수
export const _internals = { answerFaq, findRelated, branchSlots, slotsFor, readAnswers, resolveRef, pickBranch, compose, matchOption, FLOW };
