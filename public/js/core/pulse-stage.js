/**
 * PULSE 시연 화면 — 기기로 나가는 T-Code 를 그대로 받아 그리는 4분할 그림.
 *   좌상 마네킹 · 우상 원통(정밀 보기) · 좌하 축별 위치 막대 · 우하 파형과 회전
 *
 * 기기에 명령을 보내지 않는다. 화면이 feed(line) 로 넣어 준 줄만 그린다 — 전송·안전 규칙은
 * 호출하는 쪽(시연 페이지 + pulse-axis-core)의 책임이다.
 *
 *   var stage = PulseStage.create({ man, cyl, bar, wave }, { onView: function (k) {} });   // canvas 4개
 *   stage.feed('L0500I0100 R050I60');   // 위치 줄
 *   stage.feed('L0AUTOI1100');          // AUTO 줄 — 실제 기기 움직임을 알 수 없어 '비슷한' 움직임으로 그린다
 *   stage.setView('R0' | 'ALL' | null); // 시점 고정. null = 움직이는 축을 보고 자동으로
 *   stage.frame(performance.now());     // 매 프레임
 *
 * 그림은 WebGL2 하나로 두 칸을 그려 복사한다(브라우저의 WebGL 개수 제한 때문). 이미지·외부 라이브러리 없음.
 */
