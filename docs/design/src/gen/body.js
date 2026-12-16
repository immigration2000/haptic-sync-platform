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
