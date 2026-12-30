// mightyhander 앱. 홈 카드는 미리보기, 누르면 전체 화면에서 응답한다.
import { glass, tabs, glassDrawn } from './vendor/liquid-glass.js';

const PUBLIC_URL = self.claude ? 'https://claude.ai/artifact/5t1qk2gbzirLtvZ3LwN14T' : ''; // 배포 주소. 비어 있으면 지금 열린 주소를 쓴다.
const KEY = 'butja.v1'; // 이전 이름의 키. 바꾸면 이미 저장된 기록이 사라진다
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, wait = t => calm ? 0 : t;

/* ── 상태와 규칙 ── */
const norm = s => { s.seen ||= ['n2']; if (s.events.some(e => !e.climbs)) { const d = seed().events; s.events.forEach(e => e.climbs ||= d.find(x => x.id === e.id)?.climbs || {}); }
  // 색 목록과 암장별 난이도표, 직접 추가한 암장. GRADES와 GYMS는 저장된 값으로 맞춘다
  s.colors ||= GRADES.map(c => [...c]); s.gyms ||= []; s.grades ||= {}; GRADES.splice(0, GRADES.length, ...s.colors); s.gyms.forEach(g => GYMS.some(x => x.id === g.id) || GYMS.push(g)); GYMS.forEach(g => s.grades[g.id] ||= [...BASE]);
  s.logs.forEach(l => { while (l.g.length < GRADES.length) l.g.push(0); }); return s; };
let S = load();
function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch {}
  if (!s || s.ver !== 1) return norm(seed());
  const d = Math.round((dt(today()) - dt(s.day)) / 864e5); // 다른 날 열면 샘플 일정 전체를 오늘 기준으로 옮긴다
  return norm(d ? JSON.parse(JSON.stringify(s).replace(/\d{4}-\d\d-\d\d/g, x => plus(x, d))) : s);
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const ev = id => S.events.find(e => e.id === id), pollOf = id => S.polls.find(p => p.id === id), logOf = id => S.logs.find(l => l.id === id);
const mem = id => S.members.find(m => m.id === id) || { name: '탈퇴한 크루원' };
const me = () => mem(S.me), staff = () => me().role !== 'member', owner = () => me().role === 'owner';
const ROLE = { owner: '모임장', admin: '운영진', member: '크루원' };
const canEdit = e => staff() || e.by === S.me;
const all = (e, k) => [...S.members.filter(m => e.rsvp[m.id]?.go && (k === 'go' || e.rsvp[m.id].after)).map(m => m.id), ...e.guests.filter(g => g.go && (k === 'go' || g.after)).map(g => 'g:' + g.id)];
const pName = (e, id) => id.startsWith('g:') ? e.guests.find(g => 'g:' + g.id === id)?.name || '게스트' : mem(id).name;
const stale = (e, r = e.rsvp[S.me]) => !!(e.change && r && r.v < e.v);
const sorted = l => l.sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || '')));
const mins = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); }, startM = e => { const [h, m] = e.start.split(':').map(Number); return h * 60 + m; };
const over = e => gap(e.date) < 0 || (gap(e.date) === 0 && mins() >= startM(e) + e.dur - 10);
const due = e => !e.done[S.me] && !!e.rsvp[S.me]?.go && gap(e.date) <= 0 && (over(e) || !!e.nudge); // 운동 완료를 물어볼 때
const need = e => !e.done[S.me] && !over(e) && !due(e) && (!e.rsvp[S.me] || stale(e));
const coming = () => sorted(S.events.filter(e => !e.done[S.me] && (due(e) || !over(e))));
const visits = g => S.logs.filter(l => l.gym === g), crewAt = g => S.events.filter(e => e.gym === g);
const share10 = (t, n) => n ? Math.ceil(t / n / 10) * 10 : 0;
const owe = (e, id) => { const b = e.bill; if (!b) return 0; const a = all(e, 'after'), g = all(e, 'go'); return (a.includes(id) ? share10(b.after, a.length) : 0) + (g.includes(id) ? share10(b.go, g.length) : 0); };
const settled = (e, id) => id === e.bill.payer || e.bill.paid.includes(id);
const cnt = (p, o) => Object.values(p.votes).filter(v => v.includes(o)).length, voters = p => Object.values(p.votes).filter(v => v.length).length;
const LAB = (r, e) => !r.go ? '불참' : !e.after.on ? '참석' : r.after ? '뒷풀이까지 참석' : '운동만 참석';
const setAns = (r, x, v) => Object.assign(r, { go: x !== 'no', after: x === 'after', v });
const link = (k, id) => `${PUBLIC_URL || location.href.split('#')[0]}#${k}-${id}`;

/* ── 유리: 떠 있는 버튼과 판은 모두 굴절 유리, 선택했거나 주요한 버튼은 흰 유리 ── */
const dark = { appearance: 'dark' }, GL = '[data-g],.rs,.v3 button,.ans,.gx,.go,.ops button,.hz button,.gd2>div';
let live = [];
const look = el => ({ ...dark, ...(el.dataset.g === '' ? { radius: 'capsule' } : el.dataset.g ? { radius: Number(el.dataset.g) } : {}), ...(el.matches('.on,.go:not(:disabled)') ? { tint: '#ffffff' } : {}) });
const lit = root => { try { [root, ...$$(GL, root)].forEach(el => { if (el._g || !el.matches(GL) || el.matches('.sub')) return; const g = el._g = glass(el, { ...look(el), interactive: !calm && el.matches('button') }); live.push([el, () => { g.remove(); el._g = null; }]); }); } catch (e) { console.warn('유리 효과를 켤 수 없어 기본 흐림 효과로 표시합니다.', e); } };
const retint = el => el?._g?.update(look(el));
const drop = root => { live = live.filter(([el, off]) => root.contains(el) ? (off(), false) : true); };

