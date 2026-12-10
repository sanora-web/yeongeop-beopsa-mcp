// v4.4 차별 기능 5가지 + 한눈에 보기(신호등·오늘 할 일·D-day·비슷한 실제 사례·출처 확인됨)
// 사례 번호·링크·요금·기간은 2026-12-10 공식 원문(국가법령정보센터·우정사업본부·한국부동산원·찾기쉬운 생활법령)을
// 직접 열어 확인한 것만 넣었다(../cases/verified.md). 확인 못 한 숫자는 「확인 필요」로 둔다.
import { norm } from './flow.js';

const LAW = (nm, jo) => `https://www.law.go.kr/lsLinkProc.do?joNo=${jo}&lsNm=${encodeURIComponent(nm).replace(/%20/g, '+')}&mode=11`;
const PREC = (no) => `https://www.law.go.kr/판례/(${no})`;

// ---------- 1) 비슷한 실제 사례 (판례) ----------
export const CASES = {
  C01: [
    { modes: ['owner'], no: '2013다80481', name: '대법원 2014. 2. 13. 선고 2013다80481 판결', outcome: '상가 월세 인상 상한(상가건물 임대차보호법 제11조)은 계약 중 한쪽이 올려 달라고 청구할 때 적용되고, 계약이 끝난 뒤 재계약하거나 서로 합의해 올린 경우에는 적용되지 않는다고 봤어요.' },
    { modes: ['general'], no: '2002다23482', name: '대법원 2002. 6. 28. 선고 2002다23482 판결', outcome: '주택 월세 인상 상한(주택임대차보호법 제7조)도 계약이 끝난 뒤 재계약하거나 서로 합의해 올린 경우에는 적용되지 않는다고 봤어요.' },
    { modes: ['general'], no: '2022다279795', name: '대법원 2023. 12. 7. 선고 2022다279795 판결', outcome: '집주인이 「직접 들어와 살겠다」며 갱신을 거절했다면, 실제로 살려는 사정은 집주인이 증명해야 한다고 봤어요.' },
  ],
  C02: [
    { no: '77다1241', name: '대법원 1977. 9. 28. 선고 77다1241 전원합의체 판결', outcome: '계약이 끝나면 세입자가 집(가게)을 비워 주는 일과 집주인이 보증금(밀린 월세 등을 뺀 나머지)을 돌려주는 일은 서로 맞물려 함께 이행할 관계(동시이행)라고 봤어요.' },
    { modes: ['owner'], no: '2017다225312,225329', name: '대법원 2019. 5. 16. 선고 2017다225312, 225329 판결', outcome: '전체 임대 기간이 당시 법의 5년을 넘어 더 이상 갱신을 요구할 수 없는 상가 임차인에게도 임대인의 권리금 회수기회 보호 의무가 있다고 봤어요.' },
    { modes: ['owner'], no: '2018다284226', name: '대법원 2019. 7. 4. 선고 2018다284226 판결', outcome: '임대인이 새 임차인과 계약할 뜻이 없다고 분명히 밝혔다면, 임차인이 실제로 새 임차인을 데려오지 않았어도 권리금 회수 방해를 이유로 손해배상을 청구할 수 있다고 봤어요.' },
  ],
  C04: [
    { no: '2021다246545', name: '대법원 2024. 7. 25. 선고 2021다246545 판결', outcome: '주휴수당도 사용자가 최저임금 이상으로 줘야 하는 임금에 들어간다고 봤어요.' },
  ],
  C05: [
    { no: '2007도1539', name: '대법원 2007. 6. 28. 선고 2007도1539 판결', outcome: '임금·퇴직금을 줄 의무가 있는지 다툴 만한 근거가 있었다면, 14일 안에 주지 않았다는 것만으로 금품 청산 위반의 고의를 단정하기 어렵다고 봤어요. 그래서 줄 돈이 얼마인지 기록으로 분명히 해 두는 것이 중요해요.' },
  ],
  C06: [
    { no: '2019다271012', name: '대법원 2020. 2. 13. 선고 2019다271012 판결', outcome: '숙박료·음식료 채권은 월 단위로 정산하기로 했어도 소멸시효가 1년(민법 제164조 제1호)이라고 봤어요. 식당 외상값처럼 음식료 성격이면 오래 두지 않는 것이 좋아요.' },
    { no: '95다39854', name: '대법원 1996. 1. 23. 선고 95다39854 판결', outcome: '3년 시효가 적용되는 「상인이 판매한 상품의 대가」(민법 제163조 제6호)는 상품을 판 대금 그 자체를 말한다고 봤어요.' },
  ],
  C07: [
    { no: '2012도10392', name: '대법원 2012. 11. 29. 선고 2012도10392 판결', outcome: '산후조리원을 실제 이용한 손님이 겪은 일을 바탕으로 쓴 후기는 다소 과장된 표현이 있어도 비방할 목적을 인정하기 어렵다며, 유죄로 본 원심을 다시 판단하게 했어요.' },
  ],
  C08: [
    { no: '2018다214746', name: '대법원 2023. 6. 15. 선고 2018다214746 판결', outcome: '청약철회를 막는 사유가 있는지, 그 사유를 소비자에게 제대로 알렸는지는 사업자가 증명해야 한다고 봤어요.' },
  ],
  C09: [
    { modes: ['owner'], no: '2013도14586', name: '대법원 2014. 1. 29. 선고 2013도14586 판결', outcome: '원산지 칸에 국내산이라고 바르게 적었어도, 다른 유명 산지 이름이 찍힌 포장재를 쓰면 원산지를 혼동하게 할 우려가 있는 표시라고 봤어요.' },
  ],
};
// v4.6: 법원 판례가 아닌 한국소비자원 분쟁조정 결정·피해구제·상담 사례. 원문 페이지를 직접 열어 사건 내용과 결과를 확인한 것만 둔다(2026-12-10).
// 법적 구속력이 있는 판결이 아니라 참고 사례이므로 따로 보여 준다.
export const DISPUTES = {
  C08: [
    { modes: ['general'], kind: '분쟁조정 결정', publisher: '한국소비자원 분쟁조정결정사례', url: 'https://www.kca.go.kr/odr/bj/br/osBjDecisionExamDetW.do?brdId=00000007&dataStts=Y&seq=1001255830',
      name: '한국소비자원 분쟁조정 결정 「의류 청약철회에 따른 구입가 환급 요구」(2012. 7. 30. 게시)',
      outcome: '쇼핑몰이 「시즌 오픈 제품이라 반품 불가」라고 알렸어도, 소비자에게 불리한 약정은 효력이 없다고 보고(전자상거래법 제35조) 왕복 택배비 5,000원을 뺀 140,000원과 지연배상금을 돌려주라고 결정했어요.' },
    { modes: ['general'], kind: '피해구제 사례(상담 답변)', publisher: '소비자24(한국소비자원)', url: 'https://www.consumer.go.kr/user/ftc/consumer/dmgerlifcase/115/selectDmgeRlifCaseView.do?dmgeRlifCaseSn=4054',
      name: '소비자24 피해구제 사례 「반품, 교환이 불가하다고 사전 고지한 인터넷쇼핑몰에서 구입한 의류의 환급 거절」',
      outcome: '인터넷쇼핑몰에서 산 옷은 받은 날부터 7일 안에 청약철회를 할 수 있다고 안내했어요. 다만 사이즈·디자인이 마음에 안 드는 경우 왕복 반품비는 구매자가 내야 한다고 했어요.' },
    { modes: ['general'], kind: '상담 사례', publisher: '소비자24(1372 소비자상담센터)', url: 'https://www.consumer.go.kr/user/ftc/consumer/cnsltcase/114/selectCnsltCaseView.do?prgnCnsltCaseSn=53320',
      name: '소비자24 상담 사례 「전자상거래 계약 청약철회 요구」(세일품목 환급 불가 고지)',
      outcome: '「세일품목은 환급 불가」라고 미리 알렸다는 이유만으로는 소비자의 청약철회를 거부할 수 없고, 반송 비용은 소비자가 부담한다고 답했어요.' },
  ],
};
export function disputesFor(cardId, mode) {
  return (DISPUTES[cardId] ?? []).filter((c) => !c.modes || c.modes.includes(mode)).slice(0, 3);
}
export function casesFor(cardId, mode) {
  return (CASES[cardId] ?? []).filter((c) => !c.modes || c.modes.includes(mode)).slice(0, 3).map((c) => ({ ...c, url: PREC(c.no) }));
}

