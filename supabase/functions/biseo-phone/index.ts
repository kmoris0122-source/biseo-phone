// 폰 웹앱 '비서' 서버 (Supabase Edge Function, 장부 프로젝트)
// - 열쇠(bp_keys, sha256)로 잠금. 노션 토큰·구글 캘린더 비공개 iCal 주소는 bp_state에만(설정 화면에서 넣음)
// - GET  /today        오늘 화면에 필요한 것 한 번에(브리핑·할 일·약·습관·피부·물·일정·장부·알림함)
// - GET  /month?m=     한 달 일정·근무일 · GET /money?m= 생활비·나갈 돈 · GET /health 7일 수면·걸음 · GET /log 회고·책·주간 리뷰·메모(읽기만)
// - POST /act          체크(약·습관·피부·물·할 일)와 할 일 한 줄 추가 → 노션 같은 표에 바로 씀(허브와 같은 규칙)
// - POST /sub /unsub   웹 푸시 구독
// - POST /setup        노션 토큰·iCal 주소·알림 켜기 설정
// - POST /tick         pg_cron 5분마다(x-tick): '폰 알림' 표 → 푸시, 아침 브리핑, 21:50 빠진 체크, 회고, 무음 시간, 아이폰 위젯용 노션 한 줄
import { createClient } from "jsr:@supabase/supabase-js@2";
import * as webpush from "jsr:@negrel/webpush@0.5.0";
import ICAL from "npm:ical.js@2.1.0";
import { skPlan, skTitle, pillState, pillList } from "./skin.js";
import { addDay, wdOf, shiftMonth, daysIn, isMonth, moneyView, healthDays, retroView } from "./logic.js";
import { widgetData, pack, chunks } from "./widget.js";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const OWNER = "f4198aa1-1e1b-4bf2-afb8-6ec0fa077e6b"; // 장부 owner(준석 님)
const HUB = "https://claude.ai/artifact/C48iuvsgEKmcCbvfMxhCBH";
const DS = {
  inbox: "42d014e0-261c-81c1-9211-000ba2f98d38",
  pill: "42f014e0-261c-81ad-82e9-000bc5240169",
  hitem: "431014e0-261c-8109-aff8-000b58053df7",
  hlog: "431014e0-261c-81e9-abee-000b7878f7e6",
  brief: "42d014e0-261c-81c0-9d3c-000b9e49d2ba",
  alert: "437014e0-261c-81c0-a0fc-000bed4d04af",
  health: "42d014e0-261c-810b-9be7-000b2ea8c39a",
  meal: "42f014e0-261c-81f8-b3e9-000bfea83aea",
  retro: "42d014e0-261c-81d9-9f60-000b07c56338",
  book: "42d014e0-261c-81f5-836e-000be1c5eab8",
  week: "434014e0-261c-8144-94f9-000b7f71f90f",
  memo: "42d014e0-261c-815a-8303-000b66e0e024",
};
const BRIEF_FIELDS = ["지금 챙길 것", "날씨", "응원", "개인 요약", "중요 메일", "주요 뉴스 요약", "뉴스", "금융 이슈 요약", "금융", "이번 주 앞", "알아만 둘 것"];

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, x-tick", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }

// ---------- 시각 (한국 시각, 하루 기준 오전 2시) ----------
const pad = (n: number) => String(n).padStart(2, "0");
function kst(d = new Date()) { const k = new Date(d.getTime() + 9 * 36e5); return { y: k.getUTCFullYear(), mo: k.getUTCMonth() + 1, d: k.getUTCDate(), h: k.getUTCHours(), mi: k.getUTCMinutes(), wd: k.getUTCDay(), ymd: k.toISOString().slice(0, 10), min: k.getUTCHours() * 60 + k.getUTCMinutes() }; }
const logicalDay = () => kst(new Date(Date.now() - 2 * 36e5)).ymd; // 0~2시는 어제
const nowIso = () => { const k = kst(); return `${k.ymd}T${pad(k.h)}:${pad(k.mi)}:00+09:00`; };

// ---------- 저장값 ----------
async function getState(k: string) { const { data } = await db.from("bp_state").select("v").eq("k", k).maybeSingle(); return data?.v ?? null; }
async function setState(k: string, v: unknown) { await db.from("bp_state").upsert({ k, v, updated_at: new Date().toISOString() }); }
async function sha256(s: string) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); }
async function auth(req: Request) {
  const h = req.headers.get("authorization") || ""; const key = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  if (!key) throw new HttpError(401, "열쇠가 없어요");
  const { data } = await db.from("bp_keys").select("token_hash").eq("token_hash", await sha256(key)).eq("revoked", false).maybeSingle();
  if (!data) throw new HttpError(401, "열쇠가 맞지 않아요");
}

