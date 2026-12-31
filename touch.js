// 손가락을 따라 넘기기: 본문을 옆으로 밀면 옆 화면이 함께 들어오고, 달력은 달을, 날짜 카드는 하루를 넘겨요. 아래 메뉴의 유리도 같이 움직여요
const still = matchMedia('(prefers-reduced-motion: reduce)'), wide = matchMedia('(min-width:900px)'), GAP = 16, EASE = 'cubic-bezier(.22,1,.36,1)';
export const drag = { on: false }; // 미는 동안에는 화면을 다시 그리지 않음
// 유리: 아래 메뉴에서 지금 화면 자리를 덮는 판. n은 몇 번째인지(미는 동안은 소수)
export function lens(nav, n, move) { const l = nav.querySelector('.lens'); if (!l) return; l.hidden = n < 0; if (n < 0) return; l.style.transition = move === false || still.matches || l.dataset.off ? 'none' : ''; l.style.transform = `translateX(${n * 100}%)`; delete l.dataset.off; }

export function swipes({ main, nav, tabs, now, peek, go, month, day, done }) {
  let s = null, swallow = 0;
  const place = (x, ease) => { const t = ease ? `transform .28s ${EASE}` : 'none', w = s.w + GAP; s.el.style.transition = t; s.el.style.transform = x ? `translateX(${x}px)` : '';
    if (s.peek) { s.peek.style.transition = t; s.peek.style.transform = `translateX(${x + s.dir * w}px)`; } if (s.zone === 'tab') lens(nav, Math.max(0, Math.min(tabs.length - 1, s.i - x / w)), !!ease); };
  const ready = (dir) => { s.peek?.remove(); s.peek = null; s.dir = dir; s.to = s.zone === 'tab' ? tabs[s.i + dir] : 1; if (s.zone !== 'tab' || !s.to) return;
    const r = main.getBoundingClientRect(), p = s.peek = document.createElement('div'); p.className = 'ghost'; p.setAttribute('aria-hidden', 'true'); p.inert = true; p.style.cssText = `top:${main.offsetTop}px;left:${r.left}px;width:${r.width}px`; p.innerHTML = peek(s.to); document.body.append(p); };
  document.addEventListener('touchstart', (e) => { if (s || e.touches.length !== 1 || wide.matches) return; const t = e.target, p = e.touches[0]; if (!t.closest?.('#main') || t.closest('input,.wbar') || p.clientX < 16 || p.clientX > innerWidth - 16 || now() < 0) return;
    const zone = t.closest('.cal') ? 'month' : t.closest('.dayl') ? 'day' : 'tab', el = zone === 'month' ? t.closest('.cal') : zone === 'day' ? t.closest('.dayl') : main; s = { zone, el, x: p.clientX, y: p.clientY, t: performance.now(), dx: 0, i: now(), mode: 'wait', w: el.getBoundingClientRect().width }; }, { passive: true });
  document.addEventListener('touchmove', (e) => { if (!s || s.mode === 'end') return; const p = e.touches[0], dx = p.clientX - s.x, dy = p.clientY - s.y;
    if (s.mode === 'wait') { if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return; if (Math.abs(dx) < Math.abs(dy) * 1.5) { s = null; return; } s.mode = 'x'; drag.on = true; s.el.getAnimations().forEach((a) => a.cancel()); if (!still.matches) ready(dx < 0 ? 1 : -1); else { s.dir = dx < 0 ? 1 : -1; s.to = s.zone === 'tab' ? tabs[s.i + s.dir] : 1; } }
    if (!still.matches && (dx < 0 ? 1 : -1) !== s.dir) ready(dx < 0 ? 1 : -1);
    s.dx = s.to ? dx : dx * .18; if (!still.matches) place(s.dx); }, { passive: true });
  const end = (e) => { if (!s || s.mode === 'end') return; if (s.mode !== 'x') { s = null; return; } swallow = performance.now(); s.mode = 'end';
    const fast = Math.abs(s.dx) / Math.max(1, performance.now() - s.t) > .45, yes = e.type !== 'touchcancel' && s.to && (Math.abs(s.dx) > s.w * .28 || (fast && Math.abs(s.dx) > 30)), q = s;
    const fin = (f) => { q.el.style.transition = q.el.style.transform = ''; s = null; drag.on = false; f?.(); q.peek?.remove(); if (!f) done(); };
    if (yes && q.zone !== 'tab') return fin(() => (q.zone === 'month' ? month : day)(q.dir, q.dx));
    if (still.matches) return fin(yes ? () => go(q.to) : null);
    place(yes ? -q.dir * (q.w + GAP) : 0, true); setTimeout(() => fin(yes ? () => go(q.to) : null), 290); };
  document.addEventListener('touchend', end, { passive: true }); document.addEventListener('touchcancel', end, { passive: true });
  document.addEventListener('click', (e) => { if (swallow && performance.now() - swallow < 400) { e.preventDefault(); e.stopPropagation(); } swallow = 0; }, true);

  // 아래 메뉴를 누른 채 옆으로 밀면 유리가 손가락을 따라오고, 놓은 자리의 화면이 열림
  let g = null; const at = (x) => { const r = nav.querySelector('.lens').parentElement.getBoundingClientRect(); return Math.max(0, Math.min(tabs.length - 1, (x - r.left) / r.width * tabs.length - .5)); };
  nav.addEventListener('touchstart', (e) => { if (!wide.matches && now() >= 0) g = { x: e.touches[0].clientX }; }, { passive: true });
  nav.addEventListener('touchmove', (e) => { if (!g) return; const x = e.touches[0].clientX; if (!g.on && Math.abs(x - g.x) < 8) return; g.on = true; g.n = at(x); nav.classList.add('hold'); lens(nav, g.n, false); }, { passive: true });
  const up = (e) => { if (!g) return; const q = g; g = null; nav.classList.remove('hold'); if (!q.on) return; swallow = performance.now(); const k = tabs[Math.round(q.n)]; if (e.type === 'touchcancel' || k === tabs[now()]) lens(nav, now()); else go(k, true); };
  nav.addEventListener('touchend', up, { passive: true }); nav.addEventListener('touchcancel', up, { passive: true });
}
// 아래로 읽어 내려가면 큰 제목은 위 줄로 접히고 아래 메뉴는 그림만 남음. 위로 올리면 돌아옴
export function folding(h1) { let py = 0, q = 0; const b = document.body.classList;
  const f = () => { q = 0; const y = Math.max(0, scrollY), max = document.documentElement.scrollHeight - innerHeight; b.toggle('tsmall', !wide.matches && h1.getBoundingClientRect().bottom < document.querySelector('header').getBoundingClientRect().bottom + 4);
    if (wide.matches || y < 40) b.remove('nmini'); else if (y - py > 6 && y > 80) b.add('nmini'); else if (py - y > 6 && y < max - 20) b.remove('nmini'); if (Math.abs(y - py) > 6 || y < 40) py = y; };
  addEventListener('scroll', () => { q ||= requestAnimationFrame(f); }, { passive: true }); return f; }
