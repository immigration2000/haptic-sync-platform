import json
p='../project/canvas.json'; c=json.load(open(p,encoding='utf-8'))
assert len(c['boards'])==26 and 'I1.dc.html' not in c['boards']
for i,n in enumerate(['쇼룸 아이보리','원목 관절 인형','블랙 & 골드','홀로그램','로우폴리','네온 실루엣']):
    f=f'I{i+1}.dc.html'; c['boards'][f]={"x":i*600,"y":6580,"w":520,"h":680,"title":f"I{i+1} · 여성 {n}","is_interactive":True}; c['order'].append(f)
c['notes']['rowI']={"x":0,"y":6320,"text":"I. 여성 체형 마네킹 — 6종","kind":"title1","maxW":3520}
json.dump(c,open(p,'w',encoding='utf-8'),ensure_ascii=False)
