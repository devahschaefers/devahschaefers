"""Author the forest's editable pen drawings. No raster input or traced artwork.
Run python3 scripts/forest-art.py; verify exports with Inkscape at 2x.
Each data-part group is a rig part in its own pivot coordinates. Its transform
is the default pose for Inkscape; animation uses the same paths with live pivots.
"""
from pathlib import Path
from math import sin, cos, pi
import random

OUT = Path(__file__).resolve().parents[1] / 'public/worlds/forest'
OUT.mkdir(parents=True, exist_ok=True)
INK='#9a968e'; PAPER='#201f24'; VIOLET='#8e94cd'
def p(d, fill='none', stroke='ink', width=.8, opacity=1):
    colors={'ink':INK,'paper':PAPER,'violet':VIOLET,'none':'none'}
    return f'<path d="{d}" fill="{colors.get(fill,fill)}" stroke="{colors.get(stroke,stroke)}" data-fill="{fill}" data-stroke="{stroke}" stroke-width="{width}" opacity="{opacity}"/>'
def oval(x,y,rx,ry,fill='none',stroke='ink',width=.8,opacity=1):
    return p(f'M{x-rx:g} {y:g}a{rx:g} {ry:g} 0 1 0 {2*rx:g} 0a{rx:g} {ry:g} 0 1 0 {-2*rx:g} 0',fill,stroke,width,opacity)
def group(name, body, transform='', pivot='0 0'):
    return f'<g id="{name}" data-part="{name}" data-pivot="{pivot}" transform="{transform}">{body}</g>'
def save(name,box,groups,title):
    OUT.joinpath(name+'.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="{box}" stroke-linecap="round" stroke-linejoin="round"><title>{title}</title><desc>Original forest ink drawing. Editable SVG rig; upper-left light, charcoal paper, muted ink and violet.</desc>{groups}</svg>'.replace('><', '>\n<'))

# BEAR. Heavy shoulder wedge, small rounded ears, broad rump, short feet.
body=p('M-22 -6 C-27 -21 -20 -35 -8 -38 C4 -43 17 -36 27 -39 C37 -49 53 -46 62 -35 L69 -21 Q71 -10 64 -3 L59 0 L57 5 L51 3 Q38 13 20 10 L16 12 L12 9 Q-2 12 -12 8 L-16 9 L-16 5 Q-23 2 -22 -6Z','paper',width=1.15)
body+=p('M-20 -16 Q-20 -30 -8 -33 M-15 -12 Q-16 -20 -10 -24 M-11 -9 L-8 -16 M-7 -8 L-4 -14 M-3 -7 L0 -13 M2 -6 L5 -12 M7 -5 L10 -11 M12 -4 L15 -10 M17 -3 L20 -9 M22 -3 L25 -9 M27 -4 L30 -10 M32 -5 L35 -11 M37 -7 L40 -13 M42 -9 L45 -15 M47 -13 L50 -19 M51 -16 L54 -22 M55 -20 L58 -26',width=.65,opacity=.8)
body+=p('M29 -37 Q35 -41 42 -41 M31 -34 L34 -38 M35 -33 L38 -37 M39 -32 L42 -36 M43 -30 L46 -35 M47 -28 L50 -33 M51 -26 L54 -31 M-9 1 L-3 5 M-4 -1 L3 4 M1 -2 L9 4 M7 -3 L15 3 M13 -4 L21 2 M19 -5 L27 1 M25 -6 L33 0 M31 -7 L38 -2',width=.58,opacity=.7)
body+=p('M-22 -6 Q-28 -5 -26 0 Q-25 3 -21 2 M-8 -35 Q1 -38 9 -35 M17 -35 L21 -36',width=.7)
for i in range(15):
 x=-14+i*4.7; y=3+3*sin(i*.23)
 body+=p(f'M{x:.2f} {y:.2f}q-2 -2 -3.5 -4.5',width=.45,opacity=.75)
