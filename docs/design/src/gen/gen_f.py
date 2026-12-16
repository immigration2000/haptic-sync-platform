from common import write
F1='''  draw(cv, r, t) {
    if (!cv) return;
    var g = cv.getContext('2d'), W = cv.width, H = cv.height, C = this.cols(), self = this;
    g.fillStyle = '#0B0B10'; g.fillRect(0, 0, W, H);
    var px = W * 0.3, span = 4, top = 70, bot = H - 70;
    g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 2;
    for (var s = 0; s <= 8; s++) { var x = px + (s - (t % 1)) * (W - px) / span / 2; g.beginPath(); g.moveTo(x, top); g.lineTo(x, bot); g.stroke(); }
    g.strokeStyle = C.L0; g.lineWidth = 6; g.lineJoin = 'round'; g.beginPath();
    for (var x2 = 0; x2 <= W; x2 += 6) { var tt = t + (x2 - px) / (W - px) * span, v = self.sim(Math.max(0, tt)).p.L0, y = bot - v * (bot - top); x2 ? g.lineTo(x2, y) : g.moveTo(x2, y); }
    g.stroke();
    g.fillStyle = 'rgba(11,11,16,0.6)'; g.fillRect(0, top - 10, px, bot - top + 20);
    g.strokeStyle = '#FFFFFF'; g.lineWidth = 3; g.beginPath(); g.moveTo(px, top - 20); g.lineTo(px, bot + 20); g.stroke();
    var yy = bot - r.p.L0 * (bot - top);
    g.fillStyle = C.L0; g.beginPath(); g.arc(px, yy, 16, 0, 6.2832); g.fill();
    g.fillStyle = '#9A9AAB'; g.font = '600 22px Inter, sans-serif'; g.textAlign = 'left'; g.fillText('지금', px - 70, top - 30); g.fillText('앞으로 나올 움직임 →', px + 30, top - 30);
  }
'''
F2='''  speed(k, t) { var a = this.sim(t).p[k], b = this.sim(t + 0.05).p[k]; return Math.abs(b - a) / 0.05; }
  draw(cv, r, t) {
    if (!cv) return;
    var g = cv.getContext('2d'), W = cv.width, H = cv.height, C = this.cols(), self = this;
    g.fillStyle = '#0B0B10'; g.fillRect(0, 0, W, H);
    var px = W * 0.22, span = 4, ks = ['L0', 'R0', 'R1', 'R2'], lh = (H - 60) / 4;
    ks.forEach(function (k, j) {
      var y0 = 30 + j * lh;
      g.fillStyle = j % 2 ? '#121219' : '#15151D'; g.fillRect(0, y0, W, lh);
      g.strokeStyle = C[k]; g.lineWidth = 5; g.globalAlpha = 0.9; g.beginPath();
      for (var x = px - 120; x <= W; x += 6) { var tt = Math.max(0, t + (x - px) / (W - px) * span), v = self.sim(tt).p[k], y = y0 + lh - 14 - v * (lh - 28); x === px - 120 ? g.moveTo(x, y) : g.lineTo(x, y); }
      g.stroke(); g.globalAlpha = 1;
      var on = self.on(r, k);
      g.fillStyle = on ? C[k] : '#5A5A6C'; g.font = '700 22px Inter, sans-serif'; g.textAlign = 'left'; g.fillText(k, 14, y0 + 32);
      var sp = self.speed(k, t + 1.5), lab = sp < 0.05 ? '' : sp > 1.6 ? '빠르게' : sp > 0.7 ? '보통' : '천천히';
      if (lab) { g.fillStyle = '#F2F2F5'; g.font = '600 20px Inter, sans-serif'; g.textAlign = 'right'; g.fillText('곧 ' + lab, W - 16, y0 + 30); }
      g.fillStyle = on ? C[k] : '#3A3A48'; g.beginPath(); g.arc(px, y0 + lh - 14 - r.p[k] * (lh - 28), 11, 0, 6.2832); g.fill();
    });
    g.strokeStyle = '#FFFFFF'; g.lineWidth = 3; g.beginPath(); g.moveTo(px, 20); g.lineTo(px, H - 20); g.stroke();
  }
'''
F3='''  draw(cv, r, t) {
    if (!cv) return;
    var g = cv.getContext('2d'), W = cv.width, H = cv.height, C = this.cols(), self = this, PH = this.phases();
    g.fillStyle = '#0B0B10'; g.fillRect(0, 0, W, H);
    var px = W * 0.25, span = 6, ks = ['L0', 'R0', 'R1', 'R2'], top = 92, lh = (H - top - 30) / 4;
    var tx = function (tt) { return px + (tt - t) / span * (W - px); };
    for (var c = Math.floor((t - 2) / 5); c <= Math.floor((t + span) / 5); c++) {
      if (c < 0) continue;
      var k = PH[c % PH.length].k, x0 = tx(c * 5), x1 = tx(c * 5 + 5);
      g.fillStyle = C[k] || '#C9C0FF'; g.globalAlpha = 0.85; g.fillRect(x0 + 2, 30, x1 - x0 - 4, 34); g.globalAlpha = 1;
      g.fillStyle = '#0B0B10'; g.font = '700 20px Inter, sans-serif'; g.textAlign = 'left';
      g.fillText(k === 'ALL' ? '4축' : k, Math.max(x0 + 10, 8), 54);
      if (k === 'AUTO') {
        g.save(); g.beginPath(); g.rect(x0, top, x1 - x0, H - top - 30); g.clip();
        g.strokeStyle = 'rgba(61,220,132,0.22)'; g.lineWidth = 6;
        for (var hx = x0 - H; hx < x1; hx += 28) { g.beginPath(); g.moveTo(hx, H); g.lineTo(hx + H, top); g.stroke(); }
        g.fillStyle = '#3DDC84'; g.font = '700 26px Inter, sans-serif'; g.fillText('기기 자율 (AUTO)', x0 + 20, top + 40); g.restore();
      }
    }
    ks.forEach(function (k, j) {
      var y0 = top + j * lh, on = self.on(r, k);
      g.fillStyle = on ? C[k] : '#5A5A6C'; g.font = '700 20px Inter, sans-serif'; g.textAlign = 'left'; g.fillText(k, 12, y0 + 26);
      var last = null;
      for (var tt = Math.ceil((t - 1.5) * 4) / 4; tt < t + span; tt += 0.25) {
        if (tt < 0) continue;
        var s = self.sim(tt); if (s.k === 'AUTO') continue;
        var v = s.p[k]; if (Math.abs(v - 0.5) < 0.04) continue;
        var x = tx(tt), y = y0 + lh - 10 - v * (lh - 20), hit = Math.abs(tt - t) < 0.15;
        g.fillStyle = C[k]; g.globalAlpha = x < px ? 0.25 : 1;
        if (hit) { g.save(); g.shadowColor = C[k]; g.shadowBlur = 30; }
        g.beginPath(); g.arc(x, y, hit ? 12 : 7, 0, 6.2832); g.fill();
        if (hit) g.restore();
        if (last && last[0] < x) { g.strokeStyle = C[k]; g.lineWidth = 2; g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(x, y); g.stroke(); }
        last = [x, y];
      }
      g.globalAlpha = 1;
    });
    g.strokeStyle = '#FFFFFF'; g.lineWidth = 4; g.beginPath(); g.moveTo(px, 20); g.lineTo(px, H - 20); g.stroke();
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.moveTo(px - 12, 16); g.lineTo(px + 12, 16); g.lineTo(px, 32); g.fill();
  }
'''
write('F1.dc.html','F1 한 줄 악보','F1 · 한 줄 악보','움직임 악보 · 1단계','L0 움직임이 오른쪽에서 흘러와 가운데 선을 지나는 악보',F1)
write('F2.dc.html','F2 4줄 악보','F2 · 4줄 악보','움직임 악보 · 2단계','4축 움직임이 흘러오는 악보와 곧 빠르게/천천히 안내',F2)
write('F3.dc.html','F3 박자 악보','F3 · 박자 악보','움직임 악보 · 3단계','장면 띠, 박자 점, AUTO 구간이 표시된 악보',F3)
print('ok')
