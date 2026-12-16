s=open('mannequin_s.js',encoding='utf-8').read()
def R(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:80]); s=s.replace(a,b)
L=s.split('\n')
i=[k for k,l in enumerate(L) if l.strip().startswith('function bust(x, y)')]; j=[k for k,l in enumerate(L) if l.strip().startswith('function ringPts(r, F)')]
assert len(i)==1 and len(j)==1
L[i[0]]=r'''  // 가슴 형태: 좌우 봉우리를 둥근 돔으로 만든다. up/dn 위·아래 반지름, pu/pd 위·아래 둥근 정도(작을수록 봉긋), sag 처짐, out 벌어짐, sq 각짐
  function bustRaw(x, y) {
    var b = S.bust, one = function (sd) {
      var dx = (x - b.cx * sd) * sd, u = dx / (dx > 0 ? b.ro : b.ri), v = (y - b.cy) / (y > b.cy ? b.up : b.dn), n = b.sq || 2, r = Math.pow(Math.pow(Math.abs(u), n) + Math.pow(Math.abs(v), n), 1 / n);
      if (r >= 1) return 0; var k = Math.max(0, Math.min(1, v + 0.5)); k = k * k * (3 - 2 * k);
      return Math.pow(1 - r * r, b.pd + (b.pu - b.pd) * k);
    }, p = one(1), q = one(-1), w = b.mix || 4;'''+'\n'+open('bust_smooth.js',encoding='utf-8').read().rstrip()
L[j[0]]=r'''  function ringPts(r, F) {
    var o = [], b = S.bust;
    for (var j = 0; j < NS; j++) {
      var a = j / NS * 6.28318, sn = Math.sin(a), x = r[1] * Math.cos(a), y = r[0], z = (r[3] || 0) + r[2] * sn;
      if (r[4] != null && sn > 0 && b) { var cc = b.c || (b.c = {}), ck = r[4] + '_' + j, cv2 = cc[ck] || (cc[ck] = [Math.min(1, sn * 1.8) * bustH(x, r[4]), Math.min(1, sn * 1.8) * bodyD(x, r[4])]), h = cv2[0]; z += b.amp * h + cv2[1]; y -= (b.sag || 0) * h; x += (x < 0 ? -1 : 1) * (b.out || 0) * h; }
      o.push(F([x, y, z]));
    }
    return o;
  }'''
s='\n'.join(L)
R("var TN = S.nr ? 17 : 64","var TN = S.nr ? 17 : (S.tn || 64)")
R("      gl.bindBuffer(gl.ARRAY_BUFFER, torsoMesh.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts(pts, TN)); put(torsoMesh, rframe([0, 0, 0], I));","      if (S.still) put(still[S.still] = mesh(pts, TN), rframe([0, 0, 0], I)); else { gl.bindBuffer(gl.ARRAY_BUFFER, torsoMesh.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts(pts, TN)); put(torsoMesh, rframe([0, 0, 0], I)); }")
R("    if (torsoMesh) {\n      var pts","    if (S.still && still[S.still]) put(still[S.still], rframe([0, 0, 0], I)); else if (torsoMesh) {\n      var pts")
R("\n  function pose(p) {","\n  var still = {};\n  function pose(p) {")
R("var cy = view === 'cyl',","var fx = view && view.az != null ? view : null, cy = view === 'cyl',")
R("    var sd = [Math.cos(cam[0]), 0, -Math.sin(cam[0])]","    if (fx) { p = { k: 'L0', i: 0, L0: 0, R0: 0, R1: 0, R2: 0 }; cam = [fx.az, fx.el]; T = fx.T; d = fx.d; E = [T[0] + Math.sin(cam[0]) * Math.cos(cam[1]) * d, T[1] + Math.sin(cam[1]) * d, T[2] + Math.cos(cam[0]) * Math.cos(cam[1]) * d]; }\n    var sd = [Math.cos(cam[0]), 0, -Math.sin(cam[0])]")
R("return { draw: draw,","return { look: function (b, key, c) { S.bust = b; S.still = key; body = S.body = { K: c.K, C: hex(c.C) }; S.hair = { K: c.hK || c.K, C: hex(c.hC) }; accent = c.A ? hex(c.A) : [1, 1, 1]; }, draw: draw,")
# 네온(굴곡 강조): 기존 네온 테두리에 부드러운 보라 음영과 하이라이트를 더한다
R("'else{o=vec4(pow(A,vec3(1./2.2)),1.);return;}' +","'else if(K==9){float e=pow(1.-nv,2.4);float l=smoothstep(-.25,.75,dot(n,SD)),q=smoothstep(-.25,.75,dot(n,-SD));c=vec3(.008,.006,.014)+w*w*vec3(.085,.05,.16)+pow(max(dot(n,hv),0.),18.)*vec3(.16,.09,.26)+e*l*C*2.6+e*q*A*2.6;}' +\n    'else{o=vec4(pow(A,vec3(1./2.2)),1.);return;}' +")
open('mannequin_t.js','w',encoding='utf-8').write(s)
