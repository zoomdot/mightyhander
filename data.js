// 샘플 데이터와 날짜 유틸. 실제 앱에서는 서버 API로 대체되는 부분이다.
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dt = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const plus = (s, n) => { const d = dt(s); d.setDate(d.getDate() + n); return iso(d); };
const today = () => iso(new Date());
const WD = '일월화수목금토';
const wd = s => WD[dt(s).getDay()];
const gap = s => Math.round((dt(s) - dt(today())) / 864e5);
const md = s => { const d = dt(s); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${wd(s)}요일`; };
const near = s => ({ '-1': '어제', 0: '오늘', 1: '내일' }[gap(s)] || `${dt(s).getMonth() + 1}/${dt(s).getDate()} ${wd(s)}`);
const endT = e => { const [h, m] = e.start.split(':').map(Number), t = h * 60 + m + e.dur; return `${pad(Math.floor(t / 60) % 24)}:${pad(t % 60)}`; };
const won = n => Number(n || 0).toLocaleString('ko-KR') + '원';
const uid = () => Math.random().toString(36).slice(2, 8);

const GYMS = [
  { id: 'g1', name: '오버행 성수', area: '성수', img: 'img/w1.jpg', addr: '서울 성동구 성수동 (예시 주소)' },
  { id: 'g2', name: '루프월 합정', area: '합정', img: 'img/w2.jpg', addr: '서울 마포구 합정동 (예시 주소)' },
  { id: 'g3', name: '슬랩하우스 문래', area: '문래', img: 'img/w3.jpg', addr: '서울 영등포구 문래동 (예시 주소)' },
  { id: 'g4', name: '다이노룸 강남', area: '강남', img: 'img/w4.jpg', addr: '서울 강남구 역삼동 (예시 주소)' },
];
const gym = id => GYMS.find(g => g.id === id);
const GRADES = [['흰색', '#e9e6df'], ['노랑', '#f5c518'], ['초록', '#3fae5a'], ['파랑', '#3f7cff'], ['빨강', '#ee4436'], ['보라', '#a45ce0'], ['검정', '#26262b'],
  ['주황', '#f58a1f'], ['하늘', '#7cc7f5'], ['남색', '#27408f'], ['분홍', '#f48fb8'], ['회색', '#9a9aa2'], ['갈색', '#8a5a36'], ['연두', '#a6d64a'], ['민트', '#6fd6bd']]; // 기록은 이 순번으로 저장하므로 중간에 끼워 넣지 않는다
const BASE = [0, 1, 2, 3, 4, 5, 6]; // 난이도표 기본값. 쉬운 색부터
const BLOBS = [
  'M20 4c8-2 15 4 15 12s-1 17-11 19S5 32 4 22 11 6 20 4z',
  'M9 8c7-6 14-1 20 1s9 10 5 17-11 5-17 8S5 31 4 23 3 13 9 8z',
  'M16 5c6-3 11 1 14 6s8 10 3 17-14 8-20 6S2 25 5 18 10 8 16 5z',
  'M6 14C9 5 20 3 28 6s9 11 7 19-9 11-17 9S3 23 6 14z',
];
const holdSvg = (g, k = 0, cls = 'hold') => `<svg class="${cls}" viewBox="0 0 40 40" aria-hidden="true"><path d="${BLOBS[k % 4]}" fill="${GRADES[g][1]}"/></svg>`;
const topGrade = l => { let t = 0; l.g.forEach((n, i) => { if (n) t = i; }); return t; };
const sum = a => a.reduce((x, y) => x + Number(y || 0), 0);

function seed() {
  const T = today(), D = n => plus(T, n);
  const members = [['u1', '도윤', 'owner', '#f0a27a'], ['u2', '서연', 'admin', '#f3c98b'], ['u3', '민재', 'member', '#9ec1ff'], ['u4', '하린', 'member', '#ffb1b1'], ['u5', '지호', 'member', '#b9d8a8'], ['u6', '유나', 'member', '#d9b8f2'], ['u7', '태오', 'member', '#e8d9b0'], ['u8', '소희', 'member', '#a6dbe0'], ['u9', '건우', 'member', '#e0aa8c']]
    .map(([id, name, role, c]) => ({ id, name, role, c }));
  const votes = (go, no, after) => Object.fromEntries([...go.map(u => [u, { go: true, after: after.includes(u), v: 1 }]), ...no.map(u => [u, { go: false, after: false, v: 1 }])]);
  const ev = o => ({ dur: 120, after: { on: true, place: '성수 연탄구이' }, alarm: { new: true, start: true, end: true }, memo: '', by: 'u1', v: 1, change: null, rsvp: {}, guests: [], bill: null, done: {}, climbs: {}, ...o });
  // 멤버별 완등 기록 예시. 순서는 GRADES와 같다
  const C = (us, k) => Object.fromEntries(us.map((u, i) => [u, [2 + i % 3, 3, 4 - i % 2, 2 + (i + k) % 3 + (k <= 4 ? { u4: 3, u6: 2, u2: 1 }[u] || 0 : 0), (i * 2 + k) % 4, (i + k) % 3 === 0 ? 1 : 0, 0]]));
  const events = [
    ev({ id: 'today', type: '정모', gym: 'g1', date: T, start: '19:30', memo: '새로 세팅된 오버행 벽부터 같이 풀어요. 처음 오는 분은 10분 일찍 와 주세요.', rsvp: votes(['u1', 'u2', 'u3', 'u4', 'u6', 'u8'], ['u7'], ['u1', 'u2', 'u4', 'u6']), guests: [{ id: 'jw', name: '지우', go: true, after: true, v: 1, by: 'u4' }], climbs: C(['u2', 'u3', 'u4', 'u6', 'u8'], 2) }),
    ev({ id: 'flash1', type: '번개', gym: 'g2', date: D(3), start: '14:00', by: 'u3', after: { on: false, place: '' }, memo: '낮 볼더링 하실 분!', rsvp: votes(['u3', 'u5'], [], []) }),
    ev({ id: 'flash3', type: '번개', gym: 'g1', date: D(3), start: '10:00', by: 'u6', after: { on: false, place: '' }, rsvp: votes(['u2', 'u4', 'u5', 'u6', 'u8'], [], []) }),
    ev({ id: 'flash4', type: '번개', gym: 'g3', date: D(3), start: '20:00', by: 'u7', after: { on: true, place: '문래 골뱅이집' }, rsvp: votes(['u7', 'u9'], [], ['u7', 'u9']) }),
    ev({ id: 'flash2', type: '번개', gym: 'g4', date: D(5), start: '20:00', by: 'u2', after: { on: true, place: '역삼 국밥집' }, rsvp: votes(['u2', 'u6', 'u9'], ['u1'], ['u2', 'u9']) }),
  ];
  const logs = [], rot = ['g3', 'g1', 'g2', 'g1', 'g4', 'g3', 'g1', 'g2', 'g1'];
  const G = (n) => [3 + n % 3, 4 - n % 2, 3 + n % 2, 2 + n % 4 % 3, n % 3, n % 5 === 0 ? 1 : 0, 0];
  rot.forEach((g, i) => {
    const n = i + 1, id = 'past' + n, miss = n === 3 || n === 7;
    const e = ev({ id, type: '정모', gym: g, date: D(-7 * n), start: '19:30', after: { on: true, place: '근처 식당' }, rsvp: votes(miss ? ['u2', 'u3', 'u5'] : n % 2 ? ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u8'] : ['u1', 'u2', 'u3', 'u4', 'u6'], miss ? ['u1'] : [], miss ? ['u2'] : ['u1', 'u2', 'u4']), climbs: C(miss ? ['u2', 'u3', 'u5'] : ['u2', 'u3', 'u4', 'u5', 'u6', 'u8'], n), done: miss ? { u1: 'absent' } : { u1: 'done' } });
    if (n === 1) e.bill = { after: 78000, go: 0, payer: 'u2', paid: ['u4'] };
    events.push(e);
    if (!miss) logs.push({ id: 'l' + n, date: D(-7 * n), gym: g, ev: id, g: G(n), memo: n === 1 ? '파랑 슬랩 드디어 완등. 발 믿고 일어서기.' : '' });
  });
  [[-2, 'g1'], [-5, 'g2'], [-10, 'g1'], [-12, 'g4'], [-19, 'g1'], [-24, 'g2'], [-33, 'g1'], [-38, 'g3']].forEach(([n, g], i) => logs.push({ id: 's' + i, date: D(n), gym: g, ev: null, g: G(i + 4), memo: i ? '' : '데드포인트 연습. 왼손 잡는 타이밍이 늦다.' }));
  // 월별 추이 예시: 지난 3~10개월
  [3, 4, 2, 5, 3, 4, 2, 3].forEach((n, i) => { for (let k = 0; k < n; k++) logs.push({ id: `m${i}${k}`, date: D(-72 - i * 30 - k * 6), gym: ['g1', 'g3', 'g2', 'g1', 'g4'][(i + k) % 5], ev: null, g: G(i + k), memo: '' }); });
  return {
    day: T, ver: 1, me: 'u1', atGym: true, members, events, logs, pushes: [
      { id: 'p1', t: '새 암장 투표', b: `${near(D(7))} 정모`, r: 'poll', p: 'poll1', at: '어제', read: false, ic: 'pin' },
      { id: 'p2', t: '새 공지', b: '신발 대여 안내', r: 'notice', p: 'n1', at: '2일 전', read: true, ic: 'bell' }],
    polls: [{ id: 'poll1', title: `${wd(D(7))}요 정모 암장`, date: D(7), start: '19:30', options: ['g1', 'g2', 'g3', 'g4'], votes: { u2: ['g3'], u3: ['g3', 'g1'], u4: ['g2'], u6: ['g3'], u8: ['g1'] }, open: true, by: 'u2' }],
    notices: [
      { id: 'n1', title: '신발 대여 안내', body: '오버행 성수는 이번 달부터 암벽화 대여료가 따로 있어요.\n개인 신발이 있으면 꼭 챙겨 주세요.', by: 'u2', date: D(-2) },
      { id: 'n2', title: '정모는 매주 저녁 7시 30분', body: '늦게 와도 괜찮아요. 참석 투표만 전날까지 부탁드려요.', by: 'u1', date: D(-16) }],
  };
}
