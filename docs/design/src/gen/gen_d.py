from common import write
D1='''  draw(cv, r, t) {
    if (!cv) return;
    var g = cv.getContext('2d'), W = cv.width, H = cv.height, C = this.cols(), p = r.p;
    g.fillStyle = '#0B0B10'; g.fillRect(0, 0, W, H);
    var cx = W / 2, cy = H / 2;
    g.save(); g.translate(cx, cy); g.rotate((p.R1 - 0.5) * 0.8);
    g.strokeStyle = this.on(r, 'R1') ? C.R1 : '#2A2A36'; g.lineWidth = 4; g.beginPath(); g.moveTo(-W, 120); g.lineTo(W, 120); g.stroke();
    g.restore();
    var sq = 0.6 + (p.R2 - 0.5) * 0.9;
    g.strokeStyle = this.on(r, 'R2') ? 'rgba(255,176,32,0.5)' : 'rgba(255,255,255,0.08)'; g.lineWidth = 2;
    for (var i = 1; i <= 6; i++) { var y = cy + 120 + i * i * 6 * sq; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    var rad = 60 + p.L0 * 120;
    g.fillStyle = this.on(r, 'L0') ? C.L0 : '#3A3A48'; g.beginPath(); g.arc(cx, cy, rad, 0, 6.2832); g.fill();
    var a0 = (p.R0 - 0.5) * 6;
    for (var j = 0; j < 8; j++) {
      var a = a0 + j / 8 * 6.2832;
      g.fillStyle = this.on(r, 'R0') ? C.R0 : '#3A3A48'; g.beginPath(); g.arc(cx + Math.cos(a) * 230, cy + Math.sin(a) * 230 * 0.5, 12, 0, 6.2832); g.fill();
    }
  }
'''
D2='''  draw(cv, r, t) {
    if (!cv) return;
    var g = cv.getContext('2d'), W = cv.width, H = cv.height, C = this.cols(), p = r.p, self = this;
    g.fillStyle = 'rgba(11,11,16,0.35)'; g.fillRect(0, 0, W, H);
    var cx = W / 2, cy = H * 0.48;
    if (!this._stars) { this._stars = []; for (var i = 0; i < 260; i++) this._stars.push({ a: Math.random() * 6.2832, r: 40 + Math.random() * 520, s: 1 + Math.random() * 2.5 }); }
    var spin = (p.R0 - 0.5) * 3 + t * 0.15;
    this._stars.forEach(function (o) {
      var a = o.a + spin * (300 / o.r) * 0.3, x = cx + Math.cos(a) * o.r, y = cy + Math.sin(a) * o.r * 0.42;
      g.fillStyle = self.on(r, 'R0') ? 'rgba(61,220,132,0.75)' : 'rgba(201,192,255,0.35)'; g.beginPath(); g.arc(x, y, o.s, 0, 6.2832); g.fill();
    });
    g.save(); g.translate(cx, H * 0.78); g.rotate((p.R1 - 0.5) * 0.7);
    var wy = (p.R2 - 0.5) * 120;
    g.strokeStyle = self.on(r, 'R1') || self.on(r, 'R2') ? C.R1 : 'rgba(74,163,255,0.25)'; g.lineWidth = 5; g.shadowColor = C.R1; g.shadowBlur = 16;
    g.beginPath();
    for (var x = -W; x <= W; x += 20) { var y = Math.sin(x / 90 + t * 2) * 16 + wy; x === -W ? g.moveTo(x, y) : g.lineTo(x, y); }
    g.stroke(); g.restore();
    var top = H * 0.9 - p.L0 * H * 0.7;
    var gr = g.createLinearGradient(0, H, 0, top);
    gr.addColorStop(0, 'rgba(139,124,255,0)'); gr.addColorStop(1, self.on(r, 'L0') ? 'rgba(139,124,255,0.95)' : 'rgba(139,124,255,0.3)');
    g.fillStyle = gr; g.fillRect(cx - 34, top, 68, H - top);
    g.save(); g.shadowColor = C.L0; g.shadowBlur = 40; g.fillStyle = '#E4DEFF'; g.beginPath(); g.arc(cx, top, 26, 0, 6.2832); g.fill(); g.restore();
  }
'''
D3='''  draw(cv, r, t) {
    if (!cv) return;
    var g = cv.getContext('2d'), W = cv.width, H = cv.height, C = this.cols(), p = r.p, self = this;
    var hue = C[r.k] || C.L0;
    g.fillStyle = 'rgba(6,6,10,0.3)'; g.fillRect(0, 0, W, H);
    var cx = W / 2 + (p.R1 - 0.5) * 220, cy = H / 2 + (p.R2 - 0.5) * 160;
    var prev = this._pl == null ? p.L0 : this._pl; this._pl = p.L0;
    this._z = (this._z || 0) + 0.004 + Math.abs(p.L0 - prev) * 0.6;
    for (var i = 14; i >= 1; i--) {
      var z = (i - (this._z * 14) % 1) / 14, sc = 1 / (z + 0.08), rad = 26 * sc;
      g.save(); g.translate(W / 2 + (cx - W / 2) * (1 - z), H / 2 + (cy - H / 2) * (1 - z)); g.rotate((p.R0 - 0.5) * 3 * (1 - z) + i * 0.3);
      g.strokeStyle = hue; g.globalAlpha = Math.max(0, 1 - z) * 0.85; g.lineWidth = 2 + (1 - z) * 6;
      g.beginPath(); for (var k = 0; k <= 6; k++) { var a = k / 6 * 6.2832; k ? g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad * 0.62) : g.moveTo(Math.cos(a) * rad, Math.sin(a) * rad * 0.62); } g.stroke();
      g.restore();
    }
    g.globalAlpha = 1;
    for (var b = 0; b < 3; b++) {
      g.strokeStyle = b === 0 ? C.R1 : b === 1 ? C.R2 : C.R0; g.globalAlpha = 0.35; g.lineWidth = 10;
      g.beginPath();
      for (var x = 0; x <= W; x += 24) { var y = H * 0.18 + b * 26 + Math.sin(x / 140 + t * (1.2 + b * 0.4) + p.R1 * 3) * 30 * (0.4 + p.R2); x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
    g.globalAlpha = 1;
    g.save(); g.shadowColor = hue; g.shadowBlur = 60; g.fillStyle = hue; g.beginPath(); g.arc(cx, cy, 20 + p.L0 * 46, 0, 6.2832); g.fill(); g.restore();
    var since = t - (this._chg || 0);
    if (since < 1.6) {
      var ph = this.phases()[r.i], name = ph.k === 'ALL' ? '4축 동시' : ph.k === 'AUTO' ? 'AUTO' : ph.k;
      g.globalAlpha = since < 0.3 ? since / 0.3 : Math.max(0, 1 - (since - 1) / 0.6);
      g.fillStyle = '#FFFFFF'; g.font = '800 96px Inter, sans-serif'; g.textAlign = 'center'; g.fillText(name, W / 2, H / 2 + 34);
      g.globalAlpha = 1;
    }
    if (r.k === 'AUTO') { g.fillStyle = C.AUTO; g.font = '700 26px Inter, sans-serif'; g.textAlign = 'left'; g.fillText('● AUTO · 스크립트 없음', 36, 56); }
    var vg = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }
'''
write('D1.dc.html','D1 리듬 비주얼라이저 기본','D1 · 도형 리듬','리듬 비주얼라이저 · 1단계','도형이 축에 맞춰 움직이는 추상 화면',D1)
write('D2.dc.html','D2 리듬 비주얼라이저 은하','D2 · 빛기둥 + 은하','리듬 비주얼라이저 · 2단계','빛기둥과 은하, 물결이 축에 맞춰 움직이는 추상 화면',D2)
write('D3.dc.html','D3 리듬 비주얼라이저 터널','D3 · 시네마틱 터널','리듬 비주얼라이저 · 3단계','빛의 터널과 오로라가 축에 맞춰 움직이는 추상 영상',D3)
print('ok')
