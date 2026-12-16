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