// ---------- 노션 ----------
let NT = "";
async function notion(path: string, method = "GET", body?: unknown) {
  if (!NT) NT = String((await getState("notion")) || "");
  if (!NT) throw new HttpError(412, "노션 연결이 아직 없어요. 설정에서 노션 토큰을 넣어 주세요");
  for (let i = 0; i < 3; i++) {
    const r = await fetch("https://api.notion.com/v1" + path, { method, headers: { Authorization: "Bearer " + NT, "Notion-Version": "2025-09-03", "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 429) { await new Promise((z) => setTimeout(z, 800 * (i + 1))); continue; }
    const j = await r.json();
    if (!r.ok) throw new HttpError(r.status === 404 ? 424 : 502, `노션 오류(${r.status}): ${j.message || ""}`.slice(0, 200));
    return j;
  }
  throw new HttpError(503, "노션이 잠시 바빠요. 조금 뒤 다시 해 주세요");
}
async function query(ds: string, filter?: unknown, sorts?: unknown, max = 100) {
  const out: any[] = []; let cursor: string | undefined;
  do {
    const j = await notion(`/data_sources/${ds}/query`, "POST", { filter, sorts, page_size: Math.min(100, max - out.length), start_cursor: cursor });
    out.push(...j.results); cursor = j.has_more ? j.next_cursor : undefined;
  } while (cursor && out.length < max);
  return out;
}
const txt = (a: any[]) => (a || []).map((x) => x.plain_text).join("");
function val(p: any): any {
  if (!p) return null;
  switch (p.type) {
    case "title": return txt(p.title); case "rich_text": return txt(p.rich_text);
    case "select": return p.select?.name ?? null; case "multi_select": return (p.multi_select || []).map((x: any) => x.name);
    case "date": return p.date?.start ?? null; case "checkbox": return !!p.checkbox; case "number": return p.number;
    case "url": return p.url; case "created_time": return p.created_time; default: return null;
  }
}
const props = (pg: any) => { const o: any = { id: pg.id, url: pg.url }; for (const [k, v] of Object.entries(pg.properties || {})) o[k] = val(v); return o; };
const rt = (s: string) => ({ rich_text: [{ text: { content: String(s).slice(0, 1900) } }] });
const title = (s: string) => ({ title: [{ text: { content: String(s).slice(0, 200) } }] });
const dayOfIso = (s: string | null) => { if (!s) return ""; if (s.length <= 10) return s; return kst(new Date(s)).ymd; };
const dayOfIsoLogical = (s: string | null) => { if (!s) return ""; if (s.length <= 10) return s; return kst(new Date(new Date(s).getTime() - 2 * 36e5)).ymd; };

// ---------- 일정 (구글 캘린더 비공개 iCal) ----------
// 근무 요일·기상 시각·큰 날짜·목표 열량은 bp_state 'cfg'에만: {work:{요일:[시작,끝]}, wake:{요일:분}, miles:[[날짜,이름]], kcal}
type Cfg = { work: Record<string, [string, string]>; wake: Record<string, number>; miles: [string, string][]; kcal: number };
let CFG: Cfg = { work: {}, wake: {}, miles: [], kcal: 2500 };
async function loadCfg(errs?: string[]) {
  const c = await getState("cfg");
  if (!c?.work) errs?.push("근무 요일 설정을 못 읽었어요");
  CFG = { work: c?.work || {}, wake: c?.wake || {}, miles: Array.isArray(c?.miles) ? c.miles.filter((m: any) => Array.isArray(m) && /^\d{4}-\d\d-\d\d$/.test(m[0]) && m[1]) : [], kcal: Number(c?.kcal) || 2500 };
}
const wakeOf = (w: any, wd: number) => w.work ? (CFG.wake[wd] ?? 8 * 60) : 10 * 60;
const OFF_RE = /휴무|연차|휴가|병가|오프/, WORK_RE = /출근|근무/;
const icsCache = new Map<string, { at: number; text: string }>(), evCache = new Map<string, { at: number; ev: any[] }>();
// 캘린더 여러 개: bp_state 'cals' = [{name,url}] (옛 'ics' 하나도 읽음). 이름 '근무' 캘린더는 근무일 판단에만 씀
async function calList(): Promise<{ name: string; url: string }[]> {
  const c = await getState("cals"); if (Array.isArray(c) && c.length) return c;
  const u = String((await getState("ics")) || ""); return u ? [{ name: "일정", url: u }] : [];
}
async function icsText(url: string) {
  const c = icsCache.get(url); if (c && Date.now() - c.at < 5 * 60e3) return c.text;
  const r = await fetch(url); if (!r.ok) throw new Error(String(r.status));
  const text = await r.text(); icsCache.set(url, { at: Date.now(), text }); return text;
}
// fromDay~toDay(둘 다 포함). 일부 캘린더만 못 읽으면 errs에 남기고 나머지를 돌려줌
async function calEvents(fromDay: string, toDay: string, errs?: string[]) {
  const cals = await calList(); if (!cals.length) return null;
  const key = fromDay + toDay, hit = evCache.get(key); if (hit && Date.now() - hit.at < 5 * 60e3) return hit.ev;
  const all: any[] = [], bad: string[] = [];
  await Promise.all(cals.map(async (c) => { try { for (const e of parseIcs(await icsText(c.url), fromDay, addDay(toDay, 1))) all.push({ ...e, cal: c.name }); } catch { bad.push(c.name); } }));
  if (bad.length === cals.length) throw new Error("캘린더를 못 읽었어요(" + bad.join(", ") + ")");
  const ev = all.filter((e) => e.day >= fromDay && e.day <= toDay).sort((a, b) => (a.day + (a.allDay ? "0" : "1" + a.start)).localeCompare(b.day + (b.allDay ? "0" : "1" + b.start)));
  if (bad.length) { errs?.push(`일정: ${bad.join(", ")} 캘린더를 못 읽었어요`); return ev; }
  if (evCache.size > 20) evCache.clear(); evCache.set(key, { at: Date.now(), ev });
  return ev;
}
function parseIcs(text: string, lo: string, hi: string) {
  const comp = new ICAL.Component(ICAL.parse(text));
  for (const tz of comp.getAllSubcomponents("vtimezone")) ICAL.TimezoneService.register(tz);
  const loT = new Date(lo + "T00:00:00+09:00").getTime(), hiT = new Date(hi + "T00:00:00+09:00").getTime();
  const out: any[] = [], exc = new Set<string>();
  const tkey = (t: any) => t.isDate ? t.toString() : String(t.toJSDate().getTime());
  const vev = comp.getAllSubcomponents("vevent");
  for (const v of vev) { const rid = v.getFirstPropertyValue("recurrence-id"); if (rid) exc.add(v.getFirstPropertyValue("uid") + "|" + tkey(rid)); }
  const push = (ev: any, s: any, e: any) => {
    if (String(ev.component.getFirstPropertyValue("status") || "").toUpperCase() === "CANCELLED") return;
    const allDay = !!s.isDate; const sj = allDay ? new Date(s.toString() + "T00:00:00+09:00") : s.toJSDate();
    const ej = e ? (allDay ? new Date(e.toString() + "T00:00:00+09:00") : e.toJSDate()) : sj;
    if (ej.getTime() <= loT || sj.getTime() >= hiT) return;
    // 여러 날 종일 일정은 날마다 한 줄
    if (allDay) { const end = Math.max(ej.getTime(), sj.getTime() + 864e5); for (let t = sj.getTime(); t < end; t += 864e5) { if (t >= loT && t < hiT) out.push({ day: kst(new Date(t)).ymd, allDay, title: ev.summary || "(제목 없음)", loc: ev.location || "" }); } return; }
    const k = kst(sj), ke = kst(ej);
    out.push({ day: k.ymd, allDay, start: `${pad(k.h)}:${pad(k.mi)}`, end: `${pad(ke.h)}:${pad(ke.mi)}`, title: ev.summary || "(제목 없음)", loc: ev.location || "" });
  };
  for (const v of vev) {
    const ev = new ICAL.Event(v);
    if (v.getFirstPropertyValue("recurrence-id")) { push(ev, ev.startDate, ev.endDate); continue; }
    if (!ev.isRecurring()) { push(ev, ev.startDate, ev.endDate); continue; }
    const it = ev.iterator(); let n = 0, t;
    const dur = ev.endDate ? ev.endDate.subtractDate(ev.startDate) : null;
    while ((t = it.next()) && n++ < 5000) {
      const tj = t.isDate ? new Date(t.toString() + "T00:00:00+09:00").getTime() : t.toJSDate().getTime();
      if (tj >= hiT) break; if (tj < loT - 40 * 864e5) continue;
      if (exc.has(ev.uid + "|" + tkey(t))) continue;
      const e = dur ? t.clone() : null; if (e && dur) e.addDuration(dur);
      push(ev, t, e);
    }
  }
  return out;
}
function workOf(day: string, ev: any[] | null) {
  const wd = wdOf(day), todays = (ev || []).filter((e) => e.day === day);
  const off = todays.find((e) => OFF_RE.test(e.title) && (e.allDay || e.cal === "근무"));
  const extra = todays.find((e) => !OFF_RE.test(e.title) && (e.cal === "근무" || (e.allDay && WORK_RE.test(e.title))));
  const fixed = CFG.work[wd];
  if (off) return { work: false, note: off.title };
  // 근무 캘린더에 시간이 있는 일정이면 그 시간이 우선(대진·시간 변경)
  if (extra && !extra.allDay) return { work: true, start: extra.start, end: extra.end, note: extra.title };
  if (fixed) return { work: true, start: fixed[0], end: fixed[1] };
  if (extra) return { work: true, start: "", end: "", note: extra.title };
  return { work: false };
}
// 무음: 근무일 기상 전, 휴무일 10:00 전, 23:30 뒤
function quietNow(ev: any[] | null) {
  const k = kst(); if (k.min >= 23 * 60 + 30) return true;
  return k.min < wakeOf(workOf(k.ymd, ev), k.wd);
}
const filterCal = (ev: any[] | null) => (ev || []).filter((e) => e.cal !== "근무" && !(e.allDay && (WORK_RE.test(e.title) && !OFF_RE.test(e.title))));

// ---------- 오늘 데이터 ----------
const safe = async <T>(f: () => Promise<T>, d: T, errs: string[], name: string) => { try { return await f(); } catch (e) { errs.push(`${name}: ${(e as Error).message}`); if (e instanceof HttpError && e.status === 412) throw e; return d; } };
async function today() {
  const day = logicalDay(), calDay = kst().ymd, tmr = addDay(day, 1);
  const since21 = addDay(day, -21), since45 = addDay(day, -45);
  const errs: string[] = []; await loadCfg(errs);
  const [briefRows, inboxRows, pillRows, itemRows, logRows, ev, led, alerts, mindRows] = await Promise.all([
    safe(() => query(DS.brief, { property: "날짜", date: { equals: calDay } }, [{ timestamp: "created_time", direction: "descending" }], 5), [], errs, "브리핑"),
    safe(() => query(DS.inbox, { or: [{ and: [{ property: "완료", checkbox: { equals: false } }, { property: "마감일", date: { on_or_before: day } }] }, { property: "완료일", date: { equals: day } }] }, [{ property: "마감일", direction: "ascending" }], 60), [], errs, "할 일"),
    safe(() => query(DS.pill, { property: "먹은 시각", date: { on_or_after: since21 } }, [{ property: "먹은 시각", direction: "descending" }], 200), [], errs, "약"),
    safe(() => query(DS.hitem, { property: "그만둠", checkbox: { equals: false } }, [{ property: "순서", direction: "ascending" }], 100), [], errs, "습관"),
    safe(() => query(DS.hlog, { property: "날짜", date: { on_or_after: since45 } }, undefined, 400), [], errs, "습관 기록"),
    safe(() => calEvents(day, tmr, errs), null as any, errs, "일정"),
    safe(async () => { const { data, error } = await db.rpc("ledger_month_summary_for", { p_owner: OWNER, p_month: calDay.slice(0, 7) }); if (error) throw new Error(error.message); return data; }, null as any, errs, "장부"),
    safe(async () => { const { data } = await db.from("bp_alerts").select("id,kind,title,body,view,link,created_at,sent_at").gte("created_at", new Date(Date.now() - 7 * 864e5).toISOString()).order("created_at", { ascending: false }).limit(80); return data || []; }, [], errs, "알림함"),
    safe(() => query(DS.retro, { property: "날짜", date: { equals: addDay(day, -1) } }, undefined, 5), [], errs, "어제 마음가짐"),
  ]);
  // 브리핑: 같은 날 여러 줄이면 예약 작업 줄 먼저, 빈 칸은 다른 줄에서(허브 briefMerge와 같음)
  const rows = briefRows.map(props).sort((a: any, b: any) => (String(b["작성"] || "").includes("예약 작업") ? 1 : 0) - (String(a["작성"] || "").includes("예약 작업") ? 1 : 0));
  const brief: any = rows.length ? { url: rows[0].url, day: calDay } : null;
  if (brief) for (const f of BRIEF_FIELDS) brief[f] = (rows.find((r: any) => String(r[f] || "").trim())?.[f]) || "";
  const pills = pillRows.map(props).filter((r: any) => r["이름"] !== "취소됨").map((r: any) => ({ id: r.id, kind: r["종류"], day: dayOfIsoLogical(r["먹은 시각"]), at: r["먹은 시각"] }));
  const logs = logRows.map(props).map((r: any) => ({ id: r.id, name: r["이름"], kind: r["종류"], day: dayOfIso(r["날짜"]), n: r["수"], state: r["상태"], memo: r["메모"] }));
  const items = itemRows.map(props).map((r: any) => ({ name: r["이름"], kind: r["종류"], group: r["묶음"], days: r["요일"] || [], goal: r["목표"] || "" }));
  const inbox = inboxRows.map(props).map((r: any) => ({ id: r.id, url: r.url, title: r["할 일"], due: r["마감일"], area: r["영역"], prio: r["우선순위"], goal: r["목표"] || "", done: !!r["완료"] }));
  const w = workOf(day, ev), wt = workOf(tmr, ev);
  const cal = ev ? filterCal(ev) : null;
  return {
    now: nowIso(), day, wd: wdOf(day), work: w, wake: wakeOf(w, wdOf(day)),
    mile: CFG.miles.filter((m) => m[0] >= day).sort((a, b) => a[0].localeCompare(b[0]))[0] || null,
    mind: mindRows.map(props).map((r: any) => String(r["내일 마음가짐"] || "").trim()).find(Boolean) || "", tomorrow: { day: tmr, work: wt },
    brief, inbox, pills, items, logs, cal: cal ? { today: cal.filter((e) => e.day === day), tomorrow: cal.filter((e) => e.day === tmr) } : null,
    ledger: led ? { budget_left: led.budget_left, per_day_left: led.per_day_left, days_left: led.days_left, incen_left: led.incen_left, incen_enabled: led.incen_enabled, incen_limit: led.incen_limit, var_budget: led.var_budget } : null,
    alerts, hub: HUB, errs,
  };
}

// ---------- 달력·돈·건강·기록 (읽기만) ----------
const monthArg = (url: URL) => { const m = url.searchParams.get("m") || logicalDay().slice(0, 7); if (!isMonth(m)) throw new HttpError(400, "달은 2027-01처럼 적어 주세요"); return m; };
async function month(m: string) {
  const errs: string[] = []; await loadCfg(errs);
  const first = m + "-01", last = `${m}-${pad(daysIn(m))}`;
  const ev = await safe(() => calEvents(first, last, errs), null as any, errs, "일정"), cal = filterCal(ev);
  const days = [...Array(daysIn(m))].map((_, i) => { const day = addDay(first, i); return { day, work: workOf(day, ev), miles: CFG.miles.filter((x) => x[0] === day).map((x) => x[1]), ev: cal.filter((e) => e.day === day).map(({ allDay, start, end, title, loc }) => ({ allDay, start, end, title, loc })) }; });
  return { month: m, today: logicalDay(), days, linked: ev !== null || errs.length > 0, errs };
}
async function ledgerDocs(collection: string, fromMonth?: string, toMonth?: string) {
  const out: any[] = [];
  for (let i = 0; ; i += 1000) {
    let q = db.from("docs").select("id,data").eq("owner", OWNER).eq("collection", collection);
    if (fromMonth) q = q.gte("data->>month", fromMonth); if (toMonth) q = q.lte("data->>month", toMonth);
    const { data, error } = await q.order("id").range(i, i + 999); if (error) throw new Error("장부: " + error.message);
    out.push(...(data || [])); if ((data || []).length < 1000) return out;
  }
}
async function money(m: string) {
  const now = kst().ymd, cur = m === now.slice(0, 7);
  const [sum, expenses, settings, fixed] = await Promise.all([
    db.rpc("ledger_month_summary_for", { p_owner: OWNER, p_month: m }),
    ledgerDocs("expenses", cur ? shiftMonth(m, -2) : m, m), cur ? ledgerDocs("settings") : [], cur ? ledgerDocs("fixed") : [],
  ]);
  if (sum.error) throw new Error("장부: " + sum.error.message);
  return moneyView({ month: m, today: now, summary: sum.data, expenses: expenses.map((r) => r.data), settings: settings.find((r) => r.id === "main")?.data || {}, fixed: fixed.map((r) => r.data) });
}
async function health() {
  const day = logicalDay(), errs: string[] = [];
  const [rows, body, meals] = await Promise.all([
    safe(() => query(DS.health, { property: "날짜", date: { on_or_after: addDay(day, -7) } }, undefined, 60), [], errs, "건강 기록"),
    safe(() => query(DS.health, { property: "체중", number: { is_not_empty: true } }, [{ property: "날짜", direction: "descending" }], 1), [], errs, "인바디"),
    safe(() => query(DS.meal, { property: "먹은 시각", date: { on_or_after: addDay(day, -1) } }, [{ property: "먹은 시각", direction: "ascending" }], 40), [], errs, "식사"),
    loadCfg(),
  ]);
  const b = body[0] ? props(body[0]) : null;
  return {
    day, days: healthDays(rows.map(props).map((r: any) => ({ day: dayOfIso(r["날짜"]), sleep: r["수면 시간"], steps: r["걸음 수"] })), day),
    body: b ? { day: dayOfIso(b["날짜"]), weight: b["체중"], muscle: b["골격근량"], fat: b["체지방률"] } : null,
    meals: meals.map(props).filter((r: any) => r["메뉴"] !== "취소됨" && dayOfIsoLogical(r["먹은 시각"]) === day)
      .map((r: any) => { const at = r["먹은 시각"], k = at.length > 10 ? kst(new Date(at)) : null; return { at: k ? `${pad(k.h)}:${pad(k.mi)}` : "", kind: r["끼니"] || "", menu: r["메뉴"] || "", kcal: r["칼로리"] ?? null }; }),
    kcal: CFG.kcal, errs,
  };
}
async function log() {
  const errs: string[] = [];
  const [retro, books, week, memos] = await Promise.all([
    safe(() => query(DS.retro, { property: "날짜", date: { on_or_after: addDay(logicalDay(), -60) } }, [{ property: "날짜", direction: "descending" }], 60), [], errs, "회고"),
    safe(() => query(DS.book, { property: "상태", select: { equals: "읽는 중" } }, [{ property: "최근 기록", direction: "descending" }], 5), [], errs, "책"),
    safe(() => query(DS.week, undefined, [{ property: "날짜", direction: "descending" }], 1), [], errs, "주간 리뷰"),
    safe(() => query(DS.memo, { property: "상태", select: { does_not_equal: "처리함" } }, [{ property: "등록", direction: "descending" }], 12), [], errs, "메모"),
  ]);
  const w = week[0] ? props(week[0]) : null;
  return {
    retro: retro.map(props).map((r: any) => retroView(r, dayOfIso(r["날짜"]))).filter(Boolean).slice(0, 20),
    books: books.map(props).map((r: any) => ({ title: r["책"], author: r["저자"] || "", at: r["진행"] || "" })),
    week: w ? { title: w["제목"] || "", day: dayOfIso(w["날짜"]), body: w["내용"] || "", next: w["다음 주 꼭 3가지"] || "" } : null,
    memos: memos.map(props).map((r: any) => ({ title: r["메모"] || "", body: r["내용"] || "", kind: r["갈래"] || "" })), errs,
  };
}

// ---------- 체크 쓰기 (허브와 같은 규칙) ----------
// 할 일 한 줄: 같은 요청 id(rid)는 몇 번 와도 한 줄만. bp_state 'todo:<rid>'를 먼저 잡은 요청만 노션에 씀
async function todoAdd(b: any, day: string) {
  const t = String(b.title || "").replace(/\s+/g, " ").trim().slice(0, 200), rid = String(b.rid || "");
  if (!t) throw new HttpError(400, "할 일을 적어 주세요"); if (!/^[\w-]{8,64}$/.test(rid)) throw new HttpError(400, "요청 번호가 없어요");
  const k = "todo:" + rid, now = () => new Date().toISOString();
  const { error } = await db.from("bp_state").insert({ k, v: {}, updated_at: now() });
  if (error) {
    if (String(error.code) !== "23505") throw new Error(error.message);
    const { data } = await db.from("bp_state").select("v,updated_at").eq("k", k).maybeSingle();
    if (data?.v?.id) return { ok: true, id: data.v.id };
    if (data && Date.now() - new Date(data.updated_at).getTime() < 60e3) throw new HttpError(503, "앞의 요청을 저장하는 중이에요");
    // 쓰다가 끊긴 요청: 시각을 그대로 둔 채 바꾸는 데 성공한 하나만 이어 감. 노션에 이미 들어갔으면 그 줄을 씀
    const { data: mine } = await db.from("bp_state").update({ updated_at: now() }).eq("k", k).eq("updated_at", data?.updated_at || "").select("k");
    if (!mine?.length) throw new HttpError(503, "앞의 요청을 저장하는 중이에요");
    const ex = await query(DS.inbox, { and: [{ property: "할 일", title: { equals: t } }, { timestamp: "created_time", created_time: { on_or_after: new Date(new Date(data!.updated_at).getTime() - 60e3).toISOString() } }] }, undefined, 1);
    if (ex[0]) { await setState(k, { id: ex[0].id }); return { ok: true, id: ex[0].id }; }
  }
  const due = /^\d{4}-\d\d-\d\d$/.test(b.day || "") ? b.day : day;
  try {
    const pg = await notion("/pages", "POST", { parent: { type: "data_source_id", data_source_id: DS.inbox }, properties: { "할 일": title(t), "마감일": { date: { start: due } } } });
    await setState(k, { id: pg.id });
    await db.from("bp_state").delete().like("k", "todo:%").lt("updated_at", new Date(Date.now() - 7 * 864e5).toISOString());
    return { ok: true, id: pg.id };
  } catch (e) { if (e instanceof HttpError && e.status !== 502) await db.from("bp_state").delete().eq("k", k); throw e; } // 확실히 안 들어간 것만 바로 다시 받음. 502는 들어갔을 수도 있어 1분 뒤 노션을 보고 이어 감
}
async function act(b: any) {
  const day = logicalDay();
  if (b.op === "pill") {
    const k = String(b.kind || ""); if (!k) throw new HttpError(400, "약 이름이 없어요");
    const pg = await notion("/pages", "POST", { parent: { type: "data_source_id", data_source_id: DS.pill }, properties: { "이름": title(k), "종류": { select: { name: k } }, "먹은 시각": { date: { start: nowIso() } }, "출처": { select: { name: "허브" } } } });
    return { ok: true, id: pg.id };
  }
  if (b.op === "pill_undo") {
    const k = String(b.kind || ""), per = k === "한약" ? 2 : 1;
    const rows = (await query(DS.pill, { and: [{ property: "종류", select: { equals: k } }, { property: "먹은 시각", date: { on_or_after: addDay(day, -1) } }] }, [{ property: "먹은 시각", direction: "descending" }], 20)).map(props).filter((r: any) => r["이름"] !== "취소됨" && dayOfIsoLogical(r["먹은 시각"]) === day);
    const tg = per > 1 ? rows.slice(0, 1) : rows;
    for (const r of tg) await notion(`/pages/${r.id}`, "PATCH", { properties: { "이름": title("취소됨"), "종류": { select: { name: "기타" } } } });
    return { ok: true, n: tg.length };
  }
  if (b.op === "habit") {
    const name = String(b.name || ""); if (!name) throw new HttpError(400, "이름이 없어요");
    const kind = b.kind === "루틴" ? "루틴" : "습관";
    const ex = (await query(DS.hlog, { and: [{ property: "이름", title: { equals: name } }, { property: "날짜", date: { equals: day } }] }, undefined, 20)).map(props).filter((r: any) => r["상태"] !== "취소됨" && r["종류"] !== "물");
    if (b.on) {
      if (ex.length) return { ok: true, id: ex[0].id };
      const p: any = { "이름": title(name), "종류": { select: { name: kind } }, "날짜": { date: { start: day } }, "상태": { select: { name: "완료" } } };
      if (b.memo) p["메모"] = rt(b.memo);
      const pg = await notion("/pages", "POST", { parent: { type: "data_source_id", data_source_id: DS.hlog }, properties: p });
      return { ok: true, id: pg.id };
    }
    for (const r of ex) await notion(`/pages/${r.id}`, "PATCH", { properties: { "상태": { select: { name: "취소됨" } } } });
    return { ok: true, n: ex.length };
  }
  if (b.op === "water") {
    const n = Math.max(0, Math.min(8, Number(b.n) || 0));
    const ex = (await query(DS.hlog, { and: [{ property: "종류", select: { equals: "물" } }, { property: "날짜", date: { equals: day } }] }, undefined, 5)).map(props);
    if (ex[0]) { await notion(`/pages/${ex[0].id}`, "PATCH", { properties: { "수": { number: n } } }); return { ok: true, n }; }
    await notion("/pages", "POST", { parent: { type: "data_source_id", data_source_id: DS.hlog }, properties: { "이름": title("물"), "종류": { select: { name: "물" } }, "날짜": { date: { start: day } }, "수": { number: n }, "상태": { select: { name: "완료" } } } });
    return { ok: true, n };
  }
  if (b.op === "todo") {
    const id = String(b.id || ""); if (!/^[0-9a-f-]{32,36}$/.test(id)) throw new HttpError(400, "할 일 id가 맞지 않아요");
    await notion(`/pages/${id}`, "PATCH", { properties: { "완료": { checkbox: !!b.done }, "완료일": { date: b.done ? { start: day } : null } } });
    return { ok: true };
  }
  if (b.op === "todo_add") return await todoAdd(b, day);
  throw new HttpError(400, "모르는 동작이에요");
}

// ---------- 웹 푸시 ----------
let APP: any = null;
async function appServer() {
  if (APP) return APP;
  const v = await getState("vapid"); const keys = await webpush.importVapidKeys(v, { extractable: false });
  APP = { server: await webpush.ApplicationServer.new({ contactInformation: "https://kmoris0122-source.github.io/biseo-phone/", vapidKeys: keys }), pub: await webpush.exportApplicationServerKey(keys) };
  return APP;
}
async function pushAll(msg: { id?: number; title: string; body?: string; view?: string; link?: string; kind?: string }) {
  const { server } = await appServer(); const { data: subs } = await db.from("bp_subs").select("*");
  let ok = 0;
  for (const s of subs || []) {
    try {
      await server.subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }).pushTextMessage(JSON.stringify(msg), { urgency: webpush.Urgency?.High ?? "high", ttl: 6 * 3600 });
      ok++; await db.from("bp_subs").update({ last_ok: new Date().toISOString(), fails: 0 }).eq("endpoint", s.endpoint);
    } catch (e) {
      const st = (e as any)?.response?.status;
      if (st === 404 || st === 410 || (s.fails || 0) >= 20) await db.from("bp_subs").delete().eq("endpoint", s.endpoint);
      else await db.from("bp_subs").update({ fails: (s.fails || 0) + 1 }).eq("endpoint", s.endpoint);
      console.warn("push fail", st, String(e).slice(0, 200));
    }
  }
  return ok;
}
async function addAlert(a: { kind: string; title: string; body?: string; view?: string; link?: string; src: string }) {
  const { data, error } = await db.from("bp_alerts").insert(a).select("id").maybeSingle();
  if (error) { if (String(error.code) === "23505") return null; throw new Error(error.message); }
  return data?.id ?? null;
}
async function flush(quiet: boolean) {
  if (quiet) return 0;
  const { data } = await db.from("bp_alerts").select("*").is("sent_at", null).gte("created_at", new Date(Date.now() - 864e5).toISOString()).order("created_at");
  let n = 0;
  for (const a of data || []) { await pushAll({ id: a.id, title: a.title, body: a.body || "", view: a.view || "", link: a.link || "", kind: a.kind }); await db.from("bp_alerts").update({ sent_at: new Date().toISOString() }).eq("id", a.id); n++; }
  return n;
}
const firstLine = (s: string) => String(s || "").split("\n").map((x) => x.replace(/^[-•\s]+/, "").split("|")[0].trim()).find(Boolean) || "";

// ---------- 5분마다 ----------
async function tick() {
  const k = kst(), day = logicalDay(), out: any = {}; await loadCfg();
  const flags = (await getState("flags")) || {};
  let ev: any[] | null = null; try { ev = await calEvents(day, addDay(day, 1)); } catch (e) { out.cal = String(e); }
  const quiet = quietNow(ev); out.quiet = quiet;
  // 1) 노션 '폰 알림' 표 → 알림함(보냄 체크)
  try {
    const rows = (await query(DS.alert, { property: "보냄", checkbox: { equals: false } }, undefined, 20)).map(props);
    for (const r of rows) {
      const at = r["보낼 시각"]; if (at && at.length > 10 && new Date(at).getTime() > Date.now()) continue;
      const kindMap: any = { "브리핑": "brief", "메일": "alerts", "일정": "today", "기한": "today", "회고": "night" };
      await addAlert({ kind: r["종류"] || "기타", title: r["제목"] || "알림", body: r["본문"] || "", view: kindMap[r["종류"]] || "alerts", link: r["링크"] || "", src: "n:" + r.id });
      await notion(`/pages/${r.id}`, "PATCH", { properties: { "보냄": { checkbox: true } } });
    }
    out.notion = rows.length;
  } catch (e) { out.notionErr = String(e).slice(0, 200); }
  // 2) 아침 브리핑(오늘 줄이 생기면 한 번)
  if (flags.brief === true && k.h >= 5) {
    try {
      const st = await getState("brief_day");
      if (st !== k.ymd) {
        const rows = (await query(DS.brief, { property: "날짜", date: { equals: k.ymd } }, undefined, 5)).map(props);
        const main = rows.find((r: any) => String(r["작성"] || "").includes("예약 작업")) || (k.min >= 10 * 60 + 30 ? rows[0] : null);
        if (main) {
          const lead = firstLine(main["지금 챙길 것"]) || firstLine(main["개인 요약"]) || firstLine(main["날씨"]);
          await addAlert({ kind: "브리핑", title: "아침 브리핑", body: lead || "오늘 브리핑이 왔어요", view: "brief", src: "brief:" + k.ymd });
          await setState("brief_day", k.ymd); out.brief = true;
        }
      }
    } catch (e) { out.briefErr = String(e).slice(0, 200); }
  }
  // 3) 21:50 빠진 약·루틴(있을 때만)
  if (flags.missed !== false && k.min >= 21 * 60 + 50 && k.min < 23 * 60 + 30 && (await getState("missed_day")) !== day) {
    try {
      await setState("missed_day", day);
      const t = await today(); const left = missing(t);
      if (left.length) await addAlert({ kind: "체크", title: `아직 안 한 것 ${left.length}개`, body: left.join(" · "), view: "today", src: "missed:" + day });
      out.missed = left.length;
    } catch (e) { out.missedErr = String(e).slice(0, 200); }
  }
  // 4) 회고(토~목 22:30, 금 23:00) — 설정에서 켰을 때만(지금은 메인 채널 예약 작업이 보냄)
  const retroAt = k.wd === 5 ? 23 * 60 : 22 * 60 + 30;
  if (flags.retro === true && k.min >= retroAt && k.min < 23 * 60 + 30 && (await getState("retro_day")) !== day) {
    try {
      await setState("retro_day", day);
      const t = await today(); const o = skPlan(t.logs, day);
      await addAlert({ kind: "회고", title: "회고할 시간이에요", body: o.pre ? "오늘 하루를 돌아봐요" : `저녁 피부는 ${skTitle(o)}. 회고는 듀엣에서 이어 써요`, view: "night", src: "retro:" + day });
    } catch (e) { out.retroErr = String(e).slice(0, 200); }
  }
  out.sent = await flush(quiet);
  // 5) 아이폰 위젯이 읽는 노션 한 줄
  try { out.widget = await widgetSync(); } catch (e) { out.widgetErr = String(e).slice(0, 200); }
  return out;
}
// bp_state 'widget_page'(노션 페이지 id)가 있을 때만. 내용이 바뀌었거나 한 시간이 지났을 때만 써요
async function widgetSync() {
  const page = String((await getState("widget_page")) || ""); if (!page) return "off";
  const t = await today();
  // 못 읽은 것이 있으면 빈 값으로 덮지 않고 앞의 줄을 그대로 둬요
  if (!t.cal || t.errs.some((e: string) => /^(할 일|약|습관|습관 기록|일정|근무 요일)/.test(e))) return "skip";
  const d = widgetData(t), sig = await sha256(JSON.stringify(d)), last = await getState("widget_sig");
  if (last?.sig === sig && Date.now() - last.at < 60 * 60e3) return "same";
  const at = Date.now();
  await notion(`/pages/${page}`, "PATCH", { properties: { "내용": { rich_text: chunks(pack({ ...d, at })).map((content: string) => ({ text: { content } })) } } });
  await setState("widget_sig", { sig, at }); return "written";
}
function missing(t: any) {
  const day = t.day, left: string[] = [];
  for (const x of pillList(t.pills, day)) { const s = pillState(t.pills, x, day); if (s.due && (!s.weekly || s.lastDay)) left.push(x.k === "한약" ? `한약 ${s.txt}` : x.k); }
  const o = skPlan(t.logs, day); const done = (n: string) => t.logs.some((r: any) => r.day === day && r.name === n && r.state !== "취소됨");
  if (!done("피부 아침")) left.push("아침 피부"); if (!o.pre && !done("피부 저녁")) left.push("저녁 피부");
  const wk = t.work.work ? "근무일" : "휴무일";
  for (const it of t.items) { if (it.kind === "루틴" && !it.days.includes(wk)) continue; if (!done(it.name)) left.push(it.name); }
  return left;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url); const path = url.pathname.replace(/^.*\/biseo-phone/, "") || "/";
  try {
    if (path === "/tick") {
      if (req.headers.get("x-tick") !== (await getState("tick"))) throw new HttpError(401, "no");
      return json(await tick());
    }
    if (path === "/vapid") return json({ key: (await appServer()).pub });
    await auth(req);
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    if (path === "/today") return json(await today());
    if (path === "/month") return json(await month(monthArg(url)));
    if (path === "/money") return json(await money(monthArg(url)));
    if (path === "/health") return json(await health());
    if (path === "/log") return json(await log());
    if (path === "/act") return json(await act(body));
    if (path === "/sub") {
      const s = body.sub; if (!s?.endpoint || !s?.keys?.p256dh) throw new HttpError(400, "구독 정보가 없어요");
      await db.from("bp_subs").upsert({ endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, ua: String(body.ua || "").slice(0, 200), fails: 0 });
      return json({ ok: true });
    }
    if (path === "/unsub") { await db.from("bp_subs").delete().eq("endpoint", String(body.endpoint || "")); return json({ ok: true }); }
    if (path === "/test") { const id = await addAlert({ kind: "시험", title: "알림 시험", body: "비서 알림이 잘 와요", view: "alerts", src: "test:" + Date.now() }); await flush(false); return json({ ok: true, id }); }
    if (path === "/setup") {
      if (typeof body.notion === "string" && body.notion.trim()) {
        const tok = body.notion.trim(); if (!/^(ntn_|secret_)[A-Za-z0-9]{20,}$/.test(tok)) throw new HttpError(400, "노션 토큰 모양이 아니에요(ntn_로 시작해요)");
        const old = NT; NT = tok;
        try { await notion(`/data_sources/${DS.inbox}`); } catch (_) { NT = old; throw new HttpError(400, "토큰은 받았는데 노션 표를 못 열었어요. 'AI 비서 (비서 허브)' 페이지 ⋯ → 연결에 이 통합을 추가해 주세요"); }
        await setState("notion", tok);
      }
      if (typeof body.ics === "string") {
        const u = body.ics.trim(); if (u && !/^https:\/\/calendar\.google\.com\/calendar\/ical\/.+\.ics$/.test(u)) throw new HttpError(400, "구글 캘린더 '비공개 주소(iCal 형식)'를 넣어 주세요");
        if (u) { const r = await fetch(u); if (!r.ok) throw new HttpError(400, "이 주소로 캘린더를 못 읽었어요(" + r.status + ")"); }
        await setState("ics", u);
        const cs = (await calList()).filter((c) => c.name !== "일정"); if (u) cs.unshift({ name: "일정", url: u }); await setState("cals", cs); icsCache.clear(); evCache.clear();
      }
      if (body.flags && typeof body.flags === "object") await setState("flags", { ...((await getState("flags")) || {}), ...body.flags });
      return json({ ok: true, notion: !!(await getState("notion")), ics: (await calList()).length, flags: (await getState("flags")) || {} });
    }
    if (path === "/status") return json({ notion: !!(await getState("notion")), ics: (await calList()).length, flags: (await getState("flags")) || {}, subs: (await db.from("bp_subs").select("endpoint", { count: "exact", head: true })).count });
    throw new HttpError(404, "없는 주소예요");
  } catch (e) {
    const st = e instanceof HttpError ? e.status : 500;
    if (st === 500) console.error(e);
    return json({ error: (e as Error).message || "오류" }, st);
  }
});
