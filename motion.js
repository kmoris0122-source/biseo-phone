// 움직임: 누른 것에 답하거나 무엇이 어디로 갔는지 보여 줄 때만 써요. 기기에서 '동작 줄이기'를 켜면 전부 꺼져요
const still = matchMedia('(prefers-reduced-motion: reduce)'), OUT = 'cubic-bezier(.22,.8,.3,1)', SPRING = 'cubic-bezier(.3,1.5,.5,1)';
const go = (el, frames, ms, easing = OUT) => el && !still.matches && el.animate ? el.animate(frames, { duration: ms, easing }) : null;
export const swap = { next: 0 }; // 다음에 그릴 때 화면이 들어올 쪽: 1 오른쪽에서, -1 왼쪽에서

// 화면이 바뀜: 메뉴 순서대로 옆에서 들어오고, 막대와 고리가 0에서 차오름
export function enter(main, dir, full) {
  go(main, [{ opacity: 0, transform: `translateX(${dir * 28}px)` }, { opacity: 1, transform: 'none' }], 280);
  if (!full) return;
  main.querySelectorAll('.bars i,.spk i').forEach((e) => go(e, [{ transform: 'scaleY(0)' }, { transform: 'none' }], 480));
  main.querySelectorAll('.hb i,.meter i,.gauge i,.tr i').forEach((e) => go(e, [{ transform: 'scaleX(0)' }, { transform: 'none' }], 480));
}
// 같은 화면을 다시 그림: 자리가 바뀐 줄과 카드가 옛 자리에서 미끄러져 옴
const spots = (main) => [...main.querySelectorAll('section[data-s],.tiles,[data-key]')].filter((e) => e.offsetParent);
const name = (e) => e.dataset.key || 's:' + (e.dataset.s || 'tiles');
const top = (e) => e.getBoundingClientRect().top;
export const rects = (main) => new Map(spots(main).map((e) => [name(e), e.dataset.key ? top(e) - top(e.closest('section')) : top(e)]));
export function slideFrom(main, old) {
  const list = spots(main).map((e) => [e, name(e), e.dataset.key ? top(e) - top(e.closest('section')) : top(e)]);
  for (const [e, n, y] of list) { const was = old.get(n);
    if (was == null) { if (e.dataset.key) go(e, [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], 240); }
    else if (Math.abs(was - y) > 1) go(e, [{ transform: `translateY(${was - y}px)` }, { transform: 'none' }], 280); }
}
// 체크: 동그라미가 살짝 튀고 체크 표시가 그려짐
export function tapped(main, key, act) {
  if (act.op === 'water') return go(main.querySelectorAll('.wbar button')[Math.max(0, act.n - 1)], [{ transform: 'scale(.8)' }, { transform: 'none' }], 320, SPRING);
  const row = [...main.querySelectorAll('[data-key]')].find((e) => e.dataset.key === key), c = row?.querySelector('.ck,.dial'); if (!c) return;
  go(c, [{ transform: 'scale(.72)' }, { transform: 'none' }], 360, SPRING);
  if (row.classList.contains('on')) go(row.querySelector('.dial .ok path'), [{ strokeDasharray: 24, strokeDashoffset: 24 }, { strokeDasharray: 24, strokeDashoffset: 0 }], 300);
}
// 펼치기·접기: 높이가 이어지며 열리고 닫힘
export function unfold(doc) {
  doc.addEventListener('click', (ev) => {
    const s = ev.target.closest('summary'), d = s?.parentElement; if (!d || still.matches || !d.animate || ev.target.closest('a')) return;
    ev.preventDefault(); if (d.dataset.busy) return;
    const h0 = d.offsetHeight, opening = !d.open; d.open = !d.open; const h1 = d.offsetHeight; if (!opening) d.open = true;
    d.dataset.busy = 1; d.style.overflow = 'hidden';
    const a = go(d, [{ height: h0 + 'px' }, { height: h1 + 'px' }], Math.min(360, 200 + Math.abs(h1 - h0) / 4));
    a.onfinish = a.oncancel = () => { if (!opening) d.open = false; d.style.overflow = ''; delete d.dataset.busy; };
  });
}
