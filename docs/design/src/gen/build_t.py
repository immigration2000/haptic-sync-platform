import json
ENG=open('mannequin_t.js',encoding='utf-8').read().rstrip()
# 단위 cm → m
def b(amp,cx,cy,ri,ro,up,dn,pu,pd,sag=0,out=0,sq=2,mix=4,soft=1.6):
    c=lambda v: round(v/100,4)
    return dict(amp=c(amp),cx=c(cx),cy=c(cy),ri=c(ri),ro=c(ro),up=c(up),dn=c(dn),pu=pu,pd=pd,sag=c(sag),out=c(out),sq=sq,mix=mix,soft=c(soft))
SH=[('내추럴 라운드','자연스럽게 둥근 기본형',b(5.2,6.6,29.8,6.2,6.6,8.5,5.8,1.15,.75,.5,.3)),
 ('물방울','위는 완만하고 아래가 도톰함',b(5.6,6.6,28.8,6.2,6.6,12,5.2,1.35,.65,1.0,.3)),
 ('동그란 공형','위아래 모두 봉긋한 반구',b(6.0,6.6,30.2,6.3,6.5,6.6,6.4,.62,.6,0,.2)),
 ('슬림','작고 납작한 모델 체형',b(3.0,6.4,30,5.8,6.2,7.5,5.4,1.1,.85,.2,.2)),
 ('넓은 간격','좌우로 벌어진 형태',b(5.0,7.8,29.8,5.8,6.0,8,5.8,1.1,.75,.4,1.1)),
 ('모은 형','가운데로 모인 형태',b(5.8,5.4,30,5.2,7.2,8,6,1.0,.72,.2,0)),
 ('업 형','위쪽이 봉긋하게 올라감',b(5.4,6.4,31.4,6.0,6.5,6.4,7.4,.7,1.05,-.6,.2)),
 ('쇼윈도 마네킹','좌우 경계가 부드러운 조각형',b(4.6,5.6,30,7.5,7.6,9.5,7,1.3,1.0,.2,.1,2,1.6)),
 ('풀 볼륨','전체적으로 큰 형태',b(7.4,6.9,29.4,6.8,7.0,10,6.8,1.0,.62,.9,.5)),
 ('스컬프트 플레이트','갑옷처럼 각진 로봇형',b(3.8,6.5,30.2,6.0,6.6,7.2,6.4,.45,.45,0,.3,3.6,4,.6))]
