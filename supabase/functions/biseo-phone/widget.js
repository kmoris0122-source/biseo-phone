// 아이폰 위젯이 읽을 한 줄: 다음 일정·할 일·남은 약과 습관. 고르는 규칙은 화면(index.html의 nowS·todoS·careS)과 같아요
import { pillState, pillList, skPlan } from "./skin.js";
const ms = (day, hm) => new Date(`${day}T${hm}:00+09:00`).getTime();
// t: today()의 답
export function widgetData(t) {
  const day = t.day, ev = [];
  const put = (d, a, b, title, work) => { const s = ms(d, a); let e = ms(d, b); if (e < s) e += 864e5; ev.push({ s, e: Math.max(e, s + 20 * 6e4), t: String(title).slice(0, 60), ...(work ? { w: 1 } : {}) }); };
  for (const [d, w, list] of [[day, t.work, t.cal?.today], [t.tomorrow.day, t.tomorrow.work, t.cal?.tomorrow]]) {
    if (w.work && w.start && w.end) put(d, w.start, w.end, "근무", true);
    for (const e of list || []) if (!e.allDay) put(d, e.start, e.end, e.title);
  }
  ev.sort((a, b) => a.s - b.s);
  const open = t.inbox.filter((r) => !r.done).map((r) => ({ id: r.id, t: String(r.title || "").slice(0, 80), ...(r.due && r.due < day ? { late: 1 } : {}) })).sort((a, b) => (b.late || 0) - (a.late || 0));
  const done = (n) => t.logs.some((r) => r.day === day && r.name === n && r.state !== "취소됨"), wk = t.work.work ? "근무일" : "휴무일";
  return {
    v: 1, day, ev: ev.slice(0, 16), all: (t.cal?.today || []).filter((e) => e.allDay).map((e) => String(e.title).slice(0, 60)).slice(0, 3),
    todo: open.slice(0, 12), n: open.length,
    pill: pillList(t.pills, day).map((x) => ({ x, s: pillState(t.pills, x, day) })).filter(({ s }) => !s.rest && !s.done).map(({ x }) => x.k),
    habit: t.items.filter((it) => (it.kind !== "루틴" || it.days.includes(wk)) && !done(it.name)).map((it) => String(it.name).slice(0, 40)).slice(0, 20),
    skin: [...(done("피부 아침") ? [] : ["아침 피부"]), ...(skPlan(t.logs, day).pre || done("피부 저녁") ? [] : ["저녁 피부"])],
  };
}
// 노션 글 칸은 기호를 서식으로 바꿔 읽어서, 글자를 모두 %로 바꿔 적어요
export const pack = (o) => encodeURIComponent(JSON.stringify(o)).replace(/[-_.!~*'()]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
export const chunks = (s, n = 1900) => s.match(new RegExp(`.{1,${n}}`, "gs")) || [];
