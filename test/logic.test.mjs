// 돈 계산이 장부 앱(tests/item19-credit.test.js)과 같은 답을 내는지
import assert from 'node:assert';
import { billDate, upcoming, moneyView, healthDays, retroView } from '../supabase/functions/biseo-phone/logic.js';
assert.deepEqual([['2026-12-22', 10], ['2026-12-26', 10], ['2026-12-27', 10], ['2026-11-30', 14], ['2026-11-12', 25], ['2026-11-11', 25]].map((a) => billDate(...a)), ['2027-01-11', '2027-01-11', '2027-02-10', '2026-12-14', '2026-12-25', '2026-11-25']);
const E = (date, amount, method, x = {}) => ({ date, month: date.slice(0, 7), amount, method, category: '기타', memo: '', ...x });
const settings = { m4Name: '신한 신용', cardDay: 10 }, expenses = [E('2026-12-09', 50000, '신한'), E('2026-12-22', 300000, '신한신용'), E('2026-12-28', 9000, '신한신용'), E('2026-12-20', 1000, '신한신용', { importId: 'x' })];
const fixed = [{ name: '월세', amount: 400000, payDay: 30, method: '신한카드' }, { name: '인터넷', amount: 10000, payDay: 23, method: '신한 통장 자동이체' }, { name: '구독', amount: 5000, payDay: 4, method: '신한체크' }, { name: '멈춘 것', amount: 1, payDay: 5, active: false }];
const up = (today, s = settings) => upcoming({ settings: s, fixed, expenses, today }).map((x) => [x.day, x.name, x.amount]);
// 1/11 카드값 = 신용 지출 30만 + 11/30 월세 40만 (장부의 70만과 같음)
assert.deepEqual(up('2026-12-25'), [['2027-01-04', '구독', 5000], ['2027-01-11', '신한 신용 카드값', 700000], ['2027-01-23', '인터넷', 10000]]);
assert.deepEqual(up('2027-01-12')[2], ['2027-02-10', '신한 신용 카드값', 409000]);
assert.ok(!up('2026-12-25', {}).some((x) => /카드값/.test(x[1])));
// 바꾼 달부터 새 금액
assert.equal(upcoming({ settings: {}, fixed: [{ name: 'a', amount: 200, amounts: { '2027-01': 100 }, payDay: 28 }], expenses: [], today: '2026-12-25' })[0].amount, 100);
const mv = moneyView({ month: '2026-12', today: '2026-12-25', summary: {}, settings, fixed, expenses: [...expenses, E('2026-12-24', 10000, '인센', { reimb: 4000 }), E('2026-12-24', 99, '인센', { essential: true })] });
assert.equal(mv.daily.length, 25); assert.equal(mv.daily[23], 6000);
assert.deepEqual(healthDays([{ day: '2027-01-06', steps: 10 }, { day: '2027-01-06', sleep: 7 }], '2027-01-06').at(-1), { day: '2027-01-06', sleep: 7, steps: 10 });
assert.equal(retroView({ '대화 원문': '비밀', '내일 준비': '비밀', '넘긴 약속 문장': '비밀' }, 'x'), null);
console.log('계산 시험 통과');
// 위젯 한 줄: 근무와 약속이 시간순, 끝낸 것은 빠지고, 노션이 서식으로 읽을 기호가 없음
const { widgetData, pack, chunks } = await import('../supabase/functions/biseo-phone/widget.js');
const tw = widgetData({ day: '2027-01-06', work: { work: true, start: '18:00', end: '01:00' }, tomorrow: { day: '2027-01-07', work: { work: false } }, cal: { today: [{ allDay: true, title: '종일' }, { start: '15:00', end: '15:00', title: '*치과*_[1]' }], tomorrow: [{ start: '10:00', end: '11:00', title: '내일' }] },
  inbox: [{ id: 'a', title: '오늘', due: '2027-01-06', done: false }, { id: 'b', title: '늦음', due: '2027-01-05', done: false }, { id: 'c', title: '끝', due: '2027-01-06', done: true }], pills: [{ kind: '한약', day: '2027-01-06' }], logs: [{ day: '2027-01-06', name: '산책', state: '완료' }], items: [{ name: '산책', kind: '습관', days: [] }, { name: '휴무 루틴', kind: '루틴', days: ['휴무일'] }, { name: '책', kind: '습관', days: [] }] });
assert.deepEqual(tw.ev.map((e) => e.t), ['*치과*_[1]', '근무', '내일']); assert.equal(tw.ev[1].e - tw.ev[1].s, 7 * 36e5); assert.deepEqual(tw.todo.map((x) => x.id), ['b', 'a']); assert.equal(tw.n, 2); assert.deepEqual(tw.habit, ['책']); assert.ok(tw.pill.includes('한약'));
const pk = pack(tw); assert.match(pk, /^[%A-Za-z0-9]+$/); assert.deepEqual(JSON.parse(decodeURIComponent(chunks(pk, 7).join(''))), tw);
console.log('위젯 자료 시험 통과');
