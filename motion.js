// 움직임: 누른 것에 답하거나 무엇이 어디로 갔는지 보여 줄 때만 써요. 기기에서 '동작 줄이기'를 켜면 전부 꺼져요
const still = matchMedia('(prefers-reduced-motion: reduce)'), OUT = 'cubic-bezier(.22,.8,.3,1)', SPRING = 'cubic-bezier(.3,1.5,.5,1)';
const go = (el, frames, ms, easing = OUT) => el && !still.matches && el.animate ? el.animate(frames, { duration: ms, easing }) : null;
export const swap = { next: 0 }; // 다음에 그릴 때 화면이 들어올 쪽: 1 오른쪽에서, -1 왼쪽에서

// 화면이 바뀜: 옛 화면을 떼어 그 자리에 고정해 두고, 새 화면과 한 장씩 나란히 밀려 바뀜(장부 앱과 같음). 맥은 짧게 밀며 사라짐
let fx = null;
export function clearFx() { if (!fx) return; const f = fx; fx = null; f.an.forEach((a) => a.cancel()); f.ghost.remove(); }
export function page(main, dir, change) {
  clearFx(); if (!dir || still.matches || !main.animate || !main.firstChild) return change();
  const r = main.getBoundingClientRect(), c = getComputedStyle(main), g = document.createElement('div'), T = { duration: 280, easing: 'cubic-bezier(.25,.8,.25,1)' };
  g.className = 'ghost'; g.setAttribute('aria-hidden', 'true'); g.inert = true;
  g.style.cssText = `top:${r.top}px;left:${r.left}px;width:${r.width}px;height:${r.height}px;display:${c.display};flex-direction:${c.flexDirection};gap:${c.gap}`;
  while (main.firstChild) g.append(main.firstChild); document.body.append(g); change();
  const w = r.width > 640 ? 96 : r.width + 16, far = r.width > 640;
  const an = far ? [g.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-dir * w}px)` }], { duration: 160, easing: 'ease-out', fill: 'forwards' }), main.animate([{ opacity: 0, transform: `translateX(${dir * w}px)` }, { opacity: 1, transform: 'none' }], { duration: 300, delay: 50, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' })]
    : [g.animate([{ transform: 'none' }, { transform: `translateX(${-dir * w}px)` }], { ...T, fill: 'forwards' }), main.animate([{ transform: `translateX(${dir * w}px)` }, { transform: 'none' }], T)];
  const f = fx = { ghost: g, an }; an[1].onfinish = () => { if (fx === f) clearFx(); };
}
export const nudge = (el, dir) => go(el, [{ transform: `translateX(${dir * 24}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], 240);
export const fade = (el) => go(el, [{ opacity: 0 }, { opacity: 1 }], 200);
export const cardIn = (el, dir) => go(el, [{ opacity: 0, transform: `translateX(${dir * 40}px)` }, { opacity: 1, transform: 'none' }], 220);
// 막대와 고리가 0에서 차오름
export function grow(main) {
  main.querySelectorAll('.bars i,.spk i').forEach((e) => go(e, [{ transform: 'scaleY(0)' }, { transform: 'none' }], 480));
  main.querySelectorAll('.hb i,.meter i,.gauge i,.tr i').forEach((e) => go(e, [{ transform: 'scaleX(0)' }, { transform: 'none' }], 480));
}
// 숫자가 바뀌면 옛 값에서 새 값으로 셈. 처음 읽을 때는 하지 않음
const seen = {};
export function count(main, fmt) { main.querySelectorAll('[data-count]').forEach((e) => { const k = e.dataset.count, to = Number(e.dataset.v), from = seen[k], end = e.textContent, t0 = performance.now(); seen[k] = to; if (from == null || from === to || still.matches) return;
  const f = (t) => { const p = Math.min(1, Math.max(0, (t - t0) / 300)); e.textContent = p < 1 ? fmt[e.dataset.f](Math.round(from + (to - from) * (1 - (1 - p) ** 3))) : end; if (p < 1 && e.isConnected) requestAnimationFrame(f); }; f(t0); }); }
// 다 한 할 일은 접히며 사라지고, 새로 넣은 줄은 잠깐 밝아짐
export const fold = (rows, then) => { const l = rows.map((e) => go(e, [{ height: e.offsetHeight + 'px', minHeight: 0, opacity: 1 }, { height: 0, minHeight: 0, paddingTop: 0, paddingBottom: 0, opacity: 0 }], 200)).filter(Boolean); if (!l.length) return then(); rows.forEach((e) => { e.style.overflow = 'hidden'; }); l[0].onfinish = l[0].oncancel = then; };
export const flash = (el) => go(el, [{ backgroundColor: 'var(--accent-bg)' }, { backgroundColor: 'transparent' }], 700);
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