/* ── 조각 ── */
const plain = t => t.replace(/[<>&"']/g, '').trim(); // 암장과 색 이름은 화면 여러 곳에 그대로 쓰므로 특수 문자를 뺀다
const at = (a, v = '') => `data-a="${a}" data-v="${esc(v)}"`;
const gp = id => gym(id).p || 'w' + id.slice(1), src = (n, k = 'n') => n.startsWith('data:') ? n : `img/${k}_${n}.jpg`;
// 같은 암장이라도 일정마다 다른 사진이 나오게 id로 고른다. 직접 추가한 암장은 대표 사진 하나만 쓴다
const SHOT = { g1: ['w1', 'w1b', 'w1c', 'w1d'], g2: ['w2', 'w2b', 'w2c'], g3: ['w3', 'w3b'], g4: ['w4', 'w4b'] };
const shot = (g, id) => { const l = SHOT[g] || [gp(g)]; return l[[...String(id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0) % l.length]; };
// 세로 화면에서는 사진 양옆이 잘린다. 인물이 화면 안에 들어오는 가로 위치(%)
const FACE = { w1: 28, w1b: 14, w1c: 56, w1d: 74, w2: 80, w2b: 40, w2c: 80, w3: 42, w3b: 54, w4: 36, w4b: 62, hand: 66, up: 70, focus: 24 };
const pic = n => `<img src="${src(n)}" alt="" decoding="sync" style="--x:${FACE[n] ?? 50}%">`;
const back = () => '<div class="bk"></div>'; // 모든 화면의 배경은 검정. 사진은 카드와 전체 화면에만 쓴다
const ib = (n, l, x, b = '') => `<button class="gl ic" data-g aria-label="${l}" ${x}>${P(n)}${b}</button>`;
const pri = (t, x, off) => `<button class="go" ${x} ${off ? 'disabled' : ''}>${t}</button>`, sub = (t, x) => `<button class="sub" ${x}>${t}</button>`;
const faces = (ids, e, n = 6) => `<div class="pp">${ids.slice(0, n).map(i => `<span>${esc(pName(e, i).slice(-1))}</span>`).join('')}${ids.length > n ? `<span>+${ids.length - n}</span>` : ''}</div>`;
const row = (a, b = '', c = '', x = '') => `<${x ? `button ${x}` : 'div'} class="rw"><div>${a === null ? b : `<b>${a}</b>${b ? `<small>${b}</small>` : ''}`}</div>${c}</${x ? 'button' : 'div'}>`;
const it = (a, b, x, c = P('next')) => `<button class="it" ${x}><div><b>${a}</b>${b ? `<small>${b}</small>` : ''}</div>${c}</button>`;
const okay = t => `<span class="ok">${P('check')}${t}</span>`;
const ans = (t, x) => `<div class="ans">${P('check')}<span>${t}</span>${x ? `<button ${x}>변경</button>` : ''}</div>`;
const vote3 = (e, a = 'ans') => { const o = e.after.on ? [['go', '운동만'], ['after', '뒷풀이까지'], ['no', '불참']] : [['go', '참석'], ['no', '불참']]; return `<div class="v3 n${o.length}">${o.map(([k, t]) => `<button ${at(a, k)}>${t}</button>`).join('')}</div>`; };
const sw = (on, label, x, off) => `<button class="tg ${on ? 'on' : ''}" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" ${x} ${off ? 'disabled' : ''}></button>`;
// 암장 난이도표 순서(쉬운 색 → 어려운 색). 표에서 뺀 색도 기록이 있으면 맨 앞에 남긴다
const scale = (id, g = []) => { const L = S.grades[id]; return [...g.map((n, i) => n && !L.includes(i) ? i : -1).filter(i => i >= 0), ...L]; };
// 난이도표가 서로 다른 암장끼리는 표에서의 위치(0~1)로 비교한다
const place01 = (id, i) => { const L = S.grades[id], k = L.indexOf(i); return k < 0 ? 0 : L.length < 2 ? 1 : k / (L.length - 1); };
const levels = L => { const o = Array(7).fill(0); L.forEach(({ g, y }) => g.forEach((n, i) => { if (n) o[Math.round(place01(y, i) * 6)] += n; })); return o; };
const harder = (a, b) => { for (let i = a.s.length - 1; i >= 0; i--) if (a.s[i] !== b.s[i]) return b.s[i] - a.s[i]; return 0; };
const best = L => { const m = {}; L.forEach(({ g, y }) => g.forEach((n, i) => { if (n) { const x = m[i] ||= { i, n: 0, p: 0 }; x.n += n; x.p = Math.max(x.p, place01(y, i)); } })); return Object.values(m).sort((a, b) => b.p - a.p).slice(0, 2).map(x => `${GRADES[x.i][0]} ${x.n}`).join(', '); };
// 크루 일정에서 남긴 멤버의 완등 기록. from일 전부터 to일 전까지
const climbed = (u, from, to) => S.events.filter(e => { const d = -gap(e.date); return d >= to && d < from && (d > 0 || e.done[S.me] === 'done') && e.rsvp[u]?.go && e.done[u] !== 'absent'; }).map(e => ({ y: e.gym, g: u === S.me ? S.logs.find(l => l.ev === e.id)?.g : e.climbs?.[u] })).filter(x => x.g && sum(x.g));
const ranking = by => S.members.map(m => { const L = climbed(m.id, 30, 0), n = S.events.filter(e => { const d = -gap(e.date); return d >= 0 && d < 30 && (d > 0 || e.done[S.me] === 'done') && e.rsvp[m.id]?.go && e.done[m.id] !== 'absent'; }).length; return { m, n, L, s: levels(L) }; }).filter(x => by === 'n' ? x.n : x.L.length).sort((a, b) => by === 'n' ? b.n - a.n || harder(a, b) : harder(a, b)).slice(0, 3);
// 성장 중: 난이도표 위쪽 절반의 하루 평균이 그 전 30일보다 늘어난 멤버. 두 기간 모두 2번 이상 기록이 있어야 비교한다
const growing = () => S.members.map(m => { const f = L => L.length < 2 ? null : sum(L.flatMap(({ g, y }) => g.filter((_, i) => place01(y, i) >= .5))) / L.length, a = f(climbed(m.id, 60, 30)), b = f(climbed(m.id, 30, 0)); return { m, a, b, d: a === null || b === null ? 0 : b - a }; }).filter(x => x.d >= .1).sort((x, y) => y.d - x.d).slice(0, 3);
// 완료한 일정의 TOP 3: 가장 어려운 색을 많이 푼 순, 같으면 다음 색으로 비교. 내 기록을 쓴 뒤, 참석자가 6명 이상일 때만 보여준다
function top3(e) {
  const l = S.logs.find(x => x.ev === e.id), go = all(e, 'go'); if (go.length <= 5 || !l || !sum(l.g)) return '';
  const L = go.map(id => ({ id, g: id === S.me ? l.g : e.climbs?.[id] })).filter(x => x.g && sum(x.g)).map(x => ({ ...x, s: S.grades[e.gym].map(i => x.g[i] || 0) })).sort(harder);
  return L.length < 3 ? '' : `<div class="t3"><h4>완등 TOP 3</h4>${L.slice(0, 3).map((x, i) => `<div class="rk"><b>${i + 1}</b><em>${esc(pName(e, x.id))}${x.id === S.me ? ' (나)' : ''}</em><span>${best([{ g: x.g, y: e.gym }])}</span></div>`).join('')}</div>`;
}
const chips = (g, y) => `<div class="gs">${scale(y, g).map(i => g[i] ? `<span>${GRADES[i][0]} ${g[i]}</span>` : '').reverse().join('')}</div>`;
const sh = d => `${dt(d).getMonth() + 1}월 ${dt(d).getDate()}일`;
const bar = (t, r = '') => `<div class="top">${ib('back', '뒤로', at('back'))}<h2>${t}</h2>${r}</div>`;
const cta = (a, b = '') => `<div class="cta">${a}${b}</div>`;
const pv = (p, a, h) => `<div class="pv">${pic(p)}<div class="sh"><p>${a}</p><h3 data-live>${h}</h3></div></div>`;
const dates = (sel, n, a) => `<div class="hz" data-hz="d">${Array.from({ length: n }, (_, i) => plus(today(), i)).map(d => `<button class="${d === sel ? 'on' : ''}" ${at(a, d)} aria-pressed="${d === sel}" aria-label="${md(d)}">${gap(d) ? wd(d) : '오늘'}<b>${dt(d).getDate()}</b></button>`).join('')}</div>`;
const times = (sel, l, a, k, f = x => x) => `<div class="hz t" data-hz="${k}">${l.map(x => `<button class="${x === sel ? 'on' : ''}" ${at(a, x)} aria-pressed="${x === sel}">${f(x)}</button>`).join('')}</div>`;
const SLOT = Array.from({ length: 25 }, (_, i) => `${pad(10 + (i >> 1))}:${i % 2 ? '30' : '00'}`);
const diff = e => { const o = e.change, l = (a, b) => a === b ? '' : `<small><s>${a}</s>${b}</small>`, pl = x => x.after.on ? `뒷풀이 ${esc(x.after.place || '장소 미정')}` : '뒷풀이 없음'; return `<div class="rw"><div><b>${esc(mem(e.by).name)}님이 변경</b>${l(sh(o.date), sh(e.date))}${l(o.start, e.start)}${l(gym(o.gym).name, gym(e.gym).name)}${l(pl(o), pl(e))}</div></div>`; };
const kindOf = e => { const o = e.change, k = [['날짜', o.date !== e.date], ['시간', o.start !== e.start], ['암장', o.gym !== e.gym], ['뒷풀이', o.after.on !== e.after.on || o.after.place !== e.after.place]].filter(x => x[1]); return k.length === 1 ? k[0][0] + ' 변경' : '일정 변경'; };
const when = e => `${near(e.date)} ${e.change && e.change.start !== e.start && e.change.date === e.date ? `<s>${e.change.start}</s>` : ''}${e.start}`;
const place = e => row(esc(e.after.place || '장소 미정'), `뒷풀이 ${all(e, 'after').length}명`, P('beer'));
const addr = g => row(gym(g).addr.replace(' (예시 주소)', ''), gym(g).addr.includes('예시') ? '예시 주소' : '', P('pin'), at('copy', gym(g).addr));

/* ── 카드와 전체 화면에 들어가는 항목. w는 카드 요약, rows와 act는 전체 화면에만 ── */
const IT = {
  event(id, ap) {
    const e = ev(id); if (!e) return null; const r = e.rsvp[S.me], g = gym(e.gym), go = all(e, 'go'), d = due(e), ch = stale(e), past = over(e), end = e.done[S.me], l = S.logs.find(x => x.ev === id), redo = ap.redo === 'event:' + id;
    const o = { p: shot(e.gym, id), d: e.date, a: `${near(e.date)} ${e.start} ${e.type}`, h: g.name, share: !past, edit: canEdit(e), st: r && LAB(r, e), w: `${faces(go, e, 4)}<span>${go.length}명${e.after.on ? `, 뒷풀이 ${all(e, 'after').length}명` : ''}</span>` };
    if (d) { o.a = S.atGym ? `현재 위치 ${g.name}` : '현재 위치가 암장이 아니에요'; o.h = S.atGym ? '운동을 마치셨나요?' : '참석하셨나요?'; o.w = `<span>${g.name}, ${e.start} – ${endT(e)}</span>`; } else if (end) o.st = end === 'done' ? '운동 완료' : '불참';
    else if (ch) { o.a = `<span class="new">${kindOf(e)}</span><br>${when(e)}`; } else if (r) o.w = okay(o.st);
    const b = e.bill, ids = b ? go.filter(i => owe(e, i)) : [];
    o.rows = (ch && !past ? diff(e) : '') + (d ? row(g.name, `${near(e.date)} ${e.start} – ${endT(e)}`, P('pin')) : '') + row(null, faces(go, e), `<span>${go.length}명</span>${P('next')}`, at('sheet', 'people:' + id)) + (end === 'done' ? top3(e) : '')
      + (e.after.on ? place(e) : '') + (b ? row('정산', `${ids.filter(i => settled(e, i)).length}/${ids.length}명 송금 완료`, `<span>${won(owe(e, S.me) || b.after + b.go)}</span>${P('next')}`, at('sheet', 'bill:' + id)) : '') + (d ? '' : addr(e.gym)) + (e.memo ? `<p class="tx">${esc(e.memo)}</p>` : '');
    const fin = S.atGym ? pri('운동 완료', at('finish', id)) + sub('불참', at('absent', id)) : `<button class="gx" ${at('absent', id)}>불참</button>` + sub('참석했어요', at('finish', id));
    o.act = end === 'done' ? pri(l ? '기록 보기' : '완등 기록', l ? at('open', 'log:' + l.id) : at('finish', id)) : end === 'absent' ? redo ? fin : ans('불참', at('redo')) : d ? fin : past ? '' : !r || ch || redo ? vote3(e) : ans(o.st, at('redo')) + (r.go && !gap(e.date) ? sub('운동 완료', at('finish', id)) : '');
    return o;
  },
  poll(id, ap) {
    const p = pollOf(id); if (!p) return null; const mine = p.votes[S.me] || [], done = mine.length && ap.redo !== 'poll:' + id, pick = ap.pick?.id === id ? ap.pick.l : mine;
    const o = { p: 'up', a: `${near(p.date)} ${p.start}`, h: '정모 암장 투표', st: mine.length ? `${gym(mine[0]).name}${mine.length > 1 ? ` 외 ${mine.length - 1}곳` : ''}에 투표` : '' };
    o.w = mine.length ? okay(o.st) : `<span>${p.options.map(x => gym(x).area).join(', ')}</span>`; const own = p.open && !done;
    o.free = `<div class="ops">${p.options.map(x => `<button class="${(own ? pick : p.ev && ev(p.ev) ? [ev(p.ev).gym] : mine).includes(x) ? 'on' : ''}" ${own ? at('pick', x) : 'disabled'} aria-pressed="${pick.includes(x)}"><img src="img/nt_${gp(x)}.jpg" alt=""><b>${gym(x).name}<small>내 방문 ${visits(x).length}회, 크루 ${crewAt(x).length}회</small></b><em>${cnt(p, x)}표</em></button>`).join('')}</div>`;
    o.act = !p.open ? p.ev && ev(p.ev) ? pri('일정 보기', at('open', 'event:' + p.ev)) : ans('투표 종료') : (done ? ans(o.st, at('redo')) : pri('투표', at('vote', id), !pick.length)) + (staff() ? sub('암장 확정', at('sheet', 'fix:' + id)) : '');
    return o;
  },
  notice(id) { const n = S.notices.find(x => x.id === id); return n && { p: 'hand', a: `공지, ${esc(mem(n.by).name)}`, h: esc(n.title), w: `<span>${near(n.date)}</span>`, st: '확인함', rows: `<p class="tx">${esc(n.body)}</p>`, act: S.seen.includes(id) ? '' : pri('확인', at('seen', id)) }; },
  pay(id) {
    const e = ev(id); if (!e?.bill) return null; const n = owe(e, S.me), pd = settled(e, S.me), who = esc(mem(e.bill.payer).name);
    return { p: 'focus', a: `${near(e.date)} 정산`, h: won(n), w: pd ? okay('송금 완료') : `<span>${who}님에게 송금</span>`, st: '송금 완료', rows: row(`${who}님에게 송금`, `합계 ${won(e.bill.after + e.bill.go)}`) + row(null, faces(all(e, 'go'), e), `<span>${all(e, 'go').length}명</span>${P('next')}`, at('sheet', 'bill:' + id)) + row(gym(e.gym).name, `${sh(e.date)} ${e.type}`, P('next'), at('open', 'event:' + id)), act: pd ? ans('송금 완료', at('paid', id + '|' + S.me)) : pri('송금 완료', at('paidMe', id)) };
  },
  log(id) {
    const l = logOf(id); if (!l) return null; const e = l.ev && ev(l.ev);
    return { p: l.pic || shot(l.gym, l.ev || l.id), a: `${sh(l.date)} ${wd(l.date)}요일`, h: gym(l.gym).name, w: `<span>완등 ${sum(l.g)}개</span>`, rows: row(`완등 ${sum(l.g)}개`, '', chips(l.g, l.gym)) + (l.memo ? `<p class="tx">${esc(l.memo)}</p>` : '') + (e ? top3(e) + row(null, faces(all(e, 'go'), e), `<span>${all(e, 'go').length}명</span>${P('next')}`, at('open', 'event:' + e.id)) : '') + row('방문 횟수', '', `<span>${visits(l.gym).length}회</span>${P('next')}`, at('open', 'gym:' + l.gym)), act: pri('인증 사진 만들기', at('stamp', id)) + sub('기록 수정', at('logEdit', id)) };
  },
  gym(id) {
    const g = gym(id), c = sorted(crewAt(id).slice()).reverse(), v = visits(id).filter(l => !l.ev), L = [...c.map(e => ({ d: e.date, a: `${sh(e.date)} ${e.type}`, b: `${all(e, 'go').length}명 참석`, k: 'event:' + e.id, x: gap(e.date) >= 0 && !e.done[S.me] ? '예정' : e.done[S.me] === 'done' ? '참석' : '' })), ...v.map(l => ({ d: l.date, a: `${sh(l.date)} 개인 운동`, b: `완등 ${sum(l.g)}개`, k: 'log:' + l.id, x: '' }))].sort((a, b) => b.d.localeCompare(a.d));
    return { p: gp(id), a: `내 방문 ${visits(id).length}회, 크루 일정 ${c.length}회`, h: g.name, rows: addr(id) + row('난이도표', S.grades[id].map(i => GRADES[i][0]).join(', ') || '없음', staff() ? `<span>수정</span>${P('next')}` : '', staff() ? at('grades', id) : '') + L.map(i => row(i.a, i.b, `<span>${i.x}</span>${P('next')}`, at('open', i.k))).join(''), act: pri('일정 만들기', at('newAt', id)) };
  },
};
const item = (key, ap) => { const i = key.indexOf(':'); return IT[key.slice(0, i)](key.slice(i + 1), ap) || { p: 'up', a: '', h: '취소된 일정', w: '', rows: '', act: '' }; };
const full = o => `${pic(o.p)}<div class="g"></div><div class="fl"><p class="a">${o.a}</p><h2>${o.h}</h2>${o.free || (o.rows ? `<div class="rs"><div class="ri">${o.rows}</div></div>` : '')}${o.act ? `<div class="ft">${o.act}</div>` : ''}</div>`;
// 카드로 보여줄 미확인 항목: 운동 완료, 응답할 일정, 투표, 정산, 공지. seq는 이미 보여준 순서
function deckOf(seq = []) {
  const c = coming(), k = e => 'event:' + e.id, D = [...c.filter(due).map(k), ...c.filter(need).map(k), ...S.polls.filter(p => p.open && !p.votes[S.me]?.length).map(p => 'poll:' + p.id), ...S.events.filter(e => e.bill && owe(e, S.me) && !settled(e, S.me)).map(e => 'pay:' + e.id), ...S.notices.filter(n => !S.seen.includes(n.id)).map(n => 'notice:' + n.id)];
  const f = seq.filter(x => D.includes(x)); return [...f, ...D.filter(x => !f.includes(x))];
}
const dayOf = k => k?.startsWith('event:') ? ev(k.slice(6)).date : null;
const PAST = 21; // 홈 날짜 줄에 보이는 지난 날 수. 더 오래된 기록은 월 보기에서 찾는다
const card = (k, o) => `<div class="cd" role="button" tabindex="0" ${at('open', k)}>${pic(o.p)}<div class="sh"><p>${o.a}</p><h2>${o.h}</h2><div class="w">${o.w}</div></div></div>`;
const pile = (cards, l) => `<div class="dk" tabindex="0" aria-label="${l}">${cards}</div>`;

/* ── 기록: 참석, 참석 예정, 미응답을 날짜순으로 ── */
// 지난 크루 일정 중 그 멤버가 참석한 것
const came = u => S.events.filter(e => e.date < today() && e.rsvp[u]?.go && e.done[u] !== 'absent');
const TAG = { done: '참석', go: '참석 예정', new: '미응답' };
// 불참한 일정은 달력에 표시하지 않고, 응답을 바꿀 수 있게 목록에만 넣는다(no)
const items = no => [...S.logs.map(l => ({ k: 'log:' + l.id, d: l.date, t: '', s: l.ev || l.id, p: l.pic, g: l.gym, h: gym(l.gym).name, st: 'done', n: sum(l.g) })), ...S.events.filter(e => !e.done[S.me] && (due(e) || !over(e)) && (no || need(e) || e.rsvp[S.me]?.go !== false)).map(e => ({ k: 'event:' + e.id, d: e.date, t: e.start, s: e.id, g: e.gym, h: gym(e.gym).name, st: need(e) ? 'new' : e.rsvp[S.me]?.go === false ? 'no' : 'go' }))].sort((a, b) => (a.d + a.t).localeCompare(b.d + b.t));

// 지난 기록과 응답을 마친 일정은 목록으로
const list = L => `<div class="rs ls"><div class="ri">${L.map(i => row(i.h, `${gap(i.d) ? `${sh(i.d)} ${wd(i.d)}` : '오늘'}${i.t ? ' ' + i.t : ''}${i.n ? `, 완등 ${i.n}개` : ''}`, `<span class="${i.st === 'no' ? '' : 'tag s-' + i.st}">${TAG[i.st] || '불참'}</span>`, at('open', i.k)).replace('class="rw">', `class="rw"><img src="${i.p || src(shot(i.g, i.s), 'nt')}" alt="">`)).join('')}</div></div>`;
const todo = (n, t = '') => n ? `<button class="td" data-g="24" ${at('todo')}><b>미확인 <em>${n}</em>건${t}</b>${P('next')}</button>` : '';
// 카드를 다 넘긴 뒤: 다음 일정을 크게, 이후 일정은 목록으로
const finale = (L, n) => { const i = L[0], e = i && i.k.startsWith('event:') && ev(i.k.slice(6)); return `<div class="fin">${n ? todo(n, ' 다시 보기') : `<p class="ok">${P('check')}모두 확인했어요</p>`}${e ? `<button class="nx" ${at('open', i.k)}><small>다음 일정</small><b>${near(i.d)}<br>${i.t}</b><span>${i.h}, ${all(e, 'go').length}명</span></button>` : `<div class="nx"><b>일정이<br>없어요</b></div>${pri('일정 만들기', at('sheet', 'add'))}`}</div>${L.length > 1 ? list(L.slice(1)) : '<div class="gap"></div>'}`; };

/* ── 화면 ── */
const TABS = ['home', 'stats', 'crew'];
const V = {
  // 홈: 지난 기록과 다가오는 일정을 날짜 줄 하나로 잇고, 월 보기로 펼칠 수 있다
  home(ap, c) {
    const un = S.pushes.filter(p => !p.read).length, bell = ib('bell', `알림 ${un}개`, at('go', 'alarm'), un ? `<i class="bd">${un}</i>` : ''), cal = `<button class="gl ic ${c.m ? 'on' : ''}" data-g ${at('month')} aria-label="월 보기" aria-pressed="${!!c.m}">${P('cal')}</button>`;
    if (c.m) return month(ap, c, cal + bell);
    const T = today(), from = plus(T, -PAST), up = coming(), D = c.seq = deckOf(c.seq), old = c.day && c.day < T, next = items().filter(i => i.k.startsWith('event:') && i.st === 'go'), end = !c.day && (c.end || !D.length);
    const L = c.day ? items(1).filter(i => old ? i.st === 'done' && i.d <= c.day : i.d >= c.day) : null; if (old) L.reverse();
    ap.at = Math.max(0, D.indexOf(c.at)); ap.days = D.map(dayOf); const sel = c.day || (end ? next[0]?.d : ap.days[ap.at]);
    const strip = Array.from({ length: PAST + 21 }, (_, i) => plus(from, i)).map(d => { const e = up.filter(x => x.date === d), l = S.logs.filter(x => x.date === d), k = e.length + l.length, st = e.some(need) ? 'new' : e.length ? 'go' : 'done'; return `<button class="${d === sel ? 'on' : ''}" ${at('day', d)} data-hd="${d}" ${d === T ? 'data-now' : ''} aria-pressed="${d === sel}" aria-label="${md(d)}, ${k ? `${TAG[st]} ${k}건` : '일정 없음'}" ${k || d === T ? '' : 'disabled'}>${gap(d) ? wd(d) : '오늘'}<b>${dt(d).getDate()}</b><i class="${k ? 's-' + st : ''}">${k ? k + '건' : ''}</i></button>`; }).join('');
    return `${back(L || end ? [(L || next).length ? gp((L || next)[0].g) : 'hand'] : D.map(k => item(k, ap).p), L || end ? 0 : ap.at)}<div class="tl"><h2>${old ? '지난 기록' : L || end ? '다가오는 일정' : `미확인 <em>${D.length}</em>건`}</h2>${cal}${bell}</div><div class="hz hm" data-hz="h">${strip}</div>${end ? finale(next, D.length) : L ? todo(D.length) + (L.length ? list(L) : '<div class="non"><p>일정이 없어요</p></div>') : pile(D.map(k => card(k, item(k, ap))).join(''), '미확인 카드')}`;
  },
  // 만들기와 수정: 위 카드는 그대로 두고 아래 고르는 부분만 바뀐다
  make(ap, c) {
    const f = c.f, poll = f.type === '암장 투표', g = poll ? f.gs[0] : f.gym, last = poll ? 1 : 2, t = poll ? f.gs.length ? f.gs.map(i => gym(i).area).join(', ') : '암장 후보' : g ? gym(g).name : '암장 선택';
    const alarm = [['aNew', c.id ? '변경 직후' : '등록 직후'], ['aStart', '시작 30분 전'], ['aEnd', '종료 10분 전']];
    const body = [
      () => `<div class="ops">${GYMS.map(x => { const on = poll ? f.gs.includes(x.id) : f.gym === x.id; return `<button class="${on ? 'on' : ''}" ${at('gym', x.id)} aria-pressed="${on}"><img src="img/nt_${gp(x.id)}.jpg" alt=""><b>${x.name}<small>내 방문 ${visits(x.id).length}회, 크루 ${crewAt(x.id).length}회</small></b></button>`; }).join('')}</div>`,
      () => dates(f.date, 21, 'date') + times(f.start, SLOT, 'time', 't') + (poll ? '' : times(f.dur, [60, 90, 120, 150, 180], 'dur', 'u', x => x / 60 + '시간')),
      () => row('뒷풀이 참석 받기', '', sw(f.afterOn, '뒷풀이', at('tog', 'afterOn'))) + (f.afterOn ? `<input class="ip" data-f="place" maxlength="24" placeholder="뒷풀이 장소" aria-label="뒷풀이 장소" value="${esc(f.place)}">` : '') + `<textarea class="ip" data-f="memo" rows="2" placeholder="메모" aria-label="메모">${esc(f.memo)}</textarea>` + alarm.map(([k, a]) => row(`${a} 알림`, '', sw(f[k], a, at('tog', k)))).join(''),
    ][c.step];
    return `${back([g ? gp(g) : 'hand'])}${bar(c.id ? '일정 수정' : `${f.type} 만들기`)}${pv(g ? gp(g) : 'hand', c.step || c.id ? `${near(f.date)} ${f.start}` : f.type, t)}<div class="st3" data-hz="s"><h3>${poll && !c.step ? '암장 2곳 이상 선택' : ['암장', '날짜와 시간', '뒷풀이와 알림'][c.step]}</h3>${body()}</div>${cta(pri(c.step === last ? c.id ? '수정' : '등록' : '다음', at('next'), poll ? f.gs.length < 2 : !f.gym))}`;
  },
  write: (ap, c) => `${back(['up'])}${bar('공지 작성')}${pv('up', `공지, ${esc(me().name)}`, esc(c.f.title) || '제목')}<div class="st3"><input class="ip" data-f="title" maxlength="24" placeholder="제목" aria-label="공지 제목" value="${esc(c.f.title)}"><textarea class="ip" data-f="body" rows="5" placeholder="내용" aria-label="공지 내용">${esc(c.f.body)}</textarea></div>${cta(pri('등록', at('post'), !ready(c)))}`,
  bill(ap, c) {
    const e = ev(c.id), f = c.f, i = (k, t, n) => `<label class="mo"><span>${t}<small>${n}명</small></span><input class="ip" data-f="${k}" data-num inputmode="numeric" placeholder="0" value="${f[k] ? Number(f[k]).toLocaleString() : ''}"><i>원</i></label>`;
    return `${back(['focus'])}${bar('정산 요청')}${pv('focus', `${near(e.date)} ${gym(e.gym).name}`, won(Number(f.after || 0) + Number(f.go || 0)))}<div class="st3"><h3>총금액</h3>${e.after.on ? i('after', '뒷풀이', all(e, 'after').length) : ''}${i('go', '입장료·기타', all(e, 'go').length)}<h3>1인당</h3><div data-per>${per(c)}</div></div>${cta(pri('요청', at('billSave'), !ready(c)))}`;
  },
  count(ap, c) {
    const f = c.f, ev0 = f.ev;
    return `${back([gp(f.gym)])}${bar('완등 기록')}<div class="nb"><b data-n>${sum(f.g)}</b>${ev0 ? `<p>${gym(f.gym).name}<br>${near(f.date)}</p>` : `<div>${`<button class="gl txt" data-g ${at('sheet', 'gym')}>${gym(f.gym).name}</button>`}<input class="ip" type="date" data-f="date" max="${today()}" value="${f.date}" aria-label="운동한 날짜"></div>`}</div><div class="gd2" data-hz="s">${scale(f.gym, f.g).map(i => [GRADES[i][0], i]).map(([t, i]) => `<div data-g="20" class="${f.g[i] ? 'has' : ''}"><button ${at('inc', i)} aria-label="${t} 추가"><span>${t}</span></button><button class="mi" ${at('dec', i)} aria-label="${t} 빼기" ${f.g[i] ? '' : 'disabled'}>−</button><button ${at('inc', i)} tabindex="-1" aria-hidden="true"><b>${f.g[i]}</b></button></div>`).join('')}<input class="ip" data-f="memo" maxlength="80" placeholder="메모" aria-label="메모" value="${esc(f.memo)}"></div>${cta(pri(c.first ? '다음' : '저장', at('logSave')))}`;
  },
  stamp(ap, c) {
    const chip = (k, v, t) => `<button class="${ST[k] === v ? 'on' : ''}" ${at('st', k + ':' + v)} aria-pressed="${ST[k] === v}">${t}</button>`;
    return `${back([gp(logOf(c.id)?.gym || 'g3')])}${bar('인증 사진')}<div class="sp2"><canvas id="cv" data-lg-still width="1080" height="1350" role="img" aria-label="스탬프를 찍은 사진. 끌어서 위치를 옮길 수 있어요."></canvas></div><div class="hz t" data-hz="s">${chip('style', 'ring', '원형')}${chip('style', 'big', '붙었다')}${chip('style', 'card', '기록')}<span class="vr"></span>${chip('color', '#ffffff', '흰색')}${chip('color', '#111111', '검정')}</div>${cta(pri(ST.rec ? '영상 만드는 중' : '저장', at('stSave', c.id), ST.rec), `<label class="sub">사진·영상 변경<input type="file" id="media" accept="image/*,video/*" aria-label="사진이나 영상 고르기"></label>`)}`;
  },
  // 통계: 간 횟수 → 추이 → 자주 간 암장 → 암장별 하루 평균
  stats(ap, c) {
    const T = today(), Y = T.slice(0, 4), M = T.slice(0, 7), days = L => new Set(L.map(l => l.date)).size, year = S.logs.filter(l => l.date.startsWith(Y)), mon = L => L.filter(l => l.date.startsWith(M)), w0 = plus(T, -dt(T).getDay()), week = S.logs.filter(l => l.date >= w0 && l.date <= plus(w0, 6));
    const B = c.by === 'm' ? Array.from({ length: 12 }, (_, i) => { const k = `${Y}-${pad(i + 1)}`; return { t: i + 1, l: `${i + 1}월`, n: year.filter(l => l.date.startsWith(k)).length, on: k === M, no: k > M }; })
      : Array.from({ length: 8 }, (_, i) => { const a = plus(w0, (i - 7) * 7); return { t: i === 7 ? '이번 주' : i % 2 ? `${dt(a).getMonth() + 1}/${dt(a).getDate()}` : '', l: `${md(a)}부터 한 주`, n: S.logs.filter(l => l.date >= a && l.date <= plus(a, 6)).length, on: i === 7 }; });
    const mx = Math.max(1, ...B.map(b => b.n)), R = GYMS.map(g => ({ g, n: year.filter(l => l.gym === g.id).length })).filter(x => x.n).sort((a, b) => b.n - a.n);
    const g = gym(c.sg || R[0]?.g.id || 'g1'), V = year.filter(l => l.gym === g.id), d = days(V), av = n => +(n / d).toFixed(1), G = scale(g.id, GRADES.map((_, i) => sum(V.map(l => l.g[i])))).map(i => ({ t: GRADES[i][0], n: sum(V.map(l => l.g[i])) })).filter(x => x.n).reverse(), mg = Math.max(1, ...G.map(x => x.n));
    const kp = L => `<div class="kp${L.length > 2 ? ' k3' : ''}">${L.map(([t, n]) => `<div><small>${t}</small><b>${n}회</b></div>`).join('')}</div>`;
    return `${back([R[0] ? gp(R[0].g.id) : 'w1'])}<div class="tl"><h2>통계</h2></div><div class="cr" data-hz="s">${kp([['이번 주', week.length], ['이번 달', mon(year).length], ['올해', year.length]])}
      <section class="bx"><div class="hd"><h3>운동 횟수</h3><div class="hz t">${[['w', '주'], ['m', '월']].map(([k, t]) => `<button class="${(c.by || 'w') === k ? 'on' : ''}" aria-pressed="${(c.by || 'w') === k}" ${at('statBy', k)}>${t}</button>`).join('')}</div></div><div class="vb" style="--n:${B.length}">${B.map(b => `<div class="${b.on ? 'on' : ''}" role="img" aria-label="${b.l} ${b.n}회"><b>${b.no ? '' : b.n}</b><i style="height:${b.n / mx * 96}px"></i><small>${b.t}</small></div>`).join('')}</div></section>
      ${R.length ? `<section class="bx"><h3>자주 간 암장 TOP 3</h3>${R.slice(0, 3).map((x, i) => `<button class="rk" ${at('open', 'gym:' + x.g.id)}><b>${i + 1}</b><img src="${src(gp(x.g.id), 'nt')}" alt=""><em>${x.g.name}</em><span>${x.n}회</span>${P('next')}</button>`).join('')}</section>` : ''}
      <section class="bx"><h3>암장별 기록</h3><div class="hz t gt">${GYMS.map(x => `<button class="${x.id === g.id ? 'on' : ''}" aria-pressed="${x.id === g.id}" ${at('statGym', x.id)}>${x.area}</button>`).join('')}</div>${kp([['이번 달', mon(V).length], ['올해', V.length]])}
        ${G.length ? `<h4>하루 평균 ${av(sum(G.map(x => x.n)))}개</h4>${G.map(x => `<span class="hb"><em>${x.t}</em><i><s style="width:${x.n / mg * 100}%"></s></i><b>${av(x.n)}</b></span>`).join('')}` : '<p class="em">완등 기록이 없어요</p>'}</section></div>`;
  },
  // 난이도표 관리: 위가 쉬운 색, 아래로 갈수록 어려운 색
  grades(ap, c) {
    const L = S.grades[c.id];
    return `${back([gp(c.id)])}${bar('암장 난이도표')}<div class="hz t gz" data-hz="g">${GYMS.map(g => `<button class="${g.id === c.id ? 'on' : ''}" aria-pressed="${g.id === c.id}" ${at('gradeGym', g.id)}>${g.name}</button>`).join('')}</div><div class="cr gl2" data-hz="s"><p class="em">쉬운 색부터 순서대로</p>${L.map((x, i) => `<div class="gw"><b>${i + 1}</b><button class="nm" ${at('sheet', 'tone:' + i)} aria-label="${GRADES[x][0]} 수정"><u style="background:${GRADES[x][1]}"></u>${GRADES[x][0]}</button><button class="mv" ${at('gradeUp', i)} aria-label="${GRADES[x][0]} 위로" ${i ? '' : 'disabled'}>${P('back', 'up')}</button><button class="mv" ${at('gradeUp', i + 1)} aria-label="${GRADES[x][0]} 아래로" ${i < L.length - 1 ? '' : 'disabled'}>${P('back', 'dn')}</button><button class="mv" ${at('gradeDel', i)} aria-label="${GRADES[x][0]} 삭제">${P('x')}</button></div>`).join('') || '<p class="em">등록된 색이 없어요</p>'}</div>${cta(pri('색 추가', at('sheet', 'tone:')), sub('기본값으로', at('gradeBase')))}`;
  },
  // 크루: 공지를 먼저, 이어서 멤버 구성과 멤버별 참석 횟수
  crew(ap, c) {
    const by = c.by || 'g', K = ranking(by), W = growing(), f1 = n => +n.toFixed(1), who = m => `<span class="fc">${esc(m.name)}</span>`, nm = m => esc(m.name) + (m.id === S.me ? ' (나)' : ''), N = S.notices, n0 = N[0], new0 = n => S.seen.includes(n.id) ? '' : '<span class="nw">새 공지</span>', wr = n => `${esc(mem(n.by).name)}, ${near(n.date)}`;
    return `${back(['up'])}<div class="tl"><h2>초크백 크루</h2><p>${S.members.length}명</p></div><div class="cr" data-hz="s"><h3>공지</h3>${n0 ? `<button class="bx nt" ${at('open', 'notice:' + n0.id)}>${new0(n0)}<b>${esc(n0.title)}</b><p>${esc(n0.body)}</p><small>${wr(n0)}</small></button>` : '<p>공지가 없어요</p>'}${N.slice(1).map(n => row(esc(n.title), wr(n), new0(n) + P('next'), at('open', 'notice:' + n.id))).join('')}
      ${K.length ? `<section class="bx rg"><div class="hd"><h3>TOP 3 <small>최근 30일</small></h3><div class="hz t">${[['g', '난이도'], ['n', '참석']].map(([k, t]) => `<button class="${by === k ? 'on' : ''}" aria-pressed="${by === k}" ${at('statBy', k)}>${t}</button>`).join('')}</div></div>${K.map((x, i) => `<button class="rk" ${at('sheet', 'person:' + x.m.id)}><b>${i + 1}</b>${who(x.m)}<em>${nm(x.m)}</em><span>${by === 'n' ? x.n + '회' : best(x.L)}</span></button>`).join('')}</section>` : ''}
      ${W.length ? `<section class="bx rg"><h3>성장 중 <small>상위 난이도 하루 평균</small></h3>${W.map(x => `<button class="rk" ${at('sheet', 'person:' + x.m.id)}>${who(x.m)}<em>${nm(x.m)}<small>${f1(x.a)}개 → ${f1(x.b)}개</small></em><span class="up">+${f1(x.d)}</span></button>`).join('')}</section>` : ''}
      <h3>멤버</h3><div class="kp k3">${Object.keys(ROLE).map(k => `<div><b>${S.members.filter(m => m.role === k).length}명</b><small>${ROLE[k]}</small></div>`).join('')}</div>${Object.keys(ROLE).flatMap(k => S.members.filter(m => m.role === k)).map(m => `<button class="rw" ${at('sheet', 'person:' + m.id)}><span class="fc">${esc(m.name)}</span><div><b>${esc(m.name)}${m.id === S.me ? ' (나)' : ''}</b><small>${ROLE[m.role]}</small></div><span>참석 ${came(m.id).length}회</span>${P('next')}</button>`).join('')}
      ${S.polls.length ? `<h3>암장 투표</h3>${S.polls.map(p => row(`${sh(p.date)} 정모`, p.open ? `투표 중, ${voters(p)}명 참여` : p.ev && ev(p.ev) ? `${gym(ev(p.ev).gym).name} 확정` : '종료', P('next'), at('open', 'poll:' + p.id))).join('')}` : ''}${staff() ? `<h3>관리</h3>${row('암장 난이도표', `${GYMS.length}곳`, P('next'), at('grades', 'g1'))}${row('암장 추가', '', P('next'), at('sheet', 'gymNew'))}` : ''}<div class="dm"><h3>샘플</h3>${row('시연 도구', '알림, 위치, 권한, 게스트 화면', P('next'), at('demo'))}</div></div>`;
  },
  alarm: () => `${back(['up'])}${bar('알림')}<div class="cr" data-hz="s">${S.pushes.map(p => `<button class="rw" ${at('push', p.id)}><span class="fc ${p.read ? 'rd' : ''}">${P(PH[p.ic] ? p.ic : 'bell')}</span><div><b>${esc(p.t)}</b><small>${esc(p.b)}</small></div><small>${p.at}</small></button>`).join('') || '<div class="non"><p>알림이 없어요</p></div>'}</div>`,
  // 게스트: 탭도 다른 일정도 없이 초대받은 일정만
  guest(ap, c) {
    const e = ev(c.id); if (!e) return `<div class="ov op st0">${full({ p: 'up', a: '초크백 크루', h: '취소된 일정', rows: '', act: '' })}</div>`;
    const q = e.guests.find(x => x.id === ap.gid), id = 'g:' + ap.gid, my = q && owe(e, id), pd = my && settled(e, id), ch = q && stale(e, q), who = q && mem(q.by).name, go = all(e, 'go');
    const o = my ? { p: 'focus', a: `${near(e.date)} 정산`, h: won(my), rows: row(`${esc(mem(e.bill.payer).name)}님에게 송금`, `합계 ${won(e.bill.after + e.bill.go)}`) + row(gym(e.gym).name, `${sh(e.date)} ${e.start}`), act: pd ? ans('송금 완료', at('gPaid')) : pri('송금 완료', at('gPaid')) }
      : { p: shot(e.gym, e.id), a: ch ? `<span class="new">${kindOf(e)}</span><br>${when(e)}` : `${esc(who || mem(e.by).name)}님의 초대`, h: gym(e.gym).name, rows: (ch ? diff(e) : '') + row(`${near(e.date)} ${e.start} – ${endT(e)}`, `초크백 크루 ${go.length}명 참석`) + (e.after.on ? place(e) : '') + addr(e.gym) + (e.memo ? `<p class="tx">${esc(e.memo)}</p>` : ''),
        act: q && !ch && !ap.redo ? ans(LAB(q, e), over(e) ? '' : at('gRedo')) : over(e) ? '' : (q ? '' : `<input class="ip" data-f="name" maxlength="12" placeholder="이름" aria-label="이름" value="${esc(c.f.name)}">`) + vote3(e, 'gAns') };
    return `<div class="ov op st0">${full(o)}</div>`;
  },
};
function month(ap, c, right) {
  const every = items(), T = today(), v = dt(c.view || T), y = v.getFullYear(), m = v.getMonth(), a = iso(new Date(y, m, 1)), z = iso(new Date(y, m + 1, 0)), on = c.sel;
  const L = every.filter(i => i.d >= a && i.d <= z), W = items(1).filter(i => on ? i.d === on : i.d >= a && i.d <= z);
  const g0 = plus(a, -dt(a).getDay()), rows = Math.ceil((dt(a).getDay() + dt(z).getDate()) / 7);
  const cells = Array.from({ length: rows * 7 }, (_, i) => plus(g0, i)).map(d => { const e = every.filter(x => x.d === d), st = ['new', 'go', 'done'].find(k => e.some(x => x.st === k)) || ''; return `<button class="${st && 's-' + st} ${d === on ? 'on' : ''} ${d < a || d > z ? 'out' : ''}" ${at('cell', d)} aria-label="${sh(d)}${e.length ? `, ${TAG[st]}${e.length > 1 ? ` 외 ${e.length - 1}건` : ''}` : ''}"><b>${dt(d).getDate()}</b>${e.length > 1 ? `<i>+${e.length - 1}</i>` : ''}</button>`; }).join('');
  return `${back([W.length ? gp(W.at(-1).g) : 'w3'])}<div class="tl nv"><button ${at('nav', -1)} aria-label="이전 달">${P('back')}</button><h2>${y === new Date().getFullYear() ? '' : `<small>${y}</small>`}${m + 1}월</h2><button ${at('nav', 1)} aria-label="다음 달">${P('next')}</button><span class="sp"></span>${right}</div><div class="lgd">${Object.entries(TAG).map(([k, t]) => `<span class="tag s-${k}">${t} ${L.filter(i => i.st === k).length}</span>`).join('')}</div><div class="mc ${rows > 5 ? 'six' : ''}">${[...WD].map(w => `<span>${w}</span>`).join('')}${cells}</div>${W.length ? list(W) : '<div class="non"><p>일정이 없어요</p></div>'}`;
}
const ready = c => c.c === 'write' ? !!(c.f.title.trim() && c.f.body.trim()) : Number(c.f.after || 0) + Number(c.f.go || 0) > 0;
const per = c => { const e = ev(c.id), a = share10(Number(c.f.after || 0), all(e, 'after').length), g = share10(Number(c.f.go || 0), all(e, 'go').length); return (e.after.on ? row('운동 + 뒷풀이', '', `<span>${won(a + g)}</span>`) : '') + row(e.after.on ? '운동만' : '운동', '', `<span>${won(g)}</span>`); };

/* ── 아래에서 올라오는 판 ── */
const SHT = {
  add: () => `<h3>새로 만들기</h3>${it('번개', '크루원 누구나', at('new', '번개'))}${staff() ? it('정모', '운영진', at('new', '정모')) + it('암장 투표', '운영진', at('new', '암장 투표')) + it('공지', '운영진', at('write')) : ''}${it('개인 운동 기록', '', at('logNew'))}`,
  share: (ap, id) => `<h3>공유</h3>${it('카카오톡 크루방', '', at('kakao', link('event', id)), P('share'))}${it('카카오톡 게스트', '로그인 없이 이 일정만 표시', at('kakao', link('guest', id)), P('share'))}${it('링크 복사', '', at('copy', link('event', id)), '')}`,
  url: (ap, u) => `<h3>링크</h3><p class="url">${esc(u)}</p>`,
  manage: (ap, id) => { const e = ev(id); return `<h3>일정 관리</h3>${over(e) || e.done[S.me] ? '' : it('일정 수정', '', at('edit', id))}${gap(e.date) <= 0 ? it(e.bill ? '정산 수정' : '정산 요청', '', at('billNew', id)) : ''}${gap(e.date) >= 0 && !e.done[S.me] ? it('일정 취소', '', at('sheet', 'del:' + id)) : ''}`; },
  del: (ap, id) => `<h3>일정을 취소할까요?</h3><p>참석자에게 알림이 가고 되돌릴 수 없어요</p>${it('일정 취소', '', at('delYes', id), '')}${it('닫기', '', at('shut'), '')}`,
  people(ap, id) {
    const e = ev(id), n = S.members.filter(m => e.rsvp[m.id]?.go === false), w = S.members.filter(m => !e.rsvp[m.id]), who = i => i.startsWith('g:') ? e.guests.find(g => 'g:' + g.id === i) : e.rsvp[i];
    return `<h3>참석 ${all(e, 'go').length}명</h3>${all(e, 'go').map(i => row(esc(pName(e, i)), `${i.startsWith('g:') ? '게스트' : ROLE[mem(i).role]}${stale(e, who(i)) ? ', 변경 후 미응답' : ''}`, who(i).after && e.after.on ? '<span>뒷풀이</span>' : '')).join('')}${n.length ? row('불참', n.map(m => esc(m.name)).join(', ')) : ''}${w.length ? row('미응답', w.map(m => esc(m.name)).join(', ')) : ''}`;
  },
  bill(ap, id) { const e = ev(id), b = e.bill, can = b.payer === S.me || canEdit(e); return `<h3>정산 ${won(b.after + b.go)}</h3>${all(e, 'go').filter(i => owe(e, i)).map(i => row(esc(pName(e, i)), won(owe(e, i)), i === b.payer ? '<span>결제</span>' : can || i === S.me ? sw(settled(e, i), pName(e, i) + ' 송금 완료', at('paid', id + '|' + i)) : `<span>${settled(e, i) ? '송금 완료' : '대기'}</span>`)).join('')}`; },
  // 색 고르기. 번호가 있으면 그 자리의 색을 바꾸고, 없으면 맨 뒤에 추가한다
  tone: (ap, i) => { const L = S.grades[ap.cur.id], x = L[i]; return `<h3>${i === '' ? '색 추가' : GRADES[x]?.[0] ?? ''}</h3><div class="tn">${GRADES.map(([t, h, del], k) => del ? '' : `<button ${at('tone', `${i}:${k}`)} class="${k === x ? 'on' : ''}" aria-pressed="${k === x}" ${L.includes(k) && k !== x ? 'disabled' : ''}><u style="background:${h}"></u>${t}</button>`).join('')}<button ${at('sheet', `hue:${i}:`)}><u class="pl">${P('plus')}</u>새 색</button></div>${i === '' ? '' : sub('이름과 색상 수정', at('sheet', `hue:${i}:${x}`))}`; },
  hue: (ap, v) => { const [i, k] = v.split(':'), c = GRADES[k] || ['', '#ffffff'], use = k !== '' && Object.values(S.grades).filter(L => L.includes(+k)).length; return `<h3>${k === '' ? '새 색' : '색 수정'}</h3><div class="hu"><input type="color" name="h" value="${c[1]}" aria-label="색상"><input class="ip" name="t" maxlength="6" placeholder="이름" aria-label="색 이름" value="${c[0]}"></div>${use > 1 ? `<p>암장 ${use}곳에 함께 적용돼요</p>` : ''}${pri('저장', at('hue', v))}${k === '' ? '' : sub('색 삭제', at('hueDel', k))}`; },
  gymNew: () => `<h3>암장 추가</h3><input class="ip" name="n" maxlength="14" placeholder="이름" aria-label="암장 이름"><input class="ip" name="r" maxlength="4" placeholder="지역" aria-label="지역"><input class="ip" name="d" maxlength="40" placeholder="주소" aria-label="주소">${pri('추가', at('gymAdd'))}`,
  person: (ap, id) => { const m = mem(id), on = m.role === 'admin', L = sorted(came(id).slice()), c = GYMS.map(g => [g.name, L.filter(e => e.gym === g.id).length]).sort((a, b) => b[1] - a[1])[0]; return `<h3>${esc(m.name)}</h3>${row('역할', '', `<span>${ROLE[m.role]}</span>`)}${row('참석', '', `<span>${L.length}회</span>`)}${L.length ? row('최근 참석', '', `<span>${near(L.at(-1).date)}</span>`) + row('자주 간 암장', '', `<span>${c[0]}</span>`) : ''}${owner() && m.role !== 'owner' ? `<button class="it" role="switch" aria-checked="${on}" ${at('admin', id)}><div><b>운영진</b><small>공지·정모·암장 투표 등록</small></div><span class="tg ${on ? 'on' : ''}"></span></button>` : ''}`; },
  fix: (ap, id) => { const p = pollOf(id); return `<h3>암장 확정</h3><p>고르면 정모가 등록되고 알림이 가요</p>${p.options.slice().sort((a, b) => cnt(p, b) - cnt(p, a)).map(o => it(gym(o).name, `${cnt(p, o)}표`, at('fix', id + ':' + o))).join('')}`; },
  gym: () => `<h3>암장</h3>${GYMS.map(g => it(g.name, `내 방문 ${visits(g.id).length}회`, at('logGym', g.id), '')).join('')}`,
};

/* 카드 묶음. 왼쪽으로 밀면 다음, 오른쪽으로 밀면 이전 카드. 마지막 카드를 넘기면 on(n)을 부른다 */
function deck(el, start, on) {
  const cs = [...el.children], n = cs.length, OUT = 'translateX(-460px) rotate(-14deg)'; let i = start;
  const lay = () => cs.forEach((c, j) => { const p = j - i; c.style.transition = ''; c.style.zIndex = n - j; c.style.transform = p < 0 ? OUT : `translateY(${-Math.min(p, 2) * 13}px) scale(${1 - Math.min(p, 3) * .055})`; c.style.opacity = p > 2 ? 0 : 1; c.style.visibility = p < -1 ? 'hidden' : ''; c.toggleAttribute('inert', p !== 0); });
  const go = k => { if (k < 0 || k > n) return lay(); i = k; lay(); on(i); };
  lay();
  let id = null, x0, y0, v, lx, lt, mode = 0;
  el.addEventListener('pointerdown', e => { mode = 0; if (id !== null || i >= n) return; id = e.pointerId; x0 = lx = e.clientX; y0 = e.clientY; lt = e.timeStamp; v = 0; });
  el.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return; const dx = e.clientX - x0, dy = e.clientY - y0, c = cs[i], u = cs[i + 1], b = cs[i - 1];
    if (!mode) { if (Math.hypot(dx, dy) < 8) return; mode = Math.abs(dx) > Math.abs(dy) ? 1 : 2; if (mode === 1) { el.setPointerCapture(id); [c, u, b].forEach(x => x && (x.style.transition = 'none')); } }
    if (mode !== 1) return; if (e.timeStamp > lt) v = .6 * v + .4 * (e.clientX - lx) / (e.timeStamp - lt); lx = e.clientX; lt = e.timeStamp;
    const l = Math.min(0, dx), q = Math.min(1, -l / 220), z = Math.max(0, dx); // 첫 카드는 오른쪽으로 조금만 따라온다
    c.style.transform = l ? `translateX(${l}px) rotate(${l / 26}deg)` : b ? '' : `translateX(${z * .2}px)`;
    if (u) u.style.transform = `translateY(${-13 * (1 - q)}px) scale(${.945 + .055 * q})`;
    if (b) b.style.transform = z ? `translateX(${Math.min(0, -460 + z * 1.5)}px) rotate(${Math.min(0, -14 + z * .046)}deg)` : OUT;
  });
  const end = e => { if (e.pointerId !== id) return; id = null; if (mode !== 1) return; const aim = e.clientX - x0 + v * 180; if (e.type === 'pointerup' && Math.abs(aim) > 110) go(aim < 0 ? i + 1 : i - 1); else lay(); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('click', e => { if (mode === 1) { e.stopPropagation(); mode = 0; } }, true);
  el.addEventListener('keydown', e => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); go(i + k); } });
  return { next: () => go(i + 1) };
}
const DOCK = (() => { const t = [['home', '홈'], ['stat', '통계'], ['crew', '크루']], r = c => t.map(([n, l]) => `<button data-lg-item="${n}" data-lg-tab ${c ? 'tabindex="-1"' : ''}>${P(n)}<span>${l}</span></button>`).join(''); return `<div class="dock"><div data-lg-tabbar><span data-lg-pill></span><div data-lg-tabs="">${r()}</div><div data-lg-tabs="tinted" aria-hidden="true" inert>${r(1)}</div></div><button class="gl ic" data-g ${at('sheet', 'add')} aria-label="새로 만들기">${P('plus')}</button></div>`; })();