// ---------- 5) 방법별 비용·시간 (공식 수치만) ----------
const SRC = {
  post: { title: '우편수수료(우정사업본부)', url: 'https://www.koreapost.go.kr/kpost/subIndex/198.do?pSiteIdx=125' },
  stamp: { title: '조문 원문 민사소송 등 인지법 제2조·제7조', url: LAW('민사소송 등 인지법', '000700') },
  serve: { title: '인지액 및 송달료(찾기쉬운 생활법령정보)', url: 'https://www.easylaw.go.kr/CSP/CnpClsMain.laf?popMenu=ov&csmSeq=568&ccfNo=2&cciNo=4&cnpClsNo=3' },
  objection: { title: '조문 원문 민사소송법 제470조', url: LAW('민사소송법', '047000') },
  kca58: { title: '조문 원문 소비자기본법 제58조', url: LAW('소비자기본법', '005800') },
  kca66: { title: '조문 원문 소비자기본법 제66조', url: LAW('소비자기본법', '006600') },
  hl23: { title: '조문 원문 주택임대차보호법 제23조', url: LAW('주택임대차보호법', '002300') },
  cl21: { title: '조문 원문 상가건물 임대차보호법 제21조', url: LAW('상가건물 임대차보호법', '002100') },
  hlfee: { title: '임대차분쟁조정위원회 수수료(한국부동산원)', url: 'https://www.reb.or.kr/reb/cm/cntnts/cntntsView.do?cntntsId=1480' },
  moel: { title: '근로감독관 집무규정 제42조(고용노동부 훈령)', url: 'https://www.law.go.kr/행정규칙/근로감독관집무규정' },
};
const COST = {
  text: { name: '문자·메시지로 요청', cost: '0원', time: '오늘 바로 보낼 수 있어요. 상대 답을 기다리는 만큼 걸려요', src: [] },
  notice: { name: '내용증명 우편', cost: '1장 기준 내용증명 수수료 1,300원 + 등기 수수료 2,400원 + 우편요금(장수가 늘면 1장마다 650원 더해짐). 보통 4천 원대예요', time: '우체국이나 인터넷우체국에서 바로 보낼 수 있어요', src: ['post'] },
  kca: { name: '1372 상담 → 한국소비자원 피해구제·분쟁조정', cost: '확인 필요(1372에 물어보세요)', time: '피해구제는 신청일부터 30일 안에 합의가 안 되면 분쟁조정으로 넘어가고(소비자기본법 제58조, 연장 최대 60일), 분쟁조정은 신청일부터 30일 안에 마치는 것이 원칙이에요(제66조, 연장 가능)', src: ['kca58', 'kca66'] },
  hl: { name: '임대차분쟁조정위원회 조정', cost: '조정 목적의 값에 따라 1만~10만 원(1억 원 미만이면 1만 원, 소액임차인 등은 면제될 수 있음)', time: '신청일부터 60일 안에 마치는 것이 원칙이에요(30일 연장 가능)', src: ['hlfee', 'hl23'] },
  hl_owner: { name: '상가건물임대차분쟁조정위원회 조정', cost: '조정 목적의 값에 따라 1만~10만 원(1억 원 미만이면 1만 원)', time: '신청일부터 60일 안에 마치는 것이 원칙이에요(상가건물 임대차보호법 제21조가 조정위원회 처리기간 규정을 준용, 30일 연장 가능)', src: ['hlfee', 'cl21'] },
  moel: { name: '고용노동부 진정', cost: '확인 필요(1350에 물어보세요)', time: '진정 같은 신고 사건은 접수일부터 25일 안에 처리하는 것이 원칙이에요(근로감독관 집무규정 제42조, 따로 기간을 정하면 달라짐)', src: ['moel'] },
  klac: { name: '132 대한법률구조공단 상담', cost: '법률상담은 무료예요(요건이 맞으면 소송 지원)', time: '예약 일정에 따라 달라요', src: [] },
  order: { name: '지급명령(법원, 서류는 직접 쓰거나 전문가와)', cost: '인지액은 소송 인지액의 10분의 1(최소 1,000원) + 송달료(당사자 수 × 6회분, 1회분 5,640원 · 2026. 7. 1. 기준)', time: '상대가 지급명령을 받은 날부터 2주 안에 이의하지 않으면 확정판결과 같은 효력이 생겨요. 이의하면 소송으로 넘어가요(민사소송법 제470조·제474조)', src: ['stamp', 'serve', 'objection'] },
  small: { name: '소액사건 재판(3,000만 원 이하)', cost: '인지액은 청구 금액에 따라(1천만 원 미만이면 금액의 1만분의 50) + 송달료(당사자 수 × 10회분)', time: '재판 일정에 따라 달라요', src: ['stamp', 'serve'] },
  platform: { name: '플랫폼 권리침해 신고', cost: '0원', time: '신고는 바로, 임시조치(글 가림)는 30일 이내예요(정보통신망법 제44조의2)', src: [] },
};
const COST_BY_CARD = {
  C01: ['text', 'notice', 'hl', 'klac'], C02: ['text', 'notice', 'hl', 'klac'], C03: ['text', 'moel'], C04: ['text', 'moel'],
  C05: { owner: ['text'], general: ['text', 'moel', 'klac'] }, C06: ['text', 'notice', 'order', 'small', 'klac'], C07: ['platform', 'klac'],
  C08: ['text', 'notice', 'kca', 'klac'], C09: [], C10: ['kca'],
};
// 금액(원)을 알면 인지액을 계산한다(민사소송 등 인지법 제2조·제7조)
function stampOf(won) {
  let s;
  if (won < 1e7) s = won * 50 / 10000; else if (won < 1e8) s = won * 45 / 10000 + 5000; else if (won < 1e9) s = won * 40 / 10000 + 55000; else s = won * 35 / 10000 + 555000;
  const fix = (x) => (x < 1000 ? 1000 : Math.floor(x / 100) * 100);
  return { suit: fix(s), order: fix(s / 10) };
}
export function parseWon(text) {
  const m = /(\d[\d,]*(?:\.\d+)?)\s*(억|천만|백만|만|천)?\s*원/.exec(String(text ?? ''));
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ''));
  const mul = { 억: 1e8, 천만: 1e7, 백만: 1e6, 만: 1e4, 천: 1e3 }[m[2]] ?? 1;
  const v = Math.round(n * mul);
  return v > 0 && v < 1e11 ? v : null;
}
const fmt = (n) => n.toLocaleString('en-US');
export function costsFor(cardId, mode, texts = []) {
  const k = COST_BY_CARD[cardId];
  const keys = Array.isArray(k) ? k : (k?.[mode] ?? []);
  const won = texts.map(parseWon).find(Boolean) ?? null;
  return keys.map((key0) => {
    const key = key0 === 'hl' && mode === 'owner' ? 'hl_owner' : key0;
    const c = { key, ...COST[key], sources: COST[key].src.map((s) => SRC[s]) };
    if (won && (key === 'order' || key === 'small')) {
      const st = stampOf(won);
      const serve = (key === 'order' ? 6 : 10) * 5640 * 2;
      c.example = `말씀하신 ${fmt(won)}원이면 인지액 ${fmt(key === 'order' ? st.order : st.suit)}원, 송달료는 두 사람(나·상대) 기준 ${fmt(serve)}원이에요`;
    }
    return c;
  });
}
// 맞춤 안내의 「고를 수 있는 방법」 줄에 붙일 비용 한 마디(카드 방법 이름 → 비용 키)
const OPT_COST = [
  [/조정/, (id) => (id === 'C08' ? 'kca' : ['C01', 'C02'].includes(id) ? 'hl' : null)],
  [/1372/, () => 'kca'], [/진정/, () => 'moel'], [/132/, () => 'klac'],
  [/직접|기록이 남게|요청|협의|정리/, () => 'text'], [/플랫폼/, () => 'platform'],
];
const SHORT = {
  text: { cost: '비용 0원' },
  kca: { cost: '신청 비용은 1372에 확인', time: '분쟁조정은 신청일부터 30일 안에 마치는 것이 원칙(소비자기본법 제66조)', src: ['kca66'] },
  hl: { cost: '수수료 1만~10만 원(1억 원 미만 1만 원, 면제 대상 있음)', time: '신청일부터 60일 안에 마치는 것이 원칙(주택임대차보호법 제23조)', src: ['hlfee', 'hl23'] },
  hl_owner: { cost: '수수료 1만~10만 원(1억 원 미만 1만 원)', time: '신청일부터 60일 안에 마치는 것이 원칙(상가건물 임대차보호법 제21조 준용)', src: ['hlfee', 'cl21'] },
  moel: { cost: '신청 비용은 1350에 확인', time: '접수일부터 25일 안에 처리하는 것이 원칙(근로감독관 집무규정 제42조)', src: ['moel'] },
  klac: { cost: '법률상담 무료' },
  platform: { cost: '비용 0원' },
};
export function costNote(cardId, optName, mode) {
  for (const [re, f] of OPT_COST) if (re.test(optName)) { let k = f(cardId); if (k === 'hl' && mode === 'owner') k = 'hl_owner'; if (k && SHORT[k]) return { key: k, ...SHORT[k], sources: (SHORT[k].src ?? []).map((x) => SRC[x]) }; }
  return null;
}

