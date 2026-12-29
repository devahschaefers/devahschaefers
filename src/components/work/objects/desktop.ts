import { roundedBox, oval } from './curves';
import { LINE, STUFF, type Easel } from './easel';

export function desktop(e: Easel) {
  e.shape(roundedBox(-1.5, 0, 3, 4, .3), 0, STUFF.wood);
  e.shape(roundedBox(-4, 0, 8, .7, .3), 1, STUFF.card);
  e.shape(roundedBox(-8, 3, 16, 11, .8), 2, { ...LINE.edge, ...STUFF.dark });
  e.shape(roundedBox(-7.4, 4.6, 14.8, 8.8, .3), 3, STUFF.paper);
  e.shape(oval(0, 3.8, .23), 4, STUFF.violet);
  for (let i = 0; i < 3; i++) {
    const x = -6 + 2.5 * i, y = 7.5 - i;
    e.shape(roundedBox(x, y, 7, 5, .35), 4 + i, i === 2 ? STUFF.lilac : STUFF.card);
    e.line([[x, y+4], [x+7,y+4]], 4.2+i, LINE.mark);
    for (let j = 0; j < 3; j++) e.line([[x+1,y+3-j],[x+5-j,y+3-j]],4.3+i,LINE.fine);
  }
}