/* ── 휴대폰 한 대 ── */
class App {
  constructor(el, c) {
    this.el = el; this.stack = [c]; this.hist = []; this.gid = null; this.guest = c.c === 'guest';
    el.innerHTML = `<div class="st"><span></span><i></i></div><div class="vw"></div>${this.guest ? '' : DOCK}`; this.vw = $('.vw', el); this.dock = $('.dock', el); this.clock();
    el.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a](this, b.dataset.v, b); });
    el.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('div[data-a]')) { e.preventDefault(); e.target.click(); } if (e.key === 'Escape') this.sh ? this.shut() : this.close(); });
    el.addEventListener('input', e => this.input(e.target));
    el.addEventListener('change', async e => { if (e.target.id !== 'media' || !e.target.files[0]) return; try { await loadMedia(e.target.files[0]); this.draw(); } catch (x) { this.toast(x.message); } });
  }
  get cur() { return this.stack.at(-1); }
  clock() { const n = new Date(); $('.st span', this.el).textContent = `${n.getHours()}:${pad(n.getMinutes())}`; }
  // 탭 막대는 화면에 보일 때 한 번만 만든다
  mount() {
    if (!this.dock || this.on) return; this.on = 1; lit(this.dock); const b = $('[data-lg-tabbar]', this.el), T = $$('[data-lg-tabs=""] button', b); b.style.setProperty('--lg-tab-tint', '#fff');
    try { this.m = tabs(b, i => this.tab(TABS[i]), dark); this.m.layout(...$$('[data-lg-tabs]', b).map(r => [...r.children])); } catch (e) { console.warn(e); T.forEach((x, i) => x.onclick = () => this.tab(TABS[i])); }
  }
  input(i) {
    const k = i.dataset.f, c = this.cur; if (!k) return;
    if (i.dataset.num !== undefined) { const v = i.value.replace(/\D/g, '').slice(0, 8); c.f[k] = v; i.value = v ? Number(v).toLocaleString() : ''; } else if (k === 'date' && (!i.value || i.value > today())) return; else c.f[k] = i.value;
    if (c.c === 'write') $('[data-live]', this.vw).textContent = c.f.title.trim() || '제목';
    if (c.c === 'bill') { $('[data-live]', this.vw).textContent = won(Number(c.f.after || 0) + Number(c.f.go || 0)); $('[data-per]', this.vw).innerHTML = per(c); }
    if (['write', 'bill'].includes(c.c)) { const b = $('.cta .go', this.vw); b.disabled = !ready(c); retint(b); }
  }
  draw(dir = '') {
    if (this.el.hidden) return; this.mount();
    const c = this.cur, t = TABS.indexOf(c.c), keep = !dir && this.last === c ? Object.fromEntries($$('[data-hz]', this.vw).map(h => [h.dataset.hz, [h.scrollLeft, h.scrollTop]])) : {};
    this.unopen(); drop(this.vw); this.dirty = false; this.last = c; this.d = null; this.vw.innerHTML = `<div class="pn">${V[c.c](this, c)}</div>`;
    if (dir) [...$('.pn', this.vw).children].forEach(x => x.matches('.bk') || x.classList.add(dir)); lit(this.vw);
    if (this.dock) { this.dock.classList.toggle('off', t < 0); this.dock.inert = t < 0; if (t >= 0) { this.m?.select(t); $$('[data-lg-tabs=""] button', this.dock).forEach((b, i) => b.toggleAttribute('data-selected', i === t)); } }
    $$('[data-hz]', this.vw).forEach(h => { const k = keep[h.dataset.hz], o = $('.on', h) || $('[data-now]', h); if (k) [h.scrollLeft, h.scrollTop] = k; else if (o && h.matches('.hz')) h.scrollLeft = o.offsetLeft - 120; });
    if (c.c === 'stamp') { const l = logOf(c.id); if (l) mountStamp(this.vw, l); }
    const d = $('.dk', this.vw);
    if (d) this.d = deck(d, this.at, i => {
      if (i < this.days.length) { c.at = c.seq[i]; return this.mark(this.days[i]); }
      c.end = 1; if (!this.busy) setTimeout(() => { if (this.cur === c && c.end && !this.ov && !this.busy) { this.draw(); $$('.fin,.ls', this.vw).forEach(x => x.classList.add('rise')); } }, wait(260));
    });
    if (c.ov) { const k = c.ov; delete c.ov; this.open(k, null, true); }
  }
  mark(d) { $$('[data-hd]', this.vw).forEach(x => { const o = x.dataset.hd === d; if (o === x.matches('.on')) return; x.classList.toggle('on', o); retint(x); x.setAttribute('aria-pressed', o); if (o) x.parentNode.scrollTo({ left: x.offsetLeft - 150, behavior: calm ? 'auto' : 'smooth' }); }); }
  // 데이터가 바뀌면 열려 있는 화면만 다시 그린다
  refresh() { if (this.el.hidden || this.busy) return; if (this.sh) this.fillSheet(); if (this.ov) { this.dirty = true; this.fill(this.ov.dataset.k); } else this.draw(); }
  go(c) { this.shut(true); if (this.ov) this.cur.ov = this.ov.dataset.k; this.hist = []; this.stack.push(c); this.draw('fw'); }
  back() { if (this.stack.length > 1) this.stack.pop(); this.redo = null; this.draw(this.cur.ov ? '' : 'bw'); }
  tab(c) { if (this.cur.c === c && !this.ov && !this.cur.m && !this.cur.day && !this.cur.end) return; const f = TABS.indexOf(this.cur.c), t = TABS.indexOf(c); this.redo = null; this.stack = [{ c }]; this.draw(t > f ? 'fw' : 'bw'); }
  // 홈에서 해당 카드를 맨 앞으로 꺼내 전체 화면으로 연다
  show(k) { this.shut(true); this.unopen(); this.redo = null; this.hist = []; this.stack = [{ c: 'home', seq: [k], at: k, day: deckOf().includes(k) ? null : dayOf(k) }]; this.draw(); this.open(k); }
  toast(t) { $('.ts', this.el)?.remove(); const d = document.createElement('div'); d.className = 'ts'; d.setAttribute('role', 'status'); d.textContent = t; this.el.append(d); setTimeout(() => d.remove(), 2600); }

  sheet(k) { this.shut(true); const w = document.createElement('div'); w.className = 'wrp'; w.innerHTML = `<div class="dim" ${at('shut')}></div><div class="bs" data-g="44" role="dialog" aria-modal="true"><div class="bi"></div></div>`; this.sh = w; w.k = k; this.el.append(w); this.fillSheet(); lit(w); $('button', w)?.focus({ preventScroll: true }); }
  fillSheet() { const [, n, a] = this.sh.k.match(/^(\w+):?(.*)$/s), b = $('.bi', this.sh); if (['people', 'bill', 'manage', 'del', 'share'].includes(n) && !ev(a)) return this.shut(true); const y = b.scrollTop; b.innerHTML = SHT[n](this, a); b.scrollTop = y; }
  shut(now) { const w = this.sh; if (!w) return; this.sh = null; w.classList.add('bye'); setTimeout(() => { drop(w); w.remove(); }, now ? 0 : 300); }

  /* 카드가 있던 자리에서 전체 화면이 자라나고, 닫으면 같은 길로 돌아간다 */
  open(k, c, now) {
    if (this.busy) return; if (this.ov) { this.hist.push(this.ov.dataset.k); this.redo = null; return this.fill(k); }
    const ph = this.el; c ||= $$('.dk .cd:not([inert])', ph).find(x => x.dataset.v === k); this.pick = null;
    const o = document.createElement('div'); o.className = 'ov'; o.card = c; Object.assign(o.style, o.at = this.spot(c)); this.ov = o; this.top = document.createElement('div'); this.top.className = 'top x-top';
    this.dock.before(o); ph.append(this.top); ph.classList.add('opened'); this.dock.classList.add('off'); this.dock.inert = true; this.vw.inert = true; if (c?.matches('.cd')) c.style.visibility = 'hidden'; this.fill(k);
    if (now) o.style.transition = 'none'; o.offsetWidth; o.classList.add('op'); Object.assign(o.style, { left: 0, top: 0, width: '100%', height: '100%' }); if (now) { o.offsetWidth; o.style.transition = ''; } else $('button', this.top).focus({ preventScroll: true });
    // 사진 쪽을 아래로 끌면 닫힌다
    let y0 = null, id;
    o.addEventListener('pointerdown', e => { if (e.target.closest('.fl')) return; y0 = e.clientY; id = e.pointerId; });
    o.addEventListener('pointermove', e => { if (y0 === null || e.pointerId !== id) return; const d = Math.max(0, e.clientY - y0); if (d < 8) return; o.setPointerCapture(id); o.classList.add('drag'); o.style.transform = `translateY(${d * .5}px) scale(${1 - Math.min(1, d / 500) * .16})`; o.style.borderRadius = 52 * Math.min(1, d / 60) + 'px'; });
    const up = e => { if (y0 === null) return; const d = e.clientY - y0; y0 = null; o.classList.remove('drag'); o.style.borderRadius = ''; if (d > 90 && e.type === 'pointerup') { this.hist = []; this.close(); } else { o.style.transition = 'transform .4s var(--sheet)'; o.style.transform = ''; setTimeout(() => o.style.transition = '', 420); } };
    o.addEventListener('pointerup', up); o.addEventListener('pointercancel', up);
  }
  spot(c) { if (!c?.isConnected) return { left: '0px', top: '100%', width: '100%', height: '100%' }; const a = this.el.getBoundingClientRect(), b = c.getBoundingClientRect(); return { left: b.left - a.left + 'px', top: b.top - a.top + 'px', width: b.width + 'px', height: b.height + 'px' }; }
  fill(k) {
    const o = this.ov, t = this.top, i = item(k, this), id = k.slice(k.indexOf(':') + 1), y = o.dataset.k === k ? $('.ri', o)?.scrollTop : 0; o.dataset.k = k;
    drop(o); o.innerHTML = full(i); if (y) $('.ri', o).scrollTop = y; drop(t);
    t.innerHTML = ib(this.hist.length ? 'back' : 'x', this.hist.length ? '뒤로' : '닫기', at('close')) + '<span class="sp"></span>' + (i.edit ? `<button class="gl txt" data-g ${at('sheet', 'manage:' + id)}>관리</button>` : '') + (i.share ? ib('share', '공유', at('sheet', 'share:' + id)) : ''); lit(t); lit(o);
  }
  close() {
    const o = this.ov; if (!o || o.closing) return; this.redo = null; if (this.hist.length) return this.fill(this.hist.pop());
    o.closing = 1; drop(this.top); this.top.remove(); if (TABS.includes(this.cur.c)) { this.dock.classList.remove('off'); this.dock.inert = false; }
    o.style.transition = ['left', 'top', 'width', 'height', 'border-radius', 'transform'].map(p => `${p} .44s var(--sheet)`).join(); o.style.transform = ''; o.classList.remove('op'); Object.assign(o.style, o.card ? o.card.isConnected ? this.spot(o.card) : o.at : o.at);
    setTimeout(() => { if (this.ov !== o) return; this.unopen(); if (this.dirty && !this.busy) this.draw(); else o.card?.focus?.({ preventScroll: true }); }, wait(440));
  }
  unopen() { const o = this.ov; if (!o) return; this.ov = null; drop(this.top); this.top.remove(); drop(o); o.remove(); this.el.classList.remove('opened'); this.vw.inert = false; if (o.card) o.card.style.visibility = ''; }
  /* 답하면 전체 화면이 카드로 돌아가고 다음 카드가 올라온다 */
  settle(b, fn) {
    if (this.busy) return; const o = this.ov, k = o.dataset.k, c = o.card, home = this.cur.c === 'home' && c?.matches('.dk .cd') && c.dataset.v === k; this.busy = true; this.hist = []; b.classList.add('on'); retint(b); fn(); this.redo = this.pick = null; save(); GU.refresh(); panel();
    if (home) $('.w', c).innerHTML = okay(item(k, this).st);
    setTimeout(() => { this.close(); setTimeout(() => { const end = () => { this.busy = false; if (this.ov) return; this.draw(); if (home) $$('.fin,.ls', this.vw).forEach(x => x.classList.add('rise')); }; if (!home || this.cur.c !== 'home') return end(); this.d?.next(); setTimeout(end, wait(480)); }, wait(700)); }, wait(300));
  }
  /* 푸시: 실제 앱에서는 서버가 FCM/APNs로 보낸다. 여기서는 화면 위 배너와 알림함으로 재현한다. */
  push(n) { this.unpush(true); const p = document.createElement('button'); p.className = 'pu'; p.dataset.g = 28; p.dataset.a = 'push'; p.dataset.v = n.id; p.innerHTML = `<b>${esc(n.t)}</b><small>${esc(n.b)}</small>`; this.el.append(p); lit(p); clearTimeout(this.pt); this.pt = setTimeout(() => this.unpush(), 4500); }
  unpush(now) { $$('.pu', this.el).forEach(p => { p.classList.add('bye2'); setTimeout(() => { drop(p); p.remove(); }, now ? 0 : 300); }); }
}
function commit() { save(); ME.refresh(); GU.refresh(); panel(); }
function notify(t, b, r, p, ic) { const n = { id: uid(), t, b, r, p, ic, at: `${pad(new Date().getHours())}:${pad(new Date().getMinutes())}`, read: false }; S.pushes.unshift(n); S.pushes.length = Math.min(S.pushes.length, 30); commit(); ME.push(n); }
const pushStart = e => notify('30분 뒤 시작', `${gym(e.gym).name} ${e.start}`, 'event', e.id, 'clock');
const pushEnd = e => { e.nudge = 1; notify('운동을 마치셨나요?', '운동 완료를 눌러 주세요', 'event', e.id, 'check'); };
const changeEv = (e, o) => { e.change = { date: e.date, start: e.start, gym: e.gym, after: { ...e.after } }; Object.assign(e, o); e.v++; e.fired = {}; delete e.nudge; };
const newForm = o => ({ type: '번개', gym: null, gs: [], date: today(), start: '19:30', dur: 120, afterOn: true, place: '', aNew: true, aStart: true, aEnd: true, memo: '', ...o });
const newEvent = o => ({ id: uid(), dur: 120, after: { on: true, place: '' }, alarm: { new: true, start: true, end: true }, memo: '', by: S.me, v: 1, change: null, rsvp: {}, guests: [], bill: null, done: {}, ...o });
const newLog = o => ({ gym: 'g1', g: GRADES.map(() => 0), memo: '', date: today(), ev: null, ...o });

