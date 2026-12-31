// 달력·돈·건강·기록 화면. 서버가 준 값을 받아 HTML만 만들어요(누르는 일은 index.html)
import { ic } from './icons.js?v=1';
import { esc, won, man, WD, wdOf, md, mdk, day, dayDiff, shiftMonth, unesc, hm } from './util.js?v=2';

const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const empty = (t) => `<p class="mute">${t}</p>`;
const errHtml = (errs) => errs?.length ? `<section class="card err">${errs.map(esc).join('<br>')}</section>` : '';
const chev = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const say = (t, l) => { l = l.filter(Boolean); return l.length ? `<section class="card say"><h2>${t}</h2><ul>${l.map(([c, x]) => `<li class="${c}">${x}</li>`).join('')}</ul></section>` : ''; };
const monthNav = (m, max) => `<div class="mnav"><button type="button" class="ib" data-month="${shiftMonth(m, -1)}" aria-label="지난달">${chev('M15 5l-7 7 7 7')}</button><b class="num">${m.slice(0, 4)}년 ${Number(m.slice(5))}월</b><button type="button" class="ib" data-month="${shiftMonth(m, 1)}" aria-label="다음 달"${max && m >= max ? ' disabled' : ''}>${chev('M9 5l7 7-7 7')}</button></div>`;

// 막대: [{x, v, t}] v가 null이면 기록 없음. 많으면(하루 지출) 가장 큰 날과 마지막 날만 숫자를 붙임
function bars(d, unit) {
  const max = Math.max(...d.map((b) => b.v || 0), 0) || 1, many = d.length > 10, top = d.findIndex((b) => b.v === max), last = d.length - 1;
  const show = (i) => !many || i === last || (i === top && last - top > 2);
  return `<div class="bars${many ? ' many' : ''}" role="img" aria-label="${esc(d.map((b) => `${b.t || b.x} ${b.v == null ? '기록 없음' : b.l || b.v + unit}`).join(', '))}">${d.map((b, i) => `<div class="b${i === last ? ' last' : ''}" title="${esc(`${b.t || b.x} ${b.v == null ? '기록 없음' : b.l || b.v + unit}`)}"><span class="v num">${show(i) ? (b.v == null ? '–' : b.l || b.v.toLocaleString('ko-KR')) : ''}</span><i style="height:calc((100% - 40px) * ${b.v ? Math.max(.01, b.v / max).toFixed(3) : 0})"></i><span class="x num">${!many || i === 0 || (i + 1) % 5 === 0 ? b.x : ''}</span></div>`).join('')}</div>`;
}

// ---------- 달력 ----------
export function calView(d, sel) {
  const pick = d.days.find((x) => x.day === sel) || d.days.find((x) => x.day === d.today) || d.days[0];
  const blank = wdOf(d.days[0].day), weeks = Math.ceil((blank + d.days.length) / 7);
  const label = (e) => `${e.allDay ? '' : e.start + ' '}${e.title}`;
  const workTxt = (w) => w.work ? `근무${w.start ? ' ' + w.start.replace(/^0/, '') : ''}` : '';
  const cell = (x) => { const all = [...x.miles.map((t) => ({ t, big: true })), ...x.ev.map((e) => ({ t: label(e) }))], few = all.length > 3 ? all.slice(0, 2) : all;
    return `<button type="button" class="${x.work.work ? 'wk' : ''}${x.day === d.today ? ' td' : ''}${x.day === pick.day ? ' sel' : ''}" data-day="${x.day}" aria-pressed="${x.day === pick.day}" aria-label="${esc([mdk(x.day), workTxt(x.work), ...all.map((e) => e.t)].filter(Boolean).join(', '))}"><span class="dh"><b class="num">${Number(x.day.slice(8))}</b><small class="num">${workTxt(x.work)}</small></span><span class="es">${few.map((e) => `<span class="e${e.big ? ' big' : ''}">${esc(e.t)}</span>`).join('')}${all.length > few.length ? `<span class="more">외 ${all.length - few.length}개</span>` : ''}</span></button>`; };
  const w = pick.work, items = [w.work ? { tm: w.start ? `${w.start}~${w.end}` : '', t: '근무' + (w.note ? ', ' + w.note : '') } : w.note ? { tm: '종일', t: w.note } : null,
    ...pick.miles.map((t) => ({ tm: '큰 날짜', t })), ...pick.ev.filter((e) => !(w.note && e.allDay && e.title === w.note)).map((e) => ({ tm: e.allDay ? '종일' : `${e.start}~${e.end}`, t: e.title, loc: e.loc }))].filter(Boolean);
  return { title: '달력', say: `${Number(d.month.slice(5))}월`, sub: d.linked ? `색 칸은 근무일, 이 달 ${d.days.filter((x) => x.work.work).length}일` : '캘린더가 아직 연결되지 않아 근무일만 보여요', tool: monthNav(d.month),
    html: `${errHtml(d.errs)}<section class="card calcard"><div class="cal" style="--w:${weeks}">${WD.map((x) => `<div class="h">${x}</div>`).join('')}${'<div></div>'.repeat(blank)}${d.days.map(cell).join('')}${'<div></div>'.repeat(weeks * 7 - blank - d.days.length)}</div></section>
    <section class="card dayl"><h2>${day(pick.day)}</h2>${items.length ? items.map((e) => `<div class="ev"><span class="tm num">${esc(e.tm)}</span><span>${esc(e.t)}${e.loc ? ` <span class="mute t13">${esc(e.loc)}</span>` : ''}</span></div>`).join('') : empty('일정이 없어요.')}</section>` };
}

