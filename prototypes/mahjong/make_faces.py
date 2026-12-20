"""The 42 traditional tile faces (dots, bamboo, characters, winds, dragons, flowers, seasons),
drawn as SVG in a 30 x 40 box. The characters are brush glyph outlines from LXGW WenKai TC
(SIL Open Font License 1.1), stored in glyphs.json. Run it to rewrite faces.json."""
import json, os, urllib.parse
HERE=os.path.dirname(os.path.abspath(__file__))
R,G,B,K='#c0392b','#1f7a4d','#23498f','#1c1a17'
IV='#fbf6ea'
CJK='一二三四五六七八九萬東南西北中發春夏秋冬梅蘭菊竹'
FONTS=('<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,800&family=Geist:wght@400;500;600;700&display=swap" rel="stylesheet">'
)
BRUSH='brush'; PRINT='print'
GL=json.load(open(os.path.join(HERE,'glyphs.json')))
def txt(ch,x,y,size,col,font=BRUSH,w=700):
    g=GL['brush' if font==BRUSH else 'print'][ch]; k=size/g['upm']*1.04
    x0,y0,x1,y1=g['b']; cx=(x0+x1)/2; cy=(y0+y1)/2
    return f'<path d="{g["d"]}" fill="{col}" transform="translate({x} {y}) scale({k:.5f} {-k:.5f}) translate({-cx:.1f} {-cy:.1f})"/>'
def coin(x,y,r,c):
    return (f'<circle cx="{x}" cy="{y}" r="{r*0.86}" fill="none" stroke="{c}" stroke-width="{r*0.28:.2f}"/>'
            f'<circle cx="{x}" cy="{y}" r="{r*0.42:.2f}" fill="{c}"/><circle cx="{x}" cy="{y}" r="{r*0.16:.2f}" fill="{IV}"/>')
def stick(x,y,L,c,a=0):
    h=L/2
    return (f'<g transform="translate({x} {y}) rotate({a})"><rect x="-1.7" y="{-h}" width="3.4" height="{L}" rx="1.5" fill="{c}"/>'
            f'<rect x="-2.3" y="{-h}" width="4.6" height="1.5" rx=".7" fill="{c}"/><rect x="-2.3" y="{h-1.5}" width="4.6" height="1.5" rx=".7" fill="{c}"/>'
            f'<rect x="-2.3" y="-.75" width="4.6" height="1.5" rx=".7" fill="{c}"/><line x1="-1.1" y1="0" x2="1.1" y2="0" stroke="{IV}" stroke-width=".5"/></g>')
def dots(n):
    if n==1:
        petals=''.join(f'<circle cx="{15+7.6*__import__("math").cos(i*0.785):.2f}" cy="{20+7.6*__import__("math").sin(i*0.785):.2f}" r="1.6" fill="{R}"/>' for i in range(8))
        return f'<circle cx="15" cy="20" r="11.6" fill="none" stroke="{G}" stroke-width="1.8"/><circle cx="15" cy="20" r="9.6" fill="none" stroke="{G}" stroke-width=".6"/>{petals}'+coin(15,20,4.6,B)
    L={2:[(15,11,5.6,G),(15,29,5.6,B)],3:[(7.5,8.5,4.7,B),(15,20,4.7,R),(22.5,31.5,4.7,G)],
       4:[(9,12,5,B),(21,12,5,G),(9,28,5,G),(21,28,5,B)],
       5:[(8,9,4.6,B),(22,9,4.6,G),(15,20,4.6,R),(8,31,4.6,G),(22,31,4.6,B)],
       6:[(9,8,4.6,G),(21,8,4.6,G),(9,20,4.6,R),(21,20,4.6,R),(9,32,4.6,R),(21,32,4.6,R)],
       7:[(7,6,3.7,G),(15,11,3.7,G),(23,16,3.7,G),(10,25.5,3.7,R),(20,25.5,3.7,R),(10,34,3.7,R),(20,34,3.7,R)],
       8:[(x,y,4.1,B) for y in (6,15.3,24.7,34) for x in (9,21)],
       9:[(x,y,4.3,c) for y,c in ((8,B),(20,R),(32,G)) for x in (6.5,15,23.5)]}[n]
    return ''.join(coin(*d) for d in L)
