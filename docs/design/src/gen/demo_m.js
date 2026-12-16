function makeDemo(els, make, onScene) {
  var AXC = { L0: '#8B7CFF', R0: '#3DDC84', R1: '#4AA3FF', R2: '#FFB020' }, NM = { L0: '왕복', R0: '회전', R1: '좌우', R2: '앞뒤' }, KS = ['L0', 'R0', 'R1', 'R2'];
  var S = { K: 9, ns: 60, tn: 100, bust: {"amp": 0.056, "cx": 0.066, "cy": 0.288, "ri": 0.062, "ro": 0.066, "up": 0.12, "dn": 0.052, "pu": 1.35, "pd": 0.65, "sag": 0.01, "out": 0.003, "sq": 2, "mix": 4, "soft": 0.016}, C: '#FF3D7F', hC: '#FF3D7F', A: '#7A5CFF', sK: 6, sC: '#FF3D7F', seatType: 'small', cu: '#4a1838', me: '#c9b8ff', cyl: 1 };
  var wait = 0, force = null, t0 = null, last = -1, hist = [], m = null, glc = null, off = { L0: 0, R0: 0, R1: 0, R2: 0, k: 'L0', i: 0 };
  function init() { glc = document.createElement('canvas'); glc.width = els.man.width; glc.height = els.man.height; try { m = make(glc, Object.assign({}, S), { dur: 6, force: function () { return force; } }); } catch (e) { m = null; } }
  function fit(c) { var r = Math.max(1.25, Math.min(2, window.devicePixelRatio || 1)), w = Math.max(2, Math.round(c.clientWidth * r)), h = Math.max(2, Math.round(c.clientHeight * r)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } }
  function view(c, t, v) { if (glc.width !== c.width || glc.height !== c.height) { glc.width = c.width; glc.height = c.height; } var p = m.draw(t, v), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.drawImage(glc, 0, 0); return p; }
  // 정밀 보기: 바닥 화살표 끝에 '정면' 글자
  function frontTag(c) {
    var g = c.getContext('2d'), z = c.height / (c.clientHeight || c.height), a = m.project([0, 0.014, 0.36]), b = m.project([0, 0.014, 0.54]), W = c.width, H = c.height;
    var dx = (b[0] - a[0]) * W, dy = (b[1] - a[1]) * H, l = Math.hypot(dx, dy) || 1, w = 58 * z, h = 30 * z;
    var x = b[0] * W + dx / l * (w / 2 + 8 * z), y = b[1] * H + dy / l * (h / 2 + 6 * z);
    x = Math.max(w / 2 + 6 * z, Math.min(W - w / 2 - 6 * z, x)); y = Math.max(h / 2 + 6 * z, Math.min(H - h / 2 - 6 * z, y));
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 8 * z); g.fill();
    g.fillStyle = '#0B0B10'; g.font = '700 ' + 17 * z + 'px Inter, "Noto Sans KR", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('정면', x, y + z);
  }
  function on(r, k) { return r.k === k || r.k === 'ALL' || r.k === 'AUTO'; }
  function pos(r, k) { return Math.max(0, Math.min(1, 0.5 + 0.48 * r[k])); }
  var FF = ' Inter, "Noto Sans KR", system-ui, sans-serif';
  // C1 막대 다이어그램
  function bars(c, r) {
    var g = c.getContext('2d'), W = c.width, H = c.height, u = Math.min(W / 760, H / 300); g.clearRect(0, 0, W, H);
    var bw = Math.min(W * 0.17, 130 * u), gap = (W - 4 * bw) / 5, top = Math.max(84 * u, 72 * H / (c.clientHeight || H)), bot = H - 48 * u, h = bot - top;
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    KS.forEach(function (k, j) {
      var o = on(r, k), x = gap + j * (bw + gap), v = pos(r, k), y = top + h * (1 - v), mid = top + h / 2;
      g.fillStyle = '#1C1C26'; g.beginPath(); g.roundRect(x, top, bw, h, 8 * u); g.fill();
      if (o) { g.globalAlpha = 0.28; g.fillStyle = AXC[k]; g.fillRect(x, Math.min(y, mid), bw, Math.abs(y - mid)); g.globalAlpha = 1; }
      g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 1.5 * u; g.setLineDash([7 * u, 7 * u]); g.beginPath(); g.moveTo(x, mid); g.lineTo(x + bw, mid); g.stroke(); g.setLineDash([]);
      g.fillStyle = o ? AXC[k] : '#4A4A5A'; if (o) { g.shadowColor = AXC[k]; g.shadowBlur = 16 * u; } g.beginPath(); g.roundRect(x - 4 * u, y - 8 * u, bw + 8 * u, 16 * u, 6 * u); g.fill(); g.shadowBlur = 0;
      g.fillStyle = o ? '#F2F2F5' : '#8A8A9C'; g.font = '700 ' + 22 * u + 'px' + FF; g.fillText(Math.round(v * 100) + '%', x + bw / 2, top - 14 * u);
      g.font = '700 ' + 19 * u + 'px' + FF; g.fillStyle = o ? AXC[k] : '#8A8A9C'; g.fillText(k + ' ' + NM[k], x + bw / 2, bot + 32 * u);
    });
  }
  // C2 파형 + 회전 다이얼
  function wave(c, r, t) {
    var g = c.getContext('2d'), W = c.width, H = c.height, u = Math.min(W / 760, H / 300); g.clearRect(0, 0, W, H);
    var SPAN = 6, x0 = 16 * u, lw = W * 0.55, y00 = 46 * u, lh = (H - y00 - 14 * u) / 4;
    g.textBaseline = 'alphabetic';
    KS.forEach(function (k, j) {
      var o = on(r, k), y0 = y00 + j * lh, left = x0 + 92 * u, w = x0 + lw - left;
      g.fillStyle = j % 2 ? '#15151D' : '#1A1A24'; g.fillRect(x0, y0, lw, lh);
      g.textAlign = 'left'; g.fillStyle = o ? AXC[k] : '#8A8A9C'; g.font = '700 ' + 18 * u + 'px' + FF; g.fillText(k + ' ' + NM[k], x0 + 12 * u, y0 + lh / 2 + 6 * u);
      g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1 * u; g.beginPath(); g.moveTo(left, y0 + lh / 2); g.lineTo(x0 + lw, y0 + lh / 2); g.stroke();
      g.strokeStyle = o ? AXC[k] : '#4A4A5A'; g.lineWidth = (o ? 3 : 1.6) * u; g.lineJoin = 'round'; g.beginPath();
      hist.forEach(function (q, i) { var x = left + w * (1 - (t - q[0]) / SPAN), y = y0 + 6 * u + (1 - pos(q[1], k)) * (lh - 12 * u); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
      if (o) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x0 + lw, y0 + 6 * u + (1 - pos(r, k)) * (lh - 12 * u), 5 * u, 0, 6.2832); g.fill(); }
    });
    var rx = x0 + lw + 24 * u, rw = W - rx - 14 * u, cw = rw / 3, R = Math.min(cw * 0.42, H * 0.2), cy = y00 + (H - y00) * 0.42;
    ['R0', 'R1', 'R2'].forEach(function (k, j) {
      var o = on(r, k), cx = rx + cw * (j + 0.5), a = r[k] * (k === 'R0' ? 1.2 : 0.8), up = -Math.PI / 2;
      g.lineCap = 'round'; g.strokeStyle = '#2A2A38'; g.lineWidth = 7 * u; g.beginPath(); g.arc(cx, cy, R, 0, 6.2832); g.stroke();
      if (o) { g.strokeStyle = AXC[k]; g.globalAlpha = 0.55; g.beginPath(); g.arc(cx, cy, R, Math.min(up, up + a), Math.max(up, up + a)); g.stroke(); g.globalAlpha = 1; }
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2 * u; g.beginPath(); g.moveTo(cx, cy - R + 8 * u); g.lineTo(cx, cy - R - 8 * u); g.stroke();
      g.strokeStyle = o ? AXC[k] : '#4A4A5A'; g.lineWidth = 6 * u; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * R * 0.86, cy - Math.cos(a) * R * 0.86); g.stroke();
      g.fillStyle = o ? AXC[k] : '#4A4A5A'; g.beginPath(); g.arc(cx, cy, 6 * u, 0, 6.2832); g.fill();
      g.textAlign = 'center'; g.fillStyle = o ? '#F2F2F5' : '#8A8A9C'; g.font = '600 ' + 17 * u + 'px' + FF; g.fillText(k + ' ' + NM[k], cx, cy + R + 34 * u);
    });
    if (r.k === 'AUTO') { g.fillStyle = '#3DDC84'; g.textAlign = 'right'; g.font = '700 ' + 18 * u + 'px' + FF; g.fillText('● AUTO', W - 16 * u, 28 * u); }
  }
  return {
    set: function (i) { force = i; t0 = null; hist = []; },
    frame: function (now) {
      if (wait++ < 3) return;
      if (t0 === null) t0 = now;
      var t = Math.max(0, (now - t0) / 1000); [els.man, els.cyl, els.bar, els.wav].forEach(fit);
      if (!glc || (m && m.lost())) init();
      if (!m) { onScene(-1); return; }
      var r = view(els.man, t); view(els.cyl, t, 'cyl'); frontTag(els.cyl);
      if (hist.length && hist[hist.length - 1][0] > t) hist = [];
      hist.push([t, r]); while (hist.length && t - hist[0][0] > 6) hist.shift();
      bars(els.bar, r); wave(els.wav, r, t);
      if (r.i !== last) { last = r.i; onScene(r.i); }
    }
  };
}
