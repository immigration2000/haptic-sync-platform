s=open('mannequin_j.js',encoding='utf-8').read()
def R(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:70]); s=s.replace(a,b)
R("    var O = [0, 0.515 + 0.1 * p.L0, 0],","    var O = S.seatType === 'small' ? add([0, 0.35 + 0.1 * p.L0, -0.03], rot(p, 1)([0, 0.165, 0.03])) : [0, 0.515 + 0.1 * p.L0 + (S.seatType === 'fixed' ? 0.028 * Math.abs(p.R1) + 0.016 * Math.abs(p.R2) : 0), 0],")
R("  if (S.seatType === 'saddle') {","""  if (S.seatType === 'fixed') { G.pouf = loft([[-0.3, 0.004], [-0.3, 0.148], [-0.24, 0.15], [-0.14, 0.15], [-0.07, 0.15], [-0.03, 0.153], [-0.008, 0.146], [0.003, 0.11], [0.006, 0.05], [0.006, 0.004]], 44); G.sleeve = solid([[0.02, 0.004], [0.02, 0.172], [0.03, 0.178], [0.2, 0.168], [0.218, 0.168], [0.224, 0.162], [0.222, 0.152], [0.2, 0.151]]); G.pRing = torus(0.15, 0.0055); G.sRing = torus(0.166, 0.008); G.pGlow = torus(0.2, 0.007); }
  if (S.seatType === 'small') { G.pad = loft([[-0.045, 0.004], [-0.045, 0.03], [-0.038, 0.07], [-0.022, 0.1], [-0.004, 0.108], [0.01, 0.1], [0.019, 0.075], [0.023, 0.04], [0.024, 0.004]], 34); G.pRing = torus(0.107, 0.006); G.sFoot = disc(0.19, 0.012); G.pGlow = torus(0.192, 0.007); }
  if (S.seatType === 'saddle') {""")
R("    if (ty === 'saddle') {","""    if (ty === 'fixed') {
      var ty0 = 0.515 + 0.1 * p.L0 - 0.106; put(G.pouf, rframe([0, ty0, -0.03], I), cu);
      [0.035, 0.085, 0.135, 0.185].forEach(function (dy) { put(G.pRing, rframe([0, ty0 - dy, -0.03], I), me); });
      put(G.sleeve, rframe([0, 0, -0.03], I)); put(G.sRing, rframe([0, 0.218, -0.03], I), me); put(G.sRing, rframe([0, 0.034, -0.03], I, [1.07, 0.8, 1.07]), me); glow(G.pGlow, rframe([0, 0.012, -0.03], I));
    } else if (ty === 'small') {
      var sp = loc([0, -0.12, -0.03]), jn = [0, 0.35 + 0.1 * p.L0, -0.03]; put(G.pad, rframe(sp, B), cu); glow(G.pRing, rframe(loc([0, -0.126, -0.03]), B));
      rod([0, 0.02, -0.03], [0, 0.225, -0.03], 0.032, st); rod([0, 0.2, -0.03], jn, 0.022, me); dot3(jn, 0.036, me); put(G.sFoot, rframe([0, 0.012, -0.03], I)); glow(G.pGlow, rframe([0, 0.012, -0.03], I));
    } else if (ty === 'saddle') {""")
open('mannequin_k.js','w',encoding='utf-8').write(s)
b=open('build_j.py',encoding='utf-8').read().replace("'mannequin_j.js'","'mannequin_k.js'")
a=b.index('ST=['); z=b.index(']\n',b.index("('J6'"))+2
base="'K':1,'C':'#E9DFD2','hC':'#6b4a3a','sK':3,'sC':'#1b1a1f','cu':'#7A2E3E','me':'#E0B15A'"
b=b[:a]+"ST=[\n"+"".join(f" ('{k}','{n}','{d}','#2b2436','#100e16',{{{base},'seatType':'{t}'}}),\n" for k,n,d,t in [('K1','고정 의자','의자는 위아래로만 움직이고, 회전·기울기는 몸만 움직임','fixed'),('K2','작은 의자','막대는 똑바로 서 있고, 위의 작은 방석만 몸과 같이 움직임','small')])+"]\n"+b[z:]
for x,y in [('좌석 디자인 샘플 6종','의자 2가지 버전'),("'../j.html'","'../k.html'"),('seat-samples.html','seat-2versions.html'),('repeat(3,minmax(0,1fr))','repeat(2,minmax(0,1fr))'),('max-width:1320px','max-width:1120px'),('좌석이 축별로 움직이는','마네킹이 축별로 움직이는')]:
    assert x in b,x; b=b.replace(x,y)
open('build_k.py','w',encoding='utf-8').write(b)
