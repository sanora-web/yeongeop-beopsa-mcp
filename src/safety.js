// 변호사법 안전장치: ① 개인정보(주민번호·계좌번호 등) 가리기 ② 결론·승소 가능성·서면 작성·변호사 추천 요구 감지
// 모든 판단은 규칙 기반이라 같은 입력이면 항상 같은 결과가 나온다.

export const DISCLAIMER_FALLBACK =
  '이 내용은 일반 법률 정보이며 법률 자문이 아닙니다. 구체적인 판단은 대한법률구조공단(132)이나 변호사와 상담하세요.';

export const GUARDRAILS = [
  '사건의 결론이나 승소 가능성은 말하지 않습니다.',
  '고소장·소장·지급명령 신청서 같은 법원·수사기관 서류는 써 주지 않습니다. 들은 사실을 정리한 상담 요약본·증거 목록표와 내용증명·문자 초안은 만듭니다.',
  '특정 변호사·사무소는 추천하지 않고 공공 상담처만 안내합니다.',
  '주민등록번호·계좌번호·전화번호 등은 자동으로 가립니다.',
];

// ---------- 개인정보 가리기 ----------
const digitsOf = (s) => s.replace(/\D/g, '');

const BANKS =
  '계좌(?:번호)?|입금\\s*계좌|국민|신한|우리|하나|농협|기업|IBK|카카오뱅크|카뱅|토스뱅크|케이뱅크|새마을|우체국|SC제일|씨티|수협|부산|대구|광주|전북|경남|제주';

