s=open('mannequin_t.js',encoding='utf-8').read()
def R(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:90]); s=s.replace(a,b)
R("in vec3 p;in vec3 n;uniform mat4 VP,M;out vec3 W,N,L;void main(){vec4 w=M*vec4(p,1.);W=w.xyz;N=mat3(M)*n;L=p;gl_Position=VP*w;}","in vec3 p;in vec3 n;in vec4 bi,bw;in float sm;uniform mat4 VP,M,BM[17];uniform int SK;out vec3 W,N,L;out float S;void main(){mat4 X=M;S=0.;if(SK==1){X=BM[int(bi.x)]*bw.x+BM[int(bi.y)]*bw.y+BM[int(bi.z)]*bw.z+BM[int(bi.w)]*bw.w;S=sm;}vec4 w=X*vec4(p,1.);W=w.xyz;N=mat3(X)*n;L=p;gl_Position=VP*w;}")
R("gl.bindAttribLocation(pr, 1, 'n');","gl.bindAttribLocation(pr, 1, 'n'); gl.bindAttribLocation(pr, 2, 'bi'); gl.bindAttribLocation(pr, 3, 'bw'); gl.bindAttribLocation(pr, 4, 'sm');")
R("'K', 'T']","'K', 'T', 'SK', 'BM']")
R("\n  var still = {};\n","\n"+open('body.js',encoding='utf-8').read()+"\n  var still = {};\n")
R("    var bl = function (P, r, c) {","    var caps = []; if (S.real) put = function (m, M) { caps.push([m, M]); };\n    var bl = function (P, r, c) {")
R("    if (S.still && still[S.still]) put(","    if (S.real) caps.spine = [rframe(O, B)].concat([0.14, 0.27, 0.4].map(function (y) { return rframe(at(y), rot(p, kOf(y))); })); else if (S.still && still[S.still]) put(")
R("    return D.concat(seatOf(p, O, B));","""    if (S.real) {
      caps.spine.push(rframe(HO, HR)); if (p.rest) return caps; if (!BP) bodyInit();
      var f = function (g) { return caps.filter(function (c) { return c[0] === g; }).map(function (c) { return c[1]; }); }, Ms = caps.spine.slice(); [G.thigh, G.shin, G.footB, G.upper, G.fore, G.hand].forEach(function (g) { Ms = Ms.concat(f(g)); });
      var mats = []; Ms.forEach(function (M, i) { mats = mats.concat(mm(M, BP.inv[i])); }); mats = new Float32Array(mats);
      BP.body.forEach(function (m) { m.mats = mats; D.push([m, rframe([0, 0, 0], I), body]); }); BP.hair.mats = mats; D.push([BP.hair, rframe([0, 0, 0], I), S.hair || body]);
    }
    return D.concat(seatOf(p, O, B));""")
R("var one = function (m, M, c, A) { gl.bindVertexArray(m.va);","var one = function (m, M, c, A) { gl.bindVertexArray(m.va); gl.uniform1i(U.SK, m.skin ? 1 : 0); if (m.skin) gl.uniformMatrix4fv(U.BM, false, m.mats);")
R("gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);","gl.drawElements(gl.TRIANGLES, m.n, m.skin ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);")
R("return { look:","return { body: function () { return BP; }, look:")
assert s.count("[0.158 * s, 0, -0.012]")==1; s=s.replace("[0.158 * s, 0, -0.012]","[(S.real ? 0.15 : 0.158) * s, 0, -0.012]")
R("var sp = loc([0, -0.12, -0.03]), jn","var sp = loc([0, S.real ? -0.119 : -0.12, -0.03]), jn")
open('mannequin_r.js','w',encoding='utf-8').write(s)
open('../r.html','w',encoding='utf-8').write('''<!doctype html><meta charset="utf-8"><body style="margin:0;background:#14121a;display:grid;grid-template-columns:repeat(3,1fr);gap:4px">'''+''.join(f'<canvas id="r{i}" width="900" height="800" style="width:100%"></canvas>' for i in range(3))+'''<script>
'''+s+'''
var gc=document.createElement('canvas');gc.width=900;gc.height=800;var LK={iv:{K:1,C:'#E9DFD2',hC:'#6b4a3a'},ne:{K:9,C:'#FF3D7F',hC:'#FF3D7F',A:'#7A5CFF'}},m,err='';
var n0=performance.now();try{m=makeMannequin(gc,{K:1,C:'#E9DFD2',hC:'#6b4a3a',A:'#7A5CFF',sK:6,sC:'#FF3D7F',seatType:'small',cu:'#4a1838',me:'#c9b8ff',cyl:1,real:1},{dur:6})}catch(e){err=''+e.stack}
function shot(v,lk){v.forEach(function(x,i){m.look(null,null,LK[lk||'iv']);m.draw(0,x);var g=document.getElementById('r'+i).getContext('2d');g.clearRect(0,0,900,800);g.drawImage(gc,0,0)})}
</script>''')