META=[[n,d,f"돌출 {x['amp']*100:.1f}cm · 중심 간격 {x['cx']*200:.1f}cm"] for n,d,x in SH]
BU=[x for _,_,x in SH]
APP=r'''function makeSamples(cvs, make, busts) {
  var LOOK = { neon: { K: 9, C: '#FF3D7F', hC: '#FF3D7F', A: '#7A5CFF' }, ivory: { K: 1, C: '#E9DFD2', hC: '#6b4a3a' } };
  var m = null, glc = null, st = { ang: null, look: 'neon' };
  function init(w, h) { glc = document.createElement('canvas'); glc.width = w; glc.height = h; try { m = make(glc, { K: 6, C: '#FF3D7F', hC: '#FF3D7F', A: '#7A5CFF', sK: 6, sC: '#FF3D7F', seatType: 'small', cu: '#4a1838', me: '#c9b8ff', cyl: 1, ns: 76, tn: 130 }); } catch (e) { m = null; } }
  return { st: st, ok: function () { return !!m; }, frame: function (t) {
    var r = Math.max(1.25, Math.min(2, window.devicePixelRatio || 1)), az = st.ang == null ? Math.sin(t * 0.7) * 1.45 : st.ang;
    if (!cvs[0] || !cvs[0].clientWidth) return;
    var w = Math.round(cvs[0].clientWidth * r), h = Math.round(cvs[0].clientHeight * r);
    if (!glc || (m && m.lost())) init(w, h); if (!m) return; if (glc.width !== w || glc.height !== h) { glc.width = w; glc.height = h; }
    cvs.forEach(function (c, i) { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } m.look(busts[i], 'b' + i, LOOK[st.look]); m.draw(0, { az: az, el: 0.1, T: [0, 0.9, 0.02], d: 1.62 }); var g = c.getContext('2d'); g.clearRect(0, 0, w, h); g.drawImage(glc, 0, 0); });
  } };
}'''
F="font-family: Inter, 'Noto Sans KR', system-ui, sans-serif"
CARD="min-width: 0; min-height: 0; display: flex; flex-direction: column; border-radius: 12px; overflow: hidden; background: #12121A"
def cards(ref): return ''.join(f'<section class="card" style="{CARD}"><div style="flex: 1 1 0; min-height: 0; position: relative; background: radial-gradient(circle at 50% 45%, #2a1233, #0b0610 78%)"><canvas {ref(i)} style="position: absolute; left: 0; top: 0; width: 100%; height: 100%; display: block" role="img" aria-label="{n} 마네킹"></canvas></div><div style="padding: 10px 14px 12px"><h2 style="margin: 0; font-size: 18px; font-weight: 700">{i+1}. {n}</h2><p style="margin: 2px 0 0; font-size: 14px; color: #C4C4D2">{d}</p><p style="margin: 2px 0 0; font-size: 13px; color: #9A9AAE">{v}</p></div></section>' for i,(n,d,v) in enumerate(META))
GR="flex: 1 1 0; min-height: 0; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); grid-template-rows: repeat(2, minmax(0, 1fr)); gap: 12px"
HEAD="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px 24px"
VIEWS=[['돌려 보기',None],['정면',0],['대각선',.8],['옆',1.5]]; LOOKS=[['네온','neon'],['아이보리','ivory']]
VJ=json.dumps(VIEWS,ensure_ascii=False); LJ=json.dumps(LOOKS,ensure_ascii=False)
ind=lambda t:'\n'.join('  '+l for l in t.split('\n'))
m1=ENG.replace('function makeMannequin(cv, S, opt) {','makeMannequin(cv, S, opt) {',1); m2=APP.replace('function makeSamples(','makeSamples(',1)
dc=f'''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>마네킹 가슴 형태 10종</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<style>
body{{margin:0;background:#07070B}}
</style>
</helmet>
<div style="width: 1600px; height: 960px; box-sizing: border-box; padding: 18px 20px 20px; background: #07070B; color: #F2F2F5; {F}; display: flex; flex-direction: column; gap: 14px">
<div style="{HEAD}"><h1 style="margin: 0; font-size: 28px; font-weight: 700">마네킹 가슴 형태 10종</h1>
<div style="display: flex; flex-wrap: wrap; gap: 8px"><sc-for list="{{{{ pills }}}}" as="b" hint-placeholder-count="6"><button onClick="{{{{ b.go }}}}" aria-pressed="{{{{ b.on }}}}" style="{{{{ b.style }}}}">{{{{ b.label }}}}</button></sc-for></div></div>
<div style="{GR}">{cards(lambda i: 'ref="{{ c'+str(i)+' }}"')}</div>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":1600,"height":960}}}}'>
class Component extends DCLogic {{
{ind(m1)}
{ind(m2)}
  componentDidMount() {{
    var self = this, prev = 0, t0 = performance.now(); this._c = this._c || [];
    var loop = function (now) {{
      if (self._dead) return; self._raf = requestAnimationFrame(loop);
      if (now - prev < 32) return; for (var i = 0; i < 10; i++) if (!self._c[i]) return; prev = now;
      if (!self._s) {{ self._s = self.makeSamples(self._c, self.makeMannequin, {json.dumps(BU)}); Object.assign(self._s.st, self._want || {{}}); }}
      self._s.frame((now - t0) / 1000);
    }};
    this._raf = requestAnimationFrame(loop);
  }}
  componentWillUnmount() {{ this._dead = true; cancelAnimationFrame(this._raf); }}
  renderVals() {{
    var self = this, st = this.state || {{}}, v = st.v || 0, l = st.l || 0, out = {{}};
    this._refs = this._refs || [];
    for (var i = 0; i < 10; i++) (function (i) {{ out['c' + i] = self._refs[i] || (self._refs[i] = function (el) {{ self._c = self._c || []; if (el) self._c[i] = el; }}); }})(i);
    var pill = function (label, on, go) {{ return {{ label: label, on: on, go: go, style: {{ minHeight: '44px', padding: '0 16px', borderRadius: '10px', fontFamily: 'inherit', fontSize: '16px', cursor: 'pointer', border: '1px solid ' + (on ? '#8B7CFF' : '#34344A'), background: on ? '#8B7CFF' : '#171722', color: on ? '#0B0B10' : '#E6E6F0', fontWeight: on ? 700 : 500 }} }}; }};
    var set = function (o) {{ self._want = Object.assign(self._want || {{}}, o); if (self._s) Object.assign(self._s.st, o); }};
    out.pills = {VJ}.map(function (x, k) {{ return pill(x[0], k === v, function () {{ set({{ ang: x[1] }}); self.setState({{ v: k }}); }}); }}).concat({LJ}.map(function (x, k) {{ return pill(x[0], k === l, function () {{ set({{ look: x[1] }}); self.setState({{ l: k }}); }}); }}));
    return out;
  }}
}}
</script>
</body>
</html>
'''
open('../project/T1.dc.html','w',encoding='utf-8').write(dc)
page=f'''<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>마네킹 가슴 형태 10종</title><style>
*{{box-sizing:border-box}}html,body{{margin:0;background:#07070B}}#root{{width:100%;height:100vh;height:100dvh;min-height:760px;padding:18px 20px 20px;color:#F2F2F5;{F};display:flex;flex-direction:column;gap:14px}}
.pill{{min-height:44px;padding:0 16px;border-radius:10px;font:inherit;font-size:16px;cursor:pointer;border:1px solid #34344A;background:#171722;color:#E6E6F0}}.pill[aria-pressed=true]{{background:#8B7CFF;border-color:#8B7CFF;color:#0B0B10;font-weight:700}}.pill:focus-visible{{outline:3px solid #fff;outline-offset:2px}}.sep{{margin-left:12px}}
@media(max-width:1000px){{#root{{height:auto;padding:14px}}#grid{{grid-template-columns:repeat(2,minmax(0,1fr))!important;grid-template-rows:none!important;flex:none!important}}.card{{height:340px}}h1{{font-size:22px!important}}.sep{{margin-left:0}}}}
</style></head><body><main id="root"><div style="{HEAD}"><h1 style="margin:0;font-size:28px">마네킹 가슴 형태 10종</h1><div id="pills" style="display:flex;flex-wrap:wrap;gap:8px"></div></div><div id="grid" style="{GR}">{cards(lambda i: f'id="c{i}"')}</div></main>
<script>
{ENG}
{APP}
var cvs=[0,1,2,3,4,5,6,7,8,9].map(function(i){{return document.getElementById('c'+i)}}),app=makeSamples(cvs,makeMannequin,{json.dumps(BU)}),prev=0,t0=performance.now();
function group(list,key,first){{list.forEach(function(x,k){{var b=document.createElement('button');b.className='pill'+(first&&k===0?' sep':'');b.textContent=x[0];b.dataset.g=key;b.setAttribute('aria-pressed',k===0);b.onclick=function(){{app.st[key]=x[1];document.querySelectorAll('[data-g='+key+']').forEach(function(y){{y.setAttribute('aria-pressed',y===b)}})}};document.getElementById('pills').appendChild(b)}})}}
group({VJ},'ang');group({LJ},'look',true);
function loop(n){{requestAnimationFrame(loop);if(n-prev<32)return;prev=n;app.frame((n-t0)/1000)}}requestAnimationFrame(loop);
</script></body></html>'''
open('../t.html','w',encoding='utf-8').write(page)
open('../../bust-samples.html','w',encoding='utf-8').write(page)
print('ok')
