import json
p='../project/canvas.json'; c=json.load(open(p,encoding='utf-8'))
assert len(c['boards'])==32 and 'J1.dc.html' not in c['boards']
for i,n in enumerate(['안장형','축 계기판','짐벌 링','6다리 시뮬레이터','트위스트 타워','지구본 볼']):
    f=f'J{i+1}.dc.html'; c['boards'][f]={"x":i*600,"y":7620,"w":520,"h":680,"title":f"J{i+1} · 좌석 {n}","is_interactive":True}; c['order'].append(f)
c['notes']['rowJ']={"x":0,"y":7360,"text":"J. 좌석 디자인 — 6종","kind":"title1","maxW":3520}
json.dump(c,open(p,'w',encoding='utf-8'),ensure_ascii=False)
