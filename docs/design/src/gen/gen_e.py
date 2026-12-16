from common import write
ICON='''  icon(g, k, x, y, s, on, t, val) {
    var C = this.cols(), col = on ? C[k] : '#4A4A5C';
    g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round';
    var d = (val - 0.5);
    if (k === 'L0') {
      g.strokeRect(-46, -70, 92, 140);
      var cy = -d * 80; g.fillRect(-30, cy - 24, 60, 48);
      g.beginPath(); g.moveTo(66, -40); g.lineTo(66, 40); g.moveTo(56, -28); g.lineTo(66, -42); g.lineTo(76, -28); g.moveTo(56, 28); g.lineTo(66, 42); g.lineTo(76, 28); g.stroke();
    } else if (k === 'R0') {
      g.beginPath(); g.arc(0, 0, 54, 0, 6.2832); g.stroke();
      g.save(); g.rotate(d * 3); g.fillRect(-60, -10, 120, 20); g.beginPath(); g.arc(0, 0, 18, 0, 6.2832); g.fill(); g.restore();
      g.beginPath(); g.arc(0, 0, 76, -0.6, 0.6); g.stroke(); g.beginPath(); g.moveTo(66, 26); g.lineTo(62, 44); g.lineTo(78, 40); g.stroke();
    } else if (k === 'R1') {
      g.beginPath(); g.moveTo(-14, 60); g.lineTo(0, 30); g.lineTo(14, 60); g.closePath(); g.fill();
      g.save(); g.translate(0, 30); g.rotate(d * 0.9); g.fillRect(-80, -8, 160, 14);
      g.beginPath(); g.arc(-62, -24, 14, 0, 6.2832); g.arc(62, -24, 14, 0, 6.2832); g.fill(); g.restore();
    } else {
      g.save(); g.translate(0, 40); g.rotate(d * 0.9);
      g.beginPath(); g.arc(0, -66, 34, 0, 6.2832); g.stroke(); g.beginPath(); g.moveTo(0, -32); g.lineTo(0, 0); g.stroke();
      g.beginPath(); g.arc(14, -70, 4, 0, 6.2832); g.fill(); g.restore();
      g.beginPath(); g.moveTo(-50, 50); g.lineTo(50, 50); g.stroke();
    }
    g.restore();
  }
  word(k) { return { L0: '오르내리기', R0: '돌리기', R1: '좌우 기울기', R2: '앞뒤 끄덕이기' }[k]; }
  like(k) { return { L0: '엘리베이터처럼', R0: '문손잡이처럼', R1: '시소처럼', R2: '고개 끄덕이듯' }[k]; }
'''
E1=ICON+'''  draw(cv, r, t) {
    if (!cv) return;
    var g = cv.getContext('2d'), W = cv.width, H = cv.height, self = this, C = this.cols();
    g.fillStyle = '#0B0B10'; g.fillRect(0, 0, W, H);
    ['L0', 'R0', 'R1', 'R2'].forEach(function (k, j) {
      var x = W / 8 + j * W / 4, on = self.on(r, k);
      g.fillStyle = on ? '#1E1B30' : '#141419'; g.fillRect(x - 130, 40, 260, H - 80);
      self.icon(g, k, x, H / 2 - 30, 1, on, t, r.p[k]);
      g.fillStyle = on ? '#F2F2F5' : '#7A7A8C'; g.font = '700 26px Inter, sans-serif'; g.textAlign = 'center'; g.fillText(self.word(k), x, H - 110);
      g.font = '500 20px Inter, sans-serif'; g.fillStyle = on ? C[k] : '#5A5A6C'; g.fillText(k, x, H - 74);
    });
  }
'''
E2=ICON+'''  draw(cv, r, t) {
    if (!cv) return;
    var g = cv.getContext('2d'), W = cv.width, H = cv.height, self = this, C = this.cols();
    g.fillStyle = '#0B0B10'; g.fillRect(0, 0, W, H);
    var ks = ['L0', 'R0', 'R1', 'R2'], main = r.k === 'ALL' || r.k === 'AUTO' ? ks[Math.floor(t / 1.25) % 4] : r.k;
    var gl = g.createRadialGradient(W * 0.3, H * 0.45, 10, W * 0.3, H * 0.45, 300);
    gl.addColorStop(0, C[main] + '33'); gl.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gl; g.fillRect(0, 0, W, H);
    self.icon(g, main, W * 0.3, H * 0.45, 2, true, t, r.p[main]);
    g.textAlign = 'left'; g.fillStyle = '#9A9AAB'; g.font = '600 28px Inter, sans-serif'; g.fillText('지금', W * 0.56, H * 0.3);
    g.fillStyle = '#FFFFFF'; g.font = '800 64px Inter, sans-serif'; g.fillText(r.k === 'ALL' ? '모두 함께' : r.k === 'AUTO' ? 'AUTO' : self.word(main), W * 0.56, H * 0.3 + 76);
    g.fillStyle = C[main]; g.font = '600 30px Inter, sans-serif'; g.fillText(r.k === 'AUTO' ? '기기가 스스로' : r.k === 'ALL' ? '4가지 동작을 한꺼번에' : self.like(main), W * 0.56, H * 0.3 + 128);
    ks.forEach(function (k, j) { self.icon(g, k, W * 0.6 + j * 120, H - 70, 0.45, self.on(r, k), t, r.p[k]); });
  }
'''
E3=ICON+'''  draw(cv, r, t) {
    if (!cv) return;
    var g = cv.getContext('2d'), W = cv.width, H = cv.height, self = this, C = this.cols(), p = r.p;
    g.fillStyle = '#0B0B10'; g.fillRect(0, 0, W, H);
    var ks = ['L0', 'R0', 'R1', 'R2'], main = r.k === 'ALL' || r.k === 'AUTO' ? ks[Math.floor(t / 1.25) % 4] : r.k;
    g.fillStyle = '#16151F'; g.fillRect(40, 40, W * 0.5 - 60, H - 120);
    self.icon(g, main, W * 0.25, H * 0.42, 1.6, true, t, p[main]);
    g.fillStyle = '#FFFFFF'; g.font = '800 40px Inter, sans-serif'; g.textAlign = 'center';
    g.fillText(r.k === 'AUTO' ? 'AUTO · 기기가 스스로' : r.k === 'ALL' ? '4가지 모두 함께' : self.like(main) + ' ' + self.word(main), W * 0.25, H - 110);
    var bx = W * 0.56, by = 70, bw = W * 0.4, bh = H - 190;
    g.fillStyle = '#16151F'; g.fillRect(bx, by - 30, bw, bh + 40);
    g.fillStyle = '#9A9AAB'; g.font = '600 22px Inter, sans-serif'; g.textAlign = 'left'; g.fillText('기기 움직임', bx + 20, by + 4);
    ks.forEach(function (k, j) {
      var y = by + 50 + j * (bh - 40) / 4, on = self.on(r, k);
      g.fillStyle = on ? C[k] : '#5A5A6C'; g.font = '700 22px Inter, sans-serif'; g.fillText(k, bx + 20, y + 8);
      g.fillStyle = '#26252F'; g.fillRect(bx + 80, y - 6, bw - 110, 12);
      g.fillStyle = on ? C[k] : '#3A3A48'; g.beginPath(); g.arc(bx + 80 + (bw - 110) * p[k], y, 14, 0, 6.2832); g.fill();
    });
    var PH = this.phases();
    PH.forEach(function (ph, j) { g.fillStyle = j < r.i ? '#5A5A6C' : j === r.i ? (C[ph.k] || '#C9C0FF') : '#26252F'; g.fillRect(40 + j * (W - 80) / 6, H - 46, (W - 80) / 6 - 8, 10); });
    g.fillStyle = C[r.k] || '#C9C0FF'; g.fillRect(40 + r.i * (W - 80) / 6, H - 46, ((W - 80) / 6 - 8) * (r.u / 5), 10);
    var since = t - (this._chg || 0);
    if (since < 1.2) {
      var a = since < 0.25 ? since / 0.25 : Math.max(0, 1 - (since - 0.8) / 0.4);
      g.globalAlpha = a * 0.92; g.fillStyle = C[r.k] || '#C9C0FF'; g.fillRect(0, H / 2 - 70, W, 140);
      g.globalAlpha = a; g.fillStyle = '#0B0B10'; g.font = '800 64px Inter, sans-serif'; g.textAlign = 'center';
      g.fillText((r.i + 1) + '. ' + (r.k === 'ALL' ? '모두 함께' : r.k === 'AUTO' ? 'AUTO' : self.word(r.k)), W / 2, H / 2 + 22);
      g.globalAlpha = 1;
    }
  }
'''
write('E1.dc.html','E1 생활 비유 아이콘 4칸','E1 · 아이콘 4칸','생활 비유 아이콘 · 1단계','엘리베이터, 문손잡이, 시소, 끄덕이기 아이콘이 축에 맞춰 움직임',E1)
write('E2.dc.html','E2 큰 아이콘과 자막','E2 · 큰 아이콘 + 자막','생활 비유 아이콘 · 2단계','지금 움직이는 축의 비유 아이콘과 큰 자막',E2)
write('E3.dc.html','E3 아이콘과 전환 카드','E3 · 아이콘 + 전환 카드','생활 비유 아이콘 · 3단계','비유 아이콘, 기기 움직임 막대, 장면 전환 카드',E3)
print('ok')
