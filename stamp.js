// 운동 완료 스탬프: 사진·영상 위에 도장을 찍고 파일로 저장한다.
const ST = { kind: 'photo', src: null, style: 'ring', color: '#ffffff', x: .7, y: .74, raf: 0, rec: false, cache: null, key: '' };
const CW = 1080, CH = 1350, FF = '"Pretendard Variable",Pretendard,sans-serif';

function stampLayer(log) {
  const key = [ST.style, ST.color, log.id, log.g].join(), g = gym(log.gym);
  if (ST.key === key) return ST.cache;
  const c = document.createElement('canvas'), W = c.width = 760, H = c.height = 760, x = c.getContext('2d');
  const d = dt(log.date), date = `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`, n = sum(log.g);
  const txt = (s, px, y, w = 700, tx = 0) => { x.font = `${w} ${px}px ${FF}`; x.fillText(s, tx, y); };
  x.fillStyle = x.strokeStyle = ST.color; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.translate(W / 2, H / 2);
  if (ST.style === 'ring') {
    x.rotate(-.2);
    const circ = (r, w) => { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); };
    circ(330, 15); circ(306, 4); circ(214, 4);
    const arc = (s, r, up) => {
      x.font = `700 50px ${FF}`; const ch = [...s], ws = ch.map(q => x.measureText(q).width + 9), tot = sum(ws); let a = -tot / 2;
      ch.forEach((q, i) => { const t = (a + ws[i] / 2) / r; a += ws[i]; x.save(); x.rotate(up ? t : -t); x.translate(0, up ? -r : r); x.fillText(q, 0, 0); x.restore(); });
    };
    arc('초크백 크루', 260, true); arc(date, 260, false);
    txt('완등', 158, -34, 800); txt(`${n}문제 · ${g.area}`, 44, 88, 600);
  } else if (ST.style === 'big') {
    x.rotate(-.09); txt('붙었다', 226, -40, 800); x.fillRect(-330, 98, 660, 9); txt(`${g.name}  ${date}`, 43, 148, 600);
  } else {
    x.textAlign = 'left'; txt(g.name, 78, -150, 800, -340); txt(date, 44, -78, 500, -340);
    txt(`완등 ${n}개`, 60, 10, 700, -340); let px = -340, py = 88;
    log.g.forEach((k, i) => { if (!k) return; x.font = `600 38px ${FF}`; const t = `${GRADES[i][0]} ${k}`, w = x.measureText(t).width; if (px + w > 340) { px = -340; py += 58; } txt(t, 38, py, 600, px); px += w + 34; });
  }
  if (ST.style !== 'card') { // 잉크가 덜 묻은 질감
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-out'; let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 2600; i++) { x.globalAlpha = r() * .8; x.beginPath(); x.arc(r() * W, r() * H, r() * 2.6, 0, 7); x.fill(); }
  }
  ST.key = key; return ST.cache = c;
}
function drawStamp(cv, log, clean) { // clean이면 도장 없이 사진만 그린다
  const x = cv.getContext('2d'), m = ST.src; x.fillStyle = '#222'; x.fillRect(0, 0, CW, CH);
  const w = m && (m.videoWidth || m.naturalWidth), h = m && (m.videoHeight || m.naturalHeight);
  if (w) { const s = Math.max(CW / w, CH / h); x.drawImage(m, (CW - w * s) / 2, (CH - h * s) / 2, w * s, h * s); }
  if (clean) return;
  const gr = x.createLinearGradient(0, CH * .45, 0, CH); gr.addColorStop(0, '#0000'); gr.addColorStop(1, '#000a'); x.fillStyle = gr; x.fillRect(0, 0, CW, CH);
  const l = stampLayer(log), z = ST.style === 'ring' ? 560 : 760;
  x.save(); x.shadowColor = '#0007'; x.shadowBlur = 18; x.drawImage(l, ST.x * CW - z / 2, ST.y * CH - z / 2, z, z); x.restore();
}
function mountStamp(root, log) {
  cancelAnimationFrame(ST.raf);
  const cv = root.querySelector('#cv'); if (!cv) return;
  const paint = () => cv.isConnected && drawStamp(cv, log);
  if (!ST.src) { const im = new Image(); im.src = 'img/n_w3.jpg'; ST.src = im; ST.kind = 'photo'; im.onload = () => { if (ST.src === im) paint(); }; }
  paint(); document.fonts.load(`800 60px ${FF}`, '완등붙었다크루').then(() => { ST.key = ''; paint(); });
  if (ST.kind === 'video') { const loop = () => { if (!cv.isConnected) return; paint(); ST.raf = requestAnimationFrame(loop); }; loop(); }
  const mv = e => { const r = cv.getBoundingClientRect(); ST.x = Math.min(.95, Math.max(.05, (e.clientX - r.left) / r.width)); ST.y = Math.min(.95, Math.max(.05, (e.clientY - r.top) / r.height)); paint(); };
  cv.onpointerdown = e => { if (ST.rec) return; cv.setPointerCapture(e.pointerId); mv(e); cv.onpointermove = mv; };
  cv.onpointerup = cv.onpointercancel = () => { cv.onpointermove = null; };
}
function loadMedia(file) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), vid = file.type.startsWith('video'), m = document.createElement(vid ? 'video' : 'img');
    const done = () => { if (ST.src && ST.kind === 'video') ST.src.pause(); ST.src = m; ST.kind = vid ? 'video' : 'photo'; ok(); };
    m.onerror = () => no(new Error('이 파일은 열 수 없어요. JPG, PNG, MP4만 지원해요'));
    if (vid) { m.muted = m.loop = m.playsInline = true; m.onloadeddata = () => { m.play().catch(() => {}); done(); }; } else m.onload = done;
    m.src = url;
  });
}
function recordStamp(cv, tick) {
  return new Promise((ok, no) => {
    const v = ST.src, type = ['video/mp4;codecs=avc1.42E028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => self.MediaRecorder && MediaRecorder.isTypeSupported(t));
    if (!type) return no(new Error('이 브라우저는 영상 저장을 지원하지 않아요.'));
    const s = cv.captureStream(30);
    try { v.captureStream().getAudioTracks().forEach(t => s.addTrack(t)); } catch {}
    const r = new MediaRecorder(s, { mimeType: type, videoBitsPerSecond: 8e6 }), parts = [], len = Math.min(20, v.duration || 20);
    r.ondataavailable = e => e.data.size && parts.push(e.data);
    r.onerror = () => no(new Error('영상을 만들지 못했어요. 다시 시도해 주세요.'));
    r.onstop = () => { v.loop = true; v.play().catch(() => {}); ok(new Blob(parts, { type: type.split(';')[0] })); };
    v.loop = false; v.currentTime = 0; v.play().catch(() => {}); r.start(500);
    const t0 = performance.now(), iv = setInterval(() => { const t = (performance.now() - t0) / 1000; tick(Math.min(99, Math.round(t / len * 100))); if (t >= len) { clearInterval(iv); r.stop(); } }, 100);
  });
}
async function saveFile(blob, filename) {
  if (self.claude?.use) {
    const d = await claude.use('downloads');
    if (!d) throw new Error('이 화면에서는 파일을 저장할 수 없어요.');
    return d.save({ filename, data: blob });
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