// ---------- 2) 기한 자동 계산 ----------
const DAY = 86400000;
const toUTC = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const addDays = (s, n) => iso(toUTC(s) + n * DAY);
const addMonths = (s, n) => { const [y, m, d] = s.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); t.setUTCDate(Math.min(d, last)); return iso(t.getTime()); };
const addYears = (s, n) => addMonths(s, 12 * n);
const kday = (s) => { const [y, m, d] = s.split('-').map(Number); return `${y}년 ${m}월 ${d}일`; };
const diff = (a, b) => Math.round((toUTC(b) - toUTC(a)) / DAY);
const NUMK = { 한: 1, 하루: 1, 두: 2, 이틀: 2, 세: 3, 사흘: 3, 네: 4, 나흘: 4, 다섯: 5, 여섯: 6, 일곱: 7, 열: 10, 보름: 15 };

const EVENT_WORDS = [
  ['quit', /(그만[두뒀둔]|퇴사|퇴직|관[두뒀둔]|그만 ?둔|마지막 ?근무)/],
  ['received', /(받[은았]|수령|배송 ?완료|도착|배달)/],
  ['expiry', /(만료|만기|계약이? ?끝|계약 ?종료|끝나|나가기로)/],
  ['notice_deadline', /(회신 ?기한|답장 ?기한|까지 ?답)/],
  ['post', /(리뷰|후기|댓글|글이? ?올라|게시)/],
  ['temp', /(임시 ?조치)/],
  ['lent', /(빌려 ?[준줬]|외상|갚기로)/],
];
// 문장 하나에서 (사건, 날짜) 찾기. 날짜가 여러 개면 가장 가까운 사건 낱말과 묶는다.
function datesIn(sentence, today) {
  const s = String(sentence ?? '');
  const ty = Number(today.slice(0, 4));
  const found = [];
  const push = (date, idx, approx, raw) => found.push({ date, idx, approx, raw });
  let m;
  const reAbs = /(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?/g;
  while ((m = reAbs.exec(s))) push(`${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`, m.index, false, m[0]);
  const reMD = /(?<![\d.\-/년])(\d{1,2})\s*월\s*(\d{1,2})\s*일/g;
  while ((m = reMD.exec(s))) {
    if (found.some((f) => m.index >= f.idx && m.index < f.idx + f.raw.length)) continue;
    let y = ty; const cand = `${y}-${String(m[1]).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`;
    // 연도가 없으면 오늘에서 가까운 쪽(앞뒤 6개월)으로 본다
    if (diff(today, cand) > 183) y -= 1; else if (diff(cand, today) > 183) y += 1;
    push(`${y}-${String(m[1]).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`, m.index, false, m[0]);
  }
  const reRel = /(\d+|한|두|세|네|다섯|여섯|일곱|열|하루|이틀|사흘|나흘|보름)\s*(일|주|주일|달|개월|년)?\s*(?:째|정도|쯤|가량)?\s*(?:이|가|이나|넘게)?\s*(전|됐|되었|지났|지나|넘었|남았|남|뒤|후)/g;
  while ((m = reRel.exec(s))) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUMK[m[1]];
    if (!n || n > 400) continue;
    const unit = m[2] ?? (['하루', '이틀', '사흘', '나흘', '보름'].includes(m[1]) ? '일' : null);
    if (!unit) continue;
    const future = /^(남|뒤|후)/.test(m[3]);
    const sign = future ? 1 : -1;
    let date;
    if (unit === '일') date = addDays(today, sign * n);
    else if (unit === '주' || unit === '주일') date = addDays(today, sign * 7 * n);
    else if (unit === '달' || unit === '개월') date = addMonths(today, sign * n);
    else date = addYears(today, sign * n);
    push(date, m.index, unit !== '일', `${m[1]}${m[2] ?? ''} ${future ? '뒤' : '전'}`);
  }
  if (/어제/.test(s)) push(addDays(today, -1), s.indexOf('어제'), false, '어제');
  if (/그저께|그제/.test(s)) push(addDays(today, -2), s.search(/그저께|그제/), false, '그저께');
  if (/오늘/.test(s) && !found.length) push(today, s.indexOf('오늘'), false, '오늘');
  const out = [];
  for (const f of found) {
    let best = null;
    for (const [ev, re] of EVENT_WORDS) {
      const g = new RegExp(re.source, 'g'); let x;
      while ((x = g.exec(s))) { const d = Math.abs(x.index - f.idx); if (!best || d < best.d) best = { ev, d }; }
    }
    if (best && best.d <= 25) out.push({ event: best.ev, date: f.date, approx: f.approx, raw: f.raw.trim() });
  }
  return out;
}
export function findDates(texts, today) {
  const seen = new Map();
  for (const t of texts.filter((x) => typeof x === 'string')) for (const d of datesIn(t, today)) if (!seen.has(d.event)) seen.set(d.event, d);
  return Object.fromEntries(seen);
}
const DD = (today, due) => { const n = diff(today, due); return n > 0 ? `D-${n} (${kday(due)}까지 ${n}일 남음)` : n === 0 ? `D-day (오늘 ${kday(due)}이 기한)` : `기한 지남 (${kday(due)}, ${-n}일 지남)`; };
const base = (d) => `${kday(d.date)}${d.approx ? ` 무렵(「${d.raw}」 기준 어림)` : ''}`;
const START = (today, d) => { const n = diff(today, d); return n > 0 ? `${n}일 뒤 시작 (${kday(d)}부터)` : `이미 시작됨 (${kday(d)}부터)`; };
export function deadlinesFor(cardId, mode, texts, today) {
  const ev = findDates(texts, today);
  const L = [];
  const basisOf = { C05: ev.quit && `퇴직일 ${base(ev.quit)}`, C08: ev.received && `받은 날 ${base(ev.received)}`, C01: ev.expiry && `만료일 ${base(ev.expiry)}`, C02: ev.expiry && `종료일 ${base(ev.expiry)}`, C07: ev.temp && `임시조치일 ${base(ev.temp)}` };
  const basis = basisOf[cardId] || null;
  const add = (label, due, rule, law, url, extra = {}) => L.push({ label, due, dday: extra.start ? START(today, due) : DD(today, due), passed: !extra.start && diff(today, due) < 0, rule, law, url, ...extra });
  if (cardId === 'C05' && ev.quit) {
    add('임금·퇴직 정산 기한(퇴직 뒤 14일)', addDays(ev.quit.date, 14), '퇴직하면 14일 안에 임금 등 모든 금품을 지급(특별한 사정이 있으면 합의로 연장 가능)', '근로기준법 제36조', LAW('근로기준법', '003600'));
    add('임금채권 시효(3년)', addYears(ev.quit.date, 3), '임금채권은 3년간 행사하지 않으면 시효로 소멸. 퇴직일로 센 날짜이고, 각 월급날이 더 빠르면 그날부터 셉니다', '근로기준법 제49조', LAW('근로기준법', '004900'), { soft: true });
  }
  if (cardId === 'C08' && ev.received) {
    add('청약철회 기간(받은 날부터 7일)', addDays(ev.received.date, 7), '통신판매로 산 물건은 받은 날부터 7일 안에 청약철회 가능(제한 사유 있으면 예외)', '전자상거래법 제17조 제1항', LAW('전자상거래 등에서의 소비자보호에 관한 법률', '001700'));
    add('물건이 광고·계약과 다를 때(받은 날부터 3개월)', addMonths(ev.received.date, 3), '표시·광고와 다르면 받은 날부터 3개월, 그 사실을 안 날부터 30일 안', '전자상거래법 제17조 제3항', LAW('전자상거래 등에서의 소비자보호에 관한 법률', '001700'), { soft: true });
  }
  if (cardId === 'C01' && ev.expiry) {
    const ex = ev.expiry.date;
    if (mode === 'owner') {
      add('상가 갱신 요구 기간(만료 6개월 전부터)', addMonths(ex, -6), '만료 6개월 전부터 1개월 전까지 갱신 요구', '상가건물 임대차보호법 제10조', LAW('상가건물 임대차보호법', '001000'), { soft: true, start: true });
      add('상가 갱신 요구 마감(만료 1개월 전)', addMonths(ex, -1), '이 날까지 기록이 남는 방법으로 갱신 뜻을 전해요', '상가건물 임대차보호법 제10조', LAW('상가건물 임대차보호법', '001000'));
    } else {
      add('주택 갱신 요구 기간(만료 6개월 전부터)', addMonths(ex, -6), '만료 6개월 전부터 2개월 전까지 갱신 요구', '주택임대차보호법 제6조의3·제6조', LAW('주택임대차보호법', '000603'), { soft: true, start: true });
      add('주택 갱신 요구 마감(만료 2개월 전)', addMonths(ex, -2), '이 날까지 기록이 남는 방법으로 갱신 뜻을 전해요', '주택임대차보호법 제6조의3·제6조', LAW('주택임대차보호법', '000603'));
    }
  }
  if (cardId === 'C02' && ev.expiry && mode === 'owner') {
    add('권리금 보호 기간(종료 6개월 전부터)', addMonths(ev.expiry.date, -6), '종료 6개월 전부터 종료 때까지 임대인은 권리금 회수를 방해하면 안 돼요', '상가건물 임대차보호법 제10조의4', LAW('상가건물 임대차보호법', '001004'), { soft: true, start: true });
    add('권리금 손해배상 청구 시효(종료일부터 3년)', addYears(ev.expiry.date, 3), '임대차가 끝난 날부터 3년', '상가건물 임대차보호법 제10조의4', LAW('상가건물 임대차보호법', '001004'), { soft: true });
  }
  if (cardId === 'C07' && ev.temp) add('임시조치 기간(30일 이내)', addDays(ev.temp.date, 30), '임시조치 기간은 30일 이내', '정보통신망법 제44조의2', LAW('정보통신망 이용촉진 및 정보보호 등에 관한 법률', '004402'), { soft: true });
  if (ev.notice_deadline) add('내 문서에 적은 회신 기한', ev.notice_deadline.date, '법이 정한 기한이 아니라 보내신 문서에 적은 날짜예요', null, null, { soft: true });
  return { events: ev, basis, items: L };
}

