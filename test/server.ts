// 시험 서버: 진짜 함수(index.ts)를 그대로 돌리고, 그 밖의 노션·Supabase·캘린더만 가짜(전부 지어낸 값)로 바꿔요
// npx deno run -A test/server.ts [포트] [YYYY-MM-DDTHH:MM 한국 시각]
const PORT = Number(Deno.args[0]) || 8787, AT = Deno.args[1];
const RD = Date;
if (AT) { const off = new RD(AT + ":00+09:00").getTime() - RD.now(); (globalThis as any).Date = class extends RD { constructor(...a: any[]) { a.length ? super(...(a as [any])) : super(RD.now() + off); } static override now() { return RD.now() + off; } }; }
Deno.env.set("SUPABASE_URL", "http://db.test"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "x");
const day = (n = 0) => new Date(Date.now() + 7 * 36e5 + n * 864e5).toISOString().slice(0, 10), mon = (s: string) => s.slice(0, 7);
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, "0")).join("");
const OWNER = "f4198aa1-1e1b-4bf2-afb8-6ec0fa077e6b", INBOX = "42d014e0-261c-81c1-9211-000ba2f98d38";

// ---------- 가짜 노션 ----------
let seq = 0; const uid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
const T = (s: string) => ({ type: "title", title: [{ plain_text: s }] }), R = (s: string) => ({ type: "rich_text", rich_text: [{ plain_text: s }] }), S = (s: string | null) => ({ type: "select", select: s ? { name: s } : null }), D = (s: string | null) => ({ type: "date", date: s ? { start: s } : null }), N = (n: number | null) => ({ type: "number", number: n }), C = (b: boolean) => ({ type: "checkbox", checkbox: b });
const at = (n: number, hm: string) => `${day(n)}T${hm}:00.000+09:00`;
const pg = (properties: any) => ({ id: uid(), url: "https://example.com/n", created_time: new Date().toISOString(), properties });
const LONG = Deno.env.get("LONG"); // 긴 이름·많은 항목
const tables: Record<string, any[]> = {
  [INBOX]: [["보험 서류 내기", -1], ["택배 반품 접수", 0], ["책 반납", 0], ...(LONG ? [["이름이 아주 길어서 한 줄에 다 들어가지 않는 할 일을 넣어 두 줄로 접히는지 보기", 0], ["관리비 확인", 0], ["사진 정리", 0], ["옷 수선 맡기기", -3], ["선물 고르기", 0], ["화분 분갈이", 0]] : [])].map(([t, n]) => pg({ "할 일": T(t as string), "마감일": D(day(n as number)), "완료": C(false), "완료일": D(null), "우선순위": S(null), "영역": S("생활"), "목표": R("") })),
  "42f014e0-261c-81ad-82e9-000bc5240169": [pg({ "이름": T("한약"), "종류": S("한약"), "먹은 시각": D(at(0, "08:40")) }), pg({ "이름": T("오메가3"), "종류": S("오메가3"), "먹은 시각": D(at(0, "08:40")) })],
  "431014e0-261c-8109-aff8-000b58053df7": ["스트레칭", "책 10쪽", "산책 20분", ...(LONG ? ["자기 전에 휴대폰을 거실에 두고 들어오기", "영어 문장 다섯 개 소리 내어 읽기", "점심 먹고 나서 십오 분 걷기", "아침 물 한 컵", "일기 세 줄"] : [])].map((t) => pg({ "이름": T(t), "종류": S("습관"), "묶음": S(null), "요일": { type: "multi_select", multi_select: [] }, "목표": R("") })),
  "431014e0-261c-81e9-abee-000b7878f7e6": [pg({ "이름": T("스트레칭"), "종류": S("습관"), "날짜": D(day()), "상태": S("완료") }), pg({ "이름": T("물"), "종류": S("물"), "날짜": D(day()), "수": N(3), "상태": S("완료") })],
  "42d014e0-261c-81c0-9d3c-000b9e49d2ba": [pg({ "제목": T("브리핑"), "날짜": D(day()), "작성": R("아침 브리핑 예약 작업"), "지금 챙길 것": R("- 15:00 치과 전에 보험 서류를 사진으로 찍어 두세요 | 캘린더\n- 택배 반품은 오늘까지예요"), "날씨": R("영하 1도에서 7도, 저녁 6시부터 비 소식이 있어요. 우산을 챙기세요."), "응원": R("급한 일보다 중요한 일 하나 먼저예요."), "개인 요약": R("쉬는 날이지만 오후에 치과와 저녁 약속이 있어요."), "중요 메일": R(""), "주요 뉴스 요약": R("예시 뉴스 하나가 있어요\n예시 뉴스 둘이 있어요"), "뉴스": R("- 예시 뉴스 자세한 줄 https://example.com/1"), "금융 이슈 요약": R("예시 지수가 조금 올랐어요"), "금융": R("- 예시 지수 +0.1% | 설명 | https://example.com/2"), "이번 주 앞": R("- 토요일 가족 모임\n- 일요일 쉬는 날"), "알아만 둘 것": R("- 예시로 알아 둘 것") })],
  "437014e0-261c-81c0-a0fc-000bed4d04af": [],
  "42d014e0-261c-810b-9be7-000b2ea8c39a": [...[5210, 7840, 6000, 6800, 9100, 5400, 6200].map((w, i) => pg({ "날짜": D(day(-i)), "수면 시간": N(Deno.env.get("NOSLEEP") ? null : [6.67, 6.9, 5.9, 6.3, 7.2, 5.8, 6.1][i]), "걸음 수": N(w), "체중": N(i === 4 ? 70.2 : null), "골격근량": N(i === 4 ? 33.1 : null), "체지방률": N(i === 4 ? 16.8 : null) }))],
  "42f014e0-261c-81f8-b3e9-000bfea83aea": [pg({ "메뉴": T("달걀, 토스트"), "끼니": S("아침"), "칼로리": N(420), "먹은 시각": D(at(0, "09:10")) }), pg({ "메뉴": T("취소됨"), "끼니": S("점심"), "칼로리": N(999), "먹은 시각": D(at(0, "12:00")) }), pg({ "메뉴": T("제육 백반"), "끼니": S("점심"), "칼로리": N(820), "먹은 시각": D(at(0, "13:00")) }), pg({ "메뉴": T("어제 저녁"), "끼니": S("저녁"), "칼로리": N(700), "먹은 시각": D(at(-1, "19:00")) })],
  "42d014e0-261c-81d9-9f60-000b07c56338": [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => pg({ "제목": T("회고"), "날짜": D(day(-i)), "감정 점수": N(i ? 4 : null), "에너지": N(i === 1 ? 3 : null), "하루": R(i ? "쉬는 날답게 천천히 보냈다. 미뤘던 서류를 정리하니 마음이 가볍다." + (i === 2 ? "\n\n저녁에는 산책을 했다. 별일 없는 하루가 오래 남는다는 생각을 했다. 내일은 서두르지 않고 하나씩만 제대로 해 보기로 했다. 긴 글은 접혀 있다가 펼치면 전부 보여야 한다." : "") : ""), "감사": R(i === 1 ? "가족과 먹은 점심" : ""), "내일 마음가짐": R(i === 1 ? "급한 일보다 중요한 일 하나 먼저" : ""), "대화 원문": R(i ? "비밀대화원문" : ""), "내일 준비": R(i ? "비밀내일준비" : ""), "넘긴 약속 문장": R(i ? "비밀넘긴문장" : "") })),
  "42d014e0-261c-81f5-836e-000be1c5eab8": [pg({ "책": T("예시 책 제목"), "저자": R("지은이"), "상태": S("읽는 중"), "진행": R("130/336쪽") })],
  "434014e0-261c-8144-94f9-000b7f71f90f": [pg({ "제목": T("주간 리뷰"), "날짜": D(day(-3)), "내용": R(Array(30).fill("- 이번 주 예시 줄이에요").join("\n")), "다음 주 꼭 3가지": R("1. 서류 정리\n2. 치과 예약\n3. 책 한 권") })],
  "42d014e0-261c-815a-8303-000b66e0e024": ["선물 후보: 찻잔, 책", "여행 때 가 볼 식당 두 곳", "치과에서 물어볼 것"].map((t, i) => pg({ "메모": T(t), "내용": R(i === 1 ? "하나는 국숫집\n하나는 빵집" : ""), "갈래": S("기타"), "상태": S("보관") })),
};
tables["widget-test"] = [pg({ "이름": T("위젯"), "내용": R("") })];
const ctl = { fail: "" as string, slow: 0, posts: [] as any[] };
const plain = (p: any) => p?.title?.map((x: any) => x.plain_text ?? x.text?.content).join("") ?? "";
async function notion(path: string, init: any) {
  const b = init.body ? JSON.parse(init.body) : null, ok = (j: any) => Response.json(j);
  if (ctl.slow) await new Promise((z) => setTimeout(z, ctl.slow));
  if (ctl.fail && init.method !== "GET" && !path.endsWith("/query")) return Response.json({ message: "시험 오류" }, { status: Number(ctl.fail) });
  let m = path.match(/^\/v1\/data_sources\/([^/]+)\/query$/);
  if (m) { let rows = tables[m[1]]; if (!rows) return Response.json({ message: "no table" }, { status: 404 });
    // 이름·날짜 같음 조건과 '체중 있음'만 흉내 냄(나머지는 전부 돌려줌)
    const conds = b.filter ? (b.filter.and || [b.filter]) : [];
    for (const c of conds) { if (c.title?.equals) rows = rows.filter((r) => plain(r.properties[c.property]) === c.title.equals); if (c.date?.equals) rows = rows.filter((r) => String(r.properties[c.property]?.date?.start).slice(0, 10) === c.date.equals); if (c.select?.equals) rows = rows.filter((r) => r.properties[c.property]?.select?.name === c.select.equals); if (c.number?.is_not_empty) rows = rows.filter((r) => r.properties[c.property]?.number != null); }
    return ok({ results: rows, has_more: false }); }
  const fix = (p: any) => { for (const v of Object.values<any>(p)) { v.type ||= Object.keys(v)[0]; for (const x of v.title || v.rich_text || []) x.plain_text ??= x.text.content; } return p; };
  if (path === "/v1/pages") { const r = { ...pg(fix(b.properties)) }; (tables[b.parent.data_source_id]).unshift(r); ctl.posts.push(b); return ok(r); }
  m = path.match(/^\/v1\/pages\/(.+)$/); if (m) { for (const t of Object.values(tables)) for (const r of t) if (r.id === m[1]) { Object.assign(r.properties, fix(b.properties)); return ok(r); } return Response.json({ message: "none" }, { status: 404 }); }
  return ok({});
}