// ---------- 돈 ----------
export function moneyViewHtml(d, thisMonth, ledgerUrl) {
  const s = d.summary, mo = Number(d.month.slice(5)), bud = Number(s.var_budget) || 0, used = Number(s.budget_used) || 0, pct = (v) => bud > 0 ? Math.max(0, Math.min(100, v / bud * 100)) : 0;
  const diff = Number(s.pace_diff) || 0, left = Number(s.budget_left) || 0;
  const sum = cats => cats.reduce((a, c) => a + c.amount, 0);
  const title = !d.current ? `${mo}월 생활비는 ${man(used)} 썼어요` : left < 0 ? `생활비가 예산보다 ${man(-left)} 넘었어요` : Math.abs(diff) < 1000 ? '생활비를 계획대로 쓰고 있어요' : `생활비는 계획보다 ${man(Math.abs(diff))} ${diff > 0 ? '더' : '덜'} 썼어요`;
  const cats = (s.by_category || []).filter((c) => c.amount > 0), top = cats.length > 8 ? cats.slice(0, 7) : cats, rest = cats.slice(top.length).reduce((a, c) => a + c.amount, 0);
  if (rest) top.push({ category: '그 외', amount: rest });
  const mx = Math.max(...top.map((c) => c.amount), 1);
  const dl = d.daily.map((v, i) => ({ x: String(i + 1), t: `${mo}/${i + 1}`, v: Math.round(v / 1000) / 10 }));
  const c0 = cats[0], W = (n) => `<b class="num">${won(Math.round(n))}원</b>`;
  const ins = say(d.current ? '이번 달 한눈에' : `${mo}월 한눈에`, [!d.current ? [left < 0 ? 'bad' : 'good', `생활비를 ${W(used)} 썼어요. 예산${left < 0 ? '보다 ' + W(-left) + ' 넘었어요' : '에서 ' + W(left) + ' 남겼어요'}`] : left < 0 ? ['bad', `생활비가 예산보다 ${W(-left)} 넘었어요`] : Math.abs(diff) < 1000 ? ['good', '생활비를 계획대로 쓰고 있어요'] : [diff > 0 ? 'warn' : 'good', `계획보다 ${W(Math.abs(diff))} ${diff > 0 ? '더' : '덜'} 쓰고 있어요`],
    c0 && ['', `<b>${esc(c0.category)}</b>에 가장 많이 썼어요. 전체의 <b class="num">${Math.round(c0.amount / sum(cats) * 100)}%</b> (${man(c0.amount)})`], d.upcoming?.length && ['', `한 달 안에 <b class="num">${d.upcoming.length}건, ${won(d.upcoming.reduce((a, u) => a + Number(u.amount || 0), 0))}원</b> 나가요`]]);
  const row = (a, b, c) => `<div class="line">${a}<span class="t">${b}</span><span class="num">${c}</span></div>`;
  let seen = ''; const once = (x) => { const r = x === seen ? '' : x; seen = x; return r; }; // 같은 날은 날짜를 한 번만
  return { title: '돈', say: title, sub: (s.last_updated ? `장부에 ${esc(md(s.last_updated.slice(0, 10)))} ${esc(s.last_updated.slice(11))}에 적은 것까지` : '장부에서 읽어요'), tool: monthNav(d.month, thisMonth),
    html: `${ins}<div class="g two"><div class="col"><section class="card k-money"><h2>${ic('won')}${left < 0 ? '넘은 생활비' : '남은 생활비'}${bud ? `<span class="r num">예산의 ${Math.round(Math.abs(left) / bud * 100)}%</span>` : ''}</h2><div class="top2"><b class="huge num${left < 0 ? ' over' : ''}">${won(Math.abs(left))}원</b></div>
      <div class="meter" role="img" aria-label="예산의 ${Math.round(bud ? used / bud * 100 : 0)}퍼센트 사용${d.current ? `, 오늘까지 계획은 ${Math.round(pct(s.plan_to_date))}퍼센트` : ''}"><i class="${left < 0 ? 'over' : ''}" style="width:${pct(used)}%"></i>${d.current ? `<u style="left:${pct(s.plan_to_date)}%"></u>` : ''}</div>
      <div class="mute num t13">${won(used)}원 사용 / ${won(bud)}원${d.current ? `, 세로선은 계획` : ''}</div>${d.current && (left >= 0 || s.incen_enabled) ? `<div class="kv">${left >= 0 ? `<div class="line"><span class="t mute">하루에 쓸 수 있는 돈</span><span class="num">${won(s.per_day_left)}원</span></div>` : ''}${s.incen_enabled ? `<div class="line"><span class="t mute">인센 카드 잔액</span><span class="num">${won(s.incen_left)}원</span></div>` : ''}</div>` : ''}</section>
      <section class="card k-money"><h2>${ic('chart')}분류별 지출</h2>${top.length ? top.map((c) => `<div class="hb"><span>${esc(c.category)}</span><i style="width:${c.amount / mx * 100}%"></i><span class="num">${won(c.amount)}원</span></div>`).join('') : empty('이 달 지출이 아직 없어요.')}${s.essential_total > 0 ? '<p class="t13 mute">세금·보험 같은 필수 지출도 들어 있어요.</p>' : ''}</section>
      <section class="card fill k-money"><h2>${ic('cal')}하루 생활비<span class="r">만 원</span></h2>${dl.length ? bars(dl, '만 원') : empty('아직 시작하지 않은 달이에요.')}</section></div>
    <div class="col">${d.upcoming ? `<section class="card k-mile"><h2>${ic('card')}앞으로 나갈 돈<span class="r">한 달 안</span></h2>${d.upcoming.length ? d.upcoming.map((u) => row(`<span class="dt num">${md(u.day)}</span>`, `${esc(u.name)}${u.card ? ' <span class="mute t13">카드 고정비 포함</span>' : ''}`, won(u.amount) + '원')).join('') : empty('한 달 안에 나갈 돈이 없어요.')}</section>` : ''}
      <section class="card fill k-money"><h2>${ic('note')}${d.current ? '최근 지출' : '마지막 지출'}</h2>${d.recent.length ? d.recent.map((e) => row(`<span class="dt num">${once(e.day ? md(e.day) : '')}</span>`, `${esc(e.label)}${e.cat && e.cat !== e.label ? ` <span class="mute t13">${esc(e.cat)}</span>` : ''}`, won(e.amount) + '원')).join('') : empty('이 달 지출이 아직 없어요.')}
      <p class="t13 mute">적거나 고치는 일은 듀엣이나 <a href="${esc(ledgerUrl)}" target="_blank" rel="noopener">장부 앱</a>에서 해요.</p></section></div></div>` };
}

