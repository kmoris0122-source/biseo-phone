// 돈·건강·기록 화면 계산 (서버와 시험이 같이 써요. 밖에서 읽거나 쓰는 일은 index.ts에만)
const pad = (n) => String(n).padStart(2, "0");
export const addDay = (s, n) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
export const wdOf = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
export const shiftMonth = (m, n) => { const [y, mo] = m.split("-").map(Number); return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7); };
export const daysIn = (m) => { const [y, mo] = m.split("-").map(Number); return new Date(Date.UTC(y, mo, 0)).getUTCDate(); };
export const isMonth = (m) => /^20\d\d-(0[1-9]|1[0-2])$/.test(m);
const num = (v) => Number(v) || 0;

// ---------- 돈: 장부 앱의 cardFlow·billDate·monthFixed와 같은 규칙 (장부를 고치면 여기도 같이) ----------
const CARD = "신한신용";
const flat = (s) => String(s || "").replace(/\s+/g, "");
const normM = (m) => { const k = flat(m); return k === "카카오" ? "토스" : /^신한(신용(카드)?|카드)$/.test(k) ? CARD : /^신한체크(카드)?$/.test(k) ? "신한" : m; };
// 쓴 날 → 카드값 나가는 날 (결제일별 이용기간, 토·일이면 월요일. 공휴일은 반영하지 않음)
export function billDate(date, cardDay) {
  const r = Math.round(num(cardDay)), p = r >= 1 ? Math.min(27, r) : 10, m = date.slice(0, 7), d = num(date.slice(8, 10)) || 1;
  const bm = p < 14 ? shiftMonth(m, d > p + 16 ? 2 : 1) : p === 14 ? shiftMonth(m, 1) : shiftMonth(m, d > p - 14 ? 1 : 0);
  const x = `${bm}-${pad(p)}`, w = wdOf(x); return w === 6 ? addDay(x, 2) : w === 0 ? addDay(x, 1) : x;
}
// 어떤 달의 고정비 금액: 그 달보다 뒤에 바꾼 기록 중 가장 이른 것의 '바꾸기 전 값', 없으면 지금 값
function fixedAmt(x, m) {
  const h = x.amounts; if (!h || typeof h !== "object") return num(x.amount);
  const k = Object.keys(h).filter((k) => k > m && h[k] != null && typeof h[k] !== "object").sort()[0]; return num(k ? h[k] : x.amount);
}
function fixedOn(x, m) {
  if (x.from && m < x.from) return false;
  if (Array.isArray(x.off) && x.off.some((r) => Array.isArray(r) && m >= r[0] && m < r[1])) return false;
  return x.active === false ? !!(x.until && m < x.until) : true;
}
const monthFixed = (fixed, m) => fixed.filter((f) => fixedOn(f, m) && num(f.payDay) > 0).map((f) => ({ name: f.name || "고정비", method: f.method, amount: fixedAmt(f, m), day: `${m}-${pad(Math.min(daysIn(m), num(f.payDay)))}` }));
// 앞으로 나갈 돈: 다음 카드값 한 번(신용 지출 + 카드 고정비) + 한 달 안의 통장 고정비
export function upcoming({ settings: s = {}, fixed = [], expenses = [], today }) {
  const cardName = String(s.m4Name || "").trim(), cur = today.slice(0, 7), out = [], by = {};
  const isCard = (m) => !!cardName && !!flat(m) && (flat(m) === flat(cardName) || normM(m) === CARD);
  const card = (day, a) => { const b = billDate(day, s.cardDay); if (b >= today) by[b] = (by[b] || 0) + a; };
  if (cardName) for (const e of expenses) if (!e.importId && e.date && normM(e.method) === CARD) card(e.date, num(e.amount));
  for (let i = -2; i <= 1; i++) for (const f of monthFixed(fixed, shiftMonth(cur, i))) {
    if (isCard(f.method)) card(f.day, f.amount); else if (f.day >= today && f.day <= addDay(today, 31)) out.push({ day: f.day, name: f.name, amount: f.amount });
  }
  const b = Object.keys(by).sort()[0]; if (b) out.push({ day: b, name: `${cardName} 카드값`, amount: by[b], card: true });
  return out.filter((x) => x.amount > 0).sort((a, z) => a.day.localeCompare(z.day));
}
const own = (e) => Math.max(0, num(e.amount) - num(e.reimb));
export function moneyView({ month, today, summary: s, expenses, settings, fixed }) {
  const cur = today.slice(0, 7), mine = expenses.filter((e) => (e.month || String(e.date || "").slice(0, 7)) === month);
  const last = month === cur ? num(today.slice(8)) : month < cur ? daysIn(month) : 0, daily = Array(last).fill(0);
  for (const e of mine) { const d = num(String(e.date || "").slice(8, 10)); if (d >= 1 && d <= last && !e.essential) daily[d - 1] += own(e); }
  const recent = [...mine].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || num(b.createdAt) - num(a.createdAt)).slice(0, 12)
    .map((e) => ({ day: e.date || "", label: String(e.memo || "").trim() || e.category || "지출", cat: e.category || "", amount: own(e) }));
  const pick = {}; for (const k of ["var_budget", "budget_used", "budget_left", "per_day_left", "days_left", "plan_to_date", "actual_to_date", "pace_diff", "expense_total", "essential_total", "incen_enabled", "incen_left", "incen_limit", "by_category", "last_updated"]) pick[k] = s?.[k] ?? null;
  return { month, current: month === cur, summary: pick, daily, recent, upcoming: month === cur ? upcoming({ settings, fixed, expenses, today }) : null };
}

// ---------- 건강 ----------
// rows: [{day, sleep, steps}] 하루에 여러 줄이면 값이 있는 쪽을 씀
export function healthDays(rows, day) {
  return [...Array(7)].map((_, i) => { const d = addDay(day, i - 6), mine = rows.filter((r) => r.day === d);
    const max = (k) => { const v = mine.map((r) => num(r[k])).filter((x) => x > 0); return v.length ? Math.max(...v) : null; };
    return { day: d, sleep: max("sleep"), steps: max("steps") }; });
}

// ---------- 기록 ----------
// 회고에서 내보내는 칸은 여기 적은 것뿐. '대화 원문'·'내일 준비'·'넘긴 약속 문장'은 서버 밖으로 보내지 않아요
export const RETRO_FIELDS = ["하루", "감정", "감사", "반성", "인사이트", "관계", "진료에서 배운 것", "내일 마음가짐"];
export function retroView(r, day) {
  const parts = RETRO_FIELDS.map((k) => [k, String(r[k] || "").trim()]).filter((x) => x[1]);
  return parts.length ? { day, score: r["감정 점수"] ?? null, energy: r["에너지"] ?? null, parts } : null;
}