// ---------- 4) 증거 점검 ----------
const EV = {
  order: { name: '주문 내역', kw: ['주문내역', '주문기록', '결제내역', '영수증'], proves: '언제, 무엇을, 얼마에 팔았는지(샀는지)', secure: '쇼핑몰 관리자 화면·앱 주문 화면을 날짜가 보이게 캡처해 두세요.' },
  chat: { name: '대화·문자 기록', kw: ['문자', '카톡', '대화', '메시지', '채팅', 'dm'], proves: '누가 무엇을 요구했고 어떻게 답했는지', secure: '대화방 전체를 날짜가 보이게 캡처하고, 원본 대화는 지우지 마세요.' },
  photo: { name: '사진·영상', kw: ['사진', '영상', '동영상', 'cctv'], proves: '물건 상태나 현장 모습', secure: '원본 파일을 그대로 보관하세요(편집본만 두지 않기).' },
  delivery: { name: '배송·수령 기록', kw: ['배송조회', '송장', '수령기록', '배송완료'], proves: '받은 날(7일을 세는 기준일)', secure: '택배 조회 화면의 배송 완료 날짜를 캡처하세요.' },
  ad: { name: '상품 페이지·광고 화면', kw: ['상품페이지', '상세페이지', '광고', '공지', '안내문', '반품규정', '환불규정'], proves: '무엇을 알렸는지(청약철회 제한 안내 포함)', secure: '지금 화면과 당시 화면(저장해 둔 것)을 함께 캡처하세요.' },
  contract: { name: '계약서', kw: ['계약서', '근로계약'], proves: '약속한 조건(금액·기간·근무 시간 등)', secure: '원본은 따로 보관하고 사본·사진을 만들어 두세요. 없으면 문자로 사본을 요청하세요.' },
  work: { name: '근무 기록', kw: ['근무기록', '출퇴근', '근무표', '스케줄', '출근기록'], proves: '일한 날짜와 시간', secure: '출퇴근 문자·앱 기록·근무표를 날짜순으로 모아 두세요.' },
  pay: { name: '입금·급여 내역', kw: ['입금내역', '입금', '급여명세서', '명세서', '통장', '이체'], proves: '받은(못 받은) 금액과 날짜', secure: '은행 앱에서 거래 내역을 내려받거나 캡처하세요(계좌번호는 가리기).' },
  iou: { name: '차용증·장부', kw: ['차용증', '장부', '외상장부', '각서'], proves: '빌려준(외상 준) 금액과 갚기로 한 날', secure: '원본을 보관하고 사진을 찍어 두세요. 없으면 문자로 금액과 날짜를 확인받아 두세요.' },
  rent: { name: '임대차 계약서·월세 이체 내역', kw: ['계약서', '이체', '월세입금', '확정일자'], proves: '계약 기간·보증금·월세', secure: '계약서 사본과 월세 이체 내역을 함께 모아 두세요.' },
  notice_msg: { name: '집주인(임대인)의 요구 문자·통지', kw: ['통보', '통지', '내용증명', '문자로'], proves: '언제, 무엇을 요구받았는지', secure: '받은 문자·통지 날짜가 보이게 캡처하세요.' },
  post: { name: '글 화면(작성일·작성자·주소)', kw: ['캡처', '화면', '리뷰', '글'], proves: '누가, 언제, 어디에, 무엇을 썼는지', secure: '작성일·작성자 표시·주소(URL)가 다 보이게 캡처하세요. 지워지기 전에 바로.' },
  origin: { name: '원료 거래명세서·영수증', kw: ['거래명세서', '영수증', '명세서'], proves: '원료의 원산지', secure: '메뉴별로 원료 거래명세서를 모아 두세요.' },
  account: { name: '판매글·상대 계정·입금 내역', kw: ['판매글', '계정', '입금', '송금'], proves: '누구에게 얼마를 보냈는지', secure: '판매글과 상대 계정 화면, 보낸 내역을 바로 캡처하세요.' },
};
const EV_BY_CARD = {
  C01: ['rent', 'notice_msg', 'chat'], C02: ['rent', 'chat', 'notice_msg'], C03: ['contract', 'work', 'pay'], C04: ['contract', 'work', 'pay'],
  C05: ['work', 'pay', 'contract', 'chat'], C06: ['iou', 'pay', 'chat'], C07: ['post', 'chat'], C08: ['order', 'delivery', 'chat', 'photo', 'ad'],
  C09: ['origin'], C10: ['account', 'chat'],
};
const NEG = /(없|못\s?받|안\s?받|안\s?썼|안\s?써|못\s?찾)/;
export function evidenceCheck(cardId, texts) {
  const all = texts.filter((x) => typeof x === 'string');
  const rows = (EV_BY_CARD[cardId] ?? []).map((k) => {
    const e = EV[k];
    let has = false; let neg = false;
    for (const t of all) {
      const n = norm(t);
      for (const w of e.kw) {
        const i = n.indexOf(norm(w));
        if (i < 0) continue;
        const after = n.slice(i, i + norm(w).length + 6);
        if (NEG.test(after)) neg = true; else has = true;
      }
    }
    return { key: k, name: e.name, status: has ? 'have' : neg ? 'missing' : 'unknown', proves: e.proves, secure: e.secure };
  });
  return rows;
}

