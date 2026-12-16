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
  var VS = '#version 300 es\nin vec3 p;in vec3 n;in vec4 bi,bw;in float sm;uniform mat4 VP,M,BM[17];uniform int SK;out vec3 W,N,L;out float S;void main(){mat4 X=M;S=0.;if(SK==1){X=BM[int(bi.x)]*bw.x+BM[int(bi.y)]*bw.y+BM[int(bi.z)]*bw.z+BM[int(bi.w)]*bw.w;S=sm;}vec4 w=X*vec4(p,1.);W=w.xyz;N=mat3(X)*n;L=p;gl_Position=VP*w;}';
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
    'else if(K==9){float e=pow(1.-nv,2.4);float l=smoothstep(-.25,.75,dot(n,SD)),q=smoothstep(-.25,.75,dot(n,-SD));c=vec3(.008,.006,.014)+w*w*vec3(.085,.05,.16)+pow(max(dot(n,hv),0.),18.)*vec3(.16,.09,.26)+e*l*C*2.6+e*q*A*2.6;}' +
    'else{o=vec4(pow(A,vec3(1./2.2)),1.);return;}' +
    'c=c/(1.+.18*c);o=vec4(pow(c,vec3(1./2.2)),1.);}';
  function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  var pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
  gl.bindAttribLocation(pr, 0, 'p'); gl.bindAttribLocation(pr, 1, 'n'); gl.bindAttribLocation(pr, 2, 'bi'); gl.bindAttribLocation(pr, 3, 'bw'); gl.bindAttribLocation(pr, 4, 'sm'); gl.linkProgram(pr); gl.useProgram(pr);
  var U = {}; ['VP', 'M', 'E', 'C', 'A', 'KL', 'SD', 'K', 'T', 'SK', 'BM'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
  // ── 면 만들기: 단면(고리)을 이어 붙인다. 고리 = [높이, 반폭, 반두께, 앞뒤 밀림] ──
  var NS = S.ns || 44;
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
    return { va: va, vb: vb, n: ix.length, nr: nr, pts: pts };
  }
  // 가슴 형태: 좌우 봉우리를 둥근 돔으로 만든다. up/dn 위·아래 반지름, pu/pd 위·아래 둥근 정도(작을수록 봉긋), sag 처짐, out 벌어짐, sq 각짐
  function bustRaw(x, y) {
    var b = S.bust, one = function (sd) {
      var dx = (x - b.cx * sd) * sd, u = dx / (dx > 0 ? b.ro : b.ri), v = (y - b.cy) / (y > b.cy ? b.up : b.dn), n = b.sq || 2, r = Math.pow(Math.pow(Math.abs(u), n) + Math.pow(Math.abs(v), n), 1 / n);
      if (r >= 1) return 0; var k = Math.max(0, Math.min(1, v + 0.5)); k = k * k * (3 - 2 * k);
      return Math.pow(1 - r * r, b.pd + (b.pu - b.pd) * k);
    }, p = one(1), q = one(-1), w = b.mix || 4;
    return Math.pow(Math.pow(p, w) + Math.pow(q, w), 1 / w);
  }
  // 경계를 부드럽게: 주변 값을 섞고, 쇄골에서 가슴까지 완만한 바탕 볼륨을 깔고, 겨드랑이 쪽으로 이어 준다
  function bustMix(x, y) {
    var f = S.bust.soft || 0.016, s = bustRaw(x, y) * 1.4, t = 1.4;
    for (var i = 0; i < 8; i++) { var c = Math.cos(i * 0.7854), d = Math.sin(i * 0.7854); s += bustRaw(x + f * 0.5 * c, y + f * 0.5 * d) + 0.6 * bustRaw(x + f * c, y + f * d) + 0.25 * bustRaw(x + f * 1.5 * c, y + f * 1.5 * d); t += 1.85; }
    var ax = Math.abs(x), g = function (v, m, w) { v = (v - m) / w; return Math.exp(-v * v); };
    return s / t + 0.2 * g(ax, 0.055, 0.06) * g(y, S.bust.cy + 0.055, 0.05) + 0.13 * g(ax, 0.105, 0.03) * g(y, S.bust.cy + 0.035, 0.045);
  }
  function bustH(x, y) { var b = S.bust; if (!b.k) b.k = bustMix(b.cx, b.cy - 0.004); return bustMix(x, y) / b.k; }
  // 몸통 잔굴곡(m): 복부 중앙선, 아랫배, 쇄골
  function bodyD(x, y) {
    var ax = Math.abs(x), g = function (v, m, w) { v = (v - m) / w; return Math.exp(-v * v); }, w = function (v, a, b, e) { return smooth(a - e, a + e, v) * (1 - smooth(b - e, b + e, v)); };
    return -0.0035 * g(x, 0, 0.013) * w(y, 0.09, 0.25, 0.05) + 0.0025 * g(ax, 0.036, 0.022) * w(y, 0.1, 0.22, 0.05) + 0.006 * g(x, 0, 0.065) * g(y, 0.045, 0.05) + 0.0018 * g(y, 0.428 - ax * 0.1, 0.013) * w(ax, 0.02, 0.11, 0.015) - 0.003 * g(x, 0, 0.012) * g(y, 0.3, 0.06);
  }
  function ringPts(r, F) {
    var o = [], b = S.bust;
    for (var j = 0; j < NS; j++) {
      var a = j / NS * 6.28318, sn = Math.sin(a), x = r[1] * Math.cos(a), y = r[0], z = (r[3] || 0) + r[2] * sn;
      if (r[4] != null && sn > 0 && b) { var h = Math.min(1, sn * 1.8) * bustH(x, r[4]); z += b.amp * h + Math.min(1, sn * 1.8) * bodyD(x, r[4]); y -= (b.sag || 0) * h; x += (x < 0 ? -1 : 1) * (b.out || 0) * h; }
      o.push(F([x, y, z]));
    }
    return o;
  }
  function loft(R, n, by) { n = S.nr ? Math.min(S.nr, n) : n; var q = [], rs = resample(R, n); rs.forEach(function (r) { if (by != null) r[4] = r[0] + by; q = q.concat(ringPts(r, function (v) { return v; })); }); return mesh(q, n); }
  function ball(r) { var R = []; for (var i = 0; i <= 10; i++) { var a = i / 10 * Math.PI; R.push([-r * Math.cos(a), Math.max(0.002, r * Math.sin(a))]); } return loft(R, 20); }
  function disc(r, h) { return loft([[-h, 0.004], [-h, r * 0.9], [-h * 0.7, r * 0.985], [0, r], [h * 0.7, r * 0.985], [h, r * 0.9], [h, 0.004]], 34); }
  function bone(L, r0, r1, g) { return loft([[g, r0 * 0.25], [g + 0.008, r0 * 0.7], [g + 0.03, r0], [L * 0.4, r0 * 1.04], [L - g - 0.03, r1], [L - g - 0.008, r1 * 0.7], [L - g, r1 * 0.25]], 26); }
  function torus(R, r) { var n = 5, save = NS, q = [], rs = []; for (var i = 0; i <= 12; i++) { var a = i / 12 * 6.28318; rs.push([r * Math.sin(a), R + r * Math.cos(a), R + r * Math.cos(a)]); } var old = NS; NS = 48; rs.forEach(function (x) { q = q.concat(ringPts(x, function (v) { return v; })); }); var m = mesh(q, 13); NS = old; return m; }

  // ── 몸 치수 (성인 여성 1.65 m, 인체 측정 평균 비율) ──
  var LEN = { thigh: 0.40, shin: 0.39, upper: 0.29, fore: 0.238 };
  var TORSO = [[-0.095, 0.03, 0.03], [-0.085, 0.11, 0.085], [-0.05, 0.158, 0.114, -0.018], [-0.005, 0.175, 0.124, -0.024], [0.045, 0.167, 0.117, -0.02], [0.095, 0.14, 0.097, -0.008], [0.145, 0.114, 0.08, 0.002], [0.185, 0.105, 0.073, 0.006], [0.225, 0.109, 0.077, 0.006], [0.27, 0.121, 0.084, 0.005], [0.315, 0.132, 0.087, 0.001], [0.36, 0.142, 0.083, -0.004], [0.4, 0.149, 0.074, -0.01], [0.43, 0.143, 0.062, -0.014], [0.455, 0.108, 0.052, -0.014], [0.478, 0.062, 0.046, -0.012], [0.505, 0.044, 0.042, -0.006], [0.55, 0.039, 0.04, 0.004], [0.595, 0.038, 0.039, 0.011], [0.62, 0.036, 0.036, 0.014]];
  var TN = S.nr ? 17 : (S.tn || 64), TR = resample(TORSO, TN);
  var G = {
    head: loft([[-0.05, 0.010, 0.010, 0.050], [-0.043, 0.028, 0.030, 0.047], [-0.02, 0.046, 0.058, 0.032], [0.02, 0.060, 0.080, 0.016], [0.07, 0.069, 0.090, 0.007], [0.112, 0.073, 0.095, 0.001], [0.15, 0.069, 0.089, -0.002], [0.18, 0.052, 0.067, -0.004], [0.198, 0.026, 0.034, -0.004], [0.203, 0.004]], 34),
    hair: loft([[0.0, 0.006, 0.004, -0.075], [0.008, 0.034, 0.016, -0.072], [0.035, 0.064, 0.042, -0.058], [0.075, 0.078, 0.062, -0.040], [0.115, 0.081, 0.079, -0.025], [0.15, 0.077, 0.087, -0.011], [0.182, 0.060, 0.074, -0.006], [0.204, 0.033, 0.042, -0.006], [0.212, 0.004]], 34),
    floor: disc(0.62, 0.002), seat: loft([[-0.1, 0.05], [-0.05, 0.052], [-0.034, 0.1], [-0.02, 0.134], [-0.004, 0.142], [0.01, 0.128], [0.019, 0.095], [0.023, 0.05], [0.024, 0.004]], 34), plate: disc(0.195, 0.013), ring: torus(0.196, 0.0085), stem: loft([[0, 0.026], [0.5, 0.022], [1, 0.03]], 8), foot: disc(0.24, 0.012),
    footB: loft([[0, 0.011, 0.013, 0.03], [0.012, 0.026, 0.028, 0.036], [0.045, 0.031, 0.040, 0.048], [0.085, 0.031, 0.043, 0.052], [0.13, 0.037, 0.028, 0.034], [0.175, 0.041, 0.019, 0.023], [0.215, 0.034, 0.014, 0.018], [0.235, 0.017, 0.009, 0.014], [0.241, 0.004, 0.004, 0.013]], 28),
    hand: loft([[-0.01, 0.013, 0.012], [0.015, 0.02, 0.015], [0.052, 0.032, 0.015], [0.085, 0.033, 0.013], [0.125, 0.026, 0.010], [0.158, 0.015, 0.007], [0.17, 0.003, 0.003]], 22),
    thumb: loft([[0, 0.006], [0.012, 0.010], [0.04, 0.009], [0.06, 0.006], [0.066, 0.002]], 12), b: ball(1)
  };
  if (S.seg) {
    G.thigh = loft([[0.04, 0.02], [0.048, 0.056], [0.075, 0.076], [0.14, 0.078], [0.22, 0.066], [0.3, 0.052], [0.345, 0.045], [0.356, 0.034], [0.36, 0.012]], 28); G.shin = loft([[0.036, 0.012], [0.044, 0.032], [0.07, 0.042, 0.043, -0.003], [0.125, 0.046, 0.05, -0.011], [0.2, 0.038, 0.041, -0.007], [0.28, 0.028, 0.03], [0.345, 0.026], [0.356, 0.02], [0.36, 0.008]], 28); G.upper = bone(LEN.upper, 0.036, 0.029, 0.032); G.fore = bone(LEN.fore, 0.032, 0.02, 0.028);
    G.pelvis = loft([[-0.09, 0.02], [-0.08, 0.1, 0.078], [-0.04, 0.152, 0.108, -0.012], [0.005, 0.163, 0.113, -0.016], [0.05, 0.142, 0.096, -0.01], [0.078, 0.1, 0.068, -0.004], [0.09, 0.05, 0.04], [0.094, 0.008]], 32);
    G.chest = loft([[0, 0.02], [0.01, 0.074, 0.054, 0.004], [0.05, 0.101, 0.073, 0.006], [0.1, 0.117, 0.082, 0.005], [0.15, 0.13, 0.085, 0.001], [0.2, 0.142, 0.079, -0.006], [0.24, 0.142, 0.066, -0.012], [0.272, 0.112, 0.054, -0.014], [0.292, 0.06, 0.04, -0.012], [0.299, 0.006]], 48, 0.165);
    G.neck = loft([[0, 0.034], [0.05, 0.031], [0.11, 0.033]], 10);
  } else {
    G.thigh = loft([[-0.085, 0.015], [-0.075, 0.048], [-0.04, 0.078], [0, 0.088], [0.06, 0.09], [0.14, 0.081], [0.22, 0.067], [0.3, 0.054], [0.36, 0.048], [0.4, 0.044], [0.428, 0.03], [0.438, 0.004]], 38);
    G.shin = loft([[-0.044, 0.006], [-0.033, 0.03], [0, 0.045], [0.045, 0.044, 0.045, -0.004], [0.1, 0.046, 0.051, -0.012], [0.155, 0.043, 0.047, -0.012], [0.23, 0.033, 0.036, -0.005], [0.31, 0.027, 0.029], [0.37, 0.026, 0.028], [0.402, 0.022], [0.414, 0.004]], 34);
    G.upper = loft([[-0.046, 0.006], [-0.036, 0.028], [-0.01, 0.042], [0.03, 0.043], [0.09, 0.039], [0.16, 0.035], [0.23, 0.030], [0.28, 0.029], [0.305, 0.022], [0.317, 0.004]], 30);
    G.fore = loft([[-0.03, 0.005], [-0.02, 0.021], [0, 0.030], [0.045, 0.034, 0.033], [0.1, 0.030, 0.029], [0.165, 0.024, 0.022], [0.22, 0.019, 0.016], [0.248, 0.017, 0.015], [0.262, 0.004]], 28);
  }
  var torsoMesh = S.seg ? null : mesh(new Array(TN * NS).fill([0, 0, 0]), TN, true);

  // ── 자세 ──
  var PH = [['L0', 1.3], ['R0', 0.5], ['R1', 0], ['R2', 1.4], ['ALL', 0.7], ['AUTO', 0.7]], EL = { L0: 0.12, R0: 0.82, R1: 0.3, R2: 0.12, ALL: 0.26, AUTO: 0.26 };
  function sim(t) {
    var D = (opt && opt.dur) || 4.5, i = Math.floor(t / D) % 6, u = t % D;
    if (opt && opt.force && opt.force() != null) { i = opt.force(); u = t % 1000; }
    var k = PH[i][0], e = Math.min(1, u / 0.5); if (!(opt && opt.force && opt.force() != null)) e = Math.min(e, (D - u) / 0.5);
    var m = k === 'ALL' || k === 'AUTO', s = Math.sin;
    if (k === 'AUTO') return { k: k, i: i, L0: e * (0.65 * s(u * 2.7) + 0.3 * s(u * 4.9 + 1)), R0: e * (0.6 * s(u * 1.3) + 0.35 * s(u * 2.9 + 2)), R1: e * (0.6 * s(u * 1.7 + 1) + 0.3 * s(u * 3.1)), R2: e * (0.6 * s(u * 1.1 + 2) + 0.35 * s(u * 2.6)) };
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
  var SPREAD = 60 * Math.PI / 180, SX = Math.sin(SPREAD / 2), SZ = Math.cos(SPREAD / 2); // 두 허벅지 사이 각도
  function smooth(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }

  // ── 좌석 6종: 축마다 움직이는 부품이 다르게 보이도록 ──
  function solid(R) { var q = []; R.forEach(function (r) { q = q.concat(ringPts([r[0], r[1], r[1]], I)); }); return mesh(q, R.length); }
  function arc(Rd, r, a0, a1, n) { var q = []; for (var i = 0; i < n; i++) { var a = a0 + (a1 - a0) * i / (n - 1), c = Math.cos(a), s = Math.sin(a); for (var j = 0; j < NS; j++) { var f = j / NS * 6.28318, w = Rd + r * Math.cos(f); q.push([w * c, r * Math.sin(f), w * s]); } } return mesh(q, n); }
  function tile(w, h) { var q = [], sg = function (x) { return (x < 0 ? -1 : 1) * Math.pow(Math.abs(x), 0.42); }; [[-h, 0.004], [-h, 0.97], [-h * 0.5, 1], [h * 0.5, 1], [h, 0.97], [h, 0.004]].forEach(function (r) { for (var j = 0; j < NS; j++) { var a = j / NS * 6.28318; q.push([w * r[1] * sg(Math.cos(a)), r[0], w * r[1] * sg(Math.sin(a))]); } }); return mesh(q, 6); }
  function rodM(A, Bp, r) { var d = sub(Bp, A), l = Math.hypot(d[0], d[1], d[2]), F = frame(A, d, Math.abs(d[2]) > l * 0.9 ? [0, 1, 0] : [0, 0, 1]); for (var i = 0; i < 3; i++) { F[i] *= r; F[4 + i] *= l; F[8 + i] *= r; } return F; }
  var HP = Math.PI / 2, RAD = Math.PI / 180;
  G.rod = solid([[0, 0.004], [0.001, 0.95], [0.012, 1], [0.988, 1], [0.999, 0.95], [1, 0.004]]);
  if (S.seatType === 'fixed') { G.pouf = loft([[-0.3, 0.004], [-0.3, 0.148], [-0.24, 0.15], [-0.14, 0.15], [-0.07, 0.15], [-0.03, 0.153], [-0.008, 0.146], [0.003, 0.11], [0.006, 0.05], [0.006, 0.004]], 44); G.sleeve = solid([[0.02, 0.004], [0.02, 0.172], [0.03, 0.178], [0.2, 0.168], [0.218, 0.168], [0.224, 0.162], [0.222, 0.152], [0.2, 0.151]]); G.pRing = torus(0.15, 0.0055); G.sRing = torus(0.166, 0.008); G.pGlow = torus(0.2, 0.007); }
  if (S.seatType === 'small') { G.pad = loft([[-0.045, 0.004], [-0.045, 0.03], [-0.038, 0.07], [-0.022, 0.1], [-0.004, 0.108], [0.01, 0.1], [0.019, 0.075], [0.023, 0.04], [0.024, 0.004]], 34); G.pRing = torus(0.107, 0.006); G.sFoot = disc(0.19, 0.012); G.pGlow = torus(0.192, 0.007); }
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
    if (ty === 'fixed') {
      var ty0 = 0.515 + 0.1 * p.L0 - 0.106; put(G.pouf, rframe([0, ty0, -0.03], I), cu);
      [0.035, 0.085, 0.135, 0.185].forEach(function (dy) { put(G.pRing, rframe([0, ty0 - dy, -0.03], I), me); });
      put(G.sleeve, rframe([0, 0, -0.03], I)); put(G.sRing, rframe([0, 0.218, -0.03], I), me); put(G.sRing, rframe([0, 0.034, -0.03], I, [1.07, 0.8, 1.07]), me); glow(G.pGlow, rframe([0, 0.012, -0.03], I));
    } else if (ty === 'small') {
      var sp = loc([0, S.real ? -0.119 : -0.12, -0.03]), jn = [0, 0.35 + 0.1 * p.L0, -0.03]; put(G.pad, rframe(sp, B), cu); glow(G.pRing, rframe(loc([0, -0.126, -0.03]), B));
      rod([0, 0.02, -0.03], [0, 0.225, -0.03], 0.032, st); rod([0, 0.2, -0.03], jn, 0.022, me); dot3(jn, 0.036, me); put(G.sFoot, rframe([0, 0.012, -0.03], I)); glow(G.pGlow, rframe([0, 0.012, -0.03], I));
    } else if (ty === 'saddle') {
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

  // ── 실제 인체형 몸: 부위를 부드럽게 이어 붙인 한 덩어리 표면을 만들고, 뼈대에 묶어 움직인다 ──
  var BN = 17; // 0 골반 1 허리 2 가슴아래 3 어깨 4 머리 5,6 허벅지 7,8 종아리 9,10 발 11,12 위팔 13,14 아래팔 15,16 손 (왼,오)
  function inv(M) { var o = [M[0], M[4], M[8], 0, M[1], M[5], M[9], 0, M[2], M[6], M[10], 0, 0, 0, 0, 1]; for (var i = 0; i < 3; i++) o[12 + i] = -(M[i * 4] * M[12] + M[i * 4 + 1] * M[13] + M[i * 4 + 2] * M[14]); return o; }
  function mm(A, B) { var o = []; for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) o.push(A[r] * B[c * 4] + A[4 + r] * B[c * 4 + 1] + A[8 + r] * B[c * 4 + 2] + A[12 + r] * B[c * 4 + 3]); return o; }
  function table(R) { var rs = resample(R, 160), a = R[0][0], b = R[R.length - 1][0], N = 200, T = new Float32Array((N + 1) * 3), k = 0; for (var i = 0; i <= N; i++) { var t = a + (b - a) * i / N; while (k < rs.length - 2 && rs[k + 1][0] < t) k++; var f = Math.max(0, Math.min(1, (t - rs[k][0]) / ((rs[k + 1][0] - rs[k][0]) || 1e-6))); for (var j = 0; j < 3; j++) T[i * 3 + j] = rs[k][j + 1] + (rs[k + 1][j + 1] - rs[k][j + 1]) * f; } return { a: a, b: b, T: T, N: N }; }
  function el2(x, z, a, b) { var k0 = Math.hypot(x / a, z / b), k1 = Math.hypot(x / (a * a), z / (b * b)); return k1 < 1e-6 ? -Math.min(a, b) : k0 * (k0 - 1) / k1; }
  function lof(P, x, t, z) { var c = t < P.a ? P.a : t > P.b ? P.b : t, f = (c - P.a) / (P.b - P.a) * P.N, i = Math.min(P.N - 1, f | 0), u = f - i, T = P.T, q = i * 3, rx = T[q] + (T[q + 3] - T[q]) * u, rz = T[q + 1] + (T[q + 4] - T[q + 1]) * u, cz = T[q + 2] + (T[q + 5] - T[q + 2]) * u, d = el2(x, z - cz, rx, rz); if (c === t) return d; var r = Math.min(rx, rz), m = d + r; if (m < 0) m = 0; return Math.hypot(m, t - c) - r; }
  function ell(x, y, z, cx, cy, cz, a, b, c) { x -= cx; y -= cy; z -= cz; var k0 = Math.hypot(x / a, y / b, z / c), k1 = Math.hypot(x / (a * a), y / (b * b), z / (c * c)); return k1 < 1e-6 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1; }
  function cap(x, y, z, A, B, r0, r1) { var dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], px = x - A[0], py = y - A[1], pz = z - A[2], h = (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz); h = h < 0 ? 0 : h > 1 ? 1 : h; return Math.hypot(px - dx * h, py - dy * h, pz - dz * h) - (r0 + (r1 - r0) * h); }
  function su(a, b, k) { var h = k - Math.abs(a - b); return h > 0 ? Math.min(a, b) - h * h / (4 * k) : Math.min(a, b); }
  function sd(a, b, k) { return -su(-a, b, k); } // a 에서 b 를 파낸다
  function gs(v, m, w) { v = (v - m) / w; return Math.exp(-v * v); }
  var BP = null;
  function bodyInit() {
    var caps = restCaps(), f = function (g) { return caps.filter(function (c) { return c[0] === g; }).map(function (c) { return c[1]; }); };
    var R = caps.spine.slice(), pair = function (g) { var q = f(g); R.push(q[0], q[1]); }; pair(G.thigh); pair(G.shin); pair(G.footB);
    var O = [0, 0.515, 0], arms = [-1, 1].map(function (s) { var sh = add(O, [0.15 * s, 0.408, -0.012]), ek = add(sh, mul(norm([0.72 * s, -0.7, -0.2]), LEN.upper)), wr = add(ek, mul(norm([0.12 * s, -0.22, 1]), LEN.fore)); return [frame(sh, sub(ek, sh), [0, 0, 1]), frame(ek, sub(wr, ek), [0, 1, 0.3]), frame(wr, [0.02 * s, -0.12, 1], [0, 1, 0])]; });
    for (var i = 0; i < 3; i++) R.push(arms[0][i], arms[1][i]);
    var IR = R.map(inv);
    var TO = table([[-0.026, 0.06, 0.04, -0.016], [-0.02, 0.1, 0.078, -0.02], [-0.011, 0.135, 0.103, -0.023], [0.0, 0.16, 0.116, -0.025], [0.013, 0.171, 0.121, -0.024], [0.04, 0.167, 0.115, -0.018], [0.09, 0.145, 0.1, -0.006], [0.135, 0.125, 0.089, 0.004], [0.175, 0.117, 0.084, 0.009], [0.215, 0.118, 0.087, 0.009], [0.265, 0.127, 0.095, 0.004], [0.315, 0.136, 0.099, -0.002], [0.36, 0.141, 0.094, -0.009], [0.395, 0.138, 0.08, -0.016], [0.425, 0.114, 0.062, -0.02], [0.45, 0.075, 0.052, -0.018], [0.475, 0.052, 0.048, -0.012], [0.51, 0.043, 0.044, -0.003], [0.55, 0.041, 0.044, 0.007], [0.6, 0.042, 0.048, 0.01], [0.64, 0.038, 0.043, 0.008]]);
    var TH = table([[-0.03, 0.075, 0.075], [0.03, 0.086, 0.085, 0.002], [0.09, 0.085, 0.084, 0.003], [0.16, 0.077, 0.078, 0.003], [0.23, 0.067, 0.068, 0.003], [0.3, 0.057, 0.058, 0.002], [0.35, 0.049, 0.05, 0.002], [0.395, 0.042, 0.042, 0.002]]);
    var SN = table([[0.0, 0.041, 0.041, 0.0], [0.04, 0.043, 0.044, -0.004], [0.085, 0.049, 0.053, -0.013], [0.125, 0.05, 0.055, -0.017], [0.175, 0.045, 0.049, -0.015], [0.23, 0.037, 0.04, -0.009], [0.29, 0.029, 0.032, -0.004], [0.34, 0.025, 0.029, -0.002], [0.39, 0.026, 0.032, -0.002]]);
    var FT = table([[0.004, 0.022, 0.022, 0.026], [0.02, 0.029, 0.03, 0.033], [0.05, 0.031, 0.04, 0.045], [0.085, 0.031, 0.037, 0.042], [0.12, 0.035, 0.026, 0.031], [0.155, 0.04, 0.019, 0.023], [0.185, 0.04, 0.014, 0.018], [0.2, 0.036, 0.012, 0.015]]);
    var UA = table([[-0.01, 0.036, 0.038], [0.03, 0.039, 0.041, 0.002], [0.08, 0.037, 0.04, 0.002], [0.14, 0.033, 0.036, 0.003], [0.2, 0.03, 0.032, 0.002], [0.25, 0.028, 0.028], [0.285, 0.026, 0.025]]);
    var FA = table([[0.0, 0.025, 0.025], [0.03, 0.031, 0.03], [0.07, 0.035, 0.032], [0.12, 0.03, 0.027], [0.17, 0.025, 0.021], [0.21, 0.023, 0.018], [0.24, 0.024, 0.017]]);
    var HN = table([[-0.01, 0.023, 0.016], [0.02, 0.028, 0.016, 0.001], [0.05, 0.036, 0.015, 0.001], [0.075, 0.038, 0.013], [0.088, 0.035, 0.011]]);
    var FG = [[0.0275, 0.07, 0.0077], [0.0095, 0.078, 0.008], [-0.0085, 0.072, 0.0076], [-0.0255, 0.056, 0.0068]];
    var TOE = [[0.024, 0.2, 0.238, 0.0125], [0.006, 0.202, 0.234, 0.0088], [-0.008, 0.199, 0.227, 0.0083], [-0.021, 0.193, 0.218, 0.0078], [-0.033, 0.185, 0.206, 0.0075]];
    var loc = function (I, x, y, z) { return [I[0] * x + I[4] * y + I[8] * z + I[12], I[1] * x + I[5] * y + I[9] * z + I[13], I[2] * x + I[6] * y + I[10] * z + I[14]]; };
    var P = { t: 0, th: 0, sn: 0, ft: 0, ua: 0, fa: 0, hn: 0 };
    // 마네킹 머리: 이목구비 없이 두상·얼굴면·턱선만
    function head(x, y, z) {
      var d = ell(x, y, z, 0, 0.705, -0.012, 0.073, 0.088, 0.092);
      d = su(d, ell(x, y, z, 0, 0.65, 0.026, 0.06, 0.088, 0.064), 0.05); d = su(d, cap(x, y, z, [0.044, 0.622, 0.014], [0.008, 0.586, 0.062], 0.021, 0.02), 0.045);
      d = su(d, cap(x, y, z, [0, 0.678, 0.083], [0, 0.648, 0.0875], 0.004, 0.005), 0.026);
      return d;
    }
    function field(wx, wy, wz) {
      var ax = Math.abs(wx), x = Math.sqrt(wx * wx + 1.4e-4), y = wy - O[1], z = wz, q, d, e;
      // 몸통 (x 는 좌우 이음선이 꺾이지 않게 부드러운 절댓값)
      d = lof(TO, ax, y, z);
      if (y > -0.2 && y < 0.66) {
        d = su(d, ell(ax, y, z, 0.079, -0.024, -0.086, 0.086, 0.086, 0.084), 0.032);                  // 엉덩이(둥글게)
        d = su(d, ell(ax, y, z, 0, -0.04, -0.025, 0.075, 0.056, 0.1), 0.06);                          // 바닥면을 매끈하게 채움
        if (z < -0.05 && y < 0.09) d += 0.018 * gs(ax, 0, 0.013) * (1 - smooth(0.0, 0.085, y)) * smooth(0.06, 0.12, -z); // 가운데 골
        d = su(d, ell(x, y, z, 0, 0.05, 0.055, 0.085, 0.075, 0.045), 0.06);                          // 아랫배
        d = su(d, ell(x, y - 0, z, 0.066, 0.292, 0.072, 0.056, 0.056, 0.05), 0.035);                 // 가슴
        d = su(d, cap(x, y, z, [0.064, 0.375, 0.046], [0.066, 0.31, 0.08], 0.018, 0.036), 0.07);
        d = su(d, cap(x, y, z, [0.135, 0.385, 0.01], [0.1, 0.315, 0.06], 0.026, 0.026), 0.05);       // 겨드랑이 앞
        d = su(d, cap(x, y, z, [0.02, 0.5, -0.03], [0.135, 0.418, -0.02], 0.026, 0.03), 0.05);       // 승모근
        d = su(d, cap(x, y, z, [0.02, 0.428, 0.034], [0.135, 0.44, 0.002], 0.006, 0.006), 0.02);     // 쇄골
        d = su(d, ell(x, y, z, 0.082, 0.31, -0.058, 0.045, 0.085, 0.028), 0.08);                          // 날개뼈
        d += z < -0.02 ? 0.006 * gs(ax, 0, 0.026) * gs(y, 0.2, 0.15) * Math.min(1, (-0.02 - z) / 0.03) : z > 0.02 ? 0.0018 * gs(ax, 0, 0.022) * gs(y, 0.2, 0.07) * Math.min(1, (z - 0.02) / 0.03) : 0; // 등 골, 배 가운데
        x = ax;
      }
      x = ax; if (y > 0.34) { d = su(d, cap(x, y, z, [0.014, 0.432, 0.034], [0.046, 0.6, -0.006], 0.008, 0.012), 0.02); if (y > 0.47) d = su(d, head(x, y, z), 0.025); else d = su(d, ell(x, y, z, 0, 0.648, 0.026, 0.06, 0.086, 0.062), 0.025); }
      P.t = d;
      // 다리
      if (y < 0.2) {
        q = loc(IR[6], x, wy, z); e = lof(TH, q[0], q[1], q[2]); P.th = e; var l = e;
        q = loc(IR[8], x, wy, z); e = lof(SN, q[0], q[1], q[2]); e = su(e, ell(q[0], q[1], q[2], 0, 0.006, 0.008, 0.032, 0.036, 0.032), 0.02); e = su(e, ell(q[0], q[1], q[2], 0, 0.385, -0.002, 0.032, 0.015, 0.018), 0.02); P.sn = e; l = su(l, e, 0.026);
        q = loc(IR[10], x, wy, z); e = lof(FT, q[0] * (q[0] < 0 ? 1 : 1), q[1], q[2]);
        if (q[1] > 0.15) for (var i = 0; i < 5; i++) { var T = TOE[i]; e = su(e, cap(q[0], q[1], q[2], [T[0], T[1], 0.015], [T[0] * 0.94, T[2], T[3] + 0.001], T[3] * 1.05, T[3]), 0.006); }
        P.ft = e; l = su(l, e, 0.025); d = su(d, l, 0.035);
      } else P.th = P.sn = P.ft = 1;
      // 팔
      if (x > 0.02 && y > -0.12) {
        q = loc(IR[12], x, wy, z); e = lof(UA, q[0], q[1], q[2]); e = su(e, ell(q[0], q[1], q[2], 0, 0.012, 0, 0.041, 0.055, 0.042), 0.04); P.ua = e; var a = e;
        q = loc(IR[14], x, wy, z); e = lof(FA, q[0], q[1], q[2]); P.fa = e; a = su(a, e, 0.018);
        q = loc(IR[16], x, wy, z); e = lof(HN, q[0], q[1], q[2]);
        if (q[1] > -0.02) { for (var j = 0; j < 4; j++) { var F = FG[j], m = 0.085 + F[1] * 0.52, n = 0.085 + F[1]; e = su(e, Math.min(cap(q[0], q[1], q[2], [F[0], 0.078, 0], [F[0] * 1.06, m, -0.003], F[2] * 1.08, F[2]), cap(q[0], q[1], q[2], [F[0] * 1.06, m, -0.003], [F[0] * 1.02, n, -0.014], F[2], F[2] * 0.8)), 0.006); } e = su(e, Math.min(cap(q[0], q[1], q[2], [0.02, 0.018, -0.004], [0.043, 0.055, -0.01], 0.0135, 0.0105), cap(q[0], q[1], q[2], [0.043, 0.055, -0.01], [0.05, 0.083, -0.013], 0.0102, 0.0078)), 0.012); }
        P.hn = e; a = su(a, e, 0.02); d = su(d, a, 0.045);
      } else P.ua = P.fa = P.hn = 1;
      return d;
    }
    // 높이 묶은 긴 포니테일
    var PT = [[0.748, -0.112, 0.021], [0.758, -0.15, 0.027], [0.735, -0.188, 0.034], [0.68, -0.206, 0.038], [0.61, -0.205, 0.037], [0.54, -0.192, 0.033], [0.475, -0.176, 0.026], [0.42, -0.164, 0.016], [0.385, -0.158, 0.006]]; PT = resample(PT.map(function (v) { return [v[0], v[1] + 0.5, v[2]]; }), 22).map(function (v) { return [v[0], v[1] - 0.5, v[2]]; });
    function hair(wx, wy, wz) {
      var x = wx, y = wy - O[1], z = wz, ax = Math.abs(x), d = ell(x, y, z, 0, 0.712, -0.022, 0.082, 0.089, 0.099);
      d = su(d, ell(x, y, z, 0, 0.67, -0.05, 0.066, 0.055, 0.052), 0.03);
      d = sd(d, ell(x, y, z, 0, 0.63, 0.094, 0.074, 0.112, 0.09), 0.012); d = sd(d, ell(x, y, z, 0, 0.565, 0.0, 0.09, 0.075, 0.09), 0.02);
      d = su(d, ell(x, y, z, 0.02, 0.768, 0.045, 0.036, 0.016, 0.034), 0.05); // 앞머리 볼륨
      d += 0.0006 * Math.sin(Math.atan2(x, 0.8 - y) * 16) * gs(z, -0.06, 0.07);
      var t = 9, s = 1 / 1.2, sway = 0.014 * Math.sin((0.75 - y) * 8);
      for (var i = 0; i < PT.length - 1; i++) { var a = PT[i], c = PT[i + 1]; t = Math.min(t, cap((x - sway) * s, y, z, [0, a[0], a[1]], [0, c[0], c[1]], a[2], c[2])); }
      if (y < 0.75) t += 0.0011 * Math.sin(Math.atan2(x - sway, z + 0.185) * 10 + y * 3) * smooth(0.4, 0.5, y);
      var band = ell(x, y, z, 0, 0.751, -0.124, 0.027, 0.027, 0.011);
      return su(su(d, t, 0.014), band, 0.004);
    }
    // 표면 만들기 (surface nets): 표면 근처 덩어리만 계산한다
    function net(f, lo, hi, g, keep) {
      var nx = Math.ceil((hi[0] - lo[0]) / g) + 1, ny = Math.ceil((hi[1] - lo[1]) / g) + 1, nz = Math.ceil((hi[2] - lo[2]) / g) + 1, V = new Float32Array(nx * ny * nz).fill(9), id = new Int32Array(nx * ny * nz).fill(-1), C = 6, act = [], at = function (i, j, k) { return i + nx * (j + ny * k); }, hd = C * g * 0.87;
      for (var k = 0; k < nz - 1; k += C) for (var j = 0; j < ny - 1; j += C) for (var i = 0; i < nx - 1; i += C) {
        var cx = lo[0] + (i + C / 2) * g, cy = lo[1] + (j + C / 2) * g, cz = lo[2] + (k + C / 2) * g; if (Math.abs(f(cx, cy, cz)) > hd * 1.7 + 0.012) continue; act.push([i, j, k]);
        for (var c = k; c <= Math.min(nz - 1, k + C); c++) for (var b = j; b <= Math.min(ny - 1, j + C); b++) for (var a = i; a <= Math.min(nx - 1, i + C); a++) { var q = at(a, b, c); if (V[q] === 9) V[q] = f(lo[0] + a * g, lo[1] + b * g, lo[2] + c * g); }
      }
      var pos = [], idx = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], cells = [];
      act.forEach(function (A) {
        for (var c = A[2]; c < Math.min(nz - 1, A[2] + C); c++) for (var b = A[1]; b < Math.min(ny - 1, A[1] + C); b++) for (var a = A[0]; a < Math.min(nx - 1, A[0] + C); a++) {
          var q = at(a, b, c), v = [V[q], V[q + 1], V[q + nx], V[q + nx + 1], V[q + nx * ny], V[q + nx * ny + 1], V[q + nx * ny + nx], V[q + nx * ny + nx + 1]], s = 0, bad = false;
          for (var m = 0; m < 8; m++) { if (v[m] === 9) bad = true; if (v[m] < 0) s++; } if (bad || s === 0 || s === 8) continue;
          var X = lo[0] + a * g, Y = lo[1] + b * g, Z = lo[2] + c * g; if (keep && !keep(X + g / 2, Y + g / 2, Z + g / 2)) continue;
          var sx = 0, sy = 0, sz = 0, n = 0; E.forEach(function (e) { var p = v[e[0]], r = v[e[1]]; if ((p < 0) !== (r < 0)) { var t = p / (p - r); sx += (e[0] & 1) + ((e[1] & 1) - (e[0] & 1)) * t; sy += ((e[0] >> 1) & 1) + (((e[1] >> 1) & 1) - ((e[0] >> 1) & 1)) * t; sz += ((e[0] >> 2) & 1) + (((e[1] >> 2) & 1) - ((e[0] >> 2) & 1)) * t; n++; } });
          id[q] = pos.length / 3; pos.push(X + sx / n * g, Y + sy / n * g, Z + sz / n * g); cells.push([a, b, c]);
        }
      });
      var quad = function (a, b, c, d, flip) { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c); };
      cells.forEach(function (c) { var a = c[0], b = c[1], k = c[2], q = at(a, b, k), v = V[q] < 0;
        if (b > 0 && k > 0 && v !== V[q + 1] < 0) quad(id[q], id[q - nx], id[q - nx - nx * ny], id[q - nx * ny], v);
        if (a > 0 && k > 0 && v !== V[q + nx] < 0) quad(id[q], id[q - nx * ny], id[q - 1 - nx * ny], id[q - 1], v);
        if (a > 0 && b > 0 && v !== V[q + nx * ny] < 0) quad(id[q], id[q - 1], id[q - 1 - nx], id[q - nx], v); });
      return { pos: pos, idx: idx };
    }
    function grad(f, x, y, z, e) { return [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]; }
    function upload(N, f, eps, weigh) {
      var n = N.pos.length / 3, d = new Float32Array(n * 15);
      for (var i = 0; i < n; i++) {
        var x = N.pos[i * 3], y = N.pos[i * 3 + 1], z = N.pos[i * 3 + 2], gr;
        for (var r = 0; r < 2; r++) { gr = grad(f, x, y, z, eps); var L2 = (gr[0] * gr[0] + gr[1] * gr[1] + gr[2] * gr[2]) / (4 * eps * eps) || 1, v = f(x, y, z) / L2 / (2 * eps); v = Math.max(-0.5, Math.min(0.5, v)); var lim = function (u) { return Math.max(-0.004, Math.min(0.004, u)); }; x -= lim(gr[0] * v); y -= lim(gr[1] * v); z -= lim(gr[2] * v); }
        gr = norm(grad(f, x, y, z, eps)); var w = weigh(x, y, z);
        d.set([x, y, z, gr[0], gr[1], gr[2], w.b[0], w.b[1], w.b[2], w.b[3], w.w[0], w.w[1], w.w[2], w.w[3], w.s], i * 15);
      }
      var va = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(N.idx), gl.STATIC_DRAW);
      [[0, 3, 0], [1, 3, 12], [2, 4, 24], [3, 4, 40], [4, 1, 56]].forEach(function (a) { gl.enableVertexAttribArray(a[0]); gl.vertexAttribPointer(a[0], a[1], gl.FLOAT, false, 60, a[2]); });
      return { va: va, n: N.idx.length, skin: true, count: n };
    }
    var SY = [0.0, 0.14, 0.27, 0.4, 0.56];
    function weigh(x, y, z) {
      field(x, y, z); var L = x < 0 ? 0 : 1, W = [], yy = y - O[1], m = Math.min(P.t, P.th, P.sn, P.ft, P.ua, P.fa, P.hn), w = function (d, k) { return Math.exp(-(d - m) / k); }, t = w(P.t, 0.016);
      for (var i = 0; i < BN; i++) W.push(0);
      var k = 0; while (k < 3 && yy > SY[k + 1]) k++; var f = Math.max(0, Math.min(1, (yy - SY[k]) / (SY[k + 1] - SY[k]))); f = f * f * (3 - 2 * f); W[k] = t * (1 - f); W[k + 1] = t * f;
      W[5 + L] = w(P.th, 0.016); W[7 + L] = w(P.sn, 0.014); W[9 + L] = w(P.ft, 0.01); W[11 + L] = w(P.ua, 0.016); W[13 + L] = w(P.fa, 0.012); W[15 + L] = w(P.hn, 0.008);
      var o = W.map(function (v, i) { return [v, i]; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, 4), s = 0; o.forEach(function (v) { s += v[0]; });
      return { b: o.map(function (v) { return v[1]; }), w: o.map(function (v) { return v[0] / s; }), s: (W[4] + W[9 + L] + W[15 + L]) / s };
    }
    var hi = function (x, y, z) { if (y - O[1] > 0.5) return y - O[1] - 0.53; if (y < 0.2) return 0.095 - y; var q = loc(IR[16], Math.abs(x), y, z); return q[1] > -0.08 && Math.abs(q[0]) < 0.09 && Math.abs(q[2]) < 0.08 ? q[1] + 0.005 : -1; };
    var wh = function (x, y, z) { var f = z < -0.1 ? 1 - smooth(0.42, 0.68, y - O[1]) : 0; return { b: [4, 3, 0, 0], w: [1 - f * 0.75, f * 0.75, 0, 0], s: 0 }; };
    var box = [[-0.56, -0.02, -0.24], [0.56, 1.34, 0.64]], g0 = 0.0085, g1 = 0.0048;
    BP = { rest: R, inv: IR, body: [] };
    BP.body.push(upload(net(field, box[0], box[1], g0, function (x, y, z) { return hi(x, y, z) < g0; }), field, 0.003, weigh));
    BP.body.push(upload(net(field, [-0.1, 1.02, -0.13], [0.1, 1.34, 0.14], g1 * 0.85, function (x, y, z) { return hi(x, y, z) > -g0; }), field, 0.0015, weigh));
    [-1, 1].forEach(function (s) {
      var h = R[s < 0 ? 15 : 16], c = [h[12], h[13], h[14]], a = [c[0] - 0.09, c[1] - 0.09, c[2] - 0.06], b = [c[0] + 0.09, c[1] + 0.07, c[2] + 0.21]; BP.body.push(upload(net(field, a, b, g1, function (x, y, z) { return hi(x, y, z) > -g0; }), field, 0.0012, weigh));
      var t = R[s < 0 ? 9 : 10], m = [t[12] + t[4] * 0.12, 0, t[14] + t[6] * 0.12]; BP.body.push(upload(net(field, [m[0] - 0.17, -0.02, m[2] - 0.19], [m[0] + 0.17, 0.13, m[2] + 0.19], g1 * 1.1, function (x, y, z) { return hi(x, y, z) > -g0; }), field, 0.0012, weigh));
    });
    BP.hair = upload(net(hair, [-0.11, 0.87, -0.265], [0.11, 1.34, 0.13], g1, null), hair, 0.0015, wh);
    BP.stat = BP.body.concat([BP.hair]).map(function (m) { return m.count; });
  }
  function restCaps() { return pose({ k: 'L0', L0: 0, R0: 0, R1: 0, R2: 0, rest: 1 }); }

  var still = {};
  function pose(p) {
    var O = S.seatType === 'small' ? add([0, 0.35 + 0.1 * p.L0, -0.03], rot(p, 1)([0, 0.165, 0.03])) : [0, 0.515 + 0.1 * p.L0 + (S.seatType === 'fixed' ? 0.028 * Math.abs(p.R1) + 0.016 * Math.abs(p.R2) : 0), 0], kOf = function (y) { return 1 - 0.5 * smooth(0.03, 0.42, y) - 0.3 * smooth(0.5, 0.62, y); };
    var spine = [], P = O.slice();
    for (var y = 0; y <= 0.66; y += 0.01) { spine.push(P); P = add(P, rot(p, kOf(y))([0, 0.01, 0])); }
    var at = function (y) { if (y <= 0) return add(O, rot(p, 1)([0, y, 0])); var i = Math.min(spine.length - 2, Math.floor(y / 0.01)); return mix(spine[i], spine[i + 1], y / 0.01 - i); };
    var B = rot(p, 1), D = [], body = S.body, joint = S.joint || S.body, put = function (m, M, c) { D.push([m, M, c || body]); };
    var caps = []; if (S.real) put = function (m, M) { caps.push([m, M]); };
    var bl = function (P, r, c) { put(G.b, rframe(P, I, [r, r, r]), c || joint); };
    if (S.real) caps.spine = [rframe(O, B)].concat([0.14, 0.27, 0.4].map(function (y) { return rframe(at(y), rot(p, kOf(y))); })); else if (S.still && still[S.still]) put(still[S.still], rframe([0, 0, 0], I)); else if (torsoMesh) {
      var pts = []; TR.forEach(function (r) { var R = rot(p, kOf(r[0])), C = at(r[0]); pts = pts.concat(ringPts([0, r[1], r[2], r[3], r[0]], function (v) { return add(C, R(v)); })); });
      if (S.still) put(still[S.still] = mesh(pts, TN), rframe([0, 0, 0], I)); else { gl.bindBuffer(gl.ARRAY_BUFFER, torsoMesh.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts(pts, TN)); put(torsoMesh, rframe([0, 0, 0], I)); }
    } else {
      put(G.pelvis, rframe(O, B)); put(G.b, rframe(at(0.128), rot(p, 0.8), [0.08, 0.075, 0.06]), joint);
      put(G.chest, rframe(at(0.165), rot(p, 0.62))); put(G.neck, rframe(at(0.455), rot(p, 0.4)), joint);
    }
    var HR = rot(p, 0.22), HO = at(0.592); put(G.head, rframe(HO, HR));
    var hc = S.hair || joint; put(G.hair, rframe(HO, HR), hc); put(G.b, rframe(add(HO, HR([0, 0.15, -0.118])), HR, [0.044, 0.04, 0.038]), hc);
    [-1, 1].forEach(function (s) {
      var hip = add(O, B([0.092 * s, -0.005, 0.015])), toe = [(0.092 + SX * 0.571) * s, 0, 0.015 + SZ * 0.571], lift = 0.5 * smooth(-0.6, 1, p.L0) + 0.22 * Math.max(0, -p.R2) + 0.22 * Math.max(0, -s * p.R1), fs = Math.sin(lift), fc = Math.cos(lift), fa = -0.186 * fc + 0.08 * fs, leg = ik(hip, [toe[0] + SX * s * fa, 0.186 * fs + 0.08 * fc, toe[2] + SZ * fa], LEN.thigh, LEN.shin, [SX * s, 0.75, SZ]), kn = leg.k, an = leg.e;
      put(G.thigh, frame(hip, sub(kn, hip), [0, 1, 0.2])); put(G.shin, frame(kn, sub(an, kn), [0, 0.2, 1]));
      put(G.footB, frame([toe[0] - SX * s * 0.241 * fc, 0.241 * fs, toe[2] - SZ * 0.241 * fc], [SX * s * fc, -fs, SZ * fc], [0, 1, 0]));
      var sh = add(at(0.408), rot(p, kOf(0.408))([(S.real ? 0.15 : 0.158) * s, 0, -0.012])), tgt = add(mix(hip, kn, 0.5), [0.012 * s, 0.1, 0]), arm = ik(sh, tgt, LEN.upper, LEN.fore, [0.55 * s, -0.1, -1]);
      put(G.upper, frame(sh, sub(arm.k, sh), [0, 0, 1])); put(G.fore, frame(arm.k, sub(arm.e, arm.k), [0, 1, 0.3]));
      var hd = norm(add(norm(sub(kn, hip)), [-0.12 * s, -0.16, 0])); put(G.hand, frame(arm.e, hd, [0, 1, 0]));
      put(G.thumb, frame(add(arm.e, add(mul(hd, 0.03), [-0.026 * s, -0.004, 0])), add(hd, [-0.55 * s, -0.1, 0]), [0, 1, 0]));
      if (S.seg) { bl(hip, 0.07); bl(kn, 0.043); bl(an, 0.028); bl(sh, 0.04); bl(arm.k, 0.029); bl(arm.e, 0.019); }
    });
    if (S.real) {
      caps.spine.push(rframe(HO, HR)); if (p.rest) return caps; if (!BP) bodyInit();
      var f = function (g) { return caps.filter(function (c) { return c[0] === g; }).map(function (c) { return c[1]; }); }, Ms = caps.spine.slice(); [G.thigh, G.shin, G.footB, G.upper, G.fore, G.hand].forEach(function (g) { Ms = Ms.concat(f(g)); });
      var mats = []; Ms.forEach(function (M, i) { mats = mats.concat(mm(M, BP.inv[i])); }); mats = new Float32Array(mats);
      BP.body.forEach(function (m) { m.mats = mats; D.push([m, rframe([0, 0, 0], I), body]); }); BP.hair.mats = mats; D.push([BP.hair, rframe([0, 0, 0], I), S.hair || body]);
    }
    return D.concat(seatOf(p, O, B));
  }
  // ── 카메라 ──
  var cam = null, lastT = 0, AX = { L0: hex('#8B7CFF'), R0: hex('#3DDC84'), R1: hex('#4AA3FF'), R2: hex('#FFB020'), ALL: hex('#C9C0FF'), AUTO: hex('#3DDC84') };
  function vp(E, T) {
    var z = norm(sub(E, T)), x = norm(cross([0, 1, 0], z)), y = cross(z, x), as = cv.width / cv.height, f = 1 / Math.tan(0.27), n = 0.1, r = 20;
    var V = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, E), -dot(y, E), -dot(z, E), 1], Pm = [f / as, 0, 0, 0, 0, f, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0], o = [];
    for (var c = 0; c < 4; c++) for (var q = 0; q < 4; q++) { var v = 0; for (var k = 0; k < 4; k++) v += Pm[k * 4 + q] * V[c * 4 + k]; o.push(v); }
    return o;
  }
  var body = { K: S.K, C: hex(S.C) }; S.body = body; if (S.hC) S.hair = { K: S.hK || S.K, C: hex(S.hC) }; if (S.jC) S.joint = { K: S.jK, C: hex(S.jC) }; S.seat = { K: S.sK || 1, C: hex(S.sC || '#2A2838') };
  var accent = S.A ? hex(S.A) : [1, 1, 1];
  gl.enable(gl.DEPTH_TEST);
  var cams = {}, lastVP = null;
  function draw(t, view) {
    var fx = view && view.az != null ? view : null, cy = view === 'cyl', cs = cams[cy ? 'c' : 'm'] || (cams[cy ? 'c' : 'm'] = { cam: null, t: 0 }); cam = cs.cam; lastT = cs.t;
    var p = sim(t), az = PH[p.i][1] + (p.i > 3 ? Math.sin(t * 0.4) * 0.3 : 0), el = EL[p.k];
    if (!cam) cam = [az, el]; var dt = Math.max(0, Math.min(0.5, t - lastT)), q = 1 - Math.exp(-dt * 4); cs.cam = cam; cs.t = t; cam[0] += (az - cam[0]) * q; cam[1] += (el - cam[1]) * q;
    var T = cy ? [0, 0.42, 0] : [0, 0.64, 0.12], d = cy ? 2.8 : 3.12, E = [T[0] + Math.sin(cam[0]) * Math.cos(cam[1]) * d, T[1] + Math.sin(cam[1]) * d, T[2] + Math.cos(cam[0]) * Math.cos(cam[1]) * d];
    if (fx) { p = { k: 'L0', i: 0, L0: 0, R0: 0, R1: 0, R2: 0 }; cam = [fx.az, fx.el]; T = fx.T; d = fx.d; E = [T[0] + Math.sin(cam[0]) * Math.cos(cam[1]) * d, T[1] + Math.sin(cam[1]) * d, T[2] + Math.cos(cam[0]) * Math.cos(cam[1]) * d]; }
    var sd = [Math.cos(cam[0]), 0, -Math.sin(cam[0])], fw = [Math.sin(cam[0]), 0, Math.cos(cam[0])];
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    lastVP = vp(E, T); gl.uniformMatrix4fv(U.VP, false, lastVP); gl.uniform3fv(U.E, E); gl.uniform1f(U.T, t);
    gl.uniform3fv(U.KL, norm(add(add(mul(sd, -0.65), mul(fw, 0.75)), [0, 0.95, 0]))); gl.uniform3fv(U.SD, norm(add(sd, mul(fw, -0.25))));
    var one = function (m, M, c, A) { gl.bindVertexArray(m.va); gl.uniform1i(U.SK, m.skin ? 1 : 0); if (m.skin) gl.uniformMatrix4fv(U.BM, false, m.mats); gl.uniformMatrix4fv(U.M, false, M); gl.uniform3fv(U.C, c.C); gl.uniform3fv(U.A, A); gl.uniform1i(U.K, c.K); gl.drawElements(gl.TRIANGLES, m.n, m.skin ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0); };
    var D = cy ? cylinder(p) : pose(p), ax = AX[p.k];
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); one(G.floor, rframe([0, 0, 0.1], I), { K: 0, C: [0, 0, 0] }, ax); gl.depthMask(true); gl.disable(gl.BLEND);
    D.forEach(function (o) { if (o[3] && o[3] !== 4) one(o[0], o[1], o[2], o[3] === 3 ? o[4] : o[3] === 2 ? ax : accent); });
    var L = D.filter(function (o) { return !o[3]; }), all = function () { L.forEach(function (o) { one(o[0], o[1], o[2], accent); }); };
    if (S.K === 4) { gl.colorMask(false, false, false, false); all(); gl.colorMask(true, true, true, true); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); all(); gl.disable(gl.BLEND); gl.depthFunc(gl.LESS); }
    else all();
    if (cy) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); D.forEach(function (o) { if (o[3] === 4) one(o[0], o[1], o[2], o[4]); }); gl.depthMask(true); gl.disable(gl.BLEND); }
    return p;
  }
  return { body: function () { return BP; }, look: function (b, key, c) { S.bust = b; S.still = key; body = S.body = { K: c.K, C: hex(c.C) }; S.hair = { K: c.hK || c.K, C: hex(c.hC) }; accent = c.A ? hex(c.A) : [1, 1, 1]; }, draw: draw, sim: sim, ik: ik, pose: pose, project: function (v) { var m = lastVP, q = [0, 1, 3].map(function (r) { return m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r]; }); return [q[0] / q[2] * 0.5 + 0.5, 0.5 - q[1] / q[2] * 0.5]; }, lost: function () { return gl.isContextLost(); } };
}
