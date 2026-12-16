import json
ENG=open('mannequin_t.js',encoding='utf-8').read().rstrip(); DEMO=open('demo_m.js',encoding='utf-8').read().rstrip()
SC=[['L0 왕복','위아래로 움직입니다','#8B7CFF'],['R0 회전','제자리에서 돕니다','#3DDC84'],['R1 좌우','옆으로 기울어집니다','#4AA3FF'],['R2 앞뒤','앞뒤로 기울어집니다','#FFB020'],['4축 동시','스크립트가 모든 방향을 함께 움직입니다','#C9C0FF'],['AUTO','스크립트가 없는 축을 기기가 스스로 움직입니다','#3DDC84']]
SCJ=json.dumps(SC,ensure_ascii=False)
F="font-family: Inter, 'Noto Sans KR', system-ui, sans-serif"
PANEL="position: relative; min-width: 0; min-height: 0; border-radius: 14px; overflow: hidden; "
CV="position: absolute; left: 0; top: 0; width: 100%; height: 100%; display: block"
def grid(ref):
    def p(key,title,sub,bg,label):
        subs=f'<p style="position: absolute; left: 18px; top: 44px; margin: 0; font-size: 15px; color: #B4B4C4">{sub}</p>' if sub else ''
        return f'<section class="panel" style="{PANEL}background: {bg}"><canvas {ref(key)} style="{CV}" role="img" aria-label="{label}"></canvas><h2 style="position: absolute; left: 18px; top: 14px; margin: 0; font-size: 17px; font-weight: 600; color: #E6E6F0">{title}</h2>{subs}</section>'
    return (p('man','전체 움직임','','radial-gradient(circle at 50% 45%, #2a1233, #0b0610 72%)','마네킹이 현재 축에 맞춰 움직이는 화면')
     +p('cyl','정밀 보기','흰 화살표는 앞쪽, 회색 고리는 기준 위치','radial-gradient(circle at 50% 45%, #1d1638, #0a0812 72%)','원통이 가운데 기준 막대를 중심으로 움직이는 화면')
     +p('bar','축별 위치','','#12121A','네 축의 현재 위치 막대')
     +p('wav','파형과 회전','','#12121A','네 축의 파형과 회전 다이얼'))
