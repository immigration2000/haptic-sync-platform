function makeMannequin(cv, S, opt) {
  var gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) return null;
  // ── 벡터 ──
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return mul(a, 1 / l); }
  function mix(a, b, t) { return add(a, mul(sub(b, a), t)); }
  function hex(h) { return [1, 3, 5].map(function (i) { return Math.pow(parseInt(h.substr(i, 2), 16) / 255, 2.2); }); }
  // ── 셰이더 ──
  var VS = '#version 300 es\nin vec3 p;in vec3 n;uniform mat4 VP,M;out vec3 W,N,L;void main(){vec4 w=M*vec4(p,1.);W=w.xyz;N=mat3(M)*n;L=p;gl_Position=VP*w;}';
  var FS = '#version 300 es\nprecision highp float;in vec3 W,N,L;out vec4 o;uniform vec3 E,C,A,KL,SD;uniform int K;uniform float T;' +
    'vec3 env(vec3 r){float s1=smoothstep(.62,.78,dot(r,KL));float s2=smoothstep(.80,.90,dot(r,normalize(SD+vec3(0.,.15,0.))));float s3=smoothstep(.86,.93,dot(r,normalize(-SD+vec3(0.,.5,0.))));' +
    'return vec3(.015,.014,.022)+smoothstep(-.1,1.,r.y)*vec3(.09,.09,.13)+s1*vec3(1.5,1.4,1.3)+s2*vec3(.75,.65,1.1)+s3*vec3(.5,.5,.6);}' +
    'void main(){if(K==0){float d=length(L.xz);float a=smoothstep(.62,.0,d);vec3 c=pow(A,vec3(1./2.2))*a*a*.30;o=vec4(c,.30*a);return;}' +
    'vec3 v=normalize(E-W);vec3 n=normalize(N);if(K==5)n=normalize(cross(dFdx(W),dFdy(W)));if(dot(n,v)<0.)n=-n;' +
    'float nv=max(dot(n,v),0.);float f=pow(1.-nv,3.);float w=.5+.5*dot(n,KL);w*=w;float sky=.5+.5*n.y;vec3 hv=normalize(KL+v);vec3 c;' +
    'if(K==1){float back=pow(1.-nv,2.)*smoothstep(-.1,.8,dot(n,SD));c=C*(w*1.05+sky*.16+.05)+vec3(.10)*pow(max(dot(n,hv),0.),22.)+back*vec3(.45,.36,.75);}' +
    'else if(K==2){float q=L.x*95.+L.z*60.+sin(L.y*14.+L.x*30.)*2.2;float gr=.5+.5*sin(q);gr=gr*.6+.4*(.5+.5*sin(q*3.1+L.y*5.));vec3 b=C*mix(.70,1.12,gr);c=b*(w*1.1+sky*.18+.06)+vec3(.10,.08,.05)*pow(max(dot(n,hv),0.),30.)+f*vec3(.22,.14,.08);}' +
    'else if(K==3){vec3 r=reflect(-v,n);c=C*(w*.8+.10)+env(r)*mix(.34,1.,f)+f*vec3(.10,.08,.07);}' +
    'else if(K==8){vec3 r=reflect(-v,n);c=C*(w*.35+.08)+env(r)*C*1.5+f*C*.3;}' +
    'else if(K==4){float e=pow(1.-nv,1.7);float sc=.86+.14*sin(W.y*420.-T*6.);vec3 g=mix(C,A,smoothstep(.2,1.2,W.y));vec3 k=pow(g,vec3(1./2.2))*(.22+1.5*e)*sc;o=vec4(k,.30+.45*e);return;}' +
    'else if(K==5){vec3 b=mix(C,A,clamp(W.y*.8-.05,0.,1.));c=b*(w*1.15+sky*.2+.07);}' +
    'else if(K==6){float e=pow(1.-nv,2.4);float l=smoothstep(-.25,.75,dot(n,SD)),q=smoothstep(-.25,.75,dot(n,-SD));c=vec3(.006,.005,.010)+w*vec3(.012,.010,.02)+e*l*C*2.6+e*q*A*2.6;}' +
    'else{o=vec4(pow(A,vec3(1./2.2)),1.);return;}' +
    'c=c/(1.+.18*c);o=vec4(pow(c,vec3(1./2.2)),1.);}';
  function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  var pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
  gl.bindAttribLocation(pr, 0, 'p'); gl.bindAttribLocation(pr, 1, 'n'); gl.linkProgram(pr); gl.useProgram(pr);
  var U = {}; ['VP', 'M', 'E', 'C', 'A', 'KL', 'SD', 'K', 'T'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
  // ── 면 만들기: 단면(고리)을 이어 붙인다. 고리 = [높이, 반폭, 반두께, 앞뒤 밀림] ──
  var NS = S.ns || 32;
  function resample(R, n) {
    var out = [], cr = function (a, b, c, d, t) { return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); };
    for (var i = 0; i < n; i++) {
      var x = i / (n - 1) * (R.length - 1), k = Math.min(R.length - 2, Math.floor(x)), t = x - k;
      var P = [R[Math.max(0, k - 1)], R[k], R[k + 1], R[Math.min(R.length - 1, k + 2)]];
      out.push([0, 1, 2, 3].map(function (j) { var q = P.map(function (r) { return r[j] == null ? (j === 2 ? r[1] : 0) : r[j]; }); var val = cr(q[0], q[1], q[2], q[3], t); return (j === 1 || j === 2) ? Math.max(0.002, val) : val; }));
    }
    return out;
  }
  function grid(nr) { var ix = []; for (var i = 0; i < nr - 1; i++) for (var j = 0; j < NS; j++) { var a = i * NS + j, b = i * NS + (j + 1) % NS; ix.push(a, a + NS, b, b, a + NS, b + NS); } return ix; }
  function verts(pts, nr) {
    var d = new Float32Array(pts.length * 6);
    for (var i = 0; i < nr; i++) for (var j = 0; j < NS; j++) {
      var k = i * NS + j, up = pts[Math.min(nr - 1, i + 1) * NS + j], dn = pts[Math.max(0, i - 1) * NS + j];
      var n = norm(cross(sub(up, dn), sub(pts[i * NS + (j + 1) % NS], pts[i * NS + (j + NS - 1) % NS])));
      d.set(pts[k], k * 6); d.set(n, k * 6 + 3);
    }
    return d;
  }
  function mesh(pts, nr, dyn) {
    var va = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(), ix = grid(nr);
    gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, verts(pts, nr), dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    return { va: va, vb: vb, n: ix.length, nr: nr };
  }
  function ringPts(r, F) { var o = []; for (var j = 0; j < NS; j++) { var a = j / NS * 6.28318; o.push(F([r[1] * Math.cos(a), r[0], (r[3] || 0) + r[2] * Math.sin(a)])); } return o; }
  function loft(R, n) { n = S.nr ? Math.min(S.nr, n) : n; var q = [], rs = resample(R, n); rs.forEach(function (r) { q = q.concat(ringPts(r, function (v) { return v; })); }); return mesh(q, n); }
  function ball(r) { var R = []; for (var i = 0; i <= 10; i++) { var a = i / 10 * Math.PI; R.push([-r * Math.cos(a), Math.max(0.002, r * Math.sin(a))]); } return loft(R, 20); }
  function disc(r, h) { return loft([[-h, 0.004], [-h, r * 0.9], [-h * 0.7, r * 0.985], [0, r], [h * 0.7, r * 0.985], [h, r * 0.9], [h, 0.004]], 34); }
  function bone(L, r0, r1, g) { return loft([[g, r0 * 0.25], [g + 0.008, r0 * 0.7], [g + 0.03, r0], [L * 0.4, r0 * 1.04], [L - g - 0.03, r1], [L - g - 0.008, r1 * 0.7], [L - g, r1 * 0.25]], 26); }
  function torus(R, r) { var n = 5, save = NS, q = [], rs = []; for (var i = 0; i <= 12; i++) { var a = i / 12 * 6.28318; rs.push([r * Math.sin(a), R + r * Math.cos(a), R + r * Math.cos(a)]); } var old = NS; NS = 48; rs.forEach(function (x) { q = q.concat(ringPts(x, function (v) { return v; })); }); var m = mesh(q, 13); NS = old; return m; }

  // ── 몸 치수 (성인 1.75 m, 인체 측정 평균 비율) ──
  var LEN = { thigh: 0.43, shin: 0.42, upper: 0.31, fore: 0.26 };
  var TORSO = [[-0.095, 0.03, 0.03], [-0.085, 0.105, 0.08], [-0.05, 0.152, 0.108, -0.012], [0, 0.168, 0.118, -0.016], [0.05, 0.164, 0.113, -0.014], [0.10, 0.146, 0.098, -0.004], [0.16, 0.128, 0.086, 0.004], [0.22, 0.13, 0.092, 0.008], [0.29, 0.146, 0.106, 0.012], [0.36, 0.163, 0.114, 0.012], [0.42, 0.174, 0.108, 0.004], [0.46, 0.172, 0.092, -0.006], [0.49, 0.142, 0.074, -0.012], [0.513, 0.092, 0.06, -0.012], [0.535, 0.06, 0.054, -0.008], [0.565, 0.051, 0.051, 0], [0.61, 0.049, 0.05, 0.01], [0.645, 0.047, 0.047, 0.016]];
  var TN = S.nr ? 13 : 56, TR = resample(TORSO, TN);
  var G = {
    head: loft([[-0.05, 0.012, 0.012, 0.052], [-0.043, 0.036, 0.036, 0.048], [-0.02, 0.054, 0.064, 0.034], [0.02, 0.066, 0.084, 0.018], [0.07, 0.074, 0.095, 0.008], [0.115, 0.078, 0.1, 0.002], [0.155, 0.073, 0.093, -0.002], [0.188, 0.055, 0.07, -0.004], [0.206, 0.028, 0.036, -0.004], [0.211, 0.004]], 34),
    floor: disc(0.62, 0.002), seat: disc(0.235, 0.028), ring: torus(0.236, 0.0075), stem: loft([[0, 0.026], [0.5, 0.022], [1, 0.03]], 8), foot: disc(0.24, 0.012),
    footB: loft([[0, 0.012, 0.014, 0.03], [0.012, 0.029, 0.03, 0.036], [0.045, 0.036, 0.042, 0.046], [0.09, 0.037, 0.046, 0.05], [0.14, 0.043, 0.032, 0.036], [0.19, 0.047, 0.022, 0.026], [0.235, 0.04, 0.016, 0.02], [0.258, 0.02, 0.01, 0.015], [0.264, 0.004, 0.004, 0.014]], 28),
    hand: loft([[-0.01, 0.016, 0.014], [0.015, 0.025, 0.018], [0.055, 0.039, 0.018], [0.09, 0.041, 0.016], [0.13, 0.034, 0.012], [0.162, 0.022, 0.009], [0.176, 0.004, 0.004]], 22),
    thumb: loft([[0, 0.008], [0.012, 0.013], [0.04, 0.012], [0.062, 0.008], [0.068, 0.002]], 12), b: ball(1)
  };
  if (S.seg) {
    G.thigh = bone(LEN.thigh, 0.072, 0.05, 0.045); G.shin = bone(LEN.shin, 0.052, 0.031, 0.04); G.upper = bone(LEN.upper, 0.044, 0.035, 0.035); G.fore = bone(LEN.fore, 0.038, 0.025, 0.03);
    G.pelvis = loft([[-0.088, 0.02], [-0.08, 0.09, 0.072], [-0.04, 0.142, 0.1], [0.015, 0.152, 0.105], [0.06, 0.128, 0.088], [0.078, 0.07, 0.055], [0.084, 0.01]], 28);
    G.chest = loft([[0, 0.02], [0.01, 0.086, 0.064], [0.06, 0.12, 0.09, 0.006], [0.14, 0.15, 0.108, 0.008], [0.21, 0.16, 0.103, 0.004], [0.265, 0.152, 0.086, -0.004], [0.305, 0.105, 0.064, -0.008], [0.322, 0.04, 0.034, -0.008], [0.326, 0.004]], 34);
    G.neck = loft([[0, 0.036], [0.05, 0.034], [0.11, 0.038]], 10);
  } else {
    G.thigh = loft([[-0.085, 0.015], [-0.075, 0.048], [-0.04, 0.08], [0, 0.09], [0.07, 0.09], [0.17, 0.08], [0.27, 0.066], [0.36, 0.055], [0.41, 0.052], [0.45, 0.047], [0.474, 0.028], [0.481, 0.004]], 34);
    G.shin = loft([[-0.048, 0.006], [-0.036, 0.034], [0, 0.05], [0.05, 0.05, 0.051, -0.004], [0.11, 0.051, 0.056, -0.013], [0.17, 0.047, 0.051, -0.012], [0.25, 0.037, 0.04, -0.005], [0.33, 0.031, 0.034], [0.4, 0.031, 0.034], [0.435, 0.026], [0.448, 0.004]], 34);
    G.upper = loft([[-0.056, 0.006], [-0.045, 0.034], [-0.015, 0.053], [0.03, 0.054], [0.09, 0.048], [0.16, 0.044], [0.24, 0.038], [0.3, 0.036], [0.33, 0.026], [0.343, 0.004]], 30);
    G.fore = loft([[-0.036, 0.005], [-0.024, 0.026], [0, 0.036], [0.05, 0.041, 0.039], [0.11, 0.036, 0.034], [0.18, 0.029, 0.026], [0.24, 0.024, 0.02], [0.27, 0.022, 0.018], [0.285, 0.005]], 28);
  }
  var torsoMesh = S.seg ? null : mesh(new Array(TN * NS).fill([0, 0, 0]), TN, true);

  // ── 자세 ──
  var PH = [['L0', 1.3], ['R0', 0.5], ['R1', 0], ['R2', 1.4], ['ALL', 0.7], ['AUTO', 0.7]], EL = { L0: 0.12, R0: 0.82, R1: 0.3, R2: 0.12, ALL: 0.26, AUTO: 0.26 };
  function sim(t) {
    var D = 4.5, i = Math.floor(t / D) % 6, u = t % D;
    if (opt && opt.force && opt.force() != null) { i = opt.force(); u = t % 1000; }
    var k = PH[i][0], e = Math.min(1, u / 0.5); if (!(opt && opt.force && opt.force() != null)) e = Math.min(e, (D - u) / 0.5);
    var m = k === 'ALL' || k === 'AUTO', s = Math.sin;
    return { k: k, i: i, L0: (k === 'L0' || m) ? e * s(u * 3.6) : 0, R0: (k === 'R0' || m) ? e * s(u * (m ? 1.9 : 2.4)) : 0, R1: (k === 'R1' || m) ? e * s(u * (m ? 1.5 : 2.4)) : 0, R2: (k === 'R2' || m) ? e * s(u * (m ? 2.2 : 2.6)) : 0 };
  }
  function rot(p, k) {
    var a = 0.55 * p.R0 * k, b = 0.3 * p.R1 * k, c = 0.3 * p.R2 * k, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
    return function (v) { var y = v[1] * cc - v[2] * sc, z = v[1] * sc + v[2] * cc, x = v[0] * cb + y * sb, y2 = -v[0] * sb + y * cb; return [x * ca + z * sa, y2, -x * sa + z * ca]; };
  }
  // 뼈 길이는 고정, 관절 각도만 바뀐다
  function ik(A, B, l1, l2, hint) { var d = sub(B, A), L = Math.min(Math.hypot(d[0], d[1], d[2]), l1 + l2 - 0.002), u = norm(d), a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), q = norm(sub(hint, mul(u, dot(hint, u)))); return { k: add(add(A, mul(u, a)), mul(q, h)), e: add(A, mul(u, L)) }; }
  function frame(O, Y, Zh) { Y = norm(Y); var Z = norm(sub(Zh, mul(Y, dot(Zh, Y)))), X = cross(Y, Z); return [X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, O[0], O[1], O[2], 1]; }
  function rframe(O, R, s) { s = s || [1, 1, 1]; var X = mul(R([1, 0, 0]), s[0]), Y = mul(R([0, 1, 0]), s[1]), Z = mul(R([0, 0, 1]), s[2]); return [X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, O[0], O[1], O[2], 1]; }
  var I = function (v) { return v; };
  function smooth(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }

  function pose(p) {
    var O = [0, 0.53 + 0.1 * p.L0, 0], kOf = function (y) { return 1 - 0.5 * smooth(0.03, 0.42, y) - 0.3 * smooth(0.5, 0.62, y); };
    var spine = [], P = O.slice();
    for (var y = 0; y <= 0.66; y += 0.01) { spine.push(P); P = add(P, rot(p, kOf(y))([0, 0.01, 0])); }
    var at = function (y) { if (y <= 0) return add(O, rot(p, 1)([0, y, 0])); var i = Math.min(spine.length - 2, Math.floor(y / 0.01)); return mix(spine[i], spine[i + 1], y / 0.01 - i); };
    var B = rot(p, 1), D = [], body = S.body, joint = S.joint || S.body, put = function (m, M, c) { D.push([m, M, c || body]); };
    var bl = function (P, r, c) { put(G.b, rframe(P, I, [r, r, r]), c || joint); };
    if (torsoMesh) {
      var pts = []; TR.forEach(function (r) { var R = rot(p, kOf(r[0])), C = at(r[0]); pts = pts.concat(ringPts([0, r[1], r[2], r[3]], function (v) { return add(C, R(v)); })); });
      gl.bindBuffer(gl.ARRAY_BUFFER, torsoMesh.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts(pts, TN)); put(torsoMesh, rframe([0, 0, 0], I));
    } else {
      put(G.pelvis, rframe(O, B)); put(G.b, rframe(at(0.125), rot(p, 0.8), [0.092, 0.075, 0.07]), joint);
      put(G.chest, rframe(at(0.175), rot(p, 0.62))); put(G.neck, rframe(at(0.5), rot(p, 0.4)), joint);
    }
    put(G.head, rframe(at(0.63), rot(p, 0.22)));
    [-1, 1].forEach(function (s) {
      var hip = add(O, B([0.09 * s, -0.005, 0.015])), leg = ik(hip, [0.125 * s, 0.085, 0.42], LEN.thigh, LEN.shin, [0.18 * s, 0.75, 1]), kn = leg.k, an = leg.e;
      put(G.thigh, frame(hip, sub(kn, hip), [0, 1, 0.2])); put(G.shin, frame(kn, sub(an, kn), [0, 0.2, 1]));
      put(G.footB, frame([an[0], an[1] - 0.085, an[2] - 0.06], [0.12 * s, 0, 1], [0, 1, 0]));
      var sh = add(at(0.45), rot(p, kOf(0.45))([0.192 * s, 0, -0.008])), tgt = add(mix(hip, kn, 0.5), [0.012 * s, 0.1, 0]), arm = ik(sh, tgt, LEN.upper, LEN.fore, [0.55 * s, -0.1, -1]);
      put(G.upper, frame(sh, sub(arm.k, sh), [0, 0, 1])); put(G.fore, frame(arm.k, sub(arm.e, arm.k), [0, 1, 0.3]));
      var hd = norm(add(norm(sub(kn, hip)), [-0.12 * s, -0.16, 0])); put(G.hand, frame(arm.e, hd, [0, 1, 0]));
      put(G.thumb, frame(add(arm.e, add(mul(hd, 0.03), [-0.026 * s, -0.004, 0])), add(hd, [-0.55 * s, -0.1, 0]), [0, 1, 0]));
      if (S.seg) { bl(hip, 0.068); bl(kn, 0.048); bl(an, 0.033); bl(sh, 0.05); bl(arm.k, 0.036); bl(arm.e, 0.024); }
    });
    var st = add(O, B([0, -0.118, 0.03]));
    D.push([G.seat, rframe(st, B), S.seat, 1]); D.push([G.ring, rframe(st, B), { K: 7, C: [1, 1, 1] }, 2]);
    D.push([G.stem, rframe([0, 0.01, 0.03], I, [1, st[1] - 0.02, 1]), S.seat, 1]); D.push([G.foot, rframe([0, 0.012, 0.03], I), S.seat, 1]);
    return D;
  }
  // ── 카메라 ──
  var cam = null, lastT = 0, AX = { L0: hex('#8B7CFF'), R0: hex('#3DDC84'), R1: hex('#4AA3FF'), R2: hex('#FFB020'), ALL: hex('#C9C0FF'), AUTO: hex('#3DDC84') };
  function vp(E, T) {
    var z = norm(sub(E, T)), x = norm(cross([0, 1, 0], z)), y = cross(z, x), as = cv.width / cv.height, f = 1 / Math.tan(0.27), n = 0.1, r = 20;
    var V = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, E), -dot(y, E), -dot(z, E), 1], Pm = [f / as, 0, 0, 0, 0, f, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0], o = [];
    for (var c = 0; c < 4; c++) for (var q = 0; q < 4; q++) { var v = 0; for (var k = 0; k < 4; k++) v += Pm[k * 4 + q] * V[c * 4 + k]; o.push(v); }
    return o;
  }
  var body = { K: S.K, C: hex(S.C) }; S.body = body; if (S.jC) S.joint = { K: S.jK, C: hex(S.jC) }; S.seat = { K: S.sK || 1, C: hex(S.sC || '#2A2838') };
  var accent = S.A ? hex(S.A) : [1, 1, 1];
  gl.enable(gl.DEPTH_TEST);
  function draw(t) {
    var p = sim(t), az = PH[p.i][1] + (p.i > 3 ? Math.sin(t * 0.4) * 0.3 : 0), el = EL[p.k];
    if (!cam) cam = [az, el]; var dt = Math.max(0, Math.min(0.5, t - lastT)), q = 1 - Math.exp(-dt * 4); lastT = t; cam[0] += (az - cam[0]) * q; cam[1] += (el - cam[1]) * q;
    var T = [0, 0.62, 0.14], d = 3.25, E = [T[0] + Math.sin(cam[0]) * Math.cos(cam[1]) * d, T[1] + Math.sin(cam[1]) * d, T[2] + Math.cos(cam[0]) * Math.cos(cam[1]) * d];
    var sd = [Math.cos(cam[0]), 0, -Math.sin(cam[0])], fw = [Math.sin(cam[0]), 0, Math.cos(cam[0])];
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(U.VP, false, vp(E, T)); gl.uniform3fv(U.E, E); gl.uniform1f(U.T, t);
    gl.uniform3fv(U.KL, norm(add(add(mul(sd, -0.65), mul(fw, 0.75)), [0, 0.95, 0]))); gl.uniform3fv(U.SD, norm(add(sd, mul(fw, -0.25))));
    var one = function (m, M, c, A) { gl.bindVertexArray(m.va); gl.uniformMatrix4fv(U.M, false, M); gl.uniform3fv(U.C, c.C); gl.uniform3fv(U.A, A); gl.uniform1i(U.K, c.K); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); };
    var D = pose(p), ax = AX[p.k];
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); one(G.floor, rframe([0, 0, 0.1], I), { K: 0, C: [0, 0, 0] }, ax); gl.depthMask(true); gl.disable(gl.BLEND);
    D.forEach(function (o) { if (o[3]) one(o[0], o[1], o[2], o[3] === 2 ? ax : accent); });
    var L = D.filter(function (o) { return !o[3]; }), all = function () { L.forEach(function (o) { one(o[0], o[1], o[2], accent); }); };
    if (S.K === 4) { gl.colorMask(false, false, false, false); all(); gl.colorMask(true, true, true, true); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); all(); gl.disable(gl.BLEND); gl.depthFunc(gl.LESS); }
    else all();
    return p;
  }
  return { draw: draw, sim: sim, ik: ik };
}