for i in range(8):
 x=33+i*2.8; y=-34+i*1.8
 body+=p(f'M{x:.2f} {y:.2f}q-2.5 3 -4 4',width=.48,opacity=.8)
leg=p('M-8 -7 Q-13 0 -9 9 L-7 18 Q-10 22 -8 25 Q-1 28 9 25 Q12 23 7 20 L4 17 L5 4 Q7 -5 4 -9','paper',width=1)
leg+=p('M-6 2 Q-8 9 -4 14 M-4 4 L-2 10 M0 3 L1 8 M-5 22 L-5 25 M-1 23 L-1 26 M3 23 L3 26 M-7 16 L-3 18',width=.65)
fore=p('M-9 -10 Q-13 -2 -9 7 L-7 18 Q-8 22 -5 25 Q2 27 12 24 Q15 21 8 19 L6 16 L7 4 Q11 -7 6 -11','paper',width=1)
fore+=p('M-7 -2 L-4 5 M-4 -4 L-1 2 M0 -5 L3 0 M-5 10 L-3 16 M-3 22 L-3 25 M1 22 L1 26 M5 22 L5 25',width=.65)
head=p('M-14 -5 Q-17 -17 -8 -21 Q-2 -26 10 -19 Q16 -16 18 -9 L30 -5 Q36 -4 34 2 Q29 8 19 9 Q12 16 1 12 L-2 14 L-4 11 Q-14 9 -14 -5Z','paper',width=1.05)
head+=p('M13 -7 Q17 -2 24 -1 M16 3 Q21 7 28 4 M17 7 Q20 10 24 8 M-10 -5 L-6 -10 M-11 -1 L-7 -5 M-10 3 L-6 0 M-6 6 L-2 2 M-2 8 L2 4 M2 9 L6 5 M-7 -16 L-4 -18 M-2 -19 L1 -20',width=.65)
head+=p('M28 -5 Q34 -7 35 -2 L32 1 L27 -1Z','violet',width=.7)
ear=p('M-6 3 Q-10 -7 -4 -10 Q4 -14 7 -5 Q9 1 4 5Z','paper',width=.9)+p('M-3 0 Q-6 -7 0 -7 Q4 -6 3 -1','none','violet',.8)
eye=oval(8,-7,2.2,2.1,'ink','none')+oval(7.3,-7.8,.6,.6,'paper','none')+p('M4 -11 Q8 -13 12 -10',width=.65)
squeeze=p('M4 -7 Q8 -11 12 -7 M5 -5 Q8 -3 11 -5',width=.9)
paw=oval(0,0,3.6,2,'none','ink',.7)
for x,y in [(-3,-3.2),(-1.2,-4.4),(1,-4.6),(3,-3.8),(4.3,-2.3)]: paw+=oval(x,y,.65,.85,'none','ink',.55)
upper=p('M-8 -8 Q-13 0 -9 7 Q-8 14 -4 15 Q3 16 5 8 L6 -7','paper',width=1)+p('M-7 0 L-4 6 M-3 -2 L0 4 M1 -2 L3 2 M-6 9 L-3 12',width=.6)
shin=p('M-6 -3 Q-8 2 -5 7 Q-9 11 -5 14 Q2 16 12 12 Q15 9 8 8 L5 5 L5 -3','paper',width=.95)+p('M-4 10 L-4 14 M0 11 L0 15 M4 11 L4 14 M-5 1 L-2 5',width=.6)
fupper=p('M-9 -10 Q-13 -2 -9 7 Q-6 15 -1 14 Q5 14 7 6 L7 -8','paper',width=1)+p('M-7 -2 L-4 4 M-3 -3 L0 3 M1 -4 L4 1 M-5 8 L-2 11',width=.6)
bear=group('hind-upper-far',upper,'translate(5 1)')+group('hind-shin-far',shin,'translate(5 12)')+group('fore-upper-far',fupper,'translate(51 -1)')+group('fore-shin-far',shin,'translate(51 10)')+group('body',body)+group('hind-upper',upper)+group('hind-shin',shin,'translate(0 11)')+group('fore-upper',fupper,'translate(52 0)')+group('fore-shin',shin,'translate(52 11)')+group('ear-far',ear,'translate(70 -49)')+group('head',head,'translate(70 -27)')+group('ear-near',ear,'translate(60 -47)')+group('eye',eye,'translate(70 -27)')+group('squeezed-eye',squeeze,'translate(70 -27)')+group('paw',paw,'translate(-30 30)')