// ---------- 가짜 Supabase(PostgREST) ----------
const E = (id: string, date: string, amount: number, category: string, memo: string, x = {}) => ({ owner: OWNER, collection: "expenses", id, data: { date, month: mon(date), amount, category, memo, method: "신한신용", createdAt: 1, ...x } });
const d0 = day(), first = mon(d0) + "-01";
const state: Record<string, any[]> = {
  bp_keys: [{ token_hash: await sha("bs-test"), revoked: false }], bp_subs: [], bp_alerts: [{ id: 1, kind: "메일", title: "예시 알림", body: "알림함 예시예요", view: "alerts", link: "", created_at: new Date().toISOString(), sent_at: new Date().toISOString() }],
  bp_state: [{ k: "notion", v: "ntn_x" }, { k: "tick", v: "t" }, { k: "widget_page", v: tables["widget-test"][0].id }, { k: "cals", v: [{ name: "일정", url: "http://cal.test/a.ics" }, { name: "근무", url: "http://cal.test/w.ics" }] },
    { k: "cfg", v: { work: { 1: ["09:00", "18:00"], 2: ["09:00", "18:00"], 4: ["13:00", "20:00"], 6: ["09:00", "13:00"] }, wake: { 1: 450, 2: 450, 4: 600, 6: 450 }, miles: [["2020-01-01", "지난 일"], [day(20), "예시 일정"]], kcal: 2500 } }],
  docs: [{ owner: OWNER, collection: "settings", id: "main", data: { m4Name: "신한 신용", m2Name: "신한 체크", cardDay: 10, varBudget: 2500000 } },
    { owner: OWNER, collection: "fixed", id: "f1", data: { name: "통신비", amount: 50000, payDay: 15, method: "신한 통장 자동이체" } }, { owner: OWNER, collection: "fixed", id: "f2", data: { name: "구독", amount: 20000, payDay: 21, method: "신한카드" } },
    { owner: "other", collection: "expenses", id: "zz", data: { date: d0, month: mon(d0), amount: 7777777, category: "남의 것", memo: "남의 것" } },
    ...["장보기", "카페", "점심", "생활용품", "택시", "저녁 모임"].map((t, i) => E("e" + i, i < 3 ? d0 : first, [38400, 6500, 12000, 23900, 9800, 54000][i], ["식비", "카페·간식", "식비", "생활용품", "교통", "약속·모임"][i], t)), E("tax", first, 900000, "세금", "자동차세", { essential: true })],
};
const get = (r: any, k: string) => k.includes("->>") ? r[k.split("->>")[0]]?.[k.split("->>")[1]] : r[k];
async function rest(u: URL, init: any) {
  const t = u.pathname.split("/").pop()!, b = init.body ? JSON.parse(init.body) : null;
  if (u.pathname.includes("/rpc/")) { const m = b.p_month, mine = state.docs.filter((x) => x.owner === b.p_owner && x.collection === "expenses" && x.data.month === m).map((x) => x.data), by: any = {}; mine.forEach((e) => by[e.category] = (by[e.category] || 0) + e.amount);
    const used = mine.filter((e) => !e.essential).reduce((a, e) => a + e.amount, 0), over = Deno.env.get("OVER");
    return Response.json({ month: m, var_budget: 2500000, budget_used: over ? 2600000 : used, budget_left: over ? -100000 : 2500000 - used, per_day_left: over ? 0 : 80000, days_left: 20, plan_to_date: 480000, pace_diff: over ? 300000 : used - 480000, essential_total: 900000, incen_enabled: true, incen_left: 640000, incen_limit: 1000000, by_category: Object.entries(by).map(([category, amount]) => ({ category, amount })).sort((a: any, z: any) => z.amount - a.amount), last_updated: d0 + " 13:20" }); }
  const all = state[t]; if (!all) return Response.json({ message: "no " + t }, { status: 404 });
  const hit = all.filter((r) => [...u.searchParams].every(([k, v]) => { if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) return true; const [, op, x] = v.match(/^(\w+)\.(.*)$/s)!, a = get(r, k); return op === "eq" ? String(a) === x : op === "is" ? a == null : op === "gte" ? String(a) >= x : op === "lte" ? String(a) <= x : op === "lt" ? String(a) < x : op === "like" ? String(a).startsWith(x.replace("%", "")) : false; }));
  const H = init.headers instanceof Headers ? init.headers : new Headers(init.headers), one = (H.get("accept") || "").includes("pgrst.object");
  const out = (r: any[]) => one ? (r[0] ? Response.json(r[0]) : Response.json({ code: "PGRST116", details: "0 rows" }, { status: 406 })) : Response.json(r);
  if (init.method === "POST") { for (const r of [].concat(b) as any[]) { const key = t === "bp_state" ? "k" : "id", i = all.findIndex((x) => x[key] !== undefined && x[key] === r[key]); if (i >= 0) { if (!(H.get("prefer") || "").includes("merge-duplicates")) return Response.json({ code: "23505", message: "dup" }, { status: 409 }); Object.assign(all[i], r); } else all.push(r); } return new Response(null, { status: 201 }); }
  if (init.method === "PATCH") { hit.forEach((r) => Object.assign(r, b)); return out(hit); }
  if (init.method === "DELETE") { state[t] = all.filter((r) => !hit.includes(r)); return new Response(null, { status: 204 }); }
  const off = Number(u.searchParams.get("offset") || 0), lim = Number(u.searchParams.get("limit") || 1000); return out(hit.slice(off, off + Math.min(lim, 1000)));
}

