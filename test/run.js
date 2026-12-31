// 화면 시험: 가짜 서버로 폰(390)·맥(1440)에서 실제로 눌러 봐요. node test/run.js  (사진: SHOT=폴더, 일부만: ONLY='390')
const { chromium } = require('playwright'), { spawn } = require('child_process'), assert = require('assert'), path = require('path');
const DENO = process.env.DENO || 'deno', SHOT = process.env.SHOT; let port = 8000 + process.pid % 20000, fails = 0;
async function server(at, env = {}) { const p = ++port, c = spawn(DENO, ['run', '-A', path.join(__dirname, 'server.ts'), String(p), at], { env: { ...process.env, ...env } }); let err = ''; c.stderr.on('data', (d) => { err += d; });
  await new Promise((ok, no) => { c.stdout.on('data', (d) => /ready/.test(d) && ok()); c.on('exit', () => no(new Error(err))); }); return { url: `http://127.0.0.1:${p}/`, stop: () => c.kill(), ctl: async (q = '') => (await fetch(`http://127.0.0.1:${p}/ctl?${q}`)).json() }; }
(async () => {
  const br = await chromium.launch();
  const open = async (s, at, w, h, o = {}) => { const cx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: SHOT ? 2 : 1, serviceWorkers: 'block', timezoneId: 'Asia/Seoul', ...o }), pg = await cx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(String(e))); pg.on('console', (m) => m.type() === 'error' && pg.errs.push(m.text()));
    await pg.clock.setFixedTime(new Date(at + ':00+09:00')).catch(() => {}); await pg.addInitScript(() => localStorage.setItem('bp-key', 'bs-test')); await pg.goto(s.url + (o.q || '')); await pg.waitForSelector('main section:not([aria-busy])'); await pg.waitForTimeout(400); return pg; };
  const shot = (pg, n) => SHOT && pg.screenshot({ path: path.join(SHOT, n + '.png') });
  const T = async (n, f) => { if (process.env.ONLY && !new RegExp(process.env.ONLY).test(n)) return; try { await f(); console.log('✓ ' + n); } catch (e) { fails++; console.log('✗ ' + n + '\n  ' + e.message.split('\n').slice(0, 6).join('\n  ')); } };
  const tab = async (pg, k) => { await pg.click(`#nav [data-tab=${k}]`); await pg.waitForFunction(() => !document.querySelector('main [aria-busy]')); await pg.waitForTimeout(100); };
  const noX = (pg) => pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const AT = '2027-01-06T14:00', s = await server(AT), TABS = ['today', 'cal', 'money', 'health', 'log'];

  for (const [w, h] of [[390, 844], [1440, 900]]) for (const scheme of ['light', 'dark']) await T(`${w} ${scheme}: 다섯 화면이 오류·가로 넘침 없이 열림`, async () => {
    const pg = await open(s, AT, w, h, { colorScheme: scheme });
    for (const k of TABS) { await tab(pg, k); assert.ok(await noX(pg) <= 0, `${k} 가로 넘침 ${await pg.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth).map((e) => e.className + '|' + e.textContent.slice(0, 20)).slice(-3))}`); assert.equal(await pg.locator('main .err').count(), 0, k); await shot(pg, `${w}-${scheme}-${k}`);
      if (w === 1440 && k === 'today') assert.deepEqual(await pg.evaluate(() => [...document.querySelectorAll('main section')].filter((e) => e.scrollHeight > e.clientHeight + 1).map((e) => e.innerText.slice(0, 10))), [], '오늘은 카드 안 스크롤도 없어야 함');
      if (w === 1440) { assert.ok(await pg.evaluate(() => document.documentElement.scrollHeight <= innerHeight), k + ' 세로 스크롤');
        const out = await pg.evaluate(() => [...document.querySelectorAll('main section')].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > innerHeight - 19 || (e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).overflowY === 'visible'); }).map((e) => e.textContent.slice(0, 20))); assert.deepEqual(out, [], k + ' 카드 넘침'); }
      if (w === 390) { await pg.evaluate(() => scrollTo(0, 99999)); await pg.waitForTimeout(60); const g = await pg.evaluate(() => document.querySelector('#nav').getBoundingClientRect().top - [...document.querySelectorAll('main section')].at(-1).getBoundingClientRect().bottom); assert.ok(g >= 0, `${k} 마지막 카드가 메뉴 뒤 ${g}`); } }
    assert.deepEqual(pg.errs, []); await pg.context().close(); });

  await T('긴 이름·많은 항목: 카드가 눌리거나 넘치지 않음', async () => { const q = await server(AT, { LONG: '1' }); try { for (const [w, h] of [[390, 844], [1440, 900]]) { const pg = await open(q, AT, w, h); assert.ok(await noX(pg) <= 0, w + ' 가로 넘침'); await shot(pg, `long-${w}`);
    const r = await pg.evaluate(() => { const H = (k) => document.querySelector(`main [data-s=${k}]:not(.wd)`).getBoundingClientRect(), t = H('todo'), a = document.querySelector('#todoF').getBoundingClientRect(); return { out: innerWidth > 899 && [...document.querySelectorAll('main section')].some((e) => e.getBoundingClientRect().bottom > innerHeight - 19), brief: H('brief').height, form: t.bottom - a.bottom, clash: [...document.querySelectorAll('.tog b')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent) }; });
    const hs = await pg.evaluate(() => [...document.querySelectorAll('main h2')].filter((e) => e.getBoundingClientRect().height > 30).map((e) => e.textContent)); assert.deepEqual(hs, [], '제목이 두 줄');
    await pg.evaluate(() => { document.querySelector('#hd').firstChild.data = '12월 30일 수요일'; }); assert.ok(await pg.evaluate(() => { const r = document.createRange(); r.selectNode(document.querySelector('#hd').firstChild); return r.getClientRects().length; }) === 1, w + ' 날짜가 두 줄');
    assert.ok(r.brief >= 200 && r.form >= 0 && !r.clash.length && !r.out, JSON.stringify(r)); await pg.context().close(); } } finally { q.stop(); } });

  await T('위쪽: 옛 설치본에서도 제목이 iOS 흐림(105pt) 아래, 새 설치본은 여백 없음. 브리핑은 낮에도 위쪽', async () => { const pg = await open(s, AT, 390, 844); assert.equal(await pg.locator('meta[name=apple-mobile-web-app-status-bar-style]').count(), 0);
    const top = (v) => pg.evaluate((v) => { document.documentElement.style.setProperty('--sat', v); return Math.min(...[...document.querySelectorAll('header h1,header .ib')].map((e) => e.getBoundingClientRect().top)); }, v); assert.ok(await top('62px') >= 105); assert.ok(await top('0px') < 24);
    const o = await pg.evaluate(() => [...document.querySelectorAll('main section')].map((e) => e.dataset.s)); assert.equal(o[1], 'brief', o.join()); await pg.click('.bmore>summary'); assert.ok(await pg.locator('.bmore .bf').first().isVisible()); await pg.context().close(); });
  await T('움직임: 화면 전환·펼치기에 있고, 동작 줄이기를 켜면 없음', async () => { for (const rm of ['no-preference', 'reduce']) { const pg = await open(s, AT, 390, 844, { reducedMotion: rm }), n = () => pg.evaluate(() => document.getAnimations().filter((a) => a.effect.getTiming().duration >= 200 && !('transitionProperty' in a)).length), ok = (v, t) => assert.equal(v > 0, rm !== 'reduce', rm + ' ' + t);
    await pg.click('#nav [data-tab=cal]'); ok(await n(), '전환'); await tab(pg, 'today'); await pg.waitForTimeout(600); const sm = pg.locator('.bf summary').first(); await sm.click(); ok(await n(), '펼치기'); await pg.waitForTimeout(500); assert.ok(await pg.locator('.bf').first().evaluate((d) => d.open)); await sm.click(); await pg.waitForTimeout(500); assert.ok(!await pg.locator('.bf').first().evaluate((d) => d.open)); assert.deepEqual(pg.errs, []); await pg.context().close(); } });
  await T('할 일 한 줄: 화면에 바로, 노션에는 한 줄만, 넣자마자 체크해도 저장', async () => {
    const pg = await open(s, AT, 1440, 900); await s.ctl('slow=300'); const n0 = (await s.ctl()).posts;
    await pg.fill('#todoIn', '우유 사기'); await pg.keyboard.press('Enter'); await pg.keyboard.press('Enter');
    const row = pg.locator('.row', { hasText: '우유 사기' }); assert.equal(await row.count(), 1); await row.click(); await pg.waitForTimeout(2500); await s.ctl('slow=0');
    const c = await s.ctl(), mine = c.inbox.filter((x) => x.t === '우유 사기'); assert.equal(c.posts - n0, 1); assert.equal(mine.length, 1); assert.equal(mine[0].done, true); assert.equal(mine[0].due, '2027-01-06'); await pg.context().close(); });
  await T('같은 요청 번호는 두 번 와도 한 줄', async () => {
    const call = () => fetch(s.url + 'functions/v1/biseo-phone/act', { method: 'POST', headers: { Authorization: 'Bearer bs-test', 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'todo_add', title: '두 번', rid: 'n-same-0001' }) }).then((r) => r.status);
    const a = await Promise.all([call(), call(), call()]); a.push(await call()); assert.ok(a.includes(200) && a.at(-1) === 200, a.join()); assert.equal((await s.ctl()).inbox.filter((x) => x.t === '두 번').length, 1); });
  await T('같은 칸을 이어서 세 번 눌러도 마지막 상태', async () => {
    const pg = await open(s, AT, 390, 844); const r = () => pg.locator('.row', { hasText: '책 반납' }).first();
    for (let i = 0; i < 3; i++) { const l = r(); if (!await l.isVisible()) await pg.locator('details.done summary').first().click(); await r().click(); await pg.waitForTimeout(120); }
    await pg.waitForTimeout(800); assert.equal((await s.ctl()).inbox.find((x) => x.t === '책 반납').done, true); await pg.context().close(); });
  await T('쓰는 중에는 다시 읽어도 글이 남고, 다른 칸을 눌러도 남음', async () => {
    const pg = await open(s, AT, 390, 844); await pg.focus('#todoIn'); await pg.keyboard.type('쓰던 글'); await pg.evaluate(() => { localStorage.setItem('bp-at', '0'); document.dispatchEvent(new Event('visibilitychange')); }); await pg.waitForTimeout(500);
    assert.equal(await pg.inputValue('#todoIn'), '쓰던 글'); await pg.locator('.row', { hasText: '산책' }).first().click(); await pg.waitForTimeout(1900); assert.equal(await pg.inputValue('#todoIn'), '쓰던 글'); await pg.context().close(); });
  await T('회고·돈은 기기에 남지 않고, 숨긴 칸은 서버에서부터 안 나옴', async () => {
    const pg = await open(s, AT, 1440, 900), body = []; pg.on('response', async (r) => { if (/biseo-phone\/(log|today)/.test(r.url())) body.push(await r.text().catch(() => '')); });
    for (const k of TABS) await tab(pg, k); await pg.locator('.row', { hasText: '아연' }).first().click().catch(() => {}); await tab(pg, 'today'); await pg.waitForTimeout(300);
    const ls = await pg.evaluate(() => JSON.stringify(localStorage)); assert.ok(!/천천히 보냈다|급한 일보다 중요한 일 하나 먼저"|자동차세|38400|찻잔/.test(ls)); assert.ok(body.length && !/비밀/.test(body.join())); assert.ok(!/남의 것/.test(await (await fetch(s.url + 'functions/v1/biseo-phone/money', { headers: { Authorization: 'Bearer bs-test' } })).text())); await pg.context().close(); });
  await T('달력: 날짜를 누르면 그날 일정, 다음 달로 넘어감', async () => {
    const pg = await open(s, AT, 390, 844, { q: '?v=cal' }); await pg.click('[data-day="2027-01-09"]'); assert.match(await pg.innerText('.dayl'), /가족 여행/); await pg.click('[aria-label="다음 달"]'); await pg.waitForSelector('[data-day="2027-02-10"]'); await pg.click('[data-day="2027-02-10"]'); assert.match(await pg.innerText('.dayl'), /다음 달 점심/); await pg.context().close(); });
  await T('돈: 다음 달로는 못 가고 지난달은 봄', async () => { const pg = await open(s, AT, 1440, 900, { q: '?v=money' }); assert.ok(await pg.locator('[aria-label="다음 달"]').isDisabled()); await pg.click('[aria-label="지난달"]'); await pg.waitForFunction(() => /12월 생활비/.test(document.querySelector('#hd').textContent)); assert.deepEqual(pg.errs, []); await pg.context().close(); });
  await T('펼친 회고·브리핑이 다시 그려도 그대로', async () => { const pg = await open(s, AT, 1440, 900); await pg.click('details[data-k="b날씨"] summary'); await pg.locator('.row', { hasText: '책 10쪽' }).first().click(); await pg.waitForTimeout(300); assert.ok(await pg.evaluate(() => document.querySelector('details[data-k="b날씨"]').open)); await pg.context().close(); });
  await T('알림함·설정이 열리고 돌아옴', async () => { for (const w of [390, 1440]) { const pg = await open(s, AT, w, 900); await pg.click('#goAlerts'); assert.match(await pg.innerText('main'), /예시 알림/); await pg.click('[data-back]'); await pg.click('#goSet'); await pg.waitForSelector('#pushOn'); await shot(pg, `${w}-setup`); await tab(pg, 'today'); assert.ok(await pg.locator('#todoIn').count()); await pg.context().close(); } });
  await T('서버가 실패하면 넣은 할 일이 남아 다시 보냄', async () => { const pg = await open(s, AT, 390, 844); await s.ctl('fail=500'); await pg.fill('#todoIn', '실패 시험'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(500); assert.equal(await pg.evaluate(() => JSON.parse(localStorage.getItem('bp-queue')).length), 1); assert.equal(await pg.locator('.row', { hasText: '실패 시험' }).count(), 1); await s.ctl('fail='); await pg.context().close(); });
  await T('위젯 한 줄: 일정·할 일·남은 개수를 적고, 같으면 다시 쓰지 않음', async () => { const w = await server(AT); try {
    const tick = async () => (await (await fetch(w.url + 'functions/v1/biseo-phone/tick', { method: 'POST', headers: { 'x-tick': 't' } })).json()), a = await tick(); assert.equal(a.widget, 'written', JSON.stringify(a)); assert.equal((await tick()).widget, 'same');
    const raw = (await w.ctl()).widget; assert.match(raw, /^[%A-Za-z0-9]+$/); const d = JSON.parse(decodeURIComponent(raw)); if (SHOT) console.log(JSON.stringify(d));
    const pg = await open(w, AT, 390, 844), txt = await pg.innerText('main'); assert.ok(txt.includes(`${d.pill.length + d.habit.length + d.skin.length}개 남음`), '챙기기 개수가 화면과 다름'); assert.ok(d.todo[0].late && d.todo.every((x) => txt.includes(x.t))); await pg.context().close();
    const now = new Date(AT + ':00+09:00').getTime(), nx = d.ev.find((e) => e.e > now); assert.ok(txt.includes(nx.t)); } finally { w.stop(); } });
  s.stop();

  await T('밤 화면, 새벽 1시, 수면 기록 없음, 예산 초과', async () => {
    for (const [at, n] of [['2027-01-05T22:40', 'night'], ['2027-01-07T01:00', 'dawn'], ['2027-01-06T19:00', 'eve'], ['2027-01-04T08:00', 'morning']]) { const q = await server(at, { NOSLEEP: '1', OVER: '1' }); try { for (const [w, h] of [[390, 844], [1440, 900]]) { const pg = await open(q, at, w, h); await shot(pg, `${n}-${w}`); assert.deepEqual(pg.errs, []); if (n === 'eve') { assert.match(await pg.innerText('[data-s=health]'), /기록 없음/); await tab(pg, 'health'); assert.match(await pg.innerText('#hd'), /걸음/); await shot(pg, `nosleep-${w}`); await tab(pg, 'money'); assert.match(await pg.innerText('#hd'), /넘었어요/); await shot(pg, `over-${w}`); }
      if (n === 'dawn' && w === 1440) assert.ok(await pg.locator('.evb.past', { hasText: '저녁 약속' }).count(), '새벽에 어제 일정이 지난 일로'); await pg.context().close(); } } finally { q.stop(); } } });
  await br.close(); console.log(fails ? `실패 ${fails}개` : '화면 시험 전부 통과'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
