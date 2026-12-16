import json,sys
ENG=open('mannequin_f.js',encoding='utf-8').read()
ST=[
 ('I1','쇼룸 아이보리','매끈한 쇼윈도 여성 마네킹. 가장 무난하고 깔끔함','#2b2436','#100e16',{'K':1,'C':'#E9DFD2','hC':'#6b4a3a','sC':'#3a3346'}),
 ('I2','원목 관절 인형','드로잉용 나무 인형. 관절이 보여 움직임이 또렷함','#33291f','#12100d',{'K':2,'C':'#D9A566','jK':2,'jC':'#8A5A30','hC':'#8A5A30','seg':1,'sK':2,'sC':'#5b3d24'}),
 ('I3','블랙 & 골드','검은 유광에 금색 관절. 고급 성인 브랜드 느낌','#2a2320','#0b0a0a',{'K':3,'C':'#16151A','jK':8,'jC':'#E0B15A','seg':1,'sK':3,'sC':'#1a1719'}),
 ('I4','홀로그램','빛으로 된 몸. 기술 제품 느낌','#122436','#070b12',{'K':4,'C':'#3B6BFF','A':'#5CF2E3','sC':'#16283a'}),
 ('I5','로우폴리','각진 면으로 단순화한 게임 그래픽풍','#24304a','#0e1220',{'K':5,'C':'#6A4BE0','A':'#FF9E8A','ns':12,'nr':10,'hC':'#37249a','sK':5,'sC':'#2d3350'}),
 ('I6','네온 실루엣','어두운 몸에 양옆 조명만. 가장 관능적인 분위기','#1c0f22','#070409',{'K':6,'C':'#FF3D7F','hC':'#FF3D7F','A':'#7A5CFF','sK':6,'sC':'#FF3D7F'}),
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
<canvas ref="{{{{ setCv }}}}" width="976" height="1060" style="width: 488px; height: 530px; display: block" aria-label="{name} 여성 마네킹이 축별로 움직이는 애니메이션"></canvas>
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
page=f'''<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>여성 마네킹 디자인 샘플 6종</title><style>
*{{box-sizing:border-box}}body{{margin:0;background:#0B0B10;color:#F2F2F5;font-family:Inter,"Noto Sans KR",system-ui,sans-serif;padding:24px}}
main{{max-width:1320px;margin:0 auto}}h1{{font-size:24px;margin:0 0 14px}}
.bar{{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 0;background:#0B0B10}}
.bar button{{min-height:44px;padding:0 16px;border-radius:10px;border:1px solid #34344a;background:#171722;color:#E6E6F0;font:inherit;cursor:pointer}}.bar button[aria-pressed=true]{{background:#8B7CFF;border-color:#8B7CFF;color:#0B0B10;font-weight:700}}
#cap{{margin-left:8px;color:#C9C0FF}}
.grid{{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-top:8px}}@media(max-width:900px){{.grid{{grid-template-columns:repeat(2,minmax(0,1fr))}}}}@media(max-width:560px){{.grid{{grid-template-columns:minmax(0,1fr)}}body{{padding:16px}}}}
.card{{background:#12121a;border-radius:14px;padding:14px}}.card h2{{font-size:18px;margin:0 0 4px}}.card p{{margin:0 0 10px;font-size:14px;color:#B4B4C4}}.st{{border-radius:12px;overflow:hidden}}canvas{{display:block;width:100%;aspect-ratio:840/900}}
</style></head><body><main><h1>여성 마네킹 디자인 샘플 6종</h1><div class="bar"><button data-i="" aria-pressed="true">순서대로</button><button data-i="0" aria-pressed="false">L0 왕복</button><button data-i="1" aria-pressed="false">R0 회전</button><button data-i="2" aria-pressed="false">R1 좌우</button><button data-i="3" aria-pressed="false">R2 앞뒤</button><button data-i="4" aria-pressed="false">4축 동시</button><span id="cap"></span></div><div class="grid">{cards}</div></main>
<script>
{ENG}
var ST={json.dumps([[s[0],s[5]] for s in ST])},CAPS={json.dumps(CAPS,ensure_ascii=False)},force=null,t0=performance.now(),vis={{}},prev=0,capEl=document.getElementById('cap');
var ms=ST.map(function(s){{var m=makeMannequin(document.getElementById(s[0]),s[1],{{force:function(){{return force}}}});return [s[0],m]}});
if(ms.some(function(x){{return !x[1]}}))capEl.textContent='이 브라우저에서는 3D(WebGL)를 쓸 수 없습니다';
var io=new IntersectionObserver(function(es){{es.forEach(function(e){{vis[e.target.id]=e.isIntersecting}})}});ST.forEach(function(s){{io.observe(document.getElementById(s[0]))}});
document.querySelectorAll('.bar button').forEach(function(b){{b.onclick=function(){{document.querySelectorAll('.bar button').forEach(function(x){{x.setAttribute('aria-pressed',x===b)}});force=b.dataset.i===''?null:+b.dataset.i;t0=performance.now()}}}});
function loop(n){{requestAnimationFrame(loop);if(n-prev<30)return;prev=n;var r;ms.forEach(function(x){{if(x[1]&&vis[x[0]]!==false)r=x[1].draw((n-t0)/1000)}});if(r&&capEl.textContent!==CAPS[r.i])capEl.textContent=CAPS[r.i]}}requestAnimationFrame(loop);
</script></body></html>'''
open('../i.html','w',encoding='utf-8').write(page)
open('../../mannequin-female.html','w',encoding='utf-8').write(page)
print('ok')