# Hide the alternative eye and print in the editable default pose only.
bear=bear.replace('id="squeezed-eye"','style="display:none" id="squeezed-eye"').replace('id="paw"','style="display:none" id="paw"')
save('bear','-38 -66 155 100',bear,'Bramble, the clearing bear. Layered pacing and back-scratch rig.')

# FOX. Long pointed muzzle, lit bib, generous brush and angular black stockings.
fb=p('M-27 -6 Q-24 -17 -10 -16 L9 -18 Q19 -21 27 -13 L32 -1 L26 6 Q9 10 -7 7 L-10 9 L-13 6 Q-29 6 -27 -6Z','paper',width=1)
fb+=p('M-20 1 L-16 -4 M-16 3 L-12 -3 M-12 4 L-8 -2 M-8 5 L-4 -1 M-4 5 L0 -1 M0 5 L4 -1 M4 5 L8 -1 M8 4 L12 -2 M14 -14 L17 -17 M18 -12 L21 -15',width=.65)
ft=p('M0 -2 C-15 -16 -30 -4 -42 -18 L-39 -8 L-43 -10 Q-38 4 -22 9 L-24 6 Q-8 11 3 4Z','paper',width=1)+p('M-27 -10 L-25 -5 L-30 -6 L-27 -1 L-32 -3 L-30 3 M-24 2 L-18 5 M-20 -1 L-12 2 M-15 -4 L-7 -1',width=.7)+p('M-39 -13 Q-36 -5 -31 -2','none','violet',.8)
fl=p('M-3 -3 L4 -3 L3 10 L-1 20 L4 22 L3 24 L-5 24 L-6 20 L-2 9Z','paper',width=.85)+p('M-5 16 L0 15 M-4 18 L0 17 M-4 20 L-1 19 M-3 22 L1 22',width=.7)
fh=p('M-12 -2 L-14 -22 L-3 -12 L3 -22 L10 -7 L24 2 L27 5 L17 9 L8 11 L3 15 L1 12 L-4 14 L-3 11 L-13 7Z','paper',width=1)+p('M-11 -16 L-10 -6 L-5 -10 M4 -17 L2 -10 L7 -8 M-11 4 L-3 0 L7 4 L20 5 M-7 6 L-1 4 M-4 9 L1 6 M6 9 L9 6','none','ink',.7)+p('M23 2 L28 4 L25 7 L22 5Z','violet',width=.6)+oval(7,-2,1.8,1.25,'ink','none')+oval(6.5,-2.4,.45,.4,'paper','none')
front=p('M-13 -6 L-17 -24 L-3 -15 L3 -15 L17 -24 L13 -6 L17 1 L13 0 L11 5 L0 15 L-11 5 L-13 0 L-17 1Z','paper',width=1)+p('M-12 -16 L-10 -8 M12 -16 L10 -8 M-11 0 Q-5 0 0 10 Q5 0 11 0 M-6 7 L-3 7 M6 7 L3 7',width=.7)+oval(-6,-3,1.8,1.2,'ink','none')+oval(6,-3,1.8,1.2,'ink','none')+p('M-3 8 L3 8 L0 11Z','violet','none')
fox=group('tail',ft,'translate(-25 0)')+group('hind-far',fl,'translate(-17 4)')+group('fore-far',fl,'translate(21 2)')+group('body',fb)+group('hind-near',fl,'translate(-15 4)')+group('fore-near',fl,'translate(23 2)')+group('head',fh,'translate(29 -13)')+group('front',front,'translate(29 -13)').replace('id="front"','style="display:none" id="front"')
save('fox','-74 -42 138 76',fox,'Vixen. Diagonal trot, brush, stockings, profile and visitor glance.')

