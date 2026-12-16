s=open('mannequin_f.js',encoding='utf-8').read()
def R(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:70]); s=s.replace(a,b)
L=s.split('\n')
i=[k for k,l in enumerate(L) if l.strip().startswith('var st = add(O, B([0, -0.12')][0]
assert L[i+3].strip()=='return D;'
L[i:i+4]=['    return D.concat(seatOf(p, O, B));']; s='\n'.join(L)
R("return { va: va, vb: vb, n: ix.length, nr: nr };","return { va: va, vb: vb, n: ix.length, nr: nr, pts: pts };")
R("one(o[0], o[1], o[2], o[3] === 2 ? ax : accent)","one(o[0], o[1], o[2], o[3] === 3 ? o[4] : o[3] === 2 ? ax : accent)")
SEAT=r'''
  // ── 좌석 6종: 축마다 움직이는 부품이 다르게 보이도록 ──
  function solid(R) { var q = []; R.forEach(function (r) { q = q.concat(ringPts([r[0], r[1], r[1]], I)); }); return mesh(q, R.length); }
  function arc(Rd, r, a0, a1, n) { var q = []; for (var i = 0; i < n; i++) { var a = a0 + (a1 - a0) * i / (n - 1), c = Math.cos(a), s = Math.sin(a); for (var j = 0; j < NS; j++) { var f = j / NS * 6.28318, w = Rd + r * Math.cos(f); q.push([w * c, r * Math.sin(f), w * s]); } } return mesh(q, n); }
  function tile(w, h) { var q = [], sg = function (x) { return (x < 0 ? -1 : 1) * Math.pow(Math.abs(x), 0.42); }; [[-h, 0.004], [-h, 0.97], [-h * 0.5, 1], [h * 0.5, 1], [h, 0.97], [h, 0.004]].forEach(function (r) { for (var j = 0; j < NS; j++) { var a = j / NS * 6.28318; q.push([w * r[1] * sg(Math.cos(a)), r[0], w * r[1] * sg(Math.sin(a))]); } }); return mesh(q, 6); }
  function rodM(A, Bp, r) { var d = sub(Bp, A), l = Math.hypot(d[0], d[1], d[2]), F = frame(A, d, Math.abs(d[2]) > l * 0.9 ? [0, 1, 0] : [0, 0, 1]); for (var i = 0; i < 3; i++) { F[i] *= r; F[4 + i] *= l; F[8 + i] *= r; } return F; }
  var HP = Math.PI / 2, RAD = Math.PI / 180;
  G.rod = solid([[0, 0.004], [0.001, 0.95], [0.012, 1], [0.988, 1], [0.999, 0.95], [1, 0.004]]);
  if (S.seatType === 'saddle') {
    var SD = [[-0.185, 0.01, 0.006, 0.016], [-0.17, 0.085, 0.022, 0.014], [-0.12, 0.14, 0.03, 0.008], [-0.05, 0.15, 0.033, 0.002], [0.01, 0.132, 0.032, 0], [0.06, 0.102, 0.029, -0.004], [0.105, 0.086, 0.024, -0.006], [0.138, 0.07, 0.018, -0.008], [0.154, 0.04, 0.01, -0.01], [0.158, 0.004, 0.003, -0.01]];
    G.saddle = loft(SD, 40); G.trim = loft(SD.map(function (r) { return [r[0] * 1.02, r[1] * 1.035, 0.0055, r[3] - 0.016]; }), 40);
    G.under = loft(SD.map(function (r) { return [r[0] * 0.95, r[1] * 0.9, r[2] * 0.7, r[3] - 0.03]; }), 34);
  }
  if (S.seatType === 'instrument') { G.rollArc = arc(0.205, 0.011, HP - 46 * RAD, HP + 46 * RAD, 30); G.pitchArc = arc(0.186, 0.011, HP - 50 * RAD, HP + 50 * RAD, 30); G.dial = disc(0.14, 0.011); G.dial2 = disc(0.34, 0.008); G.dialRing = torus(0.342, 0.008); }
  if (S.seatType === 'gimbal') { G.rOut = torus(0.205, 0.0115); G.rIn = torus(0.165, 0.0115); G.turn = disc(0.125, 0.014); G.turnRing = torus(0.128, 0.009); }
  if (S.seatType === 'hexapod') { G.top = disc(0.15, 0.014); G.topRing = torus(0.152, 0.008); G.base6 = disc(0.265, 0.014); }
  if (S.seatType === 'tower') { G.tile = tile(0.15, 0.011); G.tileE = tile(0.154, 0.004); }
  if (S.seatType === 'globe') { G.globe = ball(0.125); G.line = torus(0.1255, 0.0042); G.cup = torus(0.122, 0.014); G.cupIn = disc(0.1, 0.02); }
  function seatOf(p, O, B) {
    var D = [], ty = S.seatType, st = S.seat, cu = { K: 1, C: hex(S.cu || '#7A2E3E') }, me = { K: 8, C: hex(S.me || '#C9CBD6') };
    var on = function (k) { return p.k === k || p.k === 'ALL' || p.k === 'AUTO'; };
    var put = function (m, M, c) { D.push([m, M, c || st, 1]); }, glow = function (m, M) { D.push([m, M, { K: 7, C: [1, 1, 1] }, 2]); };
    var axis = function (m, M, k) { if (on(k)) D.push([m, M, { K: 7, C: [1, 1, 1] }, 3, AX[k]]); else D.push([m, M, { K: 3, C: mul(AX[k], 0.16) }, 1]); };
    var rod = function (A, Q, r, c) { put(G.rod, rodM(A, Q, r), c); }, dot3 = function (P, r, c) { put(G.b, rframe(P, I, [r, r, r]), c); };
    var Ra = rot({ R0: p.R0, R1: 0, R2: 0 }, 1), Rab = rot({ R0: p.R0, R1: p.R1, R2: 0 }, 1), loc = function (v) { return add(O, B(v)); };
    var cols = function (C, X, Y, Z) { return [X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, C[0], C[1], C[2], 1]; };
    var cushion = function () { put(G.seat, rframe(loc([0, -0.12, -0.03]), B), cu); };
    var foot = function (z) { put(G.foot, rframe([0, 0.012, z], I)); };
    var post = function (z, yTop) { rod([0, 0.02, z], [0, Math.min(0.13, yTop - 0.01), z], 0.05, st); axis(G.rod, rodM([0, 0.03, z], [0, yTop, z], 0.032), 'L0'); };
    if (ty === 'saddle') {
      var c1 = loc([0, -0.137, -0.008]), e = loc([0, -0.185, -0.03]);
      put(G.under, frame(c1, B([0, 0, 1]), B([0, 1, 0]))); glow(G.trim, frame(c1, B([0, 0, 1]), B([0, 1, 0]))); put(G.saddle, frame(c1, B([0, 0, 1]), B([0, 1, 0])), cu);
      rod(e, loc([0, -0.15, -0.03]), 0.06, st); dot3(e, 0.05, me); rod([0, 0.02, -0.03], [0, 0.15, -0.03], 0.055, st); rod([0, 0.1, -0.03], e, 0.03, me); foot(-0.03);
    } else if (ty === 'instrument') {
      var sy = O[1] - 0.232, C = [0, sy, 0]; cushion();
      axis(G.rollArc, cols(O, Rab([1, 0, 0]), Rab([0, 0, 1]), Rab([0, -1, 0])), 'R1');
      axis(G.pitchArc, cols(O, B([0, 0, 1]), B([-1, 0, 0]), B([0, -1, 0])), 'R2');
      put(G.dial, rframe(C, I)); var Cf = [0, 0.012, 0]; put(G.dial2, rframe(Cf, I));
      for (var i = 0; i < 24; i++) { var a = i * 15 * RAD, u = [Math.sin(a), 0, Math.cos(a)], lo = i % 6 === 0; rod(add(add(Cf, mul(u, lo ? 0.255 : 0.285)), [0, 0.008, 0]), add(add(Cf, mul(u, 0.325)), [0, 0.008, 0]), lo ? 0.006 : 0.0035, me); }
      axis(G.dialRing, rframe(Cf, I), 'R0'); [1, -1].forEach(function (z) { var tip = add(Cf, Ra([0, 0.016, (z > 0 ? 0.33 : -0.14)])); axis(G.rod, rodM(add(Cf, [0, 0.016, 0]), tip, z > 0 ? 0.011 : 0.016), 'R0'); if (z > 0) axis(G.b, rframe(tip, I, [0.024, 0.016, 0.024]), 'R0'); });
      post(0, sy); rod([0, 0.02, -0.255], [0, 0.43, -0.255], 0.008, me);
      for (var q = 0; q < 5; q++) rod([-0.026, 0.183 + q * 0.05, -0.255], [0.026, 0.183 + q * 0.05, -0.255], 0.0045, me);
      axis(G.rod, rodM([0, sy, -0.15], [0, sy, -0.27], 0.009), 'L0'); axis(G.b, rframe([0, sy, -0.255], I, [0.021, 0.021, 0.021]), 'L0');
    } else if (ty === 'gimbal') {
      var Cg = add(O, [0, -0.212, -0.03]), tb = add(Cg, [0, -0.1, 0]); cushion(); rod(Cg, loc([0, -0.17, -0.03]), 0.03, me);
      axis(G.rOut, rframe(Cg, Rab), 'R1'); axis(G.rIn, rframe(Cg, B), 'R2'); var P = function (R, v) { return add(Cg, R(v)); };
      rod(P(B, [-0.165, 0, 0]), P(B, [0.165, 0, 0]), 0.012, me); rod(P(Rab, [0.15, 0, 0]), P(Rab, [0.225, 0, 0]), 0.013, me); rod(P(Rab, [-0.15, 0, 0]), P(Rab, [-0.225, 0, 0]), 0.013, me);
      [1, -1].forEach(function (z) { var top = P(Ra, [0, 0, 0.228 * z]), bot = add(tb, Ra([0, 0, 0.11 * z])); rod(bot, top, 0.012, me); rod(add(top, Ra([0, 0, 0.012 * z])), P(Ra, [0, 0, 0.19 * z]), 0.012, me); dot3(top, 0.018, me); });
      put(G.turn, rframe(tb, Ra)); axis(G.turnRing, rframe(tb, Ra), 'R0'); rod([0, 0.02, -0.03], [0, 0.07, -0.03], 0.055, st); axis(G.rod, rodM([0, 0.03, -0.03], tb, 0.04), 'L0'); foot(-0.03);
    } else if (ty === 'hexapod') {
      var t0 = loc([0, -0.188, -0.03]), z0 = -0.03; cushion(); put(G.top, rframe(t0, B), me); glow(G.topRing, rframe(t0, B)); put(G.base6, rframe([0, 0.014, z0], I));
      [[10, 50], [110, 70], [130, 170], [230, 190], [250, 290], [350, 310]].forEach(function (g) { var A = [0.225 * Math.sin(g[0] * RAD), 0.035, z0 + 0.225 * Math.cos(g[0] * RAD)], Q = loc([0.125 * Math.sin(g[1] * RAD), -0.2, -0.03 + 0.125 * Math.cos(g[1] * RAD)]), u = norm(sub(Q, A)); rod(A, add(A, mul(u, 0.135)), 0.021, st); glow(G.rod, rodM(add(A, mul(u, 0.13)), add(A, mul(u, 0.139)), 0.0225)); rod(add(A, mul(u, 0.1)), Q, 0.011, me); dot3(A, 0.024, me); dot3(Q, 0.017, me); });
    } else if (ty === 'tower') {
      cushion(); var top2 = loc([0, -0.19, -0.03]), c0 = [0, 0.03, -0.03];
      for (var n = 0; n < 8; n++) { var f = n / 7, R2 = rot(p, f), k2 = 1.3 - 0.36 * f, Cn = mix(c0, top2, f), ax = AX[p.k] || [1, 1, 1]; put(G.tile, rframe(Cn, R2, [k2, 1, k2])); D.push([G.tileE, rframe(Cn, R2, [k2, 1, k2]), { K: 7, C: [1, 1, 1] }, 3, mul(ax, 0.12 + 0.88 * f)]); }
      rod([0, 0.02, -0.03], top2, 0.035, me);
    } else if (ty === 'globe') {
      var Cb = add(O, [0, -0.258, -0.03]); cushion(); rod(Cb, loc([0, -0.17, -0.03]), 0.045, st); put(G.globe, rframe(Cb, B));
      for (var m = 0; m < 4; m++) { var am = m * 45 * RAD, X = B([Math.cos(am), 0, Math.sin(am)]), Y = B([-Math.sin(am), 0, Math.cos(am)]), Z = cross(X, Y); glow(G.line, cols(Cb, X, Y, Z)); }
      glow(G.line, rframe(Cb, B)); var cp = add(Cb, [0, -0.045, 0]); put(G.cup, rframe(cp, I), me); put(G.cupIn, rframe(add(Cb, [0, -0.085, 0]), I)); rod([0, 0.02, -0.03], add(Cb, [0, -0.1, 0]), 0.05, st); foot(-0.03);
    }
    return D;
  }
'''
R("  function pose(p) {", SEAT.rstrip('\n').lstrip('\n')+"\n\n  function pose(p) {")
open('mannequin_j.js','w',encoding='utf-8').write(s)