// ---------- 3) 상대방 대응 연습 ----------
const PRACTICE = {
  C01: { owner: { role: '임대인', lines: [
    ['다음 달부터 월세 30% 올릴게요. 싫으면 나가셔야죠.', '계약서 다시 보고 기록이 남게 문자로 답드릴게요. 계약 중 인상은 법에 상한이 있는 걸로 알고 있어서, 근거를 같이 확인하고 싶어요.', '바로 「네」나 「안 돼요」로 답하지 않고, 기록이 남는 문자로 넘기세요. 숫자는 계약서를 보고 말해요.'],
    ['다른 데는 다 이 정도 올렸어요.', '주변 사정도 이해합니다. 다만 제 계약 기준으로 정리하고 싶어요. 합의가 어려우면 임대차분쟁조정위원회 조정도 생각하고 있어요.', '감정 대신 「제 계약 기준」과 다음 절차(조정)를 차분히 말하는 것이 좋아요. 위협하는 말은 하지 않아요.'],
    ['그럼 재계약 안 해 드립니다.', '갱신 요구는 만료 6개월 전부터 1개월 전까지 할 수 있다고 알고 있어요. 제 갱신 뜻은 문자로 따로 보내 드릴게요.', '갱신 뜻은 꼭 기한 안에 기록으로 남겨요. 그 문자가 나중에 가장 중요한 자료가 돼요.'] ] },
    general: { role: '집주인', lines: [
    ['계약 끝나면 월세 올릴 거예요. 아니면 나가세요.', '갱신하고 싶어요. 갱신 요구 뜻을 문자로 따로 보내 드릴게요. 올리는 폭은 법에 상한이 있는 걸로 알고 있어서 같이 확인하고 싶어요.', '「갱신하고 싶다」는 뜻을 기한(만료 6개월~2개월 전) 안에 문자로 남기는 것이 먼저예요.'],
    ['제가 들어가 살 거라 갱신 못 해 드려요.', '알겠습니다. 그 사정은 문자로 한 번 정리해서 보내 주실 수 있을까요?', '거절 이유를 기록으로 받아 두세요. 실제로 살려는 사정은 집주인이 증명해야 한다고 본 판례가 있어요.'],
    ['법대로 하든지 마음대로 하세요.', '서로 얼굴 붉히지 않게, 합의가 어려우면 임대차분쟁조정위원회 조정으로 정리했으면 해요.', '맞서 싸우는 말 대신 조정이라는 다음 단계를 담담하게 말하세요.'] ] } },
  C02: { common: { role: '임대인(집주인)', lines: [
    ['새 세입자 들어오면 보증금 줄게요.', '계약이 끝나는 날 열쇠를 드리면서 보증금을 받는 것으로 정리하고 싶어요. 날짜를 문자로 확인해 주실 수 있을까요?', '「언제까지」를 날짜로 받아 두세요. 집을 비워 주는 일과 보증금 반환은 함께 이행할 관계라고 본 판례가 있어요.'],
    ['지금 돈이 없어서 좀 기다려 주세요.', '사정은 알겠습니다. 언제까지 가능하신지 날짜를 문자로 남겨 주세요.', '기다려 주더라도 약속 날짜를 기록으로 받아요. 이사 날짜가 정해졌다면 임차권등기명령도 알아봐요.'],
    ['수리비 빼고 줄게요.', '어떤 수리인지 내역을 문자로 보내 주시면 확인해 볼게요.', '바로 동의하지 말고 내역을 받아 확인하세요.'] ] } },
  C03: { owner: { role: '직원', lines: [
    ['계약서 안 써도 그냥 일할게요.', '서로를 위해 꼭 써요. 임금이랑 근무 시간 적어서 한 부 드릴게요.', '직원이 괜찮다고 해도 서면으로 주는 것이 사장님 의무예요.'],
    ['시급이 공고랑 다른데요?', '공고 내용을 같이 보고 계약서에 맞게 정리할게요.', '말로 넘기지 말고 계약서에 숫자로 적으세요.'] ] },
    general: { role: '사장님', lines: [
    ['계약서는 나중에 쓰자.', '네, 그럼 이번 주 안에 써서 한 부 받을 수 있을까요? 날짜를 문자로 남겨 둘게요.', '요청은 꼭 문자로. 날짜를 정해 두면 미루기 어려워요.'],
    ['알바는 원래 계약서 안 써.', '근무 조건을 적은 서면을 받는 걸로 알고 있어서요. 표준근로계약서 양식으로 써 주시면 좋겠어요.', '부드럽게, 하지만 서면을 받는다는 목표는 분명히 말해요.'] ] } },
  C04: { common: { role: '상대(사장님·직원)', lines: [
    ['주휴수당은 시급에 다 들어 있어.', '계약서나 급여명세서에 그렇게 적혀 있는지 같이 볼 수 있을까요?', '말 대신 계약서·명세서로 확인하자고 하세요.'],
    ['주 15시간 안 넘잖아.', '4주 평균 1주 근무 시간을 근무표로 같이 계산해 봐요.', '근무표를 들고 숫자로 이야기하면 다툼이 줄어요.'] ] } },
  C05: { owner: { role: '그만둔 직원', lines: [
    ['마지막 월급 언제 줘요? 노동청에 신고할 거예요.', '늦어져서 미안해요. 금액을 정리해서 ○월 ○일까지 보내 드릴게요. 그 날짜는 문자로 남길게요.', '사과와 함께 지급 날짜를 분명히 말하세요. 날짜를 미뤄야 하면 합의를 문자로 남겨요(퇴직 뒤 14일 기준).'],
    ['금액이 왜 이것밖에 안 돼요?', '근무 기록과 계산한 내역을 보내 드릴게요. 다른 부분이 있으면 알려 주세요.', '계산 근거를 보여 주는 것이 가장 빠른 정리예요.'] ] },
    general: { role: '사장님', lines: [
    ['요즘 장사가 안 돼서 다음 달에 줄게.', '사정은 알겠어요. 그럼 정확히 몇 월 며칠에 주실 수 있는지 문자로 남겨 주세요.', '「다음 달」 같은 말은 날짜로 바꿔 받아요. 그 문자가 증거가 돼요.'],
    ['네가 일을 대충 해서 다 못 줘.', '일한 날짜와 시간은 기록에 있어요. 그 기록대로 정산해 주셨으면 해요.', '감정에 맞서지 말고 근무 기록으로 답하세요.'],
    ['신고하든지 마음대로 해.', '저도 좋게 끝내고 싶어요. ○월 ○일까지 답이 없으면 1350에 절차를 물어보려고 해요.', '협박처럼 들리지 않게, 다음 단계(1350 상담)를 담담하게 알리세요.'] ] } },
  C06: { common: { role: '돈을 안 갚는 상대', lines: [
    ['곧 줄게, 좀만 기다려.', '그럼 ○월 ○일까지로 정해서 문자로 남겨 둘게요.', '「곧」을 날짜로 바꾸고 기록으로 남겨요.'],
    ['그거 빌린 거 아니고 준 거잖아.', '그때 문자랑 이체 내역에 갚기로 한 내용이 있어요. 같이 확인해 봐요.', '말다툼 대신 기록(문자·이체·장부)으로 답해요.'] ] } },
  C07: { common: { role: '글을 쓴 사람', lines: [
    ['제가 겪은 거 그대로 쓴 건데요?', '불편을 드렸다면 죄송해요. 다만 사실과 다른 부분이 있어서, 그 부분만 바로잡고 싶어요.', '먼저 사과할 부분은 사과하고, 「사실과 다른 부분」만 짚어요. 실제 겪은 후기는 비방 목적을 인정하기 어렵다고 본 판례가 있어요.'],
    ['지우라고 하면 더 올릴 거예요.', '알겠습니다. 저는 플랫폼 신고 절차로 정리할게요.', '감정적인 답글은 미루고 플랫폼 권리침해 신고로 넘기세요.'] ] } },
  C08: { owner: { role: '손님', lines: [
    ['받은 지 10일 됐는데 마음에 안 들어요. 환불해 주세요.', '불편하셨다니 죄송해요. 받으신 지 7일이 지나 단순 변심 환불은 어렵지만, 교환으로 도와드릴 수 있어요.', '거절만 하지 말고 대안(교환)을 같이 내세요. 7일 계산은 받은 날 기준이에요.'],
    ['광고랑 다른데요?', '어느 부분이 다른지 사진을 보내 주시면 바로 확인할게요.', '광고와 다르면 3개월 안까지 달라질 수 있어요. 사진부터 받아 보세요.'],
    ['소비자원에 신고할 거예요.', '네, 그러셔도 괜찮아요. 저도 주문 내역을 정리해서 1372 상담 때 같이 보여 드릴게요.', '맞서지 말고 공식 절차를 담담하게 받아들이세요. 기록이 정리된 쪽이 편해요.'] ] },
    general: { role: '판매자', lines: [
    ['단순 변심은 환불 안 돼요.', '받은 지 ○일 됐고, 7일 안이라 청약철회를 요청드려요. 주문 내역 첨부할게요.', '받은 날짜와 주문 내역을 같이 보내요.'],
    ['상품 열어서 안 돼요.', '포장을 뜯었다는 것만으로 다 제한되는지 확인하고 싶어요. 제한 사유는 판매자가 증명해야 한다고 들었어요.', '청약철회 제한 사유와 그 안내는 사업자가 증명해야 한다고 본 판례가 있어요.'] ] } },
  C09: { owner: { role: '손님·단속 공무원', lines: [
    ['이 고기 원산지 어디예요? 메뉴판엔 없던데.', '바로 확인해서 메뉴판에 적어 둘게요. 거래명세서로 보여 드릴 수 있어요.', '거래명세서를 바로 꺼낼 수 있게 정리해 두세요.'] ] } },
  C10: { general: { role: '판매자(상대)', lines: [
    ['물건 보냈어요, 좀만 기다려요.', '송장 번호를 보내 주실 수 있을까요?', '송장 번호를 못 받으면 대화·입금 내역을 캡처하고 은행·플랫폼에 바로 알리세요.'] ] } },
};
export function practiceFor(cardId, mode) {
  const p = PRACTICE[cardId];
  return p?.[mode] ?? p?.common ?? null;
}

