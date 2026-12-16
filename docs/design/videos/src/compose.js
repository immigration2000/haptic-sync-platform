var W = 1920, H = 1080, FPS = 30, FF = '"Pretendard","Noto Sans KR","Malgun Gothic",Inter,sans-serif';
var out = document.getElementById('out'), g = out.getContext('2d', { alpha: false }), RR = Math.max(1.25, Math.min(2, devicePixelRatio || 1));
var PW = 916, TOPH = 516, BOTH = 300, X1 = 36, X2 = 36 + PW + 16, Y1 = 128, Y2 = Y1 + TOPH + 16;
function mk(w, h) { var c = document.createElement('canvas'); c.style.cssText = 'display:block;width:' + w / RR + 'px;height:' + h / RR + 'px'; document.getElementById('pool').appendChild(c); return c; }
var cv = { man: mk(PW, TOPH), cyl: mk(PW, TOPH), bar: mk(PW, BOTH), wave: mk(PW, BOTH) }, stage = PulseStage.create(cv, {}), clock = 10000;
var AX = PulseStage.AXES, COL = PulseStage.COLOR;
// ── 구간: 축 하나를 천천히 → 보통 → 빠르게 → 크기 조절 ──
var INFO = {
  L0: ['왕복', '위아래로 움직입니다'], R0: ['회전', '제자리에서 좌우로 돕니다'], R1: ['좌우', '좌우로 기울어집니다'], R2: ['앞뒤', '앞뒤로 기울어집니다'],
  ALL: ['4축 동시', '네 방향이 함께 움직입니다'], AUTO: ['AUTO', '스크립트 없이 기기가 스스로 움직입니다'],
};
var sm = function (a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// 한 축 구간 12.6초: [시작, 초당 라디안, 크기, 자막]
var PLAN1 = [[0, 1.6, 1, '천천히'], [3.6, 2.7, 1, '보통'], [6.6, 3.9, 1, '빠르게'], [9.4, 2.7, 0.35, '크기를 작게']];
var T1 = 12.6, TITLE = 2.6;
var PLANA = [[0, '영상과 스크립트에 맞춰 함께 움직입니다'], [6, '네 방향을 한 번에']], SPA = { L0: 2.9, R0: 1.7, R1: 1.35, R2: 2.1 };
var PLANU = [[0, '스크립트가 없어도 스스로 움직입니다'], [5, '속도는 이용자가 조절합니다']];
function cur(plan, u) { var k = plan[0]; plan.forEach(function (p) { if (u >= p[0]) k = p; }); return k; }
/** 구간 k 의 u초 위치 {축: 0~1}. 순수 함수 — 영상과 스크립트 파일이 같은 값을 쓴다 */
var PH = []; (function () { var ph = 0, w = PLAN1[0][1], a = 0; for (var i = 0; i <= T1 * 1000; i++) { var u = i / 1000, t = cur(PLAN1, u); w += (t[1] - w) * 0.003; a += (t[2] - a) * 0.003; ph += w / 1000; PH.push([ph, (i < 900 ? sm(0, 0.9, u) : a) * (1 - sm(T1 - 0.9, T1 - 0.05, u))]); } })();
function posAt(k, u) {
  var o = {}; AX.forEach(function (a) { o[a] = 0.5; });
  if (u <= 0 || u >= T1 || k === 'AUTO') return o;
  if (k === 'ALL') { var e = sm(0, 0.9, u) * (1 - sm(T1 - 0.9, T1 - 0.05, u)); AX.forEach(function (a) { o[a] = 0.5 + 0.46 * e * Math.sin(u * SPA[a]); }); }
  else { var q = PH[Math.min(PH.length - 1, Math.round(u * 1000))]; o[k] = 0.5 + 0.47 * q[1] * Math.sin(q[0]); }
  return o;
}
// ── 그리기 ──
function txt(s, x, y, size, color, al, wt) { g.font = (wt || 700) + ' ' + size + 'px ' + FF; g.textAlign = al || 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = color; g.fillText(s, x, y); return g.measureText(s).width; }
function rr(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function panel(c, x, y, w, h, c1, c2, label, sub) {
  g.save(); rr(x, y, w, h, 20); g.clip();
  if (c2) { var q = g.createRadialGradient(x + w / 2, y + h * 0.45, 0, x + w / 2, y + h * 0.45, w * 0.62); q.addColorStop(0, c1); q.addColorStop(1, c2); g.fillStyle = q; } else g.fillStyle = c1;
  g.fillRect(x, y, w, h); g.drawImage(c, x, y, w, h); g.restore();
  txt(label, x + 24, y + 42, 25, '#E6E6F0', 'left', 600); if (sub) txt(sub, x + 24, y + 74, 20, '#B4B4C4', 'left', 400);
}
function scene(k, u, cap) {
  g.globalAlpha = 1; g.fillStyle = '#07070B'; g.fillRect(0, 0, W, H);
  var x = 36; if (k.length === 2) { rr(36, 34, 96, 66, 16); g.fillStyle = COL[k]; g.fill(); txt(k, 84, 83, 42, '#0B0B10', 'center', 800); x = 156; }
  var w = txt(INFO[k][0], x, 86, 54, COL[k], 'left', 800); txt(INFO[k][1], x + w + 28, 84, 32, '#E0E0EA', 'left', 500);
  txt('REALHAGE', W - 36, 82, 28, '#B4B4C4', 'right', 600);
  panel(cv.man, X1, Y1, PW, TOPH, '#2a1233', '#0b0610', '전체 움직임'); panel(cv.cyl, X2, Y1, PW, TOPH, '#1d1638', '#0a0812', '정밀 보기', '흰 화살표는 앞쪽, 회색 고리는 기준 위치');
  panel(cv.bar, X1, Y2, PW, BOTH, '#12121A', null, '축별 위치'); panel(cv.wave, X2, Y2, PW, BOTH, '#12121A', null, '파형과 회전');
  if (cap) { g.font = '700 38px ' + FF; var cw = g.measureText(cap).width + 72, y = 988; rr(W / 2 - cw / 2, y, cw, 70, 35); g.fillStyle = '#1C1C28'; g.fill(); g.lineWidth = 2; g.strokeStyle = COL[k]; g.stroke(); txt(cap, W / 2, y + 48, 38, '#F2F2F5', 'center'); }
  if (k === 'AUTO') txt('화면의 움직임은 예시이며 실제 기기와 다를 수 있습니다', W - 36, 1034, 22, '#B4B4C4', 'right', 400);
}
function titleCard(k, a, u) {
  if (a <= 0) return; g.globalAlpha = a; var q = g.createRadialGradient(W / 2, H * 0.46, 0, W / 2, H * 0.46, 1050); q.addColorStop(0, '#191327'); q.addColorStop(1, '#07070B'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  var c = COL[k], d = (1 - sm(0, 0.6, u)) * 40;
  if (k.length === 2) { txt(k, W / 2, 470 + d, 230, c, 'center', 800); txt(INFO[k][0], W / 2, 625 + d, 110, '#fff', 'center', 800); } else txt(INFO[k][0], W / 2, 570 + d, 170, c, 'center', 800);
  var lw = 520 * sm(0.2, 1, u); g.fillStyle = c; rr(W / 2 - lw / 2, 680, lw, 8, 4); g.fill();
  txt(INFO[k][1], W / 2, 775, 50, '#D4D4E0', 'center', 500); g.globalAlpha = 1;
}
function plate() { var q = g.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, 1100); q.addColorStop(0, '#241236'); q.addColorStop(1, '#07070B'); g.globalAlpha = 1; g.fillStyle = q; g.fillRect(0, 0, W, H); }
function opening(u) {
  plate(); g.globalAlpha = sm(0, 0.7, u); txt('REALHAGE', W / 2, 430, 150, '#fff', 'center', 800); g.globalAlpha = sm(0.6, 1.3, u); txt('네 방향으로 움직이는 하드웨어', W / 2, 540, 60, '#D4D4E0', 'center', 500);
  AX.forEach(function (a, i) { var t = sm(1.3 + i * 0.3, 1.9 + i * 0.3, u), x = W / 2 + (i - 1.5) * 330; g.globalAlpha = t; rr(x - 145, 660 + (1 - t) * 30, 290, 110, 24); g.fillStyle = '#16161F'; g.fill(); g.lineWidth = 3; g.strokeStyle = COL[a]; g.stroke(); txt(a, x - 108, 732 + (1 - t) * 30, 46, COL[a], 'left', 800); txt(INFO[a][0], x - 14, 731 + (1 - t) * 30, 44, '#fff', 'left', 700); }); g.globalAlpha = 1;
}
function ending(u) {
  plate(); g.globalAlpha = sm(0, 0.6, u); txt('영상에 맞춰, 또는 스스로', W / 2, 440, 92, '#fff', 'center', 800);
  g.globalAlpha = sm(0.7, 1.3, u); txt('네 방향을 축마다 따로 조절합니다', W / 2, 560, 54, '#D4D4E0', 'center', 500); txt('블루투스 · USB 연결', W / 2, 645, 46, '#C9C0FF', 'center', 600);
  g.globalAlpha = sm(1.4, 2, u); txt('REALHAGE', W / 2, 830, 60, '#fff', 'center', 800); g.globalAlpha = 1;
}
// ── 시간표 ──
function seg(k) { return { k: k, dur: TITLE + T1 }; }
var CLIPS = { L0: [seg('L0')], R0: [seg('R0')], R1: [seg('R1')], R2: [seg('R2')], ALL: [seg('ALL')], AUTO: [seg('AUTO')],
  FULL: [{ k: 'OPEN', dur: 4.6 }, seg('L0'), seg('R0'), seg('R1'), seg('R2'), seg('ALL'), seg('AUTO'), { k: 'END', dur: 5 }] };
var pad3 = function (v) { return String(Math.round(Math.max(0, Math.min(0.999, v)) * 1000)).padStart(3, '0').slice(0, 3); };
function frameAt(s, u) {
  if (s.k === 'OPEN') return opening(u); if (s.k === 'END') return ending(u);
  var v = u - TITLE, k = s.k;
  if (k === 'AUTO') { if (v >= 0 && !s.auto) { s.auto = 1; stage.feed('L0AUTOI0900 R0AUTOA60 R1AUTOA60 R2AUTOA60', clock); } if (v >= 5 && s.auto === 1) { s.auto = 2; stage.feed('L0AUTOI0560 R0AUTOA80 R1AUTOA80 R2AUTOA80', clock); } if (v >= T1 - 0.9 && s.auto === 2) { s.auto = 3; stage.feed('L050I800 R050I800 R150I800 R250I800', clock); } }
  else { var p = posAt(k, v); stage.feed(AX.map(function (a) { return a + pad3(p[a]) + 'I33'; }).join(' '), clock - 40); }
  stage.frame(clock);
  var cap = v < 0 ? '' : k === 'ALL' ? cur(PLANA, v)[1] : k === 'AUTO' ? cur(PLANU, v)[1] : cur(PLAN1, v)[3];
  scene(k, v, cap); titleCard(k, 1 - sm(TITLE - 0.35, TITLE + 0.15, u), u);
  if (v > T1 - 0.35) { g.globalAlpha = sm(T1 - 0.35, T1, v); g.fillStyle = '#07070B'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
}
var tick = function () { return new Promise(function (r) { var c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); };
var prog = {};
async function record(name, file) {
  var segs = CLIPS[name].map(function (s) { return Object.assign({}, s); }), n = segs.map(function (s) { return Math.round(s.dur * FPS); }), total = n.reduce(function (a, b) { return a + b; }, 0), chunks = [], avcC = null, err = null, i = 0;
  var enc = new VideoEncoder({ output: function (c, m) { if (m && m.decoderConfig) window.CS = m.decoderConfig.colorSpace; if (m && m.decoderConfig && m.decoderConfig.description && !avcC) { var d = m.decoderConfig.description; avcC = new Uint8Array(d.buffer ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0)); } var a = new Uint8Array(c.byteLength); c.copyTo(a); chunks.push({ data: a, key: c.type === 'key', ts: c.timestamp }); }, error: function (e) { err = e; } });
  enc.configure({ codec: 'avc1.640028', width: W, height: H, bitrate: 7e6, framerate: FPS, avc: { format: 'avc' } });
  for (var q = 0; q < segs.length; q++) {
    clock += 20000; if (PulseStage.COLOR[segs[q].k]) { stage.setView(segs[q].k); stage.feed('L050I1 R050I1 R150I1 R250I1', clock); for (var w = 0; w < 40; w++) { clock += 33.333; stage.frame(clock); } clock += 20000; }
    for (var f = 0; f < n[q]; f++, i++) {
      clock += 1000 / FPS; frameAt(segs[q], f / FPS);
      var vf = new VideoFrame(out, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); enc.encode(vf, { keyFrame: i % (FPS * 2) === 0 }); vf.close();
      if (f % 4 === 0) { await tick(); while (enc.encodeQueueSize > 8) await tick(); } if (err) throw err; prog = { name: name, i: i, total: total };
    }
  }
  await enc.flush(); enc.close(); if (err) throw err;
  for (var z = 1; z < chunks.length; z++) if (chunks[z].ts <= chunks[z - 1].ts) throw new Error('순서가 섞였습니다');
  var mp4 = muxMp4(chunks, avcC, W, H, FPS); await fetch('/save/' + file, { method: 'POST', body: mp4 });
  return { name: name, frames: chunks.length, sec: chunks.length / FPS, mb: +(mp4.length / 1048576).toFixed(2) };
}
// 영상과 같은 시각의 funscript 4축 {L0,R0,R1,R2}
function scripts(name) {
  var o = {}, t0 = 0; AX.forEach(function (a) { o[a] = []; });
  CLIPS[name].forEach(function (s) {
    if (INFO[s.k] && s.k !== 'AUTO') for (var ms = 0; ms <= T1 * 1000; ms += 100) { var p = posAt(s.k, ms / 1000); AX.forEach(function (a) { o[a].push({ at: Math.round((t0 + TITLE) * 1000 + ms), pos: Math.round(p[a] * 100) }); }); }
    t0 += s.dur;
  });
  AX.forEach(function (a) { var r = [{ at: 0, pos: 50 }].concat(o[a], [{ at: Math.round(t0 * 1000), pos: 50 }]); o[a] = r.filter(function (x, i) { return !i || i === r.length - 1 || x.pos !== r[i - 1].pos || x.pos !== r[i + 1].pos; }); });
  return o;
}
