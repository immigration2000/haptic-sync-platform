  // 리시버 로컬 좌표 → 월드. 좌우(R1)는 z축, 앞뒤(R2)는 x축 회전
  rx(P, R, rr, qq) {
    var x = P[0] * Math.cos(rr) - P[1] * Math.sin(rr), y = P[0] * Math.sin(rr) + P[1] * Math.cos(rr), z = P[2];
    var y2 = y * Math.cos(qq) - z * Math.sin(qq), z2 = y * Math.sin(qq) + z * Math.cos(qq);
    return [R[0] + x, R[1] + y2, R[2] + z2];
  }
  obox(g, c, V, rgb, al) {
    var self = this, cam = this.camPos(c), L = [-0.5, 0.8, -0.6];
    var F = [[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]];
    var ctr0 = [0,0,0]; V.forEach(function (P) { ctr0[0] += P[0] / 8; ctr0[1] += P[1] / 8; ctr0[2] += P[2] / 8; });
    F.forEach(function (f) {
      var A = V[f[0]], B = V[f[1]], C2 = V[f[2]];
      var u = [B[0]-A[0], B[1]-A[1], B[2]-A[2]], v = [C2[0]-A[0], C2[1]-A[1], C2[2]-A[2]];
      var n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]], nl = Math.hypot(n[0], n[1], n[2]) || 1; n = [n[0]/nl, n[1]/nl, n[2]/nl];
      var ctr = [0,0,0]; f.forEach(function (i) { ctr[0] += V[i][0] / 4; ctr[1] += V[i][1] / 4; ctr[2] += V[i][2] / 4; });
      if ((ctr[0]-ctr0[0])*n[0] + (ctr[1]-ctr0[1])*n[1] + (ctr[2]-ctr0[2])*n[2] < 0) n = [-n[0], -n[1], -n[2]];
      if (n[0] * (cam[0] - ctr[0]) + n[1] * (cam[1] - ctr[1]) + n[2] * (cam[2] - ctr[2]) <= 0) return;
      var lit = 0.5 + 0.5 * Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
      g.beginPath(); f.forEach(function (i, j) { var q = self.proj(V[i][0], V[i][1], V[i][2], c); j ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); });
      g.closePath(); g.fillStyle = self.shade(rgb, lit, al); g.fill();
    });
  }
  rod(g, c, A, B, w, col, al) {
    var a = this.proj(A[0], A[1], A[2], c), b = this.proj(B[0], B[1], B[2], c), k = c.f / (c.d + (a[2] + b[2]) / 2);
    g.save(); g.globalAlpha = al; g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = w * k; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.restore();
  }
  joint(g, c, P, al) {
    var a = this.proj(P[0], P[1], P[2], c), k = c.f / (c.d + a[2]);
    g.save(); g.globalAlpha = al; g.fillStyle = '#D9A441'; g.beginPath(); g.arc(a[0], a[1], 0.055 * k, 0, 6.2832); g.fill(); g.restore();
  }
  drawTwin(cv, r, t) {
    if (!cv) return;
    var g = cv.getContext('2d'), W = cv.width, H = cv.height, p = r.p, C = this.cols(), self = this;
    var auto = r.k === 'AUTO', al = auto ? 0.45 : 1;
    var bg = g.createRadialGradient(W * 0.5, H * 0.55, 30, W * 0.5, H * 0.55, W * 0.7);
    bg.addColorStop(0, '#1D1B2C'); bg.addColorStop(1, '#09090D'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    var c = { yaw: -0.42, pitch: -0.45, cx: W * 0.5, cy: H * 0.98, f: 1250, d: 7.2 };
    g.strokeStyle = 'rgba(139,124,255,0.10)'; g.lineWidth = 2;
    for (var i = -6; i <= 6; i++) { var a = this.proj(i * 0.5, 0, -3, c), b = this.proj(i * 0.5, 0, 3, c), a2 = this.proj(-3, 0, i * 0.5, c), b2 = this.proj(3, 0, i * 0.5, c); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.moveTo(a2[0], a2[1]); g.lineTo(b2[0], b2[1]); g.stroke(); }
    // 거치대 + 본체 (구멍 뚫린 회색 금속 박스, 앞면 파란 버튼)
    this.rod(g, c, [-1.85, 0, 0], [-1.85, 0.7, 0], 0.09, '#3A3A48', 1);
    [[-2.3, 0, -0.4], [-1.4, 0, -0.4], [-1.85, 0, 0.5]].forEach(function (P) { self.rod(g, c, [-1.85, 0.05, 0], P, 0.06, '#33333F', 1); });
    this.box(g, c, [-2.3, 0.7, -0.5], [-1.4, 2.5, 0.5], [128, 130, 140]);
    for (var hy = 0; hy < 4; hy++) for (var hx = 0; hx < 3; hx++) { var hp = this.proj(-2.15 + hx * 0.3, 0.85 + hy * 0.12, -0.505, c); g.fillStyle = '#5A5C66'; g.beginPath(); g.arc(hp[0], hp[1], 3.5, 0, 6.2832); g.fill(); }
    var bp = this.proj(-1.85, 1.6, -0.505, c); g.fillStyle = '#3D6BFF'; g.beginPath(); g.arc(bp[0], bp[1], 13, 0, 6.2832); g.fill(); g.strokeStyle = '#9DB4FF'; g.lineWidth = 3; g.stroke();
    // 리시버 자세
    var R = [0.55, 1.6 + (p.L0 - 0.5) * 1.0, 0], rr = (p.R1 - 0.5) * 1.05, qq = (p.R2 - 0.5) * 1.05, tw = (p.R0 - 0.5) * Math.PI;
    var X = function (P) { return self.rx(P, R, rr, qq); };
    var piv = { uf: [-1.4, 2.15, -0.3], ub: [-1.4, 2.15, 0.3], lf: [-1.4, 1.05, -0.3], lb: [-1.4, 1.05, 0.3] };
    var att = { uf: X([-0.42, 0.42, -0.2]), ub: X([-0.42, 0.42, 0.2]), lf: X([-0.42, -0.38, -0.2]), lb: X([-0.42, -0.38, 0.2]) };
    // 뒤쪽 팔 → 리시버 → 앞쪽 팔 순서
    ['ub', 'lb'].forEach(function (k) { self.rod(g, c, piv[k], att[k], 0.1, '#1C1C22', al); self.joint(g, c, att[k], al); self.joint(g, c, piv[k], 1); });
    var PL = [[-0.47,-0.6,-0.26],[-0.37,-0.6,-0.26],[-0.37,0.6,-0.26],[-0.47,0.6,-0.26],[-0.47,-0.6,0.26],[-0.37,-0.6,0.26],[-0.37,0.6,0.26],[-0.47,0.6,0.26]].map(X);
    this.obox(g, c, PL, [236, 236, 240], al);
    var ring = function (yl, rad, col, w) {
      g.save(); g.globalAlpha = al; g.strokeStyle = col; g.lineWidth = w; g.beginPath();
      for (var j = 0; j <= 40; j++) { var an = j / 40 * 6.2832, P = X([Math.cos(an) * rad, yl, Math.sin(an) * rad]), q = self.proj(P[0], P[1], P[2], c); j ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }
      g.stroke(); g.restore();
    };
    var sl0 = X([0, -0.55, 0]), sl1 = X([0, 0.5, 0]);
    this.rod(g, c, sl0, sl1, 0.5, 'rgba(139,124,255,0.28)', al);
    ring(-0.45, 0.33, '#F2F2F5', 16);
    ring(0.42, 0.3, '#D8D8DE', 9);
    var mk = X([Math.cos(tw) * 0.33, -0.45, Math.sin(tw) * 0.33]), mq = this.proj(mk[0], mk[1], mk[2], c);
    g.fillStyle = C.R0; g.globalAlpha = al; g.beginPath(); g.arc(mq[0], mq[1], 11, 0, 6.2832); g.fill(); g.globalAlpha = 1;
    var mo = PL[2], mp = this.proj(mo[0], mo[1] - 0.12, mo[2], c);
    g.fillStyle = '#E07B2B'; g.globalAlpha = al; g.fillRect(mp[0] - 10, mp[1] - 6, 20, 30); g.globalAlpha = 1;
    ['uf', 'lf'].forEach(function (k) { self.rod(g, c, piv[k], att[k], 0.1, '#26262E', al); self.joint(g, c, att[k], al); self.joint(g, c, piv[k], 1); });
    var on = function (a) { return r.k === a || r.k === 'ALL' || r.k === 'AUTO'; };
    var top = this.proj(sl1[0], sl1[1], sl1[2], c), rg = X([0.33, -0.45, 0]), rq = this.proj(rg[0], rg[1], rg[2], c), pl = this.proj(PL[3][0], PL[3][1], PL[3][2], c), pb = this.proj(PL[0][0], PL[0][1], PL[0][2], c);
    this.tag(g, top[0] + 20, top[1], W - 330, 90, 'L0 왕복 ↕', C.L0, on('L0'));
    this.tag(g, rq[0] + 20, rq[1], W - 330, 200, 'R0 회전 ⟳', C.R0, on('R0'));
    this.tag(g, pl[0], pl[1], 40, 90, '↔ R1 좌우', C.R1, on('R1'));
    this.tag(g, pb[0], pb[1], 40, 200, '↗ R2 앞뒤', C.R2, on('R2'));
    var lb = this.proj(-2.3, 2.6, -0.5, c); g.fillStyle = '#6A6A7C'; g.font = '500 22px Inter, sans-serif'; g.textAlign = 'left'; g.fillText('본체', lb[0], lb[1]);
    if (auto) {
      g.fillStyle = C.AUTO; g.font = '800 40px Inter, sans-serif'; g.textAlign = 'center';
      g.fillText('AUTO · 기기가 스스로 움직이는 중', W / 2, H - 60);
      g.font = '500 24px Inter, sans-serif'; g.fillStyle = '#9A9AAB'; g.fillText('실제 위치는 기기만 압니다 — 화면은 대략적인 모습', W / 2, H - 24);
    }
  }