/* ── 누르면 하는 일 ── */
const A = {
  open: (ap, v, b) => ap.open(v, b), close: ap => ap.close(), sheet: (ap, v) => ap.sheet(v), shut: ap => ap.shut(), go: (ap, v) => ap.go({ c: v }),
  back(ap) { const c = ap.cur; if (c.c === 'make' && c.step) { c.step--; return ap.draw('bw'); } ap.back(); },
  redo(ap) { ap.redo = ap.ov.dataset.k; ap.fill(ap.redo); },
  // 그날 일정이 모두 미확인이면 카드로, 아니면 그날부터 이어지는 목록으로 보여준다
  day(ap, d) { const c = ap.cur, e = coming().filter(x => x.date === d), l = S.logs.some(x => x.date === d); c.day = l || e.some(x => !need(x) && !due(x)) || !e.length && d !== today() ? d : null; if (!c.day) A.front(c, e.map(x => 'event:' + x.id)); ap.draw(); $('.dk,.ls', ap.vw)?.classList.add('rise'); },
  front(c, k = []) { c.seq = [...k, ...(c.seq || []).filter(x => !k.includes(x))]; c.at = null; c.day = null; c.end = 0; },
  statBy(ap, k) { ap.cur.by = k; ap.draw(); },
  statGym(ap, g) { ap.cur.sg = g; ap.draw(); },
  todo(ap) { A.front(ap.cur); ap.draw(); $('.dk', ap.vw)?.classList.add('rise'); },
  month(ap) { const c = ap.cur; c.m = !c.m; if (c.m) { c.view = c.day || today(); c.sel = c.day; } else { const d = c.sel; c.day = null; if (d && d >= plus(today(), -PAST)) return A.day(ap, d); } ap.draw(); },
  ans(ap, x, b) { const id = ap.ov.dataset.k.slice(6); ap.settle(b, () => { const e = ev(id); setAns(e.rsvp[S.me] ||= {}, x, e.v); }); },
  pick(ap, o, b) { const id = ap.ov.dataset.k.slice(5), p = ap.pick?.id === id ? ap.pick : ap.pick = { id, l: [...(pollOf(id).votes[S.me] || [])] }; p.l = p.l.includes(o) ? p.l.filter(x => x !== o) : [...p.l, o]; const on = p.l.includes(o); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); retint(b); const g = $('.go', ap.ov); g.disabled = !p.l.length; retint(g); },
  vote(ap, id, b) { const l = ap.pick?.l || pollOf(id).votes[S.me]; ap.settle(b, () => { pollOf(id).votes[S.me] = l; }); },
  seen: (ap, id, b) => ap.settle(b, () => S.seen.push(id)),
  paidMe: (ap, id, b) => ap.settle(b, () => ev(id).bill.paid.push(S.me)),
  paid(ap, v) { const [id, u] = v.split('|'), b = ev(id).bill; b.paid = b.paid.includes(u) ? b.paid.filter(x => x !== u) : [...b.paid, u]; commit(); },
  absent(ap, id, b) { ap.settle(b, () => { const e = ev(id); e.done[S.me] = 'absent'; setAns(e.rsvp[S.me] ||= {}, 'no', e.v); S.logs = S.logs.filter(l => l.ev !== id); }); },
  // 운동 완료, 완등 기록, 인증 사진을 이어서 진행한다
  finish(ap, id) {
    const e = ev(id); e.done[S.me] = 'done'; if (!e.rsvp[S.me]?.go) setAns(e.rsvp[S.me] ||= {}, 'go', e.v); let l = S.logs.find(x => x.ev === id); if (!l) S.logs.push(l = { id: uid(), ...newLog({ gym: e.gym, date: e.date, ev: id }) });
    save(); GU.refresh(); ap.redo = null; ap.unopen(); ap.go({ c: 'count', id: l.id, first: 1, f: { ...l, g: [...l.g] } });
  },
  logNew(ap) { const c = ap.cur, d = c.c === 'home' && (c.m ? c.sel : c.day); ap.go({ c: 'count', f: newLog({ date: d && d < today() ? d : today() }) }); },
  logEdit(ap, id) { const l = logOf(id); ap.go({ c: 'count', id, f: { ...l, g: [...l.g] } }); },
  logGym(ap, g) { ap.cur.f.gym = g; ap.shut(); ap.draw(); },
  inc(ap, i, b) { step(ap, i, 1, b); }, dec(ap, i, b) { step(ap, i, -1, b); },
  logSave(ap) {
    const c = ap.cur, { gym: g, g: gs, memo, date, ev: e } = c.f; let l = logOf(c.id); if (l) Object.assign(l, { gym: g, g: gs, memo: memo.trim(), date }); else S.logs.push(l = { id: uid(), gym: g, g: gs, memo: memo.trim(), date, ev: e }); save();
    const rec = l.date < plus(today(), -PAST) ? { c: 'home', m: 1, view: l.date, sel: l.date } : { c: 'home', day: l.date };
    if (c.first) { ST.key = ''; ap.stack = [rec, { c: 'stamp', id: l.id }]; return ap.draw('fw'); }
    if (c.id) ap.back(); else { ap.stack = [rec]; ap.draw('fw'); } ap.toast('기록을 저장했어요');
  },
  stamp(ap, id) { ST.key = ''; ap.go({ c: 'stamp', id }); },
  st(ap, v) { if (ST.rec) return; const i = v.indexOf(':'); ST[v.slice(0, i)] = v.slice(i + 1); if (v === 'style:card') { ST.x = .42; ST.y = .84; } ap.draw(); },
  async stSave(ap, id, b) {
    const cv = $('#cv', ap.vw), l = logOf(id), c = ap.cur;
    try {
      let blob;
      if (ST.kind === 'video') { ST.rec = true; b.disabled = true; retint(b); const s = document.createElement('span'); b.lastChild.replaceWith(s); try { blob = await recordStamp(cv, p => { s.textContent = `영상 만드는 중 ${p}%`; }); } finally { ST.rec = false; } }
      else blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .92));
      const t = document.createElement('canvas'), full = document.createElement('canvas'); full.width = 1080; full.height = 1350; drawStamp(full, l, true); t.width = 560; t.height = 700; t.getContext('2d').drawImage(full, 0, 0, 560, 700); // 앱 안에서는 제목과 겹치지 않게 도장 없는 사진을 쓴다
      l.pic = t.toDataURL('image/jpeg', .72); save();
      await saveFile(blob, `mightyhander-${l.date}.${blob.type.includes('mp4') ? 'mp4' : blob.type.includes('webm') ? 'webm' : 'jpg'}`);
      if (ap.cur === c) ap.back(); ap.toast('저장했어요');
    } catch (x) { if (ap.cur === c) ap.draw(); ap.toast(/declin|cancel|denied/i.test(`${x.code} ${x.message}`) ? '저장을 취소했어요' : /[가-힣]/.test(x.message) ? x.message : '파일을 저장하지 못했어요. 다시 시도해 주세요'); }
  },
  /* 만들기 */
  new: (ap, t) => ap.go({ c: 'make', step: 0, f: newForm({ type: t, ...(t === '암장 투표' ? { date: plus(today(), 14) } : {}) }) }),
  grades: (ap, id) => ap.go({ c: 'grades', id }), gradeGym(ap, id) { ap.cur.id = id; ap.draw(); },
  gradeUp(ap, i) { const L = S.grades[ap.cur.id]; i = +i; [L[i - 1], L[i]] = [L[i], L[i - 1]]; commit(); },
  gradeDel(ap, i) { S.grades[ap.cur.id].splice(+i, 1); commit(); },
  gradeBase(ap) { S.grades[ap.cur.id] = [...BASE].filter(i => !GRADES[i][2]); commit(); ap.toast('기본값으로 바꿨어요'); },
  tone(ap, v) { const [i, k] = v.split(':'), L = S.grades[ap.cur.id]; if (i === '') L.push(+k); else L[i] = +k; ap.shut(); commit(); },
  hue(ap, v) {
    const [i, k] = v.split(':'), t = plain($('[name=t]', ap.sh).value), h = $('[name=h]', ap.sh).value; if (!t) return ap.toast('이름을 입력해 주세요');
    if (GRADES.some((c, n) => !c[2] && c[0] === t && String(n) !== k)) return ap.toast('같은 이름의 색이 있어요');
    if (k !== '') GRADES[k] = [t, h]; else { const n = GRADES.push([t, h]) - 1, L = S.grades[ap.cur.id]; S.logs.forEach(l => l.g.push(0)); if (i === '') L.push(n); else L[i] = n; }
    S.colors = GRADES.map(c => [...c]); ap.shut(); commit();
  },
  // 삭제한 색은 난이도표와 고르기 목록에서만 빠지고 지난 기록에는 남는다
  hueDel(ap, k) { GRADES[k][2] = 1; S.colors = GRADES.map(c => [...c]); Object.values(S.grades).forEach(L => { const i = L.indexOf(+k); if (i >= 0) L.splice(i, 1); }); ap.shut(); commit(); ap.toast('삭제했어요'); },
  gymAdd(ap) { const f = n => plain($(`[name=${n}]`, ap.sh).value), n = f('n'); if (!n) return ap.toast('이름을 입력해 주세요'); if (GYMS.some(g => g.name === n)) return ap.toast('이미 있는 암장이에요'); const g = { id: 'c' + uid(), p: 'w' + (S.gyms.length % 4 + 1), name: n, area: f('r') || n.slice(0, 4), addr: f('d') || '주소 없음' }; S.gyms.push(g); GYMS.push(g); S.grades[g.id] = [...BASE].filter(i => !GRADES[i][2]); save(); A.grades(ap, g.id); },
  newAt: (ap, g) => ap.go({ c: 'make', step: 1, f: newForm({ gym: g }) }), write: ap => ap.go({ c: 'write', f: { title: '', body: '' } }),
  edit(ap, id) { const e = ev(id); ap.go({ c: 'make', id, step: 0, f: newForm({ type: e.type, gym: e.gym, date: e.date, start: e.start, dur: e.dur, afterOn: e.after.on, place: e.after.place, aNew: e.alarm.new, aStart: e.alarm.start, aEnd: e.alarm.end, memo: e.memo }) }); },
  gym(ap, g) { const f = ap.cur.f; if (f.type === '암장 투표') f.gs = f.gs.includes(g) ? f.gs.filter(x => x !== g) : [...f.gs, g]; else f.gym = g; ap.draw(); },
  date(ap, v) { ap.cur.f.date = v; ap.draw(); }, time(ap, v) { ap.cur.f.start = v; ap.draw(); }, dur(ap, v) { ap.cur.f.dur = Number(v); ap.draw(); },
  tog(ap, k) { ap.cur.f[k] = !ap.cur.f[k]; ap.draw(); },
  next(ap) {
    const c = ap.cur, f = c.f, poll = f.type === '암장 투표'; if (c.step < (poll ? 1 : 2)) { c.step++; return ap.draw('fw'); }
    if (f.date === today() && Number(f.start.slice(0, 2)) * 60 + Number(f.start.slice(3)) + (poll ? 0 : f.dur) - 10 <= mins()) { c.step = 1; ap.draw('bw'); return ap.toast('이미 지난 시간이에요'); }
    if (poll) { const p = { id: uid(), date: f.date, start: f.start, options: GYMS.map(g => g.id).filter(g => f.gs.includes(g)), votes: {}, open: true, by: S.me }; S.polls.unshift(p); ap.stack = [{ c: 'home', seq: ['poll:' + p.id] }]; save(); ap.draw('bw'); return notify('새 암장 투표', `${near(p.date)} 정모`, 'poll', p.id, 'pin'); }
    const o = { gym: f.gym, date: f.date, start: f.start, dur: f.dur, after: { on: f.afterOn, place: f.afterOn ? f.place.trim() : '' }, alarm: { new: f.aNew, start: f.aStart, end: f.aEnd }, memo: f.memo.trim() };
    if (c.id) {
      const e = ev(c.id), k = x => JSON.stringify([x.date, x.start, x.gym, x.after]), same = k(e) === k(o);
      if (same) Object.assign(e, o); else { changeEv(e, o); if (e.rsvp[S.me]) e.rsvp[S.me].v = e.v; } // 바꾼 사람은 다시 응답하지 않아도 된다
      save(); ap.back(); if (!same && f.aNew) return notify('일정 변경', `${near(e.date)} ${e.start} ${gym(e.gym).name}`, 'event', e.id, 'cal'); commit(); return ap.toast('수정했어요');
    }
    const e = newEvent({ type: f.type, ...o, rsvp: { [S.me]: { go: true, after: f.afterOn, v: 1 } } }); S.events.push(e); ap.stack = [{ c: 'home', day: e.date }]; save(); ap.draw('bw');
    if (f.aNew) notify(`새 ${e.type}`, `${near(e.date)} ${e.start} ${gym(e.gym).name}`, 'event', e.id, 'cal'); else commit(); setTimeout(() => { if (ap.cur.c === 'home' && !ap.ov) ap.sheet('share:' + e.id); }, wait(500));
  },
  delYes(ap, id) { const e = ev(id); S.events = S.events.filter(x => x.id !== id); S.polls.forEach(p => { if (p.ev === id) p.ev = null; }); S.pushes = S.pushes.filter(p => p.p !== id); ap.shut(); ap.unopen(); ap.stack = [{ c: 'home' }]; notify('일정 취소', `${near(e.date)} ${e.start} ${gym(e.gym).name}`, 'home', '', 'x'); },
  fix(ap, v) { const [id, o] = v.split(':'), p = pollOf(id), e = newEvent({ type: '정모', gym: o, date: p.date, start: p.start }); p.open = false; p.ev = e.id; S.events.push(e); save(); ap.show('event:' + e.id); notify('정모 암장 확정', `${near(e.date)} ${e.start} ${gym(o).name}`, 'event', e.id, 'pin'); },
  post(ap) { const f = ap.cur.f, n = { id: uid(), title: f.title.trim(), body: f.body.trim(), by: S.me, date: today() }; S.notices.unshift(n); S.seen.push(n.id); ap.stack = [{ c: 'crew' }]; save(); ap.draw('bw'); notify('새 공지', n.title, 'notice', n.id, 'bell'); },
  billNew(ap, id) { const b = ev(id).bill; ap.go({ c: 'bill', id, f: { after: b ? String(b.after || '') : '', go: b ? String(b.go || '') : '' } }); },
  billSave(ap) { const c = ap.cur, e = ev(c.id), o = e.bill; e.bill = { after: Number(c.f.after || 0), go: Number(c.f.go || 0), payer: o?.payer || S.me, paid: [] }; save(); ap.back(); notify('정산 요청', `${gym(e.gym).name}, ${won(e.bill.after + e.bill.go)}`, 'event', e.id, 'check'); },
  admin(ap, id) { const m = mem(id); m.role = m.role === 'admin' ? 'member' : 'admin'; commit(); },
  /* 월 보기 */
  nav(ap, n) { const c = ap.cur, d = dt(c.view || today()); n = Number(n); c.sel = null; c.view = iso(new Date(d.getFullYear(), d.getMonth() + n, 1)); ap.draw(n > 0 ? 'fw' : 'bw'); },
  // 누른 날만 보고, 다시 누르면 그달 전체
  cell(ap, d, b) { const c = ap.cur, has = items().some(i => i.d === d); if (b.matches('.out')) { c.view = d; c.sel = has ? d : null; return ap.draw(dt(d).getDate() < 15 ? 'fw' : 'bw'); } if (!has) return; c.sel = c.sel === d ? null : d; ap.draw(); },
  push(ap, id) { const p = S.pushes.find(x => x.id === id); ap.unpush(); if (!p) return; p.read = true; save(); if (p.r === 'home') return ap.show0(); ap.show(`${['poll', 'notice'].includes(p.r) ? p.r : 'event'}:${p.p}`); },
  async copy(ap, v) { if (await clip(v)) { ap.shut(); ap.toast('복사했어요'); } else ap.sheet('url:' + v); },
  async kakao(ap, v) { if (await clip(v)) { ap.shut(); ap.toast('샘플이라 링크만 복사했어요'); } else ap.sheet('url:' + v); },
  /* 게스트 */
  gAns(ap, x) {
    const c = ap.cur, e = ev(c.id); let q = e.guests.find(g => g.id === ap.gid);
    if (!q) { const n = (c.f.name || '').trim(); if (!n) { $('[data-f=name]', ap.el).focus(); return ap.toast('이름을 입력해 주세요'); } ap.gid = uid(); try { sessionStorage.setItem('butja.g.' + c.id, ap.gid); } catch {} e.guests.push(q = { id: ap.gid, name: n, by: e.by }); }
    setAns(q, x, e.v); ap.redo = null; commit();
  },
  demo: () => document.body.classList.add('open'),
  gRedo(ap) { ap.redo = 1; ap.draw(); }, gPaid(ap) { A.paid(ap, `${ap.cur.id}|g:${ap.gid}`); },
};
App.prototype.show0 = function () { this.unopen(); this.stack = [{ c: 'home' }]; this.draw(); };
function step(ap, i, d, b) { const g = ap.cur.f.g; g[i] = Math.min(99, Math.max(0, g[i] + d)); const r = b.parentNode, n = $('b', r); n.textContent = g[i]; r.classList.toggle('has', !!g[i]); $('.mi', r).disabled = !g[i]; n.classList.remove('pop'); n.offsetWidth; n.classList.add('pop'); $('[data-n]', ap.vw).textContent = sum(g); }
async function clip(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch {}
  const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} a.remove(); return ok;
}