// ---------- 한눈에 보기: 신호등 ----------
// 결론이나 결과 예측이 아니라, 들은 사실과 법 기준을 맞춰 본 「지금 위치」. 근거 한 문장을 꼭 붙인다.
const opt = (col, k) => col?.[k]?.option ?? null;
export function signalFor(cardId, mode, collected, dl) {
  const pass = (re) => dl.items.find((x) => re.test(x.label));
  const S = (level, reason) => ({ level, icon: { good: '🟢', check: '🟡', bad: '🔴' }[level], word: { good: '유리', check: '확인 필요', bad: '불리' }[level], reason });
  const ev = opt(collected, 'evidence');
  if (cardId === 'C05') {
    const late = pass(/14일/); const over = opt(collected, 'when') === 'over14' || late?.passed;
    if (mode === 'general') {
      if (over && ev === 'have') return S('good', '퇴직 뒤 14일 지급 기한(근로기준법 제36조)이 지났고 일한 사실을 보여 줄 기록이 있어, 요구할 근거를 갖춘 편이에요.');
      if (over) return S('check', '14일 지급 기한은 지났지만, 일한 기간과 금액을 보여 줄 기록을 먼저 모아야 해요.');
      return S('check', '아직 퇴직 뒤 14일 안이거나 날짜가 확실하지 않아요. 기한부터 확인해요.');
    }
    if (over) return S('bad', '퇴직 뒤 14일 지급 기한(근로기준법 제36조)이 지난 상태예요. 합의로 연장하지 않았다면 바로 정산하는 것이 좋아요.');
    return S('check', '퇴직 뒤 14일 안에 정산하거나, 늦어지면 합의를 문자로 남겨야 해요.');
  }
  if (cardId === 'C08') {
    const w = opt(collected, 'when'); const place = opt(collected, 'place');
    const within = w === 'within7' || (pass(/7일/) && !pass(/7일/).passed);
    const over = (w && w !== 'within7' && w !== 'unknown') || pass(/7일/)?.passed;
    if (place === 'store') return S('check', '매장에서 직접 판 경우는 온라인의 7일 청약철회 규정과 달라서, 가게 환불 규정과 사정을 먼저 봐야 해요.');
    if (mode === 'owner') {
      if (over) return S('good', '받은 지 7일이 지나 단순 변심 청약철회 기간(전자상거래법 제17조)은 지났어요. 다만 광고와 다르면 3개월까지라 상품 상태를 확인해요.');
      if (within) return S('bad', '받은 지 7일 안이라 손님이 청약철회를 할 수 있는 기간이에요. 제한 사유는 사장님이 증명해야 해요.');
    } else {
      if (within) return S('good', '받은 지 7일 안이라 청약철회를 요청할 수 있는 기간(전자상거래법 제17조)이에요.');
      if (over) return S('check', '7일은 지났지만, 물건이 광고와 다르면 받은 날부터 3개월 안까지 다툴 수 있어요.');
    }
    return S('check', '물건을 받은 날이 기준이라, 받은 날부터 확인해야 해요.');
  }
  if (cardId === 'C01') {
    const st = opt(collected, 'stage');
    if (st === 'raise') return S('check', mode === 'owner' ? '계약 중 인상은 100분의 5를 넘지 못하지만(상가건물 임대차보호법 제11조), 재계약·합의 인상은 다르게 본 판례가 있어 지금 어느 경우인지 확인해야 해요.' : '계약 중 인상은 20분의 1을 넘지 못하지만(주택임대차보호법 제7조), 재계약·합의 인상은 다르게 본 판례가 있어 어느 경우인지 확인해야 해요.');
    const end = pass(/갱신 요구 마감/);
    if (end?.passed) return S('bad', '갱신 요구 기간이 이미 지난 것으로 계산돼요. 만료일을 계약서로 다시 확인해요.');
    if (end) return S('good', `아직 갱신 요구 기간 안이에요(${end.dday}). 기록이 남는 방법으로 뜻을 전해요.`);
    return S('check', '계약 만료일에 따라 갱신 요구 기간이 정해져요. 계약서의 만료일부터 확인해요.');
  }
  if (cardId === 'C02') return S('check', '보증금 반환은 집을 비워 주는 일과 함께 이행하는 관계라, 만료일과 이사 날짜를 먼저 맞춰 봐야 해요.');
  if (cardId === 'C03') return S(mode === 'owner' ? 'check' : 'check', '근로계약서는 임금·근무 시간 등을 적어 서면으로 주는 것이 원칙이라(근로기준법 제17조), 지금 받은(준) 서면이 있는지부터 봐요.');
  if (cardId === 'C04') return S('check', '1주 소정근로시간 15시간과 개근 여부에 따라 달라져서, 계약서·근무표 확인이 먼저예요.');
  if (cardId === 'C06') return S(ev === 'have' ? 'good' : 'check', ev === 'have' ? '빌려준(외상 준) 기록이 있어 요구할 근거를 갖춘 편이에요. 오래 두면 시효가 문제 될 수 있어요.' : '빌려준(외상 준) 금액과 날짜를 보여 줄 기록이 있는지가 먼저예요.');
  if (cardId === 'C07') return S('check', '사실을 쓴 후기인지, 거짓이나 욕설인지에 따라 절차가 달라져서 글 내용 확인이 먼저예요.');
  if (cardId === 'C09') return S('check', '메뉴별 원료와 원산지 표시가 맞는지 거래명세서로 맞춰 봐야 해요.');
  if (cardId === 'C10') return S('check', '사기인지, 물건 상태 다툼인지에 따라 기관이 달라져서, 대화·입금 기록을 먼저 지켜야 해요.');
  return S('check', '들은 사실만으로는 정하기 어려워 확인이 더 필요해요.');
}