GR="flex: 1 1 0; min-height: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: minmax(0, 1.55fr) minmax(0, 1fr); gap: 14px"
HEAD="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px 24px"
BTN="min-height: 44px; padding: 0 16px; border-radius: 10px; font: inherit; font-size: 16px; cursor: pointer; border: 1px solid "
ind=lambda t:'\n'.join('  '+l for l in t.split('\n'))
m1=ENG.replace('function makeMannequin(cv, S, opt) {','makeMannequin(cv, S, opt) {',1); m2=DEMO.replace('function makeDemo(els, make, onScene) {','makeDemo(els, make, onScene) {',1)
assert m1!=ENG and m2!=DEMO
dc=f'''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>시연 시나리오 화면</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<style>
body{{margin:0;background:#07070B}}
</style>
</helmet>
<div style="width: 1600px; height: 900px; box-sizing: border-box; padding: 18px 20px 20px; background: #07070B; color: #F2F2F5; {F}; display: flex; flex-direction: column; gap: 14px">
<div style="{HEAD}">
<div style="display: flex; align-items: baseline; gap: 16px"><h1 style="margin: 0; font-size: 32px; font-weight: 700; color: {{{{ color }}}}">{{{{ title }}}}</h1><p style="margin: 0; font-size: 20px; color: #D4D4E0">{{{{ desc }}}}</p></div>
<div style="display: flex; flex-wrap: wrap; gap: 8px"><sc-for list="{{{{ pills }}}}" as="b" hint-placeholder-count="7"><button onClick="{{{{ b.go }}}}" aria-pressed="{{{{ b.on }}}}" style="{{{{ b.style }}}}">{{{{ b.label }}}}</button></sc-for></div>
</div>
<div style="{GR}">{grid(lambda k: 'ref="{{ '+k+' }}"')}</div>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":1600,"height":900}}}}'>
class Component extends DCLogic {{
{ind(m1)}
{ind(m2)}
  componentDidMount() {{
    var self = this, prev = 0;
    this._els = this._els || {{}};
    var loop = function (now) {{
      if (self._dead) return;
      self._raf = requestAnimationFrame(loop);
      var e = self._els;
      if (now - prev < 28 || !e.man || !e.cyl || !e.bar || !e.wav) return;
      prev = now;
      if (!self._demo) self._demo = self.makeDemo(e, self.makeMannequin, function (i) {{ self.setState({{ i: i }}); }});
      self._demo.frame(now);
    }};
    this._raf = requestAnimationFrame(loop);
  }}
  componentWillUnmount() {{ this._dead = true; cancelAnimationFrame(this._raf); }}
  renderVals() {{
    var self = this, SC = {SCJ}, st = this.state || {{}}, i = st.i == null ? 0 : st.i, sel = st.sel == null ? -1 : st.sel;
    var ref = function (k) {{ self._refs = self._refs || {{}}; return self._refs[k] || (self._refs[k] = function (el) {{ self._els = self._els || {{}}; if (el) self._els[k] = el; }}); }};
    var pill = function (n) {{ var on = sel === n, now = sel < 0 && n === i, c = n < 0 ? '#8B7CFF' : SC[n][2]; return {{ label: n < 0 ? '순서대로' : SC[n][0], on: on, go: function () {{ self.setState({{ sel: n }}); if (self._demo) self._demo.set(n < 0 ? null : n); }}, style: {{ minHeight: '44px', padding: '0 16px', borderRadius: '10px', fontFamily: 'inherit', fontSize: '16px', cursor: 'pointer', border: '1px solid ' + (on || now ? c : '#34344A'), background: on ? c : '#171722', color: on ? '#0B0B10' : now ? c : '#E6E6F0', fontWeight: on ? 700 : 500 }} }}; }};
    var s = i < 0 ? ['3D를 쓸 수 없는 브라우저입니다', 'WebGL을 켜 주세요', '#FFB020'] : SC[i];
    return {{ man: ref('man'), cyl: ref('cyl'), bar: ref('bar'), wav: ref('wav'), title: s[0], desc: s[1], color: s[2], pills: [-1, 0, 1, 2, 3, 4, 5].map(pill) }};
  }}
}}
</script>
</body>
</html>
'''
open('../project/S1.dc.html','w',encoding='utf-8').write(dc)
page=f'''<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>시연 시나리오 화면</title><style>
*{{box-sizing:border-box}}html,body{{margin:0;background:#07070B}}
#root{{width:100%;height:100vh;height:100dvh;padding:18px 20px 20px;color:#F2F2F5;{F};display:flex;flex-direction:column;gap:14px}}
.pill{{{BTN}#34344A;background:#171722;color:#E6E6F0;font-weight:500}}.pill.now{{border-color:var(--c);color:var(--c)}}.pill[aria-pressed=true]{{background:var(--c);border-color:var(--c);color:#0B0B10;font-weight:700}}
.pill:focus-visible{{outline:3px solid #fff;outline-offset:2px}}
@media(max-width:820px){{#root{{height:auto;padding:14px}}#grid{{display:flex!important;flex-direction:column;flex:none!important}}.panel{{height:62vw;min-height:260px!important}}#head>div:first-child{{flex-direction:column;gap:2px!important}}#ttl{{font-size:26px!important}}#dsc{{font-size:16px!important}}.pill{{font-size:15px;padding:0 12px}}}}
</style></head><body><main id="root"><div id="head" style="{HEAD}"><div style="display: flex; align-items: baseline; gap: 16px"><h1 id="ttl" style="margin: 0; font-size: 32px; font-weight: 700">불러오는 중…</h1><p id="dsc" style="margin: 0; font-size: 20px; color: #D4D4E0"></p></div><div id="pills" style="display: flex; flex-wrap: wrap; gap: 8px"></div></div>
<div id="grid" style="{GR}">{grid(lambda k: f'id="{k}"')}</div></main>
<script>
{ENG}
{DEMO}
var SC={SCJ},$=function(i){{return document.getElementById(i)}},sel=-1,prev=0;
var demo=makeDemo({{man:$('man'),cyl:$('cyl'),bar:$('bar'),wav:$('wav')}},makeMannequin,scene);
[-1,0,1,2,3,4,5].forEach(function(n){{var b=document.createElement('button');b.className='pill';b.textContent=n<0?'순서대로':SC[n][0];b.dataset.n=n;b.style.setProperty('--c',n<0?'#8B7CFF':SC[n][2]);b.setAttribute('aria-pressed',n===-1);b.onclick=function(){{sel=n;demo.set(n<0?null:n);document.querySelectorAll('.pill').forEach(function(x){{x.setAttribute('aria-pressed',+x.dataset.n===n)}})}};$('pills').appendChild(b)}});
function scene(i){{var s=i<0?['3D를 쓸 수 없는 브라우저입니다','WebGL을 켜 주세요','#FFB020']:SC[i];$('ttl').textContent=s[0];$('ttl').style.color=s[2];$('dsc').textContent=s[1];document.querySelectorAll('.pill').forEach(function(x){{x.classList.toggle('now',sel<0&&+x.dataset.n===i)}})}}
function loop(n){{requestAnimationFrame(loop);if(n-prev<28)return;prev=n;demo.frame(n)}}requestAnimationFrame(loop);
</script></body></html>'''
open('../sr.html','w',encoding='utf-8').write(page)
open('../../demo-scenario.html','w',encoding='utf-8').write(page)
print('ok')
