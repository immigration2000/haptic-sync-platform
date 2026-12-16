import json,sys
ENG=open('mannequin_j.js',encoding='utf-8').read()
ST=[
 ('J1','안장형','앞뒤가 있는 안장. 돌고 기우는 방향이 바로 보임','#2e2622','#0f0c0b',{'K':1,'C':'#E9DFD2','hC':'#6b4a3a','seatType':'saddle','sK':3,'sC':'#1b1a1f','cu':'#8A4B2A','me':'#C9CBD6'}),
 ('J2','축 계기판','축마다 부품이 따로 있어, 움직이는 축의 부품만 켜짐','#232838','#0c0e15',{'K':1,'C':'#E9DFD2','hC':'#6b4a3a','seatType':'instrument','sK':3,'sC':'#191b24','cu':'#39405A','me':'#C9CBD6'}),
 ('J3','짐벌 링','자이로스코프처럼 안팎 고리가 따로 기울어짐','#2c2533','#0e0b12',{'K':1,'C':'#E9DFD2','hC':'#6b4a3a','seatType':'gimbal','sK':3,'sC':'#17151c','cu':'#3A2A44','me':'#E0B15A'}),
 ('J4','6다리 시뮬레이터','유압 다리 6개가 길어지고 짧아짐. 가장 기계다움','#22303a','#0a0f13',{'K':1,'C':'#E9DFD2','hC':'#6b4a3a','seatType':'hexapod','sK':3,'sC':'#20242b','cu':'#2B3138','me':'#D5D9E2'}),
 ('J5','트위스트 타워','쌓인 판이 휘고 비틀리고 늘어나며 움직임을 보여줌','#2a2040','#0c0914',{'K':1,'C':'#E9DFD2','hC':'#6b4a3a','seatType':'tower','sK':3,'sC':'#1a1824','cu':'#4B2E6B','me':'#5a5870'}),
 ('J6','지구본 볼','선이 그려진 공이 굴러 회전·기울기가 보임','#1f2a3d','#090d15',{'K':1,'C':'#E9DFD2','hC':'#6b4a3a','seatType':'globe','sK':3,'sC':'#10131c','cu':'#26324a','me':'#C9CBD6'}),
]
CAPS=['L0 왕복 · 옆에서 봄','R0 회전 · 위에서 봄','R1 좌우 · 정면에서 봄','R2 앞뒤 · 옆에서 봄','4축 동시 · 대각선에서 봄','AUTO · 대각선에서 봄']
def board(k,name,desc,b1,b2,S):
    eng='\n'.join('  '+l for l in ENG.replace('function makeMannequin(cv, S, opt) {','make(cv, S, opt) {',1).rstrip().split('\n'))
    return f'''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>{k} {name}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<style>
body{{margin:0;background:#111118}}
</style>
</helmet>
<div style="width: 520px; height: 680px; box-sizing: border-box; padding: 16px; background: #111118; color: #F2F2F5; font-family: Inter, 'Noto Sans KR', system-ui, sans-serif; display: flex; flex-direction: column; gap: 10px">
<h1 style="margin: 0; font-size: 22px; font-weight: 700">{k} · {name}</h1>
<p style="margin: 0; font-size: 14px; color: #B4B4C4">{desc}</p>
<div style="width: 488px; height: 530px; border-radius: 14px; overflow: hidden; background: radial-gradient(circle at 50% 42%, {b1}, {b2} 75%)">
<canvas ref="{{{{ setCv }}}}" width="976" height="1060" style="width: 488px; height: 530px; display: block" aria-label="{name} 좌석이 축별로 움직이는 애니메이션"></canvas>
</div>
<p style="margin: 0; font-size: 15px; color: #D4D4E0">{{{{ caption }}}}</p>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":520,"height":680}}}}'>
class Component extends DCLogic {{
{eng}
  componentDidMount() {{
    var self = this, t0 = performance.now(), last = -1, prev = 0, caps = {json.dumps(CAPS,ensure_ascii=False)};
    var loop = function (now) {{
      if (self._dead) return;
      self._raf = requestAnimationFrame(loop);
      if (!self._cv || now - prev < 30) return;
      prev = now;
      if (self._m === undefined) {{
        self._m = self.make(self._cv, {json.dumps(S)});
        if (!self._m) self.setState({{ cap: '이 브라우저에서는 3D(WebGL)를 쓸 수 없어 표시하지 못했습니다' }});
      }}
      if (!self._m) return;
      var r = self._m.draw((now - t0) / 1000);
      if (r.i !== last) {{ last = r.i; self.setState({{ cap: caps[r.i] }}); }}
    }};
    this._raf = requestAnimationFrame(loop);
  }}
  componentWillUnmount() {{ this._dead = true; cancelAnimationFrame(this._raf); }}
  renderVals() {{
    var self = this;
    return {{ setCv: function (el) {{ if (el) self._cv = el; }}, caption: (this.state && this.state.cap) || '{CAPS[0]}' }};
  }}
}}
</script>
</body>
</html>
'''
for s in ST: open(f'../project/{s[0]}.dc.html','w',encoding='utf-8').write(board(*s))
cards=''.join(f'<section class="card"><h2>{k} · {n}</h2><p>{d}</p><div class="st" style="background:radial-gradient(circle at 50% 42%,{a},{b} 75%)"><canvas id="{k}" width="840" height="900" role="img" aria-label="{n} 마네킹"></canvas></div></section>' for k,n,d,a,b,S in ST)
page=f'''<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>좌석 디자인 샘플 6종</title><style>
*{{box-sizing:border-box}}body{{margin:0;background:#0B0B10;color:#F2F2F5;font-family:Inter,"Noto Sans KR",system-ui,sans-serif;padding:24px}}
main{{max-width:1320px;margin:0 auto}}h1{{font-size:24px;margin:0 0 14px}}
.bar{{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 0;background:#0B0B10}}
.bar button{{min-height:44px;padding:0 16px;border-radius:10px;border:1px solid #34344a;background:#171722;color:#E6E6F0;font:inherit;cursor:pointer}}.bar button[aria-pressed=true]{{background:#8B7CFF;border-color:#8B7CFF;color:#0B0B10;font-weight:700}}
#cap{{margin-left:8px;color:#C9C0FF}}
.grid{{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-top:8px}}@media(max-width:900px){{.grid{{grid-template-columns:repeat(2,minmax(0,1fr))}}}}@media(max-width:560px){{.grid{{grid-template-columns:minmax(0,1fr)}}body{{padding:16px}}}}
.card{{background:#12121a;border-radius:14px;padding:14px}}.card h2{{font-size:18px;margin:0 0 4px}}.card p{{margin:0 0 10px;font-size:14px;color:#B4B4C4}}.st{{border-radius:12px;overflow:hidden}}canvas{{display:block;width:100%;aspect-ratio:840/900}}
</style></head><body><main><h1>좌석 디자인 샘플 6종</h1><div class="bar"><button data-i="" aria-pressed="true">순서대로</button><button data-i="0" aria-pressed="false">L0 왕복</button><button data-i="1" aria-pressed="false">R0 회전</button><button data-i="2" aria-pressed="false">R1 좌우</button><button data-i="3" aria-pressed="false">R2 앞뒤</button><button data-i="4" aria-pressed="false">4축 동시</button><span id="cap"></span></div><div class="grid">{cards}</div></main>
<script>
{ENG}
var ST={json.dumps([[s[0],s[5]] for s in ST])},CAPS={json.dumps(CAPS,ensure_ascii=False)},force=null,t0=performance.now(),vis={{}},prev=0,capEl=document.getElementById('cap');
var ms=ST.map(function(s){{var m=makeMannequin(document.getElementById(s[0]),s[1],{{force:function(){{return force}}}});return [s[0],m]}});
if(ms.some(function(x){{return !x[1]}}))capEl.textContent='이 브라우저에서는 3D(WebGL)를 쓸 수 없습니다';
var io=new IntersectionObserver(function(es){{es.forEach(function(e){{vis[e.target.id]=e.isIntersecting}})}});ST.forEach(function(s){{io.observe(document.getElementById(s[0]))}});
document.querySelectorAll('.bar button').forEach(function(b){{b.onclick=function(){{document.querySelectorAll('.bar button').forEach(function(x){{x.setAttribute('aria-pressed',x===b)}});force=b.dataset.i===''?null:+b.dataset.i;t0=performance.now()}}}});
function loop(n){{requestAnimationFrame(loop);if(n-prev<30)return;prev=n;var r;ms.forEach(function(x){{if(x[1]&&vis[x[0]]!==false)r=x[1].draw((n-t0)/1000)}});if(r&&capEl.textContent!==CAPS[r.i])capEl.textContent=CAPS[r.i]}}requestAnimationFrame(loop);
</script></body></html>'''
open('../j.html','w',encoding='utf-8').write(page)
open('../../seat-samples.html','w',encoding='utf-8').write(page)
print('ok')