# DEER. Long folded hocks, pear chest, soft narrow face, separate neck and ears.
db=p('M-30 -5 Q-30 -17 -20 -19 Q-4 -18 12 -21 Q24 -23 30 -10 Q34 1 24 8 Q14 15 0 10 Q-14 12 -25 6Z','paper',width=.95)+p('M-26 -9 Q-25 -16 -18 -16 M-22 3 L-18 -2 M-18 5 L-14 0 M-14 6 L-10 1 M-10 7 L-6 2 M-6 7 L-2 2 M-2 7 L2 2 M18 5 Q23 1 24 -5',width=.6)
dl=p('M4 -4 L3 20 L-2 28 L0 52 L4 54 L3 57 L-3 57 L-5 53 L-7 26 L-2 18 L-4 -5','paper',width=.75)+p('M-4 50 L0 50 M-3 53 L2 54 M-4 24 L0 25',width=.65)
dh=p('M4 -5 L8 16 L-2 29 L-4 52 L1 54 L0 57 L-6 57 L-8 53 L-8 27 L0 16 L-5 -6','paper',width=.75)+p('M-7 50 L-3 50 M-6 53 L-1 54 M-5 27 L-1 29',width=.65)
dn=p('M-11 8 Q-8 -13 -2 -25 L4 -41 L14 -36 Q4 -21 7 -6 L11 4','paper',width=.95)+p('M-6 -2 L-1 -9 M-5 -7 L0 -14 M-3 -13 L2 -20 M0 -20 L4 -26',width=.6)
dhead=p('M-8 -7 Q-2 -13 8 -7 L22 4 Q25 9 19 10 Q9 9 3 6 L-6 6 Q-10 2 -8 -7Z','paper',width=.85)+p('M2 1 L8 5 M12 5 L19 7 M-6 -3 L-3 -5',width=.6)+oval(4,-3,2,1.7,'ink','none')+oval(3.4,-3.7,.6,.5,'paper','none')+p('M21 3 Q26 5 23 8 L20 7Z','violet',width=.5)
de=p('M0 0 Q-14 -3 -14 -17 Q-2 -17 4 -3Z','paper',width=.8)+p('M-2 -3 L-10 -12',width=.65)
dt=p('M0 0 Q-12 -4 -11 3 L-5 9 L2 5','paper',width=.8)
deer=group('hind-far',dh,'translate(-22 3)')+group('fore-far',dl,'translate(20 4)')+group('tail',dt,'translate(-29 -10)')+group('body',db)+group('hind-near',dh,'translate(-20 4)')+group('fore-near',dl,'translate(24 4)')+group('neck',dn,'translate(22 -12)')+group('head',dhead,'translate(32 -53)')+group('ear-far',de,'translate(26 -58)')+group('ear-near',de,'translate(34 -60) rotate(36)')
save('deer','-45 -85 112 151',deer,'Clearing doe. Hocks, hooves, grazing neck and listening ears.')

# OWL. Layered scalloped flight feathers, facial discs, lashes and talons.
ob=p('M-18 -47 Q-23 -37 -19 -18 L-15 -11 L-14 -5 L-10 -7 L-7 -2 L-4 -4 L0 0 L4 -4 L7 -2 L10 -7 L14 -5 L15 -11 Q23 -26 18 -47Z','paper',width=1)
ob+=p('M-15 -41 Q-22 -22 -12 -11 L-10 -28 M15 -41 Q22 -22 12 -11 L10 -28 M-17 -29 L-12 -23 M-17 -24 L-12 -18 M17 -29 L12 -23 M17 -24 L12 -18',width=.7)
for r in range(4):
 for c in range(3):
  x=-8+c*8+(r%2)*2; y=-35+r*6
  ob+=p(f'M{x-2} {y}q2 5 4 0',width=.7)
