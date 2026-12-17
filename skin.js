// 피부 루틴 날짜 규칙 — 비서 허브 w85(skin.js)와 같은 규칙. 화면(index.html)과 서버(함수)가 같이 써요.
// logs: [{name, day:'YYYY-MM-DD', state}]  (노션 '습관·루틴 기록', 취소됨 제외는 여기서 함)
export const SK = { start: '2026-12-12', prod: '0.5', aze: '2026-12-26', re: '2027-01-02', neck: 28 };
export const SK_AM = '제로이드 세안 → 나이아신아마이드 → 아젤라산(얇게, 1~2분 흡수) → 선크림(목까지)';
const P = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const Y = (d) => d.toISOString().slice(0, 10);
const add = (s, n) => Y(new Date(P(s).getTime() + n * 864e5));
const diff = (a, b) => Math.round((P(a) - P(b)) / 864e5);
const wday = (s) => P(s).getUTCDay();
const logOf = (logs, name) => logs.filter((r) => r.name === name && r.state !== '취소됨').map((r) => r.day).filter(Boolean).sort();
function regime(logs, day) {
  const rs = logOf(logs, '피부 레티놀 쉼').filter((d) => d <= day); const r = rs[rs.length - 1];
  if (r && diff(day, r) < 7) return { rest: r };
  return { from: r ? add(r, 7) : SK.start, again: !!r };
}
function base(day, g) {
  if (g.rest) return false; const n = diff(day, g.from); if (n < 0) return false; const wd = wday(day), w = Math.floor(n / 7) + 1;
  if (SK.prod === '2' && !g.again) { if (w <= 2) return wd === 3 || wd === 6; return (n - 14) % 2 === 0; }
  if (w <= 2) return wd === 6; if (w <= 4) return wd === 3 || wd === 6; return (n - 28) % 2 === 0;
}
export function skPlan(logs, day) {
  const g = regime(logs, day), wk = Math.floor(diff(day, SK.start) / 7) + 1;
  const o = { day, wk, pre: day < SK.start, rest: g.rest || '', b: false, skip: false, aze: day >= SK.aze, neck: diff(day, SK.start) >= SK.neck, hl: '' };
  if (!o.pre && base(day, g)) {
    let prev = ''; for (let i = 1; i <= 14; i++) { const d = add(day, -i); if (d < g.from) break; if (base(d, regime(logs, d))) { prev = d; break; } }
    const irr = logOf(logs, '피부 자극'); o.skip = irr.some((d) => d <= day && (!prev || d > prev)); o.b = !o.skip;
  }
  if (day === SK.aze) o.hl = '2주차 시작: 따끔거림이 없으면 오늘부터 A 밤에 COSRX 세럼 다음에 아젤라산을 추가해요';
  if (day === SK.re) o.hl = '재평가일: 새로 올라온 여드름 개수, 대변 상태, 목 자국 사진(초진과 같은 각도·조명)을 정리해요';
  return o;
}
export const skPm = (o) => o.b
  ? `클렌징 워터 → 제로이드 세안 → 물기 완전히 말리기 → 셀시아 크림 얇게 → 레티놀 2~3방울${o.neck ? '(목까지)' : '(목은 빼요)'} → 셀시아 크림 얇게`
  : `클렌징 워터 → 애크온(거품을 턱선·턱 밑·목·이마에 1~2분 올린 뒤 헹굼) → 물기 완전히 말리기 → COSRX 세럼${o.aze ? ' → 아젤라산' : ''} → 수분 젤`;
export const skTitle = (o) => o.rest ? 'A 밤(레티놀 쉬는 주)' : o.b ? 'B 밤(레티놀)' : o.skip ? 'A 밤(자극 기록으로 B 대신)' : 'A 밤';

// 약·영양제 주기 — 허브 PILLS·pillTxt와 같음. pills: [{kind, day}] 최신순
export const PILLS = [
  { k: '한약', every: 1, per: 2 }, { k: '오메가3', every: 1, per: 1 }, { k: '아연', every: 2, per: 1 },
  { k: '비타민 B', every: 7, per: 1 }, { k: '비타민 D', every: 7, per: 1 }, { k: '차전자피', every: 1, per: 1 },
];
export function pillState(pills, x, day) {
  const mine = pills.filter((r) => r.kind === x.k), n = mine.filter((r) => r.day === day).length;
  if (x.every === 1) return { txt: `${n}/${x.per}`, due: n < x.per, n, done: n >= x.per };
  if (x.every === 7) { const mon = add(day, -((wday(day) + 6) % 7)); const done = mine.some((r) => r.day >= mon); return { txt: done ? '이번 주 완료' : '이번 주 아직', due: !done, n, done: n > 0, weekly: true, lastDay: wday(day) === 0 }; }
  if (n > 0) return { txt: '오늘 먹음', due: false, n, done: true };
  const last = mine[0] ? mine[0].day : ''; const gap = last ? diff(day, last) : 99;
  if (gap >= x.every) return { txt: '오늘 차례', due: true, n, done: false };
  const left = x.every - gap; return { txt: left === 1 ? '내일' : left + '일 뒤', due: false, n, done: false, rest: true };
}
// 차전자피는 최근 14일 안에 먹은 적이 있을 때만 보여요(허브 목록엔 있지만 지금 안 먹을 수 있어서)
export const pillList = (pills, day) => PILLS.filter((x) => x.k !== '차전자피' || pills.some((r) => r.kind === x.k && diff(day, r.day) <= 14));