export const VERIFIED_LINE = '출처 안내: 위 조문·판례·사례·요금에는 공식 원문 링크를 붙였어요. 링크를 열어 원문과 맞는지 직접 확인해 보세요. 지어낸 사건번호나 숫자는 쓰지 않아요.';
export const SIGNAL_NOTE = '(신호등은 들은 사실을 법 기준에 맞춰 본 지금 위치예요. 결과를 정하는 판단은 아니에요.)';

// 이용자의 거꾸로 묻기에서 기능 요청 알아보기
export function featureOf(q) {
  const n = norm(q);
  if (/연습|역할|롤플|상대역|역할극|시뮬|대응연습|라고하면뭐라|하면뭐라고|뭐라고받아|어떻게받아쳐/.test(n)) return 'practice';
  if (/판례|사례|비슷한|실제로어떻게|다른사람들은|재판에서|법원은/.test(n)) return 'cases';
  if (/비용|얼마들|돈이얼마|수수료|인지대|송달료|얼마나걸|기간이얼마|몇일걸|며칠걸|시간이얼마/.test(n)) return 'cost';
  if (/증거|자료뭐|뭘챙|무엇을챙|준비물|증명할|캡처해야|입증/.test(n)) return 'evidence';
  if (/디데이|d-day|dday|며칠남|몇일남|기한계산|날짜계산|언제까지|며칠지났|몇일지났|기한이언제|마감/.test(n)) return 'deadline';
  return null;
}