ob+=p('M-10 -5 L-10 1 M-7 -4 L-7 2 M-4 -4 L-4 1 M4 -4 L4 1 M7 -4 L7 2 M10 -5 L10 1',width=1)
oh=p('M-19 -10 L-23 -24 L-11 -18 Q0 -22 11 -18 L23 -24 L19 -10 Q23 5 13 11 Q1 18 -13 11 Q-23 5 -19 -10Z','paper',width=1)+p('M-18 -10 Q-11 -17 -2 -8 Q0 -5 2 -8 Q11 -17 18 -10 M-17 4 Q-10 13 -2 5 M17 4 Q10 13 2 5 M-18 -19 L-15 -14 M18 -19 L15 -14 M-6 -17 L-4 -14 M6 -17 L4 -14',width=.7)
oh+=oval(-9,-1,7.3,8.4,width=.55)+oval(9,-1,7.3,8.4,width=.55)+p('M-2 4 L0 10 L3 4 L0 2Z','violet',width=.6)
oeye=oval(0,0,4.6,5.1,'paper','ink',.8)
opupil=oval(0,0,2.3,3,'violet','none')+oval(-.7,-1,.7,.9,'paper','none')
hoot=p('M0 -5 Q6 0 0 5 M5 -8 Q13 0 5 8',width=.8)
owl=group('body',ob)+group('head',oh,'translate(0 -48)')+group('eye',oeye,'translate(-9 -49)')+group('pupil',opupil,'translate(-9 -49)')+group('eye-right',oeye,'translate(9 -49)')+group('pupil-right',opupil,'translate(9 -49)')+group('hoot',hoot,'translate(30 -45)').replace('id="hoot"','style="display:none" id="hoot"')
save('owl','-28 -78 58 83',owl,'Tawny owl. Separate facial disc, blinking eyes and cursor pupils.')

# WOODPECKER. Speckled wing coverts, braced tail, separate tapping head.
wb=p('M3 -11 Q19 -15 22 0 Q23 11 9 25 L4 39 L-2 37 L0 22 Q-6 8 3 -11Z','paper',width=.9)+p('M11 -7 Q24 4 8 25 L8 11 M13 9 L18 10 M10 14 L15 15 M6 20 L12 21 M2 28 L6 29 M0 32 L4 33 M1 13 L-6 18 M2 17 L-5 22',width=.8)
for x,y in [(14,-2),(17,3),(12,3),(12,8),(8,8),(7,13)]: wb+=oval(x,y,1.4,.8,'ink','none')
wh=p('M-5 -6 Q-4 -13 6 -12 Q15 -10 13 -1 L8 7 L-2 6 L-5 2 L-18 1 L-6 -3Z','paper',width=.9)+p('M-4 -10 L1 -21 L4 -17 L7 -20 L10 -13','violet','violet',.7)+p('M-2 2 Q6 4 11 -2 M0 -8 L7 -7',width=.7)+oval(1,-4,1.5,1.5,'ink','none')+oval(.5,-4.6,.5,.5,'paper','none')
save('woodpecker','-22 -35 48 78',group('body',wb)+group('head',wh,'translate(3 -10)'),'Woodpecker. Barred wing, chisel bill and violet crown.')