/* ── 시연 도구 ── */
const ME = new App($('#me'), { c: 'home' }), GU = new App($('#guest'), { c: 'guest', id: 'today', f: { name: '' } });
const target = () => coming().find(e => e.rsvp[S.me]?.go) || coming()[0];
const PUSH = {
  new() { const e = coming().find(x => x.by !== S.me && !x.rsvp[S.me]) || target(); notify(`새 ${e.type}`, `${near(e.date)} ${e.start} ${gym(e.gym).name}`, 'event', e.id, 'cal'); },
  start: () => pushStart(target()),
  end() { const e = target(); if (gap(e.date) > 0) return ME.toast('오늘 참석하는 일정이 없어요'); pushEnd(e); },
  change() { const e = target(); changeEv(e, { start: e.start === '20:00' ? '19:30' : '20:00' }); notify('일정 변경', `${gym(e.gym).name}, ${e.start}로 변경`, 'event', e.id, 'bell'); },
  notice() { const n = S.notices[0]; S.seen = S.seen.filter(x => x !== n.id); notify('새 공지', n.title, 'notice', n.id, 'bell'); },
};
function panel() {
  $$('[data-loc]').forEach(b => b.setAttribute('aria-pressed', !!b.dataset.loc === S.atGym)); $$('[data-role]').forEach(b => b.setAttribute('aria-pressed', b.dataset.role === me().role));
  $('#d-guest').textContent = GU.el.hidden ? '게스트 링크로 열기' : '게스트 화면 닫기';
}
function showGuest(id) { drop(GU.vw); GU.el.hidden = !id; document.body.classList.toggle('dual', !!id); if (id) { GU.redo = null; GU.gid = null; try { GU.gid = sessionStorage.getItem('butja.g.' + id); } catch {} GU.stack = [{ c: 'guest', id, f: { name: '' } }]; GU.draw(); } panel(); }
const closeDemo = () => document.body.classList.remove('open');
$('#demo').addEventListener('click', e => {
  const d = e.target.dataset;
  if (d.push) { closeDemo(); if (innerWidth <= 1130) showGuest(null); if (!target() && d.push !== 'notice') return ME.toast('다가오는 일정이 없어요'); PUSH[d.push](); }
  if ('loc' in d) { S.atGym = !!d.loc; commit(); }
  if (d.role) { me().role = d.role; ME.shut(true); commit(); }
  if (e.target.id === 'd-guest') { closeDemo(); const k = ME.ov?.dataset.k; showGuest(GU.el.hidden ? k?.startsWith('event:') ? k.slice(6) : target()?.id : null); }
  if (e.target.id === 'd-reset') { S = norm(seed()); try { sessionStorage.clear(); } catch {} closeDemo(); showGuest(null); ME.shut(true); ME.show0(); commit(); ME.toast('처음 상태로 되돌렸어요'); }
});
$('#demo-o').onclick = () => document.body.classList.add('open'); $('#demo-x').onclick = closeDemo;

