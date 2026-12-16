HEAD='''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>%(title)s</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<style>
body{margin:0;background:#111118}
</style>
</helmet>
<div style="width: 640px; height: 440px; box-sizing: border-box; padding: 16px; background: #111118; color: #F2F2F5; font-family: Inter, 'Noto Sans KR', system-ui, sans-serif; display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; justify-content: space-between; align-items: baseline">
<h1 style="margin: 0; font-size: 18px; font-weight: 700">%(h1)s</h1>
<span style="font-size: 12px; color: #9A9AAB">%(sub)s</span>
</div>
<canvas ref="{{ setCv }}" width="1216" height="640" style="width: 608px; height: 320px; border-radius: 12px; background: #0B0B10; display: block" aria-label="%(aria)s"></canvas>
<p style="margin: 0; font-size: 14px; color: #D4D4E0">{{ caption }}</p>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":640,"height":440}}'>
class Component extends DCLogic {
  phases() {
    return [
      { k: 'L0', t: 'L0 왕복 — 위아래로 움직입니다' },
      { k: 'R0', t: 'R0 회전 — 제자리에서 돕니다' },
      { k: 'R1', t: 'R1 좌우 — 옆으로 기울어집니다' },
      { k: 'R2', t: 'R2 앞뒤 — 앞뒤로 기울어집니다' },
      { k: 'ALL', t: '4축 동시 — 스크립트가 모든 방향을 움직입니다' },
      { k: 'AUTO', t: 'AUTO — 스크립트 없이 기기가 스스로 움직입니다' }
    ];
  }
  sim(t) {
    var PH = this.phases(), D = 5, i = Math.floor(t / D) %% PH.length, u = t %% D, k = PH[i].k;
    var e = Math.max(0, Math.min(1, u / 0.6, (D - u) / 0.6)), s = Math.sin;
    var on = function (a) { return k === a || k === 'ALL' || k === 'AUTO'; };
    var f = k === 'AUTO' ? 1.6 : 1;
    return { i: i, k: k, u: u, p: {
      L0: on('L0') ? 0.5 + 0.45 * e * s(t * 4.2 * f) : 0.5,
      R0: on('R0') ? 0.5 + 0.45 * e * s(t * 2.1 * f + 1) : 0.5,
      R1: on('R1') ? 0.5 + 0.42 * e * s(t * 1.6 * f + 0.7) : 0.5,
      R2: on('R2') ? 0.5 + 0.42 * e * s(t * 1.3 * f + 1.9) : 0.5
    } };
  }
  cols() { return { L0: '#8B7CFF', R0: '#3DDC84', R1: '#4AA3FF', R2: '#FFB020', AUTO: '#3DDC84', ALL: '#C9C0FF' }; }
  on(r, a) { return r.k === a || r.k === 'ALL' || r.k === 'AUTO'; }
%(body)s
  componentDidMount() {
    var self = this, t0 = performance.now(), last = -1;
    var loop = function (now) {
      if (self._dead) return;
      var t = (now - t0) / 1000, r = self.sim(t);
      if (r.i !== last) { last = r.i; self._chg = t; self.setState({ cap: self.phases()[r.i].t }); }
      self.draw(self._cv, r, t);
      self._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }
  componentWillUnmount() { this._dead = true; cancelAnimationFrame(this._raf); }
  renderVals() {
    var self = this;
    return {
      setCv: function (el) { self._cv = el; },
      caption: (this.state && this.state.cap) || 'L0 왕복 — 위아래로 움직입니다'
    };
  }
}
</script>
</body>
</html>
'''
def write(fn, title, h1, sub, aria, body):
    open('../project/'+fn,'w',encoding='utf-8').write(HEAD % dict(title=title,h1=h1,sub=sub,aria=aria,body=body))
