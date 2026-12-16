L=open('mannequin_t.js',encoding='utf-8').read().split('\n')
def at(start, n=0):
    k=[i for i,l in enumerate(L) if l.strip().startswith(start)]
    assert len(k)>n,(start,k); return k[n]
def drop(a,b): 
    global L; L=L[:a]+L[b:]
# 셰이더: 안 쓰는 재질 제거
for s in ("'else if(K==2)","'else if(K==5)"): i=at(s); drop(i,i+1)
i=at("function bone("); drop(i,i+1)
i=at("if (S.seg) {"); j=at("} else {"); drop(i,j+1)                       # 분절형
i=at("var torsoMesh"); assert L[i-1].strip()=='}'; L[i]="  var torsoMesh = mesh(new Array(TN * NS).fill([0, 0, 0]), TN, true);"; drop(i-1,i)
i=at("function sim(t)"); j=at("function rot(p, k)"); drop(i,j)
i=at("function tile("); drop(i,i+1)
i=at("if (S.seatType === 'fixed')"); drop(i,i+1)
i=at("if (S.seatType === 'small')"); small=L[i].strip()[len("if (S.seatType === 'small') { "):-2]; j=at("function seatOf("); k=at("// ── 정밀 보기")
body=L[j:k]; pick=lambda s:[l for l in body if l.strip().startswith(s)][0].strip()
sp=pick("var sp = loc("); rd=pick("rod([0, 0.02, -0.03], [0, 0.225")
L[i:k]=["  "+x.strip()+";" for x in small.rstrip(';').split('; G.')[:1]]+["  G."+x.strip().rstrip(';')+";" for x in small.rstrip(';').split('; G.')[1:]]+[
"  function seatOf(p, B, loc) {",
"    var D = [], st = S.seat, cu = { K: 1, C: hex(S.cu) }, me = { K: 8, C: hex(S.me) };",
"    var put = function (m, M, c) { D.push([m, M, c || st, 1]); }, glow = function (m, M) { D.push([m, M, { K: 7, C: [1, 1, 1] }, 2]); };",
"    var rod = function (A, Q, r, c) { put(G.rod, rodM(A, Q, r), c); }, dot3 = function (P, r, c) { put(G.b, rframe(P, I, [r, r, r]), c); };",
"    "+sp, "    "+rd, "    return D;","  }",""]
i=at("// ── 좌석 6종"); L[i]="  // ── 의자: 막대는 똑바로 서 있고 방석만 몸을 따라 기운다 ──"
i=at("if (S.cyl) {"); e=[x for x in range(i,i+8) if L[x]=='  }'][0]; L[e:e+1]=[]; L[i:i+1]=[]
# 자세
i=at("var still = {};"); drop(i,i+1)
i=at("if (S.still && still[S.still])"); k=at("var HR = rot(p, 0.22)")
pts=[l for l in L[i:k] if l.strip().startswith('var pts = [];')][0].strip()
L[i:k]=["    "+pts,"    gl.bindBuffer(gl.ARRAY_BUFFER, torsoMesh.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts(pts, TN)); put(torsoMesh, rframe([0, 0, 0], I));"]
i=at("if (S.seg) { bl(hip"); drop(i,i+1)
i=at("var bl = function"); drop(i,i+1)
s='\n'.join(L)
def R(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
R("if(K==5)n=normalize(cross(dFdx(W),dFdy(W)));","")
R("function makeMannequin(cv, S, opt) {","function makeEngine(cv, S) {")
a=s.index("    var O = S.seatType === 'small' ? "); b=s.index(", kOf = function (y)"); s=s[:a]+"    var O = add([0, 0.35 + 0.1 * p.L0, -0.03], rot(p, 1)([0, 0.165, 0.03]))"+s[b:]
R("return D.concat(seatOf(p, O, B));","return D.concat(seatOf(p, B, function (v) { return add(O, B(v)); }));")
R("var on = function (k) { return p.k === k || p.k === 'ALL' || p.k === 'AUTO'; }, put","var on = function (k) { return p.on[k]; }, put")
a=s.index("  var PH = [['L0', 1.3]"); b=s.index(", EL = {",a); s=s[:a]+"  var AZ = { L0: 1.3, R0: 0.5, R1: 0, R2: 1.4, ALL: 0.7, AUTO: 0.7 }"+s[b:]
a=s.index("  function draw(t, view) {"); b=s.index("    var T = cy ?",a)
s=s[:a]+"""  function draw(p, t, view) {
    var cy = view === 'cyl', cs = cams[view] || (cams[view] = { cam: null, t: 0 }), az = AZ[p.k] + (p.k === 'ALL' || p.k === 'AUTO' ? Math.sin(t * 0.4) * 0.3 : 0), el = EL[p.k], cam = cs.cam || (cs.cam = [az, el]);
    var dt = Math.max(0, Math.min(0.5, t - cs.t)), q = 1 - Math.exp(-dt * 4); cs.t = t; cam[0] += (az - cam[0]) * q; cam[1] += (el - cam[1]) * q;
"""+s[b:]
a=s.index("    if (fx) {"); b=s.index("    var sd = [",a); s=s[:a]+s[b:]
R("  var cam = null, lastT = 0, AX","  var AX")
a=s.index("    var L = D.filter("); b=s.index("    if (cy) { gl.enable",a); s=s[:a]+"    D.forEach(function (o) { if (!o[3]) one(o[0], o[1], o[2], accent); });\n"+s[b:]
R("    return p;\n  }\n","  }\n")
a=s.index("  return { look:"); b=s.index("project: function"); s=s[:a]+"  return { draw: draw, "+s[b:]
R(" var out = [], cr"," var out = [], cr") if " var out = [], cr" in s else None
ENG=s.rstrip()
APP=open('stage_app.js',encoding='utf-8').read()
ind='\n'.join(('  '+l if l else l) for l in ENG.split('\n'))
out=APP.replace('/*__ENGINE__*/',ind)
open('pulse-stage.generated.js','w',encoding='utf-8',newline='\n').write(out)
for w in ('S.seg','S.still','seatType','opt.','sim(','PH['):
    print(w,out.count(w))