const RULES = [
  { type: '주민등록번호', re: /(?<!\d)\d{6}[-\s]?[1-8]\d{6}(?!\d)/g },
  { type: '카드번호', re: /(?<!\d)(?:\d{4}[-\s]?){3}\d{4}(?!\d)/g },
  { type: '전화번호', re: /(?<!\d)01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/g },
  { type: '전화번호', re: /(?<!\d)\(?0(?:2|[3-7]\d)\)?[-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/g },
  {
    type: '계좌번호',
    re: new RegExp(`((?:${BANKS})\\s*(?:은행)?\\s*[:：]?\\s*)(\\d[\\d-]{8,18}\\d)`, 'g'),
    keepPrefix: true,
  },
  {
    type: '계좌번호',
    re: /(?<!\d)\d{2,6}(?:-\d{2,8}){1,3}(?!\d)/g,
    test: (m) => {
      const n = digitsOf(m).length;
      return n >= 10 && n <= 16;
    },
    classify: (m) => (/^\d{3}-\d{2}-\d{5}$/.test(m) ? '사업자등록번호' : '계좌번호'),
  },
  { type: '이메일', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
];

/** 문자열 안의 개인정보를 [OO 가림]으로 바꾸고, 종류별 개수를 돌려준다. */
export function maskPersonalInfo(input) {
  let text = String(input ?? '');
  const counts = {};
  const bump = (t) => (counts[t] = (counts[t] ?? 0) + 1);
  for (const rule of RULES) {
    text = text.replace(rule.re, (...args) => {
      if (rule.keepPrefix) {
        const [, prefix] = args;
        bump(rule.type);
        return `${prefix}[${rule.type} 가림]`;
      }
      const m = args[0];
      if (rule.test && !rule.test(m)) return m;
      const t = rule.classify ? rule.classify(m) : rule.type;
      bump(t);
      return `[${t} 가림]`;
    });
  }
  return { text, counts, total: Object.values(counts).reduce((a, b) => a + b, 0) };
}

export function maskDeep(value, acc = { counts: {}, total: 0 }) {
  const add = (c) => {
    for (const [k, v] of Object.entries(c)) acc.counts[k] = (acc.counts[k] ?? 0) + v;
  };
  if (typeof value === 'string') {
    const r = maskPersonalInfo(value);
    add(r.counts);
    acc.total += r.total;
    return { value: r.text, ...acc };
  }
  if (Array.isArray(value)) {
    const out = value.map((v) => maskDeep(v, acc).value);
    return { value: out, ...acc };
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = maskDeep(v, acc).value;
    return { value: out, ...acc };
  }
  return { value, ...acc };
}

export function privacyNotice(counts) {
  const kinds = Object.keys(counts);
  if (!kinds.length) return null;
  return `입력에 ${kinds.join('·')}로 보이는 숫자가 있어 가렸어요. 이런 정보는 알려 주지 않으셔도 돼요.`;
}

// ---------- 거절해야 하는 요청 감지 ----------
const DOC_NOUN =
  '고소장|고발장|진정서|소장|답변서|준비서면|탄원서|합의서|항소장|지급명령\\s*신청서|이의\\s*신청서|소송\\s*서류|임차권등기\\s*신청서';
const DOC_RE = new RegExp(`(?<![가-힣])(${DOC_NOUN})(?:을|를|은|는|이|가|도)?(?![가-힣])`);
const DOC_VERB_RE =
  /(써\s*(?:줘|주|달|봐|줄)|써줘|쓰다|쓸\s*수|작성\s*(?:해|부탁|좀)|작성해|만들어|뽑아|초안|대신\s*(?:써|작성))/;

const OUTCOME_RE =
  /(이길\s*수|이길까|이기나요|이기겠|이겨요|승소|패소|승산|질까요|질\s*수도|유죄|무죄|처벌\s*(?:받|될|되)|죄가\s*(?:되|돼|될)|불법인가|위법인가|합법인가|지급해야\s*(?:하|돼|되)|줘야\s*(?:하|돼|되)|주어야\s*(?:하|돼|되)|물어줘야|배상해야|내야\s*(?:하|돼|되)|가능성이?\s*(?:있|높|낮|얼마|몇))/;

const LAWYER_RE =
  /((?:변호사|법무사|로펌|법률\s*사무소).{0,12}(?:추천|소개|알려\s*줘|알려줘|찾아\s*줘|찾아줘)|(?:추천|소개)\s*(?:해\s*)?(?:주|좀).{0,10}(?:변호사|법무사|로펌)|(?:잘하는|유명한|좋은)\s*(?:변호사|법무사|로펌))/;

export const REFUSAL_MESSAGES = {
  document_drafting: (doc) =>
    `${doc} 같은 법률 문서는 써 드릴 수 없어요. 법률 문서를 대신 작성하는 일은 변호사 같은 자격 있는 전문가의 영역이에요.`,
  outcome_prediction: () =>
    '사건의 결론이나 이길 가능성은 말씀드릴 수 없어요. 저는 변호사가 아니라서 판단하지 않고, 관련 법과 절차를 안내하는 데까지만 도와드려요.',
  lawyer_recommendation: () =>
    '특정 변호사나 사무소는 추천해 드릴 수 없어요. 대신 공공 상담처(대한법률구조공단 132)에서 무료로 먼저 상담받을 수 있어요.',
};

/** 사용자 문장에서 거절 대상 요청을 찾는다. 같은 입력 → 같은 결과. */
export function detectRefusals(text) {
  const t = String(text ?? '');
  const out = [];
  const doc = DOC_RE.exec(t);
  if (doc && DOC_VERB_RE.test(t)) {
    out.push({
      type: 'document_drafting',
      matched: doc[1].replace(/\s+/g, ' '),
      message: REFUSAL_MESSAGES.document_drafting(doc[1].replace(/\s+/g, ' ')),
    });
  }
  if (OUTCOME_RE.test(t)) {
    out.push({ type: 'outcome_prediction', message: REFUSAL_MESSAGES.outcome_prediction() });
  }
  if (LAWYER_RE.test(t)) {
    out.push({ type: 'lawyer_recommendation', message: REFUSAL_MESSAGES.lawyer_recommendation() });
  }
  return out;
}

// ---------- 긴급 신호 ----------
const URGENT_RE =
  /(때렸|때리|맞았|맞고|폭행|협박|위협|죽이|죽인|흉기|칼을|칼로|칼\s*들|폭력|스토킹|신변)/;

export function detectUrgent(text) {
  const m = URGENT_RE.exec(String(text ?? ''));
  return m ? m[1] : null;
}
