import re, sys
# 표준 인체 비율 (키 H = 2.2 단위 기준, 성인 인체 측정 평균 비율)
#   허벅지 0.245H=0.54 · 정강이 0.246H=0.54 · 발목 높이 0.039H=0.086
#   골반→어깨 0.288H=0.63 · 어깨 너비 0.259H(반폭 0.23 — 관절 기준) · 고관절 간격 반폭 0.11
#   위팔 0.186H=0.41 · 아래팔 0.146H=0.32 · 손 0.108H(그림은 0.12) · 머리 높이 0.13H → 반지름 0.14
RIG_OLD = "var lift = (p.L0 - 0.5) * 0.45, tw = (p.R0 - 0.5) * 0.9, rl = (p.R1 - 0.5) * 0.6, pt = (p.R2 - 0.5) * 0.6;\n    var O = [0, 1.05 + lift, 0];"
RIG_NEW = "var lift = (p.L0 - 0.5) * 0.3, tw = (p.R0 - 0.5) * 0.9, rl = (p.R1 - 0.5) * 0.6, pt = (p.R2 - 0.5) * 0.6;\n    var O = [0, 0.84 + lift, 0];   // 앉은 골반 높이 = 정강이 + 발목 + 방석 (표준 비율)"
CAM = '''  // 축마다 가장 잘 보이는 시점 — 장면이 바뀌면 카메라가 부드럽게 옮겨 간다
  view(r, t) {
    var V = {
      L0:  { yaw: 1.5,  pitch: -0.12, name: '옆에서 — 오르내림이 잘 보이는 방향' },
      R0:  { yaw: 0.5,  pitch: -0.95, name: '위에서 — 회전이 잘 보이는 방향' },
      R1:  { yaw: 0.0,  pitch: -0.12, name: '정면에서 — 좌우 기울기가 잘 보이는 방향' },
      R2:  { yaw: 1.5,  pitch: -0.12, name: '옆에서 — 앞뒤 기울기가 잘 보이는 방향' },
      ALL: { yaw: 0.75 + Math.sin(t * 0.25) * 0.35, pitch: -0.3, name: '대각선에서 — 4축 전체' },
      AUTO:{ yaw: 0.75 + Math.sin(t * 0.25) * 0.35, pitch: -0.3, name: '대각선에서 — AUTO' }
    }[r.k];
    var cur = this._view || { yaw: V.yaw, pitch: V.pitch };
    cur.yaw += (V.yaw - cur.yaw) * 0.06; cur.pitch += (V.pitch - cur.pitch) * 0.06;
    this._view = cur;
    return { yaw: cur.yaw, pitch: cur.pitch, name: V.name };
  }
'''
BODY_OLD_HIP = "var hipL = rg.T([-0.17, 0.08, 0]), hipR = rg.T([0.17, 0.08, 0]);"
BODY_NEW_HIP = "var hipL = rg.T([-0.11, 0, 0]), hipR = rg.T([0.11, 0, 0]);"
SUBS = [
    ("var chest = rg.T([0, 0.85, 0], 0.7), neck = rg.T([0, 1.08, 0], 0.6), head = rg.T([0, 1.32, 0], 0.5);",
     "var chest = rg.T([0, 0.45, 0], 0.7), neck = rg.T([0, 0.7, 0], 0.6), head = rg.T([0, 0.89, 0], 0.5);"),
    ("var chest = rg.T([0, 0.85, 0], 0.7), neck = rg.T([0, 1.08, 0], 0.6);",
     "var chest = rg.T([0, 0.45, 0], 0.7), neck = rg.T([0, 0.7, 0], 0.6);"),
    ("var head = rg.T([0, 1.32, 0], 0.5);", "var head = rg.T([0, 0.89, 0], 0.5);"),
    ("var shL = rg.T([-0.3, 0.95, 0], 0.7), shR = rg.T([0.3, 0.95, 0], 0.7);",
     "var shL = rg.T([-0.23, 0.6, 0], 0.7), shR = rg.T([0.23, 0.6, 0], 0.7);"),
    ("this.ik(hipL, [-0.24, 0.13, -0.62], 0.72, 0.62, [0, 0.4, -1]), lgR = this.ik(hipR, [0.24, 0.13, -0.62], 0.72, 0.62, [0, 0.4, -1]);",
     "this.ik(hipL, [-0.13, 0.206, -0.5], 0.54, 0.54, [0, 0.4, -1]), lgR = this.ik(hipR, [0.13, 0.206, -0.5], 0.54, 0.54, [0, 0.4, -1]);"),
    ("// 다리: 허벅지 0.72 · 정강이 0.62 고정, 발은 바닥 / 팔: 위팔 0.5 · 아래팔 0.52 고정, 손은 허벅지 위",
     "// 표준 비율 — 다리: 허벅지 0.54 · 정강이 0.54 (발목은 바닥 위 0.086) / 팔: 위팔 0.41 · 아래팔 0.32, 손은 허벅지 위"),
    ("return [H[0] + (K[0] - H[0]) * 0.3 + s * 0.04, H[1] + (K[1] - H[1]) * 0.3 + 0.09, H[2] + (K[2] - H[2]) * 0.3];",
     "return [H[0] + (K[0] - H[0]) * 0.5 + s * 0.03, H[1] + (K[1] - H[1]) * 0.5 + 0.08, H[2] + (K[2] - H[2]) * 0.5];"),
    ("this.ik(shL, hdLt, 0.5, 0.52, [-0.7, 0, 0.6]), amR = this.ik(shR, hdRt, 0.5, 0.52, [0.7, 0, 0.6]);",
     "this.ik(shL, hdLt, 0.41, 0.32, [-0.7, 0, 0.6]), amR = this.ik(shR, hdRt, 0.41, 0.32, [0.7, 0, 0.6]);"),
    ("var elL = amL.k, hdL = amL.e, elR = amR.k, hdR = amR.e;",
     "var elL = amL.k, hdL = amL.e, elR = amR.k, hdR = amR.e;\n    var toe = function (F) { return [F[0], F[1] - 0.07, F[2] - 0.17]; }, fingers = function (Hd, K) { var dx = K[0] - Hd[0], dy = K[1] - Hd[1], dz = K[2] - Hd[2], l = Math.hypot(dx, dy, dz) || 1; return [Hd[0] + dx / l * 0.12, Hd[1] + dy / l * 0.12, Hd[2] + dz / l * 0.12]; };"),
    ("var parts = [[hipL, kneeL, 0.15], [kneeL, ftL, 0.12], [hipR, kneeR, 0.15], [kneeR, ftR, 0.12], [rg.T([0, 0.1, 0]), chest, 0.3], [chest, neck, 0.11], [shL, elL, 0.1], [elL, hdL, 0.085], [shR, elR, 0.1], [elR, hdR, 0.085], [shL, shR, 0.14]];",
     "var parts = [[hipL, kneeL, 0.13], [kneeL, ftL, 0.1], [ftL, toe(ftL), 0.07], [hipR, kneeR, 0.13], [kneeR, ftR, 0.1], [ftR, toe(ftR), 0.07], [hipL, hipR, 0.16], [rg.T([0, 0.05, 0]), chest, 0.24], [chest, neck, 0.2], [neck, rg.T([0, 0.78, 0], 0.55), 0.08], [shL, elL, 0.085], [elL, hdL, 0.07], [hdL, fingers(hdL, kneeL), 0.06], [shR, elR, 0.085], [elR, hdR, 0.07], [hdR, fingers(hdR, kneeR), 0.06], [shL, shR, 0.11]];"),
]
def patch(fn, cam_line_old, cam_line_new):
    s = open(fn, encoding='utf-8').read()
    assert s.count(RIG_OLD) == 1, (fn, 'rig')
    s = s.replace(RIG_OLD, RIG_NEW)
    assert s.count(BODY_OLD_HIP) == 1, (fn, 'hip')
    s = s.replace(BODY_OLD_HIP, BODY_NEW_HIP)
    for a, b in SUBS:
        s = s.replace(a, b)
    # 머리 반지름 0.16~0.17 → 0.14
    s = s.replace("this.ball(g, c, head, 0.16, '#F2F0FA');", "this.ball(g, c, head, 0.14, '#F2F0FA');")
    s = s.replace("0.17 * hk", "0.14 * hk").replace("hp[1] - 0.06 * hk", "hp[1] - 0.05 * hk")
    s = s.replace("[kneeL, kneeR, shL, shR, elL, elR, chest].forEach(function (P) { self.ball(g, c, P, 0.07, '#B9B4D8'); });",
                  "[kneeL, kneeR, shL, shR, elL, elR].forEach(function (P) { self.ball(g, c, P, 0.055, '#B9B4D8'); });")
    # 다리 받침 기둥 길이 (바닥 → 좌석)
    if '  view(r, t) {' not in s:
        i = s.index('  rig(p) {'); s = s[:i] + CAM + s[i:]
    assert s.count(cam_line_old) == 1, (fn, 'cam', cam_line_old)
    s = s.replace(cam_line_old, cam_line_new)
    open(fn, 'w', encoding='utf-8').write(s)
    left = [a[:40] for a, b in SUBS if a in s]
    print(fn, 'ok', 'leftover:', left)

patch('../project/G1.dc.html',
      "var c = { yaw: 0.75, pitch: -0.2, cx: W * 0.5, cy: H * 0.9, f: 1050, d: 5.6 };",
      "var vw = this.view(r, t), c = { yaw: vw.yaw, pitch: vw.pitch, cx: W * 0.5, cy: H * 0.5, f: 1350, d: 5.2, ty: 0.95 };")
patch('../project/B3.dc.html',
      "var c = { yaw: 0.9 + Math.sin(t * 0.2) * 0.9, pitch: -0.2, cx: W / 2, cy: Hh * 0.86, f: 860, d: 5.6 };",
      "var vw = this.view(r, t), c = { yaw: vw.yaw, pitch: vw.pitch, cx: W / 2, cy: Hh * 0.5, f: 1000, d: 5.2, ty: 0.95 };")
patch('../project/B2.dc.html',
      "var c = { yaw: 0.6, pitch: -0.22, cx: W / 2, cy: Hh * 0.86, f: 820, d: 5.6 };",
      "var vw = this.view(r, t || 0), c = { yaw: vw.yaw, pitch: vw.pitch, cx: W / 2, cy: Hh * 0.5, f: 1000, d: 5.2, ty: 0.95 };")