def bird():
    return (f'<path d="M12.5 25c-4-1-7.5 1-9 5 3.6.4 6.6-.6 9-3" fill="{B}"/><path d="M12.8 26.5c-3 .9-5.3 3.7-5.6 7.6 3.3-1 5.2-3.6 6.3-6.4" fill="{R}"/>'
            f'<path d="M13.6 27.5c-1 2.6-1 5.6.4 8.3 1.7-2.6 1.8-5.6.7-8.3" fill="{G}"/>'
            f'<ellipse cx="17.4" cy="21.5" rx="6.6" ry="7.8" fill="{G}"/><path d="M12.6 19.5c3-1 6.4.2 8 3.4-2.9 1.9-6.6 1.6-8.6-1" fill="{B}"/>'
            f'<circle cx="19.6" cy="11.6" r="4.6" fill="{G}"/><path d="M17.6 7.4c.4-2 2-3.4 4-3.4-.2 1.6-1.2 2.8-2.6 3.6" fill="{R}"/>'
            f'<path d="M23.8 11.2 27 12.4l-3.3 1.1Z" fill="{R}"/><circle cx="20.8" cy="10.8" r="1.2" fill="{IV}"/><circle cx="21" cy="10.8" r=".55" fill="{K}"/>'
            f'<path d="M16 29l-1 4.6M19.4 29l1 4.6" stroke="{R}" stroke-width="1" stroke-linecap="round"/><path d="M8 35.6h17" stroke="#8a6a3a" stroke-width="1.2" stroke-linecap="round"/>')
def bamboo(n):
    if n==1: return bird()
    S={2:[(15,11,14,G),(15,29,14,B)],3:[(15,11,14,G),(9,29,14,B),(21,29,14,B)],
       4:[(9,11,14,G),(21,11,14,B),(9,29,14,B),(21,29,14,G)],
       5:[(8,11,14,G),(22,11,14,B),(15,20,13,R),(8,29,14,B),(22,29,14,G)],
       6:[(x,y,14,c) for y,c in ((11,G),(29,B)) for x in (6,15,24)],
       7:[(15,7,10,R)]+[(x,y,10,G) for y in (20,32) for x in (6,15,24)],
       9:[(x,y,10,c) for y in (8,20,32) for x,c in ((6,G),(15,R),(24,B))]}
    if n==8:
        out=''
        for y,s in ((11,1),(29,-1)):
            out+=stick(5,y,14,G)+stick(25,y,14,G)+stick(11.6,y,14.6,B,-24*s)+stick(18.4,y,14.6,B,24*s)
        return out
    return ''.join(stick(*s) for s in S[n])
NUM='一二三四五六七八九'
def chars(n,font=BRUSH): return txt(NUM[n-1],15,10.5,13,K,font)+txt('萬',15,28,18,R,font)
def wind(ch,font=BRUSH): return txt(ch,15,20,23,K,font)
def dragon(k,font=BRUSH):
    if k=='white': return f'<rect x="4.5" y="5" width="21" height="30" rx="1.5" fill="none" stroke="{B}" stroke-width="2.2"/><rect x="7.4" y="8" width="15.2" height="24" rx="1" fill="none" stroke="{B}" stroke-width=".8"/>'
    return txt({'red':'中','green':'發'}[k],15,20,25,{'red':R,'green':G}[k],font)
import math
def motif(k):
    cx,cy=19,11
    if k in('plum','spring'):
        col='#d6547a' if k=='plum' else '#e48aa6'
        p=''.join(f'<circle cx="{cx+3*math.cos(i*1.2566-1.57):.2f}" cy="{cy+3*math.sin(i*1.2566-1.57):.2f}" r="2" fill="{col}"/>' for i in range(5))
        lf='' if k=='plum' else f'<path d="M{cx-4} {cy+5}c1-2.4 3-3 4.6-2.2-.8 2-2.6 2.8-4.6 2.2Z" fill="{G}"/>'
        return lf+p+f'<circle cx="{cx}" cy="{cy}" r="1.2" fill="#e2b43a"/>'
    if k=='orchid':
        return ''.join(f'<ellipse cx="{cx}" cy="{cy-3}" rx="1.5" ry="3.6" fill="#7a4aa0" transform="rotate({a} {cx} {cy})"/>' for a in (-50,0,50))+f'<circle cx="{cx}" cy="{cy}" r="1.1" fill="#e2b43a"/>'
    if k=='chrys':
        return ''.join(f'<ellipse cx="{cx}" cy="{cy-3}" rx="1.1" ry="2.9" fill="#d98a1c" transform="rotate({a} {cx} {cy})"/>' for a in range(0,360,30))+f'<circle cx="{cx}" cy="{cy}" r="1.6" fill="{R}"/>'
    if k=='bamboo':
        return ''.join(f'<path d="M{cx} {cy+4}c-.8-3.8.2-7 2.4-9 .9 3-.2 6.4-2.4 9Z" fill="{G}" transform="rotate({a} {cx} {cy+4})"/>' for a in (-40,0,40))
    if k=='summer':
        return f'<circle cx="{cx}" cy="{cy}" r="2.8" fill="{R}"/>'+''.join(f'<line x1="{cx+4.2*math.cos(a):.2f}" y1="{cy+4.2*math.sin(a):.2f}" x2="{cx+5.8*math.cos(a):.2f}" y2="{cy+5.8*math.sin(a):.2f}" stroke="{R}" stroke-width="1" stroke-linecap="round"/>' for a in [i*0.785 for i in range(8)])
    if k=='autumn':
        return f'<path d="M{cx} {cy-5}l1.6 3 3-1-1 3.2 2.4 1.6-3.2 1 .6 2.6-3.4-1.4-3.4 1.4.6-2.6-3.2-1 2.4-1.6-1-3.2 3 1Z" fill="#d06a1c"/><path d="M{cx} {cy+2}v4" stroke="#8a4a1a" stroke-width=".9" stroke-linecap="round"/>'
    if k=='winter':
        return f'<g stroke="{B}" stroke-width="1" stroke-linecap="round">'+''.join(f'<line x1="{cx}" y1="{cy}" x2="{cx+5*math.cos(a):.2f}" y2="{cy+5*math.sin(a):.2f}"/>' for a in [i*1.047 for i in range(6)])+'</g>'