/* 앱을 열어 두면 실제 시각에 맞춰 시작 전·종료 전 알림을 띄운다 */
setInterval(() => {
  ME.clock(); GU.clock(); const now = mins();
  for (const e of S.events) if (e.date === today() && e.rsvp[S.me]?.go && !e.done[S.me]) {
    const s = startM(e); e.fired ||= {};
    if (e.alarm.start && !e.fired.s && now >= s - 30 && now < s - 27) { e.fired.s = 1; pushStart(e); }
    if (e.alarm.end && !e.fired.e && now >= s + e.dur - 10 && now < s + e.dur - 7) { e.fired.e = 1; pushEnd(e); }
  }
}, 20000);

function route() { const m = location.hash.match(/^#(guest|event)-([a-z0-9]+)$/i); if (!m || !ev(m[2])) return; if (m[1] === 'guest') showGuest(m[2]); else { showGuest(null); ME.show('event:' + m[2]); } }
addEventListener('hashchange', route);
const boot = d => { if (d?.stack2) ME.stack = d.stack2; ME.draw(); panel(); route(); };
const hot = self.claude?.hot;
hot?.snapshot?.(() => ({ stack2: ME.stack }));
hot?.ready ? hot.ready(boot) : boot(hot?.data);
// 셰이더가 준비될 때까지는 CSS 흐림 효과가 유리를 대신한다
glassDrawn().then(() => document.documentElement.classList.add('lit'));