(function (root) {
  'use strict';

  var AXES = ['L0', 'R0', 'R1', 'R2'];
  var COLOR = { L0: '#8B7CFF', R0: '#3DDC84', R1: '#4AA3FF', R2: '#FFB020', ALL: '#C9C0FF', AUTO: '#3DDC84' };
  var NAME = { L0: '왕복', R0: '회전', R1: '좌우', R2: '앞뒤' };
  // 마네킹 모양·색 (길이 단위 m). bust 는 물방울형: 돌출 5.6cm · 중심 간격 13.2cm
  var STYLE = {
    K: 9, C: '#FF3D7F', hC: '#FF3D7F', A: '#7A5CFF', sK: 6, sC: '#FF3D7F', cu: '#4a1838', me: '#c9b8ff', ns: 60, tn: 100,
    bust: { amp: 0.056, cx: 0.066, cy: 0.288, ri: 0.062, ro: 0.066, up: 0.12, dn: 0.052, pu: 1.35, pd: 0.65, sag: 0.01, out: 0.003 },
  };

  // ── 시연 시나리오 (장면 순서와 축별 움직임) ─────────────────────────
  var SCENES = [
    { k: 'L0', title: 'L0 왕복', desc: '위아래로 움직입니다' },
    { k: 'R0', title: 'R0 회전', desc: '제자리에서 돕니다' },
    { k: 'R1', title: 'R1 좌우', desc: '옆으로 기울어집니다' },
    { k: 'R2', title: 'R2 앞뒤', desc: '앞뒤로 기울어집니다' },
    { k: 'ALL', title: '4축 동시', desc: '스크립트가 모든 방향을 함께 움직입니다' },
    { k: 'AUTO', title: 'AUTO', desc: '스크립트가 없는 축을 기기가 스스로 움직입니다 (화면의 움직임은 예시)' },
  ];
  // 초당 라디안. 최고 속도 = 0.48×3.6 ≈ 1.73/s — 기기 한계(2.0/s, axis_sender) 아래로 둔다. 올릴 때 주의.
  var SPEED = { one: { L0: 3.6, R0: 2.4, R1: 2.4, R2: 2.6 }, all: { L0: 3.6, R0: 1.9, R1: 1.5, R2: 2.2 } };
  /** 장면 k 의 u초 시점 축 위치(0~1). dur 을 주면 끝에서 가운데로 돌아온다 */
  function scenePos(k, u, dur) {
    if (k === 'AUTO' || u < 0) return {};
    var e = Math.min(1, u / 0.8), o = {};
    if (dur) e = Math.max(0, Math.min(e, (dur - u) / 0.8));
    (k === 'ALL' ? AXES : [k]).forEach(function (a) { o[a] = 0.5 + 0.48 * e * Math.sin(u * SPEED[k === 'ALL' ? 'all' : 'one'][a]); });
    return o;
  }

  // ── 3D 그리기 (재질 K: 0 바닥빛 1 무광 3 검은유광 4 유리 6 네온 7 발광 8 금속 9 네온+굴곡) ──
  function makeEngine(cv, S) {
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
      'vec3 v=normalize(E-W);vec3 n=normalize(N);if(dot(n,v)<0.)n=-n;' +
      'float nv=max(dot(n,v),0.);float f=pow(1.-nv,3.);float w=.5+.5*dot(n,KL);w*=w;float sky=.5+.5*n.y;vec3 hv=normalize(KL+v);vec3 c;' +
      'if(K==1){float back=pow(1.-nv,2.)*smoothstep(-.1,.8,dot(n,SD));c=C*(w*1.05+sky*.16+.05)+vec3(.10)*pow(max(dot(n,hv),0.),22.)+back*vec3(.45,.36,.75);}' +
      'else if(K==3){vec3 r=reflect(-v,n);c=C*(w*.8+.10)+env(r)*mix(.34,1.,f)+f*vec3(.10,.08,.07);}' +
      'else if(K==8){vec3 r=reflect(-v,n);c=C*(w*.35+.08)+env(r)*C*1.5+f*C*.3;}' +
      'else if(K==4){float e=pow(1.-nv,1.7);float sc=.86+.14*sin(W.y*420.-T*6.);vec3 g=mix(C,A,smoothstep(.2,1.2,W.y));vec3 k=pow(g,vec3(1./2.2))*(.22+1.5*e)*sc;o=vec4(k,.30+.45*e);return;}' +
      'else if(K==6){float e=pow(1.-nv,2.4);float l=smoothstep(-.25,.75,dot(n,SD)),q=smoothstep(-.25,.75,dot(n,-SD));c=vec3(.006,.005,.010)+w*vec3(.012,.010,.02)+e*l*C*2.6+e*q*A*2.6;}' +
      'else if(K==9){float e=pow(1.-nv,2.4);float l=smoothstep(-.25,.75,dot(n,SD)),q=smoothstep(-.25,.75,dot(n,-SD));c=vec3(.008,.006,.014)+w*w*vec3(.085,.05,.16)+pow(max(dot(n,hv),0.),18.)*vec3(.16,.09,.26)+e*l*C*2.6+e*q*A*2.6;}' +
      'else{o=vec4(pow(A,vec3(1./2.2)),1.);return;}' +
      'c=c/(1.+.18*c);o=vec4(pow(c,vec3(1./2.2)),1.);}';
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
    var pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(pr, 0, 'p'); gl.bindAttribLocation(pr, 1, 'n'); gl.linkProgram(pr); gl.useProgram(pr);
    var U = {}; ['VP', 'M', 'E', 'C', 'A', 'KL', 'SD', 'K', 'T'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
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
        if (r[4] != null && sn > 0 && b) { var cc = b.c || (b.c = {}), ck = r[4] + '_' + j, cv2 = cc[ck] || (cc[ck] = [Math.min(1, sn * 1.8) * bustH(x, r[4]), Math.min(1, sn * 1.8) * bodyD(x, r[4])]), h = cv2[0]; z += b.amp * h + cv2[1]; y -= (b.sag || 0) * h; x += (x < 0 ? -1 : 1) * (b.out || 0) * h; }
        o.push(F([x, y, z]));
      }
      return o;
    }
    function loft(R, n, by) { n = S.nr ? Math.min(S.nr, n) : n; var q = [], rs = resample(R, n); rs.forEach(function (r) { if (by != null) r[4] = r[0] + by; q = q.concat(ringPts(r, function (v) { return v; })); }); return mesh(q, n); }
    function ball(r) { var R = []; for (var i = 0; i <= 10; i++) { var a = i / 10 * Math.PI; R.push([-r * Math.cos(a), Math.max(0.002, r * Math.sin(a))]); } return loft(R, 20); }
    function disc(r, h) { return loft([[-h, 0.004], [-h, r * 0.9], [-h * 0.7, r * 0.985], [0, r], [h * 0.7, r * 0.985], [h, r * 0.9], [h, 0.004]], 34); }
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
      G.thigh = loft([[-0.085, 0.015], [-0.075, 0.048], [-0.04, 0.078], [0, 0.088], [0.06, 0.09], [0.14, 0.081], [0.22, 0.067], [0.3, 0.054], [0.36, 0.048], [0.4, 0.044], [0.428, 0.03], [0.438, 0.004]], 38);
      G.shin = loft([[-0.044, 0.006], [-0.033, 0.03], [0, 0.045], [0.045, 0.044, 0.045, -0.004], [0.1, 0.046, 0.051, -0.012], [0.155, 0.043, 0.047, -0.012], [0.23, 0.033, 0.036, -0.005], [0.31, 0.027, 0.029], [0.37, 0.026, 0.028], [0.402, 0.022], [0.414, 0.004]], 34);
      G.upper = loft([[-0.046, 0.006], [-0.036, 0.028], [-0.01, 0.042], [0.03, 0.043], [0.09, 0.039], [0.16, 0.035], [0.23, 0.030], [0.28, 0.029], [0.305, 0.022], [0.317, 0.004]], 30);
      G.fore = loft([[-0.03, 0.005], [-0.02, 0.021], [0, 0.030], [0.045, 0.034, 0.033], [0.1, 0.030, 0.029], [0.165, 0.024, 0.022], [0.22, 0.019, 0.016], [0.248, 0.017, 0.015], [0.262, 0.004]], 28);
    var torsoMesh = mesh(new Array(TN * NS).fill([0, 0, 0]), TN, true);

    // ── 자세 ──
    var AZ = { L0: 1.3, R0: 0.5, R1: 0, R2: 1.4, ALL: 0.7, AUTO: 0.7 }, EL = { L0: 0.12, R0: 0.82, R1: 0.3, R2: 0.12, ALL: 0.26, AUTO: 0.26 };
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

    // ── 의자: 막대는 똑바로 서 있고 방석만 몸을 따라 기운다 ──
    function solid(R) { var q = []; R.forEach(function (r) { q = q.concat(ringPts([r[0], r[1], r[1]], I)); }); return mesh(q, R.length); }
    function arc(Rd, r, a0, a1, n) { var q = []; for (var i = 0; i < n; i++) { var a = a0 + (a1 - a0) * i / (n - 1), c = Math.cos(a), s = Math.sin(a); for (var j = 0; j < NS; j++) { var f = j / NS * 6.28318, w = Rd + r * Math.cos(f); q.push([w * c, r * Math.sin(f), w * s]); } } return mesh(q, n); }
    function rodM(A, Bp, r) { var d = sub(Bp, A), l = Math.hypot(d[0], d[1], d[2]), F = frame(A, d, Math.abs(d[2]) > l * 0.9 ? [0, 1, 0] : [0, 0, 1]); for (var i = 0; i < 3; i++) { F[i] *= r; F[4 + i] *= l; F[8 + i] *= r; } return F; }
    var HP = Math.PI / 2, RAD = Math.PI / 180;
    G.rod = solid([[0, 0.004], [0.001, 0.95], [0.012, 1], [0.988, 1], [0.999, 0.95], [1, 0.004]]);
    G.pad = loft([[-0.045, 0.004], [-0.045, 0.03], [-0.038, 0.07], [-0.022, 0.1], [-0.004, 0.108], [0.01, 0.1], [0.019, 0.075], [0.023, 0.04], [0.024, 0.004]], 34);
    G.pRing = torus(0.107, 0.006);
    G.sFoot = disc(0.19, 0.012);
    G.pGlow = torus(0.192, 0.007);
    function seatOf(p, B, loc) {
      var D = [], st = S.seat, cu = { K: 1, C: hex(S.cu) }, me = { K: 8, C: hex(S.me) };
      var put = function (m, M, c) { D.push([m, M, c || st, 1]); }, glow = function (m, M) { D.push([m, M, { K: 7, C: [1, 1, 1] }, 2]); };
      var rod = function (A, Q, r, c) { put(G.rod, rodM(A, Q, r), c); }, dot3 = function (P, r, c) { put(G.b, rframe(P, I, [r, r, r]), c); };
      var sp = loc([0, -0.12, -0.03]), jn = [0, 0.35 + 0.1 * p.L0, -0.03]; put(G.pad, rframe(sp, B), cu); glow(G.pRing, rframe(loc([0, -0.126, -0.03]), B));
      rod([0, 0.02, -0.03], [0, 0.225, -0.03], 0.032, st); rod([0, 0.2, -0.03], jn, 0.022, me); dot3(jn, 0.036, me); put(G.sFoot, rframe([0, 0.012, -0.03], I)); glow(G.pGlow, rframe([0, 0.012, -0.03], I));
      return D;
    }

    // ── 정밀 보기: 몸통을 원통으로 바꾸고, 가운데 기준 막대와 비교한다 ──
      G.tube = solid([-0.17, -0.12, -0.06, 0, 0.06, 0.12, 0.17].map(function (y) { return [y, 0.18]; }));
      G.rim = torus(0.18, 0.0085); G.hoop = torus(0.18, 0.003); G.ghost = torus(0.181, 0.0024); G.dialF = disc(0.36, 0.01); G.dialR = torus(0.362, 0.007); G.rodRing = torus(0.026, 0.004);
      G.cone = solid([[0, 0.004], [0.002, 0.04], [0.09, 0.003]]); G.tArc = arc(0.38, 0.0055, HP - 24 * RAD, HP + 24 * RAD, 24);
    function cylinder(p) {
      var D = [], C = [0, 0.5 + 0.15 * p.L0, 0], B = rot(p, 1), Ra = rot({ R0: p.R0, R1: 0, R2: 0 }, 1), ax = AX[p.k], dk = { K: 3, C: hex('#17141d') }, me = { K: 8, C: hex('#D5D9E2') }, gr = { K: 1, C: hex('#8a8a9c') };
      var on = function (k) { return p.on[k]; }, put = function (m, M, c) { D.push([m, M, c, 1]); }, lit = function (m, M, c) { D.push([m, M, { K: 7, C: [1, 1, 1] }, 3, c]); };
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

    function pose(p) {
      var O = add([0, 0.35 + 0.1 * p.L0, -0.03], rot(p, 1)([0, 0.165, 0.03])), kOf = function (y) { return 1 - 0.5 * smooth(0.03, 0.42, y) - 0.3 * smooth(0.5, 0.62, y); };
      var spine = [], P = O.slice();
      for (var y = 0; y <= 0.66; y += 0.01) { spine.push(P); P = add(P, rot(p, kOf(y))([0, 0.01, 0])); }
      var at = function (y) { if (y <= 0) return add(O, rot(p, 1)([0, y, 0])); var i = Math.min(spine.length - 2, Math.floor(y / 0.01)); return mix(spine[i], spine[i + 1], y / 0.01 - i); };
      var B = rot(p, 1), D = [], body = S.body, joint = S.joint || S.body, put = function (m, M, c) { D.push([m, M, c || body]); };
      var pts = []; TR.forEach(function (r) { var R = rot(p, kOf(r[0])), C = at(r[0]); pts = pts.concat(ringPts([0, r[1], r[2], r[3], r[0]], function (v) { return add(C, R(v)); })); });
      gl.bindBuffer(gl.ARRAY_BUFFER, torsoMesh.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts(pts, TN)); put(torsoMesh, rframe([0, 0, 0], I));
      var HR = rot(p, 0.22), HO = at(0.592); put(G.head, rframe(HO, HR));
      var hc = S.hair || joint; put(G.hair, rframe(HO, HR), hc); put(G.b, rframe(add(HO, HR([0, 0.15, -0.118])), HR, [0.044, 0.04, 0.038]), hc);
      [-1, 1].forEach(function (s) {
        var hip = add(O, B([0.092 * s, -0.005, 0.015])), toe = [(0.092 + SX * 0.571) * s, 0, 0.015 + SZ * 0.571], lift = 0.5 * smooth(-0.6, 1, p.L0) + 0.22 * Math.max(0, -p.R2) + 0.22 * Math.max(0, -s * p.R1), fs = Math.sin(lift), fc = Math.cos(lift), fa = -0.186 * fc + 0.08 * fs, leg = ik(hip, [toe[0] + SX * s * fa, 0.186 * fs + 0.08 * fc, toe[2] + SZ * fa], LEN.thigh, LEN.shin, [SX * s, 0.75, SZ]), kn = leg.k, an = leg.e;
        put(G.thigh, frame(hip, sub(kn, hip), [0, 1, 0.2])); put(G.shin, frame(kn, sub(an, kn), [0, 0.2, 1]));
        put(G.footB, frame([toe[0] - SX * s * 0.241 * fc, 0.241 * fs, toe[2] - SZ * 0.241 * fc], [SX * s * fc, -fs, SZ * fc], [0, 1, 0]));
        var sh = add(at(0.408), rot(p, kOf(0.408))([0.158 * s, 0, -0.012])), tgt = add(mix(hip, kn, 0.5), [0.012 * s, 0.1, 0]), arm = ik(sh, tgt, LEN.upper, LEN.fore, [0.55 * s, -0.1, -1]);
        put(G.upper, frame(sh, sub(arm.k, sh), [0, 0, 1])); put(G.fore, frame(arm.k, sub(arm.e, arm.k), [0, 1, 0.3]));
        var hd = norm(add(norm(sub(kn, hip)), [-0.12 * s, -0.16, 0])); put(G.hand, frame(arm.e, hd, [0, 1, 0]));
        put(G.thumb, frame(add(arm.e, add(mul(hd, 0.03), [-0.026 * s, -0.004, 0])), add(hd, [-0.55 * s, -0.1, 0]), [0, 1, 0]));
      });
      return D.concat(seatOf(p, B, function (v) { return add(O, B(v)); }));
    }
    // ── 카메라 ──
    var AX = { L0: hex('#8B7CFF'), R0: hex('#3DDC84'), R1: hex('#4AA3FF'), R2: hex('#FFB020'), ALL: hex('#C9C0FF'), AUTO: hex('#3DDC84') };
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
    function draw(p, t, view) {
      var cy = view === 'cyl', cs = cams[view] || (cams[view] = { cam: null, t: 0 }), az = AZ[p.k] + (p.k === 'ALL' || p.k === 'AUTO' ? Math.sin(t * 0.4) * 0.3 : 0), el = EL[p.k], cam = cs.cam || (cs.cam = [az, el]);
      var dt = Math.max(0, Math.min(0.5, t - cs.t)), q = 1 - Math.exp(-dt * 4); cs.t = t; cam[0] += (az - cam[0]) * q; cam[1] += (el - cam[1]) * q;
      var T = cy ? [0, 0.42, 0] : [0, 0.64, 0.12], d = cy ? 2.8 : 3.12, E = [T[0] + Math.sin(cam[0]) * Math.cos(cam[1]) * d, T[1] + Math.sin(cam[1]) * d, T[2] + Math.cos(cam[0]) * Math.cos(cam[1]) * d];
      var sd = [Math.cos(cam[0]), 0, -Math.sin(cam[0])], fw = [Math.sin(cam[0]), 0, Math.cos(cam[0])];
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      lastVP = vp(E, T); gl.uniformMatrix4fv(U.VP, false, lastVP); gl.uniform3fv(U.E, E); gl.uniform1f(U.T, t);
      gl.uniform3fv(U.KL, norm(add(add(mul(sd, -0.65), mul(fw, 0.75)), [0, 0.95, 0]))); gl.uniform3fv(U.SD, norm(add(sd, mul(fw, -0.25))));
      var one = function (m, M, c, A) { gl.bindVertexArray(m.va); gl.uniformMatrix4fv(U.M, false, M); gl.uniform3fv(U.C, c.C); gl.uniform3fv(U.A, A); gl.uniform1i(U.K, c.K); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); };
      var D = cy ? cylinder(p) : pose(p), ax = AX[p.k];
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); one(G.floor, rframe([0, 0, 0.1], I), { K: 0, C: [0, 0, 0] }, ax); gl.depthMask(true); gl.disable(gl.BLEND);
      D.forEach(function (o) { if (o[3] && o[3] !== 4) one(o[0], o[1], o[2], o[3] === 3 ? o[4] : o[3] === 2 ? ax : accent); });
      D.forEach(function (o) { if (!o[3]) one(o[0], o[1], o[2], accent); });
      if (cy) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); D.forEach(function (o) { if (o[3] === 4) one(o[0], o[1], o[2], o[4]); }); gl.depthMask(true); gl.disable(gl.BLEND); }
    }
    return { draw: draw, project: function (v) { var m = lastVP, q = [0, 1, 3].map(function (r) { return m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r]; }); return [q[0] / q[2] * 0.5 + 0.5, 0.5 - q[1] / q[2] * 0.5]; }, lost: function () { return gl.isContextLost(); } };
  }

  // ── 화면 ────────────────────────────────────────────────────────────
  function create(els, opts) {
    opts = opts || {};
    var ax = {}, hist = [], forced = null, view = 'ALL', cand = null, candT = 0, last = null, t0 = null;
    AXES.forEach(function (a) { ax[a] = { v: 0, from: 0, to: 0, t: 0, dur: 1, auto: 0, moved: -1e9 }; });
    var now_ = function () { return performance.now(); };

    /** T-Code 한 줄. 위치 숫자는 소수점 아래 자리(L05=0.5), I 는 이동 시간(ms) */
    function feed(line, now) {
      now = now == null ? now_() : now;
      String(line || '').trim().split(/\s+/).forEach(function (tok) {
        var m = /^(L0|R0|R1|R2)AUTO[IA](\d+)$/.exec(tok), s;
        if (m) { s = ax[m[1]]; s.auto = Math.max(1, +m[2]); s.from = s.v; s.t = now; return; }
        m = /^(L0|R0|R1|R2)(\d+)(?:I(\d+))?$/.exec(tok);
        if (!m) return;
        s = ax[m[1]]; s.auto = 0; s.from = s.v; s.to = (parseFloat('0.' + m[2]) - 0.5) * 2; s.t = now; s.dur = Math.max(1, +(m[3] || 30));
      });
    }
    function step(now) {
      AXES.forEach(function (a, i) {
        var s = ax[a], v;
        if (s.auto) {
          var L = ax.L0, ramp = Math.min(1, (now - s.t) / 1000), base = L.auto ? Math.sin(Math.PI * (now - L.t) / L.auto + i * 0.9) : L.v;
          v = s.from * (1 - ramp) + ramp * (a === 'L0' ? 0.9 * Math.sin(Math.PI * (now - s.t) / s.auto) : s.auto / 99 * base);
        } else v = s.from + (s.to - s.from) * Math.min(1, (now - s.t) / s.dur);
        if (Math.abs(v - s.v) > 0.002) s.moved = now;
        s.v = v;
      });
    }
    function live(a, now) { return !!ax[a].auto || now - ax[a].moved < 1200; }
    function pick(now) {
      if (forced) { view = forced; return; }
      var act = AXES.filter(function (a) { return live(a, now); });
      var c = !act.length ? null : act.every(function (a) { return ax[a].auto; }) ? 'AUTO' : act.length === 1 ? act[0] : 'ALL';
      if (c !== cand) { cand = c; candT = now; }
      if (c && c !== view && now - candT > 700) view = c;      // 잠깐 스친 축으로 시점이 튀지 않게
    }

    var glc = null, eng = null, dead = false;
    function init() { glc = document.createElement('canvas'); glc.width = els.man.width; glc.height = els.man.height; try { eng = makeEngine(glc, Object.assign({}, STYLE)); } catch (e) { eng = null; if (root.console) console.warn('[PulseStage]', e); } if (!eng) dead = true; }
    function fit(c) { var r = Math.max(1.25, Math.min(2, root.devicePixelRatio || 1)), w = Math.max(2, Math.round(c.clientWidth * r)), h = Math.max(2, Math.round(c.clientHeight * r)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } }
    var FF = 'px Inter, Pretendard, "Noto Sans KR", system-ui, sans-serif';
    function paint(c, p, t, v) {
      var g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
      if (!eng) { var z = c.height / (c.clientHeight || c.height); g.fillStyle = '#9A9AAB'; g.font = 15 * z + FF; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('이 브라우저에서는 3D 화면을 쓸 수 없습니다', c.width / 2, c.height / 2); return; }
      if (glc.width !== c.width || glc.height !== c.height) { glc.width = c.width; glc.height = c.height; }
      eng.draw(p, t, v); g.drawImage(glc, 0, 0);
    }
    // 정밀 보기: 바닥 화살표 끝에 '정면' 글자
    function frontTag(c) {
      var g = c.getContext('2d'), z = c.height / (c.clientHeight || c.height), a = eng.project([0, 0.014, 0.36]), b = eng.project([0, 0.014, 0.54]), W = c.width, H = c.height;
      var dx = (b[0] - a[0]) * W, dy = (b[1] - a[1]) * H, l = Math.hypot(dx, dy) || 1, w = 58 * z, h = 30 * z;
      var x = b[0] * W + dx / l * (w / 2 + 8 * z), y = b[1] * H + dy / l * (h / 2 + 6 * z);
      x = Math.max(w / 2 + 6 * z, Math.min(W - w / 2 - 6 * z, x)); y = Math.max(h / 2 + 6 * z, Math.min(H - h / 2 - 6 * z, y));
      g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 8 * z); g.fill();
      g.fillStyle = '#0B0B10'; g.font = '700 ' + 17 * z + FF; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('정면', x, y + z);
    }
    function pos(r, k) { return Math.max(0, Math.min(1, 0.5 + 0.48 * r[k])); }
    // C1 막대 다이어그램
    function bars(c, r) {
      var g = c.getContext('2d'), W = c.width, H = c.height, u = Math.max(Math.min(W / 760, H / 300), 0.6 * H / (c.clientHeight || H)); g.clearRect(0, 0, W, H);
      var bw = Math.min(W * 0.17, 130 * u), gap = (W - 4 * bw) / 5, top = Math.max(84 * u, 72 * H / (c.clientHeight || H)), bot = H - 48 * u, h = bot - top;
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      AXES.forEach(function (k, j) {
        var o = r.on[k], x = gap + j * (bw + gap), v = pos(r, k), y = top + h * (1 - v), mid = top + h / 2;
        g.fillStyle = '#1C1C26'; g.beginPath(); g.roundRect(x, top, bw, h, 8 * u); g.fill();
        if (o) { g.globalAlpha = 0.28; g.fillStyle = COLOR[k]; g.fillRect(x, Math.min(y, mid), bw, Math.abs(y - mid)); g.globalAlpha = 1; }
        g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 1.5 * u; g.setLineDash([7 * u, 7 * u]); g.beginPath(); g.moveTo(x, mid); g.lineTo(x + bw, mid); g.stroke(); g.setLineDash([]);
        g.fillStyle = o ? COLOR[k] : '#4A4A5A'; if (o) { g.shadowColor = COLOR[k]; g.shadowBlur = 16 * u; } g.beginPath(); g.roundRect(x - 4 * u, y - 8 * u, bw + 8 * u, 16 * u, 6 * u); g.fill(); g.shadowBlur = 0;
        g.fillStyle = o ? '#F2F2F5' : '#8A8A9C'; g.font = '700 ' + 22 * u + FF; g.fillText(Math.round(v * 100) + '%', x + bw / 2, top - 14 * u);
        g.font = '700 ' + 19 * u + FF; g.fillStyle = o ? COLOR[k] : '#8A8A9C'; g.fillText(k + ' ' + NAME[k], x + bw / 2, bot + 32 * u);
      });
    }
    // C2 파형 + 회전 다이얼
    function wave(c, r, t) {
      var g = c.getContext('2d'), W = c.width, H = c.height, u = Math.max(Math.min(W / 760, H / 300), 0.6 * H / (c.clientHeight || H)); g.clearRect(0, 0, W, H);
      var SPAN = 6, x0 = 16 * u, lw = W * 0.55, y00 = Math.max(46 * u, 38 * H / (c.clientHeight || H)), lh = (H - y00 - 14 * u) / 4;
      g.textBaseline = 'alphabetic';
      AXES.forEach(function (k, j) {
        var o = r.on[k], y0 = y00 + j * lh, left = x0 + 92 * u, w = x0 + lw - left;
        g.fillStyle = j % 2 ? '#15151D' : '#1A1A24'; g.fillRect(x0, y0, lw, lh);
        g.textAlign = 'left'; g.fillStyle = o ? COLOR[k] : '#8A8A9C'; g.font = '700 ' + 18 * u + FF; g.fillText(k + ' ' + NAME[k], x0 + 12 * u, y0 + lh / 2 + 6 * u);
        g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1 * u; g.beginPath(); g.moveTo(left, y0 + lh / 2); g.lineTo(x0 + lw, y0 + lh / 2); g.stroke();
        g.strokeStyle = o ? COLOR[k] : '#4A4A5A'; g.lineWidth = (o ? 3 : 1.6) * u; g.lineJoin = 'round'; g.beginPath();
        hist.forEach(function (q, i) { var x = left + w * (1 - (t - q[0]) / SPAN), y = y0 + 6 * u + (1 - pos(q[1], k)) * (lh - 12 * u); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
        if (o) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x0 + lw, y0 + 6 * u + (1 - pos(r, k)) * (lh - 12 * u), 5 * u, 0, 6.2832); g.fill(); }
      });
      var rx = x0 + lw + 24 * u, rw = W - rx - 14 * u, cw = rw / 3, R = Math.min(cw * 0.42, H * 0.2), cy = y00 + (H - y00) * 0.42;
      ['R0', 'R1', 'R2'].forEach(function (k, j) {
        var o = r.on[k], cx = rx + cw * (j + 0.5), a = r[k] * (k === 'R0' ? 1.2 : 0.8), up = -Math.PI / 2;
        g.lineCap = 'round'; g.strokeStyle = '#2A2A38'; g.lineWidth = 7 * u; g.beginPath(); g.arc(cx, cy, R, 0, 6.2832); g.stroke();
        if (o) { g.strokeStyle = COLOR[k]; g.globalAlpha = 0.55; g.beginPath(); g.arc(cx, cy, R, Math.min(up, up + a), Math.max(up, up + a)); g.stroke(); g.globalAlpha = 1; }
        g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2 * u; g.beginPath(); g.moveTo(cx, cy - R + 8 * u); g.lineTo(cx, cy - R - 8 * u); g.stroke();
        g.strokeStyle = o ? COLOR[k] : '#4A4A5A'; g.lineWidth = 6 * u; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * R * 0.86, cy - Math.cos(a) * R * 0.86); g.stroke();
        g.fillStyle = o ? COLOR[k] : '#4A4A5A'; g.beginPath(); g.arc(cx, cy, 6 * u, 0, 6.2832); g.fill();
        g.textAlign = 'center'; g.fillStyle = o ? '#F2F2F5' : '#8A8A9C'; g.font = '600 ' + 17 * u + FF; g.fillText(k + ' ' + NAME[k], cx, cy + R + 34 * u);
      });
      if (r.k === 'AUTO') { g.fillStyle = '#3DDC84'; g.textAlign = 'right'; g.font = '700 ' + 18 * u + FF; g.fillText('● AUTO', W - 16 * u, 28 * u); }
    }
    return {
      feed: feed,
      setView: function (k) { forced = k || null; if (forced) view = forced; cand = null; },
      values: function () { var o = {}; AXES.forEach(function (a) { o[a] = ax[a].v; }); return o; },
      get view() { return view; },
      frame: function (now) {
        if (!els.man.clientWidth) return;
        if (t0 === null) t0 = now;
        [els.man, els.cyl, els.bar, els.wave].forEach(fit);
        if (!dead && (!glc || eng.lost())) init();
        step(now); pick(now);
        var t = (now - t0) / 1000, p = { k: view, on: {} };
        AXES.forEach(function (a) { p[a] = ax[a].v; p.on[a] = live(a, now) || forced === a || forced === 'ALL' || forced === 'AUTO'; });
        hist.push([t, p]); while (hist.length && t - hist[0][0] > 6) hist.shift();
        paint(els.man, p, t, 'man'); paint(els.cyl, p, t, 'cyl'); if (eng) frontTag(els.cyl);
        bars(els.bar, p); wave(els.wave, p, t);
        if (view !== last) { last = view; if (opts.onView) opts.onView(view); }
      },
    };
  }

  root.PulseStage = { create: create, SCENES: SCENES, scenePos: scenePos, AXES: AXES, COLOR: COLOR };
})(typeof self !== 'undefined' ? self : this);
