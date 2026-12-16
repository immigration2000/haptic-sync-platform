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
/*__ENGINE__*/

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
      var g = c.getContext('2d'), W = c.width, H = c.height, u = Math.min(W / 760, H / 300); g.clearRect(0, 0, W, H);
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
      var g = c.getContext('2d'), W = c.width, H = c.height, u = Math.min(W / 760, H / 300); g.clearRect(0, 0, W, H);
      var SPAN = 6, x0 = 16 * u, lw = W * 0.55, y00 = 46 * u, lh = (H - y00 - 14 * u) / 4;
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
