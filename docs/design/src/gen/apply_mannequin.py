import re
B3 = open('../project/B3.dc.html', encoding='utf-8').read()
lines = B3.split('\n')
def block(start_line_no, end_line_no):
    return '\n'.join(lines[start_line_no - 1:end_line_no - 1]) + '\n'
# rig .. disc (lines 74 ~ 101)
helpers = block(74, 102)

twin = '''  drawTwin(cv, r, t) {
    if (!cv) return;
    var g = cv.getContext('2d'), W = cv.width, H = cv.height, self = this, C = this.cols(), p = r.p;
    var auto = r.k === 'AUTO', al = auto ? 0.5 : 1;
    var on = function (a) { return r.k === a || r.k === 'ALL' || r.k === 'AUTO'; };
    var hue = auto ? C.AUTO : (C[r.k] || C.L0);
    var bg = g.createRadialGradient(W * 0.5, H * 0.55, 30, W * 0.5, H * 0.55, W * 0.7);
    bg.addColorStop(0, '#24203A'); bg.addColorStop(0.6, '#100F17'); bg.addColorStop(1, '#06060A'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    var c = { yaw: 0.75, pitch: -0.2, cx: W * 0.5, cy: H * 0.9, f: 1050, d: 5.6 };
    var rg = this.rig(p), O = rg.O;
    var sh = this.proj(0, 0.125, 0, c), sg = g.createRadialGradient(sh[0], sh[1], 5, sh[0], sh[1], 220);
    sg.addColorStop(0, 'rgba(0,0,0,0.6)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sg; g.beginPath(); g.ellipse(sh[0], sh[1], 230, 66, 0, 0, 6.2832); g.fill();
    this.box(g, c, [-1.1, 0, -1.1], [1.1, 0.12, 1.1], [46, 46, 60]);
    this.limb(g, c, [0, 0.12, 0], [O[0], O[1] - 0.1, O[2]], 0.16, '#3A3A4E');
    g.save(); g.globalAlpha = al; g.shadowColor = hue; g.shadowBlur = 36;
    this.disc(g, c, rg, 0.55, -0.06, '#4A40A8'); this.disc(g, c, rg, 0.55, 0, hue);
    g.restore();
    var head = rg.T([0, 1.32, 0], 0.5);
    var hipL = rg.T([-0.17, 0.08, 0]), hipR = rg.T([0.17, 0.08, 0]);
    var chest = rg.T([0, 0.85, 0], 0.7), neck = rg.T([0, 1.08, 0], 0.6);
    var shL = rg.T([-0.3, 0.95, 0], 0.7), shR = rg.T([0.3, 0.95, 0], 0.7);
    var kneeL = [-0.22, 0.62, -0.55], kneeR = [0.22, 0.62, -0.55], ftL = [-0.24, 0.13, -0.62], ftR = [0.24, 0.13, -0.62];
    var hdL = [-0.2, 0.68, -0.48], hdR = [0.2, 0.68, -0.48];
    var parts = [[hipL, kneeL, 0.15], [kneeL, ftL, 0.12], [hipR, kneeR, 0.15], [kneeR, ftR, 0.12], [rg.T([0, 0.1, 0]), chest, 0.3], [chest, neck, 0.11], [shL, hdL, 0.1], [shR, hdR, 0.1], [shL, shR, 0.14]];
    var cam = this.camPos(c);
    g.save(); g.globalAlpha = al;
    parts.map(function (q) { var m = [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2, (q[0][2] + q[1][2]) / 2]; return { q: q, d: Math.hypot(m[0] - cam[0], m[1] - cam[1], m[2] - cam[2]) }; })
      .sort(function (a, b) { return b.d - a.d; })
      .forEach(function (o) { var k = Math.max(0.5, Math.min(1, 1.6 - o.d / 6)); self.limb(g, c, o.q[0], o.q[1], o.q[2], self.shade([226, 224, 242], k)); });
    [kneeL, kneeR, shL, shR, chest].forEach(function (P) { self.ball(g, c, P, 0.07, '#B9B4D8'); });
    var hp = this.proj(head[0], head[1], head[2], c), hk = c.f / (c.d + hp[2]);
    var hgr = g.createRadialGradient(hp[0] - 0.05 * hk, hp[1] - 0.06 * hk, 2, hp[0], hp[1], 0.17 * hk);
    hgr.addColorStop(0, '#FFFFFF'); hgr.addColorStop(1, '#9C97C0'); g.fillStyle = hgr; g.beginPath(); g.arc(hp[0], hp[1], 0.17 * hk, 0, 6.2832); g.fill();
    g.restore();
    // 축 이름표 — 좌석(L0·R0)과 몸통(R1·R2)에 연결
    var seatF = rg.T([0, 0, -0.55]), seatR = rg.T([0.55, 0, 0]), sF = this.proj(seatF[0], seatF[1], seatF[2], c), sR = this.proj(seatR[0], seatR[1], seatR[2], c);
    var cp = this.proj(chest[0], chest[1], chest[2], c), np = this.proj(neck[0], neck[1], neck[2], c);
    this.tag(g, sR[0], sR[1], W - 330, 200, 'R0 회전 ⟳', C.R0, on('R0'));
    this.tag(g, sF[0], sF[1], W - 330, 90, 'L0 오르내림 ↕', C.L0, on('L0'));
    this.tag(g, np[0], np[1], 40, 90, '↔ R1 좌우', C.R1, on('R1'));
    this.tag(g, cp[0], cp[1], 40, 200, '↗ R2 앞뒤', C.R2, on('R2'));
    if (auto) {
      g.fillStyle = C.AUTO; g.font = '800 40px Inter, sans-serif'; g.textAlign = 'center';
      g.fillText('AUTO · 기기가 스스로 움직이는 중', W / 2, H - 60);
      g.font = '500 24px Inter, sans-serif'; g.fillStyle = '#9A9AAB'; g.fillText('실제 위치는 기기만 압니다 — 화면은 대략적인 모습', W / 2, H - 24);
    }
  }
'''
P = '../project/G1.dc.html'
s = open(P, encoding='utf-8').read()
a = s.index('  // 리시버 로컬 좌표 → 월드'); b = s.index('  drawCut(cv, r) {')
s = s[:a] + helpers + twin + s[b:]
s = s.replace('G1 · 디지털 트윈 — 금속 본체 기기', 'G1 · 디지털 트윈 — 마네킹')
s = s.replace('3D 트윈 — 손님이 기기를 보는 방향과 같게', '마네킹 — 기기 움직임을 몸으로 보여 줌')
s = s.replace('aria-label="실물과 같은 방향의 기기 3D 모델"', 'aria-label="기기 움직임에 맞춰 움직이는 모션 좌석 위 마네킹"')
open(P, 'w', encoding='utf-8').write(s)
body = re.search(r'<x-dc>.*?</helmet>(.*)</x-dc>', s, re.S).group(1)
body = body.replace('ref="{{ setA }}"', 'id="ca"').replace('ref="{{ setB }}"', 'id="cb"').replace('ref="{{ setC }}"', 'id="cc"').replace('{{ caption }}', '<span id="cap"></span>')
src = re.search(r'<script type="text/x-dc" data-dc-script[^>]*>(.*?)</script>', s, re.S).group(1).replace('class Component extends DCLogic', 'var V = class extends DCLogic', 1)
head = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>G1 디지털 트윈 — 마네킹</title></head><body style="margin:0;background:#0E0E14;display:flex;justify-content:center;font-family:Inter,sans-serif">'
tail = '<script>class DCLogic{constructor(){this.state={};}setState(o){Object.assign(this.state,o);document.getElementById("cap").textContent=this.state.cap;}}\n' + src + '\n;var i=new V();i._a=document.getElementById("ca");i._b=document.getElementById("cb");i._c=document.getElementById("cc");i.componentDidMount();</script></body></html>'
out = head + body + tail
open('../g1test.html', 'w', encoding='utf-8').write(out)
open('../../digital-twin-g1.html', 'w', encoding='utf-8').write(out)
print('ok', 'rig(p)' in s, s.count('drawTwin'))