# BUTTERFLY and FIREFLY: actual veined wings rather than glowing dots.
bw=p('M0 0 C5 -10 17 -17 18 -8 Q20 -1 12 3 Q18 10 11 13 Q5 15 0 3Z','paper','violet',.8)+p('M1 0 L13 -9 M2 1 L15 -3 M2 3 L10 9 M6 -4 L7 -10 M8 -6 L13 -6 M7 1 L13 1',width=.5)+oval(12,-7,2,2,'none','ink',.65)+oval(10,8,1.4,1.4,'violet','none')
bb=p('M0 -3 L0 8 M0 -3 Q-5 -10 -4 -7 M0 -3 Q5 -10 4 -7',width=.9)
save('butterfly','-23 -19 46 38',group('wing-left',bw,'scale(-1 1)')+group('wing-right',bw)+group('body',bb),'Woodland butterfly. Veins and eyespots.')
fw=p('M0 0 Q-9 -9 -8 -2 Q-7 4 -1 4 M0 0 Q9 -9 8 -2 Q7 4 1 4',width=.65)
fire=fw+oval(0,2,1.6,4,'paper','ink',.7)+oval(0,5,1.4,2,'violet','none')+p('M-1 -1 L-3 -4 M1 -1 L3 -4',width=.6)
save('firefly','-11 -10 22 21',group('body',fire),'Firefly. Elytra, antennae and violet lantern.')

# BOTANICAL PARTS. Local branch length 100; leaf tip at 20; ground at y=0.
leaf=p('M0 0 Q4 -9 12 -7 Q18 -5 24 -7 Q19 2 12 4 Q4 7 0 0Z','paper',width=.65)+p('M0 0 Q12 -2 22 -6 M7 -1 L8 -5 M12 -3 L13 -6 M16 -4 L17 -6 M7 -1 L10 2 M12 -3 L15 0',width=.45,opacity=.85)
oak=p('M0 0 Q-1 -4 4 -4 Q1 -8 7 -7 Q5 -12 11 -9 Q13 -15 16 -10 Q21 -13 22 -8 Q27 -7 30 -9 Q27 -3 23 -3 Q25 3 19 2 Q21 8 15 5 Q14 11 10 6 Q4 9 4 4 Q-2 6 0 0Z','paper',width=.7)+p('M0 0 Q14 -1 29 -8 M7 -1 L8 -6 M13 -2 L15 -8 M19 -4 L21 -7 M7 -1 L10 4 M14 -2 L16 3 M20 -4 L21 0',width=.45)
grass=p('M-11 0 Q-12 -10 -21 -18 Q-10 -14 -5 -2 Q-7 -18 -4 -32 Q-1 -17 -1 -2 Q2 -21 10 -27 Q5 -13 4 -1 Q11 -11 18 -10 Q10 -5 9 0','paper',width=.7)+p('M-5 -2 Q-6 -18 -4 -27 M1 -3 L8 -22 M-9 -3 L-17 -14',width=.45)
fern=p('M0 0 Q7 -24 23 -54',width=.8)
for j in range(9):
 t=(j+1)/11; x=23*t*t; y=-54*t; size=15*(1-t)+2
 for side in [-1,1]:
  endx=x+side*size*(.9+.1*cos(j*2)); endy=y-size*(.62+.13*sin(j*3+side))
  fern+=p(f'M{x:.2f} {y:.2f}Q{endx:.2f} {y+2:.2f} {endx:.2f} {endy:.2f}Q{x:.2f} {y-6:.2f} {x:.2f} {y:.2f}Z','paper',width=.55)
  fern+=p(f'M{x:.2f} {y:.2f}L{endx:.2f} {endy:.2f}',width=.35)
  if j<6:
   fern+=p(f'M{x+(endx-x)*.45:.2f} {y+(endy-y)*.45:.2f}l{side*2:.2f} -3',width=.35)
fern+=p('M23 -54 Q33 -63 31 -54 Q30 -51 27 -53','none','violet',.6)
puddle=p('M-49 0 Q-57 -4 -40 -7 L-29 -6 Q-17 -12 1 -8 Q13 -10 25 -6 Q48 -7 51 -2 Q57 2 39 3 L23 4 Q10 9 -9 5 Q-27 8 -33 3 Q-49 4 -49 0Z','none','ink',.7)+p('M-37 -2 L-19 -2 M-13 1 L10 1 M17 -3 L34 -3 M24 1 L42 1 M-8 4 L5 4','none','violet',.6)
pebble=p('M-7 0 Q-9 -5 -4 -6 Q2 -9 7 -3 L9 0Z','paper',width=.65)+p('M-4 -4 L1 -6 M1 -2 L5 -3',width=.45)
save('botanical','-65 -70 280 155',group('leaf',leaf,'translate(0 -45)')+group('oak',oak,'translate(40 -45)')+group('grass',grass,'translate(0 20)')+group('fern',fern,'translate(60 20)')+group('puddle',puddle,'translate(125 60)')+group('pebble',pebble,'translate(155 15)'),'Field studies. Oak and beech leaves, grass, fern, puddle and river stone.')