def bonus(n,ch,k,num_col,ch_col):
    return (f'<text x="5.5" y="6.5" font-family="Geist,sans-serif" font-weight="700" font-size="6.5" fill="{num_col}" text-anchor="middle" dominant-baseline="central">{n}</text>'
            +motif(k)+txt(ch,15,28.5,16,ch_col))
SET=[('Dots',[('%d dots'%n,dots(n)) for n in range(1,10)]),
     ('Bamboo',[('%d bamboo'%n,bamboo(n)) for n in range(1,10)]),
     ('Characters',[('%d characters'%n,chars(n)) for n in range(1,10)]),
     ('Winds and dragons',[('East wind',wind('東')),('South wind',wind('南')),('West wind',wind('西')),('North wind',wind('北')),('Red dragon',dragon('red')),('Green dragon',dragon('green')),('White dragon',dragon('white'))]),
     ('Flowers and seasons',[('Plum',bonus(1,'梅','plum',R,G)),('Orchid',bonus(2,'蘭','orchid',R,G)),('Chrysanthemum',bonus(3,'菊','chrys',R,G)),('Bamboo flower',bonus(4,'竹','bamboo',R,G)),
       ('Spring',bonus(1,'春','spring',B,R)),('Summer',bonus(2,'夏','summer',B,R)),('Autumn',bonus(3,'秋','autumn',B,R)),('Winter',bonus(4,'冬','winter',B,R))])]
EDGE=[('#e6d7b8',2),('#d8c49c',1),('#2f7a5b',3),('#24604a',2)]
RIM='inset 0 1px 0 rgba(255,255,255,.9), inset 0 0 0 1px rgba(150,120,70,.22)'
def shadow(scale,light):
    parts=[];d=0
    for c,px in EDGE:
        for _ in range(px):
            d+=1; parts.append(f'{d*scale*0.45:.1f}px {d*scale:.1f}px 0 {c}')
    parts.append(f'{d*scale*0.6:.1f}px {d*scale+6:.1f}px {10*scale+6:.0f}px rgba(0,0,0,{0.18 if light else 0.45})')
    return ', '.join(parts)
def tile(face,w,h,light=False,state='free',x=None,y=None,z=0):
    name,inner=face; sc=w/56
    sh=shadow(sc,light)+', '+RIM; lift=''
    if state=='picked':
        lift=f'transform:translateY({-6*sc:.0f}px);'; sh=f'0 0 0 {max(2,2.5*sc):.1f}px #f0b46a, 0 {14*sc:.0f}px {24*sc:.0f}px rgba(0,0,0,.35), '+sh
    filt={'blocked':'filter:brightness(.93) saturate(.7);' if light else 'filter:brightness(.74) saturate(.75);'}.get(state,'')
    pos=f'position:absolute;left:{x}px;top:{y}px;z-index:{z};' if x is not None else 'position:relative;flex:none;'
    pad=max(2,int(w*0.07))
    return (f'<div role="img" aria-label="{name}" style="{pos}width:{w}px;height:{h}px;box-sizing:border-box;padding:{pad}px;border-radius:{max(4,int(w*0.15))}px;'
            f'background:linear-gradient(160deg,#fffaf0 0%,#f3e9d4 100%);box-shadow:{sh};{lift}{filt}">'
            f'<svg width="100%" height="100%" viewBox="0 0 30 40" aria-hidden="true" style="display:block;overflow:visible">{inner}</svg></div>')

if __name__ == '__main__':
    faces = []
    for group, row in SET:
        for name, inner in row:
            faces.append({'name': name, 'group': group, 'svg': f'<svg xmlns="http://www.w3.org/2000/svg" width="360" height="480" viewBox="0 0 30 40">{inner}</svg>'})
    # The prototype's copy, and the app's (src/lib/features/mahjong/board/faces.json).
    for path in (os.path.join(HERE, 'faces.json'),
                 os.path.join(HERE, '..', '..', 'src', 'lib', 'features', 'mahjong', 'board', 'faces.json')):
        json.dump(faces, open(path, 'w'), ensure_ascii=False)
    print(len(faces), 'faces written to faces.json (prototype and app)')
