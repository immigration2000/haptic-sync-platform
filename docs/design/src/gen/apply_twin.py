import re
P = '../project/G1.dc.html'
s = open(P, encoding='utf-8').read()
a = s.index('  drawTwin(cv, r, t) {'); b = s.index('  drawCut(cv, r) {')
s = s[:a] + open('twin.js', encoding='utf-8').read() + s[b:]
s = s.replace('G1 · 디지털 트윈 — 실물과 같이 움직이는 화면', 'G1 · 디지털 트윈 — 금속 본체 기기')
open(P, 'w', encoding='utf-8').write(s)
body = re.search(r'<x-dc>.*?</helmet>(.*)</x-dc>', s, re.S).group(1)
body = body.replace('ref="{{ setA }}"', 'id="ca"').replace('ref="{{ setB }}"', 'id="cb"').replace('ref="{{ setC }}"', 'id="cc"').replace('{{ caption }}', '<span id="cap"></span>')
src = re.search(r'<script type="text/x-dc" data-dc-script[^>]*>(.*?)</script>', s, re.S).group(1).replace('class Component extends DCLogic', 'var V = class extends DCLogic', 1)
head = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>G1 디지털 트윈 — 금속 본체 기기</title></head><body style="margin:0;background:#0E0E14;display:flex;justify-content:center;font-family:Inter,sans-serif">'
tail = '<script>class DCLogic{constructor(){this.state={};}setState(o){Object.assign(this.state,o);document.getElementById("cap").textContent=this.state.cap;}}\n' + src + '\n;var i=new V();i._a=document.getElementById("ca");i._b=document.getElementById("cb");i._c=document.getElementById("cc");i.componentDidMount();</script></body></html>'
out = head + body + tail
open('../g1test.html', 'w', encoding='utf-8').write(out)
open('../../digital-twin-g1.html', 'w', encoding='utf-8').write(out)
print('ok', s.count('drawTwin'))
