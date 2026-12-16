s=open('mannequin_k.js',encoding='utf-8').read()
def R(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:70]); s=s.replace(a,b)
R("var D = 4.5, i =","var D = (opt && opt.dur) || 4.5, i =")
# AUTO 장면은 스크립트 장면과 다른, 느긋하고 불규칙한 움직임
R("    return { k: k, i: i, L0:","    if (k === 'AUTO') return { k: k, i: i, L0: e * (0.65 * s(u * 2.7) + 0.3 * s(u * 4.9 + 1)), R0: e * (0.6 * s(u * 1.3) + 0.35 * s(u * 2.9 + 2)), R1: e * (0.6 * s(u * 1.7 + 1) + 0.3 * s(u * 3.1)), R2: e * (0.6 * s(u * 1.1 + 2) + 0.35 * s(u * 2.6)) };\n    return { k: k, i: i, L0:")
CYL=r'''
  // ── 정밀 보기: 몸통을 원통으로 바꾸고, 가운데 기준 막대와 비교한다 ──
  if (S.cyl) {
    G.tube = solid([-0.17, -0.12, -0.06, 0, 0.06, 0.12, 0.17].map(function (y) { return [y, 0.18]; }));
    G.rim = torus(0.18, 0.0085); G.hoop = torus(0.18, 0.003); G.ghost = torus(0.181, 0.0024); G.dialF = disc(0.36, 0.01); G.dialR = torus(0.362, 0.007); G.rodRing = torus(0.026, 0.004);
    G.cone = solid([[0, 0.004], [0.002, 0.04], [0.09, 0.003]]); G.tArc = arc(0.38, 0.0055, HP - 24 * RAD, HP + 24 * RAD, 24);
  }
  function cylinder(p) {
    var D = [], C = [0, 0.5 + 0.15 * p.L0, 0], B = rot(p, 1), Ra = rot({ R0: p.R0, R1: 0, R2: 0 }, 1), ax = AX[p.k], dk = { K: 3, C: hex('#17141d') }, me = { K: 8, C: hex('#D5D9E2') }, gr = { K: 1, C: hex('#8a8a9c') };
    var on = function (k) { return p.k === k || p.k === 'ALL' || p.k === 'AUTO'; }, put = function (m, M, c) { D.push([m, M, c, 1]); }, lit = function (m, M, c) { D.push([m, M, { K: 7, C: [1, 1, 1] }, 3, c]); };
    var axis = function (m, M, k) { lit(m, M, on(k) ? AX[k] : mul(AX[k], 0.07)); }, rod = function (A, Q, r, c) { put(G.rod, rodM(A, Q, r), c); }, P = function (v) { return add(C, B(v)); };
    var cols = function (O, X, Y, Z) { return [X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, O[0], O[1], O[2], 1]; };
    put(G.dialF, rframe([0, 0.01, 0], I), dk);
    for (var i = 0; i < 24; i++) { var a = i * 15 * RAD, u = [Math.sin(a), 0, Math.cos(a)], lo = i % 6 === 0; rod(add(mul(u, lo ? 0.27 : 0.305), [0, 0.021, 0]), add(mul(u, 0.345), [0, 0.021, 0]), lo ? 0.006 : 0.003, gr); }
    axis(G.dialR, rframe([0, 0.012, 0], I), 'R0'); axis(G.rod, rodM(add(Ra([0, 0, 0.08]), [0, 0.026, 0]), add(Ra([0, 0, 0.35]), [0, 0.026, 0]), 0.01), 'R0');
    rod([0, 0.02, 0], [0, 1.05, 0], 0.024, me); put(G.b, rframe([0, 1.05, 0], I, [0.024, 0.024, 0.024]), me);
    for (var q = 0; q < 9; q++) put(G.rodRing, rframe([0, 0.2 + q * 0.1, 0], I), dk);
    [0.17, -0.17].forEach(function (y) { lit(G.ghost, rframe([0, 0.5 + y, 0], I), [0.16, 0.16, 0.2]); });
    rod([0, 0.3, -0.42], [0, 0.7, -0.42], 0.006, gr); for (var n = 0; n < 7; n++) rod([0, 0.35 + n * 0.05, -0.42 - (n === 3 ? 0.04 : 0.024)], [0, 0.35 + n * 0.05, -0.42 + (n === 3 ? 0.04 : 0.024)], n === 3 ? 0.005 : 0.0035, gr);
    axis(G.rod, rodM([0, C[1], -0.21], [0, C[1], -0.42], 0.0055), 'L0'); axis(G.b, rframe([0, C[1], -0.42], I, [0.017, 0.017, 0.017]), 'L0');
    [0.17, -0.17].forEach(function (y) { lit(G.rim, rframe(P([0, y, 0]), B), ax); }); [-0.085, 0, 0.085].forEach(function (y) { lit(G.hoop, rframe(P([0, y, 0]), B), mul(ax, 0.4)); });
    for (var w = 1; w < 12; w++) { var b = w * 30 * RAD, sx = 0.18 * Math.sin(b), cz = 0.18 * Math.cos(b); lit(G.rod, rodM(P([sx, -0.17, cz]), P([sx, 0.17, cz]), 0.0026), mul(ax, 0.4)); }
    lit(G.rod, rodM(P([0, -0.17, 0.183]), P([0, 0.17, 0.183]), 0.0085), [1, 1, 1]); lit(G.rod, rodM(P([0, 0, 0.18]), P([0, 0, 0.25]), 0.011), [1, 1, 1]); lit(G.cone, frame(P([0, 0, 0.245]), B([0, 0, 1]), B([0, 1, 0])), [1, 1, 1]);
    lit(G.rod, rodM([0, 0.014, 0.385], [0, 0.014, 0.45], 0.013), [1, 1, 1]); lit(G.cone, frame([0, 0.014, 0.445], [0, 0, 1], [0, 1, 0]), [1, 1, 1]);
    var tc = p.k === 'R1' ? AX.R1 : p.k === 'R2' ? AX.R2 : [1, 1, 1];
    if (on('R1')) lit(G.tArc, cols(C, Ra([1, 0, 0]), Ra([0, 0, -1]), [0, 1, 0]), AX.R1);
    if (on('R2')) lit(G.tArc, cols(C, Ra([0, 0, 1]), Ra([1, 0, 0]), [0, 1, 0]), AX.R2);
    if (on('R1') || on('R2')) { lit(G.rod, rodM(P([0, 0.17, 0]), P([0, 0.38, 0]), 0.006), tc); lit(G.b, rframe(P([0, 0.38, 0]), I, [0.02, 0.02, 0.02]), tc); }
    D.push([G.tube, rframe(C, B), { K: 4, C: hex(S.C) }, 4, hex(S.A)]);
    return D;
  }
'''
R("\n  function pose(p) {",CYL+"\n  function pose(p) {")
# 한 WebGL 로 두 화면을 그린다
R("  function draw(t) {\n","  var cams = {};\n  function draw(t, view) {\n    var cy = view === 'cyl', cs = cams[cy ? 'c' : 'm'] || (cams[cy ? 'c' : 'm'] = { cam: null, t: 0 }); cam = cs.cam; lastT = cs.t;\n")
R("lastT = t; cam[0] +=","cs.cam = cam; cs.t = t; cam[0] +=")
R("var T = [0, 0.64, 0.12], d = 3.12, E","var T = cy ? [0, 0.42, 0] : [0, 0.64, 0.12], d = cy ? 2.8 : 3.12, E")
R("var D = pose(p), ax","var D = cy ? cylinder(p) : pose(p), ax")
R("D.forEach(function (o) { if (o[3]) one(","D.forEach(function (o) { if (o[3] && o[3] !== 4) one(")
R("    else all();\n    return p;","    else all();\n    if (cy) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); D.forEach(function (o) { if (o[3] === 4) one(o[0], o[1], o[2], o[4]); }); gl.depthMask(true); gl.disable(gl.BLEND); }\n    return p;")
R("ik: ik, pose: pose }","ik: ik, pose: pose, project: function (v) { var m = lastVP, q = [0, 1, 3].map(function (r) { return m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r]; }); return [q[0] / q[2] * 0.5 + 0.5, 0.5 - q[1] / q[2] * 0.5]; }, lost: function () { return gl.isContextLost(); } }")
R("gl.uniformMatrix4fv(U.VP, false, vp(E, T));","lastVP = vp(E, T); gl.uniformMatrix4fv(U.VP, false, lastVP);")
R("  var cams = {};","  var cams = {}, lastVP = null;")
# 가슴: 앞으로 나온 정도 5.0cm -> 6.0cm
R("return 0.05 * (g(0.064) + g(-0.064));","return 0.06 * (g(0.064) + g(-0.064));")
open('mannequin_s.js','w',encoding='utf-8').write(s)
