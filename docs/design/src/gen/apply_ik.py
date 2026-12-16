import re
IK = '''  // 두 마디 IK — 시작점 A, 목표 C, 마디 길이 l1·l2 는 절대 바뀌지 않는다. hint 쪽으로 관절이 굽는다.
  //   닿지 않으면(너무 멀면) 끝점이 목표 쪽으로 최대한 뻗은 곳에 멈춘다 (예: 좌석이 올라가면 발뒤꿈치가 살짝 뜬다)
  ik(A, C, l1, l2, hint) {
    var dx = C[0] - A[0], dy = C[1] - A[1], dz = C[2] - A[2], d = Math.hypot(dx, dy, dz) || 1e-6;
    var ux = dx / d, uy = dy / d, uz = dz / d;
    var dd = Math.max(Math.abs(l1 - l2) + 1e-3, Math.min(l1 + l2 - 1e-3, d));
    var E = [A[0] + ux * dd, A[1] + uy * dd, A[2] + uz * dd];
    var a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    var hd = hint[0] * ux + hint[1] * uy + hint[2] * uz;
    var px = hint[0] - hd * ux, py = hint[1] - hd * uy, pz = hint[2] - hd * uz, pl = Math.hypot(px, py, pz) || 1;
    var K = [A[0] + ux * a + px / pl * h, A[1] + uy * a + py / pl * h, A[2] + uz * a + pz / pl * h];
    return { k: K, e: E };
  }
'''
OLD1 = "    var kneeL = [-0.22, 0.62, -0.55], kneeR = [0.22, 0.62, -0.55], ftL = [-0.24, 0.13, -0.62], ftR = [0.24, 0.13, -0.62];\n    var hdL = [-0.2, 0.68, -0.48], hdR = [0.2, 0.68, -0.48];\n"
NEW1 = '''    // 다리: 허벅지 0.72 · 정강이 0.62 고정, 발은 바닥 / 팔: 위팔 0.5 · 아래팔 0.52 고정, 손은 허벅지 위
    var lgL = this.ik(hipL, [-0.24, 0.13, -0.62], 0.72, 0.62, [0, 0.4, -1]), lgR = this.ik(hipR, [0.24, 0.13, -0.62], 0.72, 0.62, [0, 0.4, -1]);
    var kneeL = lgL.k, ftL = lgL.e, kneeR = lgR.k, ftR = lgR.e;
    var onThigh = function (H, K, s) { return [H[0] + (K[0] - H[0]) * 0.3 + s * 0.04, H[1] + (K[1] - H[1]) * 0.3 + 0.09, H[2] + (K[2] - H[2]) * 0.3]; };
    var hdLt = onThigh(hipL, kneeL, -1), hdRt = onThigh(hipR, kneeR, 1);
    var amL = this.ik(shL, hdLt, 0.5, 0.52, [-0.7, 0, 0.6]), amR = this.ik(shR, hdRt, 0.5, 0.52, [0.7, 0, 0.6]);
    var elL = amL.k, hdL = amL.e, elR = amR.k, hdR = amR.e;
'''
OLD2 = "[shL, hdL, 0.1], [shR, hdR, 0.1]"
NEW2 = "[shL, elL, 0.1], [elL, hdL, 0.085], [shR, elR, 0.1], [elR, hdR, 0.085]"
for fn in ['../project/G1.dc.html', '../project/B2.dc.html', '../project/B3.dc.html']:
    s = open(fn, encoding='utf-8').read()
    n1, n2 = s.count(OLD1), s.count(OLD2)
    s = s.replace(OLD1, NEW1).replace(OLD2, NEW2)
    if '  ik(A, C, l1, l2, hint) {' not in s:
        i = s.index('  rig(p) {'); s = s[:i] + IK + s[i:]
    s = s.replace("[kneeL, kneeR, shL, shR, chest].forEach", "[kneeL, kneeR, shL, shR, elL, elR, chest].forEach")
    open(fn, 'w', encoding='utf-8').write(s)
    print(fn, n1, n2)
