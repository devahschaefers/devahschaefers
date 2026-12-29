import { roundedBox, oval, flowing } from './curves';
import { LINE, STUFF, type Easel } from './easel';

export function servers(e: Easel) {
  for (let i = 0; i < 4; i++) {
    const y = i * 3.2;
    e.shape(roundedBox(-6, y, 12, 3, .4), 1, { ...LINE.edge, ...STUFF.card });
    e.shape(roundedBox(-5.4, y+.5, 10.8, 2, .3), 2, STUFF.dark);
    for (let j = -4; j <= 1; j++) e.line([[j,y+1],[j,y+2]],3,LINE.mark);
    for (const x of [3,4.2]) e.shape(oval(x,y+1.5,.34),3,STUFF.violet);
  }
}

export function trophy(e: Easel) {
  for (const side of [-1,1]) e.shape(oval(side*4.6,10,2.4,2.8),0,LINE.edge);
  e.shape(roundedBox(-4,0,8,2,.3),1,STUFF.wood);
  e.shape(roundedBox(-2.4,.5,4.8,1,.2),2,STUFF.lilac);
  e.shape([[-3,2],[-.7,3],[-.7,6],[.7,6],[.7,3],[3,2]],1,STUFF.card);
  e.shape(flowing([[-5,14],[-4,9],[0,5],[4,9],[5,14]],true),2,STUFF.card);
  e.shape(oval(0,14,5,.8),3,STUFF.dark);
  e.shape(oval(0,10,1.8),3,STUFF.violet);
  e.line([[-.9,10],[-.2,9.4],[1,10.8]],4,LINE.edge);
}

export function faces(e: Easel) {
  for (const side of [-1,1]) {
    const x = side*3.1, y = side === 1 ? 5 : 9, z = side+1;
    e.shape(oval(x,y,4.6,5),z,side === 1 ? STUFF.lilac : STUFF.card);
    for (const dx of [-1.6,1.6]) e.shape(oval(x+dx,y+1,.33,.65),z+.5,STUFF.dark);
    e.line(flowing([[x-2,y-1.5],[x,y-1.5-side],[x+2,y-1.5]],true),z+1,LINE.edge);
  }
}
