// 화면 파일들이 같이 쓰는 작은 함수
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const won = (n) => (Number(n) || 0).toLocaleString('ko-KR');
export const man = (n) => { n = Number(n) || 0; const a = Math.abs(n); return (n < 0 ? '−' : '') + (a >= 10000 ? (a >= 1e6 ? Math.round(a / 1e4) : Math.round(a / 1000) / 10).toLocaleString('ko-KR') + '만' : won(a) + '원'); };
export const WD = ['일', '월', '화', '수', '목', '금', '토'];
export const wdOf = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
export const md = (s) => { const [, m, d] = s.split('-').map(Number); return `${m}/${d}`; };
export const mdk = (s) => { const [, m, d] = s.split('-').map(Number); return `${m}/${d} (${WD[wdOf(s)]})`; };
export const dayDiff = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
export const shiftMonth = (m, n) => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7); };
// 노션에서 온 글의 이스케이프(\| \* 등)만 풀기. 글 자체는 고치지 않음
export const unesc = (s) => String(s || '').replace(/\\([|~*_`#>\[\]()-])/g, '$1');
export const hm = (h) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`; };
export const day = (s) => { const [, m, d] = s.split('-').map(Number); return `${m}월 ${d}일 ${WD[wdOf(s)]}요일`; };