// ---------- 건강 ----------
// 어젯밤 수면과 걸음 한 줄(오늘 화면 요약에도 씀)
export function healthNow(d) {
  const t = d.days[6], y = d.days[5], past = d.days.slice(0, 6), sl = past.map((x) => x.sleep).filter(Boolean);
  const df = t.sleep && sl.length ? Math.round((t.sleep - avg(sl)) * 60) : 0;
  return { sleep: t.sleep ? hm(t.sleep) : '기록 없음', sleepSub: t.sleep && sl.length ? (Math.abs(df) < 5 ? '평균과 비슷해요' : `평균보다 ${hm(Math.abs(df) / 60).replace(/^0시간 /, '')} ${df > 0 ? '많음' : '적음'}`) : '', steps: t.steps ? won(t.steps) : '기록 없음', stepsSub: y.steps ? `어제 ${won(y.steps)}` : '' };
}
export function healthView(d) {
  const sl = d.days.map((x) => x.sleep).filter(Boolean), st = d.days.slice(0, 6).map((x) => x.steps).filter(Boolean);
  const title = sl.length > 2 ? `최근 7일은 하루 평균 ${hm(avg(sl))} 잤어요` : st.length > 2 ? `최근 하루 평균 ${won(Math.round(avg(st)))}걸음 걸었어요` : '건강';
  const now = healthNow(d), clock = (h) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; }, big = (v, s) => v === '기록 없음' ? '' : `<p class="now"><b class="num">${v}</b> <span class="mute num">${s}</span></p>`;
  const x = (r) => WD[wdOf(r.day)], kc = d.meals.reduce((a, m) => a + (Number(m.kcal) || 0), 0), b = d.body;
  const line = (k, v, u) => v == null ? '' : `<div class="line"><span class="t">${k}</span><span class="num">${v}${u}</span></div>`;
  const as = sl.length ? avg(sl) : 0, av = st.length ? Math.round(avg(st)) : 0, B = (x) => `<b class="num">${x}</b>`, ins = say('최근 7일 한눈에', [as && [as < 6 ? 'warn' : 'good', `하루 평균 ${B(hm(as))} 잤어요`], d.days[6].sleep && now.sleepSub && ['', `어젯밤은 ${B(now.sleep)}, ${esc(now.sleepSub)}`], av && ['', `하루 평균 ${B(won(av) + '걸음')} 걸었어요`], kc && [kc > d.kcal ? 'warn' : '', `오늘 ${B(won(kc) + 'kcal')} ${kc > d.kcal ? '먹어 목표를 넘었어요' : `먹었어요 (목표 ${won(d.kcal)})`}`]]);
  return { title: '건강', say: title, sub: '노션 건강 기록에서 읽어요', html: `${errHtml(d.errs)}${ins}<div class="g two even">
    <section class="card k-sleep"><h2>${ic('moon')}어젯밤 수면<span class="r">최근 7일</span></h2>${big(now.sleep, now.sleepSub)}${sl.length ? bars(d.days.map((r) => ({ x: x(r), t: mdk(r.day), v: r.sleep, l: r.sleep && clock(r.sleep) })), '시간') : empty('최근 7일 수면 기록이 없어요. 아이폰 단축어가 수면을 보내면 여기에 나와요.')}</section>
    <section class="card k-steps"><h2>${ic('walk')}오늘 걸음<span class="r">최근 7일</span></h2>${big(now.steps, now.stepsSub)}${d.days.some((r) => r.steps) ? bars(d.days.map((r) => ({ x: x(r), t: mdk(r.day), v: r.steps })), '걸음') : empty('최근 7일 걸음 기록이 없어요.')}</section>
    <section class="card k-pill"><h2>${ic('body')}몸<span class="r num">${b ? `${mdk(b.day)} 측정${dayDiff(d.day, b.day) > 13 ? `, ${dayDiff(d.day, b.day)}일 전` : ''}` : ''}</span></h2>${b ? line('체중', b.weight, 'kg') + line('골격근량', b.muscle, 'kg') + line('체지방률', b.fat, '%') : empty('인바디 기록이 없어요.')}</section>
    <section class="card k-habit"><h2>${ic('meal')}오늘 먹은 것<span class="r num">${won(kc)} / ${won(d.kcal)}kcal</span></h2>${d.meals.length ? d.meals.map((m) => `<div class="line"><span class="dt num">${esc(m.at || m.kind)}</span><span class="t">${esc(m.menu)}</span><span class="num">${m.kcal == null ? '' : won(m.kcal)}</span></div>`).join('') : empty('오늘 식사 기록이 아직 없어요.')}<p class="t13 mute">식사는 듀엣에 사진이나 말로 남기면 여기에 나와요.</p></section></div>` };
}