// ---------- 가짜 캘린더 ----------
const z = (n: number, hm: string) => new RD(`${day(n)}T${hm}:00+09:00`).toISOString().replace(/[-:]|\.000/g, ""), dd = (n: number) => day(n).replace(/-/g, "");
const V = (s: string) => `BEGIN:VEVENT\r\nUID:${++seq}@t\r\n${s}\r\nEND:VEVENT\r\n`;
const ICS: Record<string, string> = {
  "/a.ics": V(`DTSTART:${z(0, "10:00")}\r\nDTEND:${z(0, "11:00")}\r\nSUMMARY:청소와 장보기`) + V(`DTSTART:${z(0, "15:00")}\r\nDTEND:${z(0, "16:00")}\r\nSUMMARY:${LONG ? "이름이 긴 모임(예시 하나, 예시 둘) 저녁 약속" : "치과"}`) + V(`DTSTART:${z(0, "19:00")}\r\nDTEND:${z(0, "21:00")}\r\nSUMMARY:저녁 약속\r\nLOCATION:예시 식당`) + V(`DTSTART:${z(0, "21:30")}\r\nDTEND:${z(0, "22:00")}\r\nSUMMARY:통화`)
    + V(`DTSTART;VALUE=DATE:${dd(3)}\r\nDTEND;VALUE=DATE:${dd(5)}\r\nSUMMARY:가족 여행`) + V(`DTSTART:20260105T100000Z\r\nDTEND:20260105T110000Z\r\nRRULE:FREQ=WEEKLY;BYDAY=TU\r\nSUMMARY:화요 모임`) + V(`DTSTART:${z(35, "12:00")}\r\nDTEND:${z(35, "13:00")}\r\nSUMMARY:다음 달 점심`),
  "/w.ics": V(`DTSTART;VALUE=DATE:${dd(1)}\r\nDTEND;VALUE=DATE:${dd(2)}\r\nSUMMARY:연차 휴무`),
};
const real = globalThis.fetch;
globalThis.fetch = async (i: any, o: any = {}) => {
  const q = i instanceof Request ? i : null, u = new URL(q ? q.url : String(i)), init = { method: "GET", ...(q ? { method: q.method, headers: q.headers, body: await q.text() || undefined } : {}), ...o };
  if (u.host === "db.test") return rest(u, init); if (u.host === "api.notion.com") return notion(u.pathname, init);
  if (u.host === "cal.test") return new Response(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:t\r\n${ICS[u.pathname]}END:VCALENDAR\r\n`);
  return real(i, o);
};
let fn: any; const serve = Deno.serve; (Deno as any).serve = (h: any) => { fn = h; };
await import("../supabase/functions/biseo-phone/index.ts");
const TYPE: Record<string, string> = { html: "text/html", js: "text/javascript", css: "text/css", png: "image/png", webmanifest: "application/json" };
serve({ port: PORT, hostname: "127.0.0.1", onListen: () => console.log("ready " + PORT) }, async (req) => {
  const u = new URL(req.url); if (u.pathname.startsWith("/functions/v1/biseo-phone")) return fn(req);
  if (u.pathname === "/ctl") { Object.assign(ctl, Object.fromEntries(u.searchParams)); ctl.slow = Number(ctl.slow); return Response.json({ inbox: tables[INBOX].map((r) => ({ t: plain(r.properties["할 일"]), done: r.properties["완료"]?.checkbox, due: r.properties["마감일"]?.date?.start })), posts: ctl.posts.length, widget: tables["widget-test"][0].properties["내용"].rich_text.map((x: any) => x.text?.content || "").join(""), state: state.bp_state.map((x) => x.k) }); }
  try { const f = u.pathname === "/" ? "/index.html" : u.pathname; let b: any = await Deno.readFile(new URL(".." + f, import.meta.url)); if (f === "/index.html") b = new TextDecoder().decode(b).replace(/https:\/\/\w+\.supabase\.co\/functions/, `http://127.0.0.1:${PORT}/functions`); return new Response(b, { headers: { "content-type": TYPE[f.split(".").pop()!] || "text/plain" } }); } catch { return new Response("none", { status: 404 }); }
});