b=open('build_i.py',encoding='utf-8').read().replace("'mannequin_f.js'","'mannequin_j.js'")
a=b.index('ST=['); z=b.index(']\n',b.index("('I6'"))+2
base="'K':1,'C':'#E9DFD2','hC':'#6b4a3a'"
st="ST=[\n"+"".join(f" ('{k}','{n}','{d}','{c1}','{c2}',{{{base},'seatType':'{t}','sK':{sk},'sC':'{sc}','cu':'{cu}','me':'{me}'}}),\n" for k,n,d,c1,c2,t,sk,sc,cu,me in [
 ('J1','안장형','앞뒤가 있는 안장. 돌고 기우는 방향이 바로 보임','#2e2622','#0f0c0b','saddle',3,'#1b1a1f','#8A4B2A','#C9CBD6'),
 ('J2','축 계기판','축마다 부품이 따로 있어, 움직이는 축의 부품만 켜짐','#232838','#0c0e15','instrument',3,'#191b24','#39405A','#C9CBD6'),
 ('J3','짐벌 링','자이로스코프처럼 안팎 고리가 따로 기울어짐','#2c2533','#0e0b12','gimbal',3,'#17151c','#3A2A44','#E0B15A'),
 ('J4','6다리 시뮬레이터','유압 다리 6개가 길어지고 짧아짐. 가장 기계다움','#22303a','#0a0f13','hexapod',3,'#20242b','#2B3138','#D5D9E2'),
 ('J5','트위스트 타워','쌓인 판이 휘고 비틀리고 늘어나며 움직임을 보여줌','#2a2040','#0c0914','tower',3,'#1a1824','#4B2E6B','#5a5870'),
 ('J6','지구본 볼','선이 그려진 공이 굴러 회전·기울기가 보임','#1f2a3d','#090d15','globe',3,'#10131c','#26324a','#C9CBD6')])+"]\n"
b=b[:a]+st+b[z:]
for x,y in [('여성 마네킹 디자인 샘플 6종','좌석 디자인 샘플 6종'),("'../i.html'","'../j.html'"),('mannequin-female.html','seat-samples.html'),('여성 마네킹이 축별로 움직이는','좌석이 축별로 움직이는')]:
    assert x in b,x; b=b.replace(x,y)
open('build_j.py','w',encoding='utf-8').write(b)