// ---------- 기록 ----------
const prose = (s) => `<div class="prose">${esc(unesc(s))}</div>`;
function progress(at) { const m = String(at).match(/(\d+)\s*\/\s*(\d+)/); return m && Number(m[2]) ? Math.min(100, m[1] / m[2] * 100) : null; }
export function logView(d, all) { const N = all ? 99 : 3;
  const retro = (r) => { const [first, ...rest] = r.parts, long = rest.length || first[1].length > 110;
    const head = `<b class="num">${mdk(r.day)}${r.score ? `, 기분 ${r.score}` : ''}${r.energy ? `, 에너지 ${r.energy}` : ''}</b>`, lab = first[0] === '하루' ? '' : `<span class="k">${esc(first[0])}</span>`;
    return long ? `<details class="rt" data-k="r${r.day}"><summary>${head}<span class="clip">${lab}${esc(unesc(first[1]))}</span><span class="op">펼치기</span></summary>${r.parts.map(([k, v]) => `<span class="k">${esc(k)}</span>${prose(v)}`).join('')}</details>` : `<div class="rt">${head}${lab}${prose(first[1])}</div>`; };
  const w = d.week, next = w?.next || '';
  return { title: '기록', say: '지난 기록', sub: '읽기만 해요', html: `${errHtml(d.errs)}<div class="g two"><section class="card scr k-sleep" data-s="retro"><h2>${ic('moon')}회고<span class="r">최근 60일</span></h2>${d.retro.length ? d.retro.slice(0, N).map(retro).join('') + (d.retro.length > N ? `<details class="more in" data-k="rmore"><summary>${d.retro.length - N}개 더 보기</summary>${d.retro.slice(N).map(retro).join('')}</details>` : '') : empty('최근 60일 회고가 없어요. 회고는 듀엣에서 써요.')}</section>
    <div class="col"><section class="card k-habit"><h2>${ic('book')}읽는 책</h2>${d.books.length ? d.books.map((b) => { const p = progress(b.at); return `<div class="bk"><b>${esc(b.title)}</b> <span class="mute t13">${esc(b.author)}</span>${p == null ? '' : `<div class="meter" role="img" aria-label="${Math.round(p)}퍼센트 읽음"><i style="width:${p}%"></i></div>`}<span class="t13 mute num">${esc(b.at)}</span></div>`; }).join('') : empty('읽는 중인 책이 없어요.')}</section>
    <section class="card scr" data-s="week"><h2>${ic('check')}주간 리뷰<span class="r num">${w ? mdk(w.day) : ''}</span></h2>${w ? `${next ? `<span class="k">다음 주 꼭 3가지</span>${prose(next)}` : ''}<details class="rt" data-k="week"${next ? '' : ' open'}><summary><span class="op">리뷰 전체 보기</span></summary>${prose(w.body)}</details>` : empty('주간 리뷰가 아직 없어요. 토요일 아침에 와요.')}</section>
    <section class="card fill k-pill" data-s="memo"><h2>${ic('note')}메모<span class="r">최근</span></h2>${d.memos.length ? d.memos.map((m, i) => m.body && m.body.trim() !== m.title.trim() ? `<details class="rt" data-k="m${i}"><summary>${esc(unesc(m.title))}<span class="op">펼치기</span></summary>${prose(m.body)}</details>` : `<div class="rt">${esc(unesc(m.title))}</div>`).join('') : empty('남겨 둔 메모가 없어요.')}</section></div></div>` };
}