# Branch contour assets use a shear-free scale; the runtime caches a curved
# version from the same SVG definition for each simulated branch curvature.
branch=p('M0 -3 Q45 -1 100 0 Q48 2 0 4Z','paper',width=.65)+p('M8 1 Q38 1 62 .4 M12 -1 L17 1 M20 -1 L25 1 M29 -.7 L34 .8',width=.45)
save('branch','-2 -8 106 18',group('branch',branch),'Tapered ink bough with broken bark grain.')

# Trunks. Long meandering fissures with deliberate short crossing hatch fields.
for variant in range(3):
 rng=random.Random(71+variant)
 silhouette='M-47 0 Q-29 -10 -27 -48 L-26 -119 Q-32 -182 -24 -226 L-24 -329 Q-29 -386 -21 -430 L-20 -552 Q-23 -630 -18 -720 L18 -720 Q16 -651 20 -601 L21 -492 Q26 -430 23 -373 L26 -277 Q23 -212 28 -162 L29 -55 Q29 -14 48 0 L27 -6 L19 -2 L11 -5 L-4 -1 L-17 -5Z'
 bark=p(silhouette,'paper',width=1.4)
 hatch=''; cross=''
 for j in range(170):
  y=-10-j*4.12+rng.uniform(-1.2,1.2)
  w=28+10*y/720
  start=w-rng.uniform(1,4); span=rng.uniform(6,17)*(0.6+0.4*sin(j*.09)**2)
  hatch+=f'M{start:.2f} {y:.2f}l{-span:.2f} {rng.uniform(5,10):.2f}'
  if j%3!=0 and sin(j*.15)>-.25:
   cross+=f'M{start-1:.2f} {y+7:.2f}l{-span*.8:.2f} {-rng.uniform(4,8):.2f}'
 bark+=p(hatch,width=.8,opacity=.9)+p(cross,width=.6,opacity=.75)
 for k in range(14):
  x=rng.uniform(-19,13); y=-rng.uniform(30,690); ln=rng.uniform(35,120)
  bark+=p(f'M{x:.2f} {y:.2f}q-5 {-ln*.3:.2f} -1 {-ln*.5:.2f}t-2 {-ln*.5:.2f}',width=.9,opacity=.85)
  if k%3==0:bark+=p(f'M{x+2:.2f} {y-9:.2f}l-3 -16m4 -4l-2 -10',width=.4)
 for x,y in [(-7,-180-variant*37),(4,-430+variant*21)]:
  bark+=p(f'M{x} {y-21}C{x-17} {y-8} {x-13} {y+21} {x} {y+26}C{x+15} {y+10} {x+11} {y-11} {x} {y-21}Z',width=.7)
  bark+=p(f'M{x} {y-10}Q{x-8} {y} {x} {y+12}Q{x+8} {y} {x} {y-10}Z M{x} {y-3}q-4 5 0 9',width=.65)
  bark+=p(f'M{x-10} {y-15}q-10 23 0 37 M{x-9} {y+30}l4 13',width=.45)
 bark+=p('M-26 -58 Q-24 -17 -40 -6 M-18 -36 Q-22 -12 -16 -5 M18 -47 Q15 -18 24 -8 M5 -23 Q9 -9 2 -3',width=.9)
 save(f'trunk-{variant}','-52 -724 104 730',group('trunk',bark),'Old beech trunk. Cross-hatched shadow, broken grain, knots and exposed roots.')
print('Authored',len(list(OUT.glob('*.svg'))),'SVG assets')
