// Devah's backpack, once for both places it is seen: small on its trunk in the
// clearing (forest/paint/svg/belongings.ts), and large on the Classes page.
// One set of outlines serves both, so the bag you walk up to is the bag you
// arrive at; from close by the pen adds what only shows there: stitches, zip
// teeth, folds in the canvas, the weave of the straps.
//
// It comes in pieces, back to front, because it opens: the flap turns up over
// the top, and a notebook comes out between the back and the front.
//
// Units: tenths of a screen px of the clearing at a page zoom of 1.7. The
// origin is the peg it hangs from; y runs down. Inks: styles/ink.css, and
// bag.css for the marks only seen from close by.

import { Pen, type Point } from '../ink/pen';

export interface BackpackDrawing {
  /** the peg in the trunk, the loop over it, the shoulder straps, and the inside of the bag */
  back: string;
  /** what is kept in it, sticking out of the top */
  contents: string;
  /** the front of the bag, with its pocket, buckles and bottle */
  front: string;
  /** the flap as it hangs closed over the front, and as it stands open, its lining to the reader */
  flapClosed: string;
  flapOpen: string;
}

/** The pieces' common frame. */
export const BAG_BOX = { left: -330, top: -110, width: 700, height: 1040 };
/** The line the flap turns on, and where the front rim of the bag is lowest: what comes out clears it there. */
export const HINGE_Y = 226;
export const RIM_Y = 300;
/** How thick the trunk behind it is, in the bag's units: the bag is sized to its trunk. */
export const TRUNK_WIDE = 290;

/** The straps that hold the flap: their middles, and half their width. */
const STRAPS = [-93, 101];
const WEBBING = 18;

const tenth = (n: number) => Math.round(n * 10) / 10;

/** Short ticks across a line of travel: the weave of webbing, a zip's teeth, a ruler's marks. */
function ticks([ax, ay]: Point, [bx, by]: Point, gap: number, reach: number, everyOther = 1): string {
  const d = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / d, ny = (bx - ax) / d, count = Math.floor(d / gap);
  let out = '';
  for (let i = 1; i < count; i++) {
    const t = i / count, long = i % everyOther ? reach * 0.55 : reach;
    out += `M${tenth(ax + (bx - ax) * t)} ${tenth(ay + (by - ay) * t)}l${tenth(nx * long)} ${tenth(ny * long)}`;
  }
  return out;
}

/** The leaf of the wood, sewn on: its stem at (x, y), `size` long, upright. */
const leaf = (x: number, y: number, size: number) => {
  const p = (dx: number, dy: number) => `${tenth(x + dx * size)} ${tenth(y + dy * size)}`;
  return {
    outline: `M${p(0, 0)}C${p(-0.42, -0.2)} ${p(-0.4, -0.62)} ${p(0.03, -1)}C${p(0.42, -0.64)} ${p(0.4, -0.2)} ${p(0, 0)}Z`,
    veins: `M${p(0, 0.22)}Q${p(-0.03, -0.4)} ${p(0.02, -0.86)}M${p(0, -0.2)}L${p(-0.22, -0.4)}M${p(0, -0.2)}L${p(0.22, -0.38)}M${p(0, -0.46)}L${p(-0.2, -0.64)}M${p(0, -0.46)}L${p(0.2, -0.62)}`,
  };
};

function back(pen: Pen, near: boolean): string {
  // The peg: the stub of a broken bough, pointing out of the trunk.
  pen.add('bag-peg', 'M136 -84Q104 -52 60 -56Q6 -64 -44 -74L-74 -58L-46 -40L-70 -22L-52 -6Q20 10 70 26Q112 44 132 96L136 -84Z');
  pen.add('ink-line', 'M136 -84Q104 -52 60 -56Q6 -64 -44 -74L-74 -58L-46 -40L-70 -22L-52 -6Q20 10 70 26Q112 44 132 96');
  pen.add('ink-fine', near
    ? 'M118 -40Q60 -38 -22 -52M110 2Q50 -8 -8 -14M116 40Q80 18 28 8M74 -22Q40 -30 6 -34M-44 -74Q-34 -58 -46 -40Q-36 -22 -52 -6M140 -40Q122 -20 124 4Q126 30 142 52M160 -66Q138 -30 140 4Q142 44 158 84'
    : 'M70 -14Q10 -32 -34 -38');
  // The shoulder straps, padded, hanging behind: their webbing runs on to the foot of the bag.
  pen.add('ink-shape', 'M-150 262C-262 330 -300 480 -290 652L-240 656C-246 500 -204 350 -92 270Z');
  pen.add('ink-shape', 'M150 262C244 322 282 420 284 540L240 548C236 440 196 350 96 270Z');
  pen.add('ink-shape', 'M-276 654L-254 656Q-250 770 -206 866L-226 874Q-272 780 -276 654Z');
  if (near) {
    pen.add('stitch', 'M-150 276C-246 344 -286 490 -278 638M-108 278C-212 356 -256 500 -251 640M152 276C232 336 270 430 272 532');
    pen.add('ink-fine', 'M-268 470Q-246 474 -226 470M-262 432Q-240 438 -218 432M-288 610Q-264 618 -240 612');
    // The buckle that sets their length, and the end left over.
    pen.add('ink-shape', 'M-300 646L-230 650L-232 704L-298 700Z').add('ink-line', 'M-300 664L-231 668M-299 684L-232 687');
    pen.add('ink-shape', 'M-292 702Q-314 772 -300 838L-278 834Q-292 770 -270 703Z').add('ink-fine', 'M-299 826L-279 822M-300 760Q-290 764 -281 760');
    pen.add('ink-fine', ticks([-262, 716], [-214, 862], 13, 14));
  }
  // The loop it hangs by, from behind the hinge over the peg.
  pen.add('ink-shape', 'M-50 250C-54 120 -50 10 -26 -46Q-4 -92 28 -52C48 6 56 130 56 250L30 250C30 130 26 30 8 -30Q-2 -48 -8 -28C-26 30 -26 130 -24 250Z');
  if (near) pen.add('stitch', 'M-42 200C-44 110 -40 20 -18 -40Q-2 -72 18 -44C38 10 46 110 47 200').add('ink-fine', 'M-20 -64Q-6 -50 -10 -36M20 -64Q8 -50 8 -36');
  // Looking in over the front rim: the back of the bag, in shade.
  pen.add('bag-inside', `M-192 266Q-176 216 0 208Q176 214 194 262Q190 330 0 340Q-190 332 -192 266Z`);
  if (near) pen.add('ink-fine', 'M-168 262Q-150 232 0 226Q148 230 168 258M-120 238L-124 290M-58 230L-60 300M66 230L68 300M126 238L130 288').add('stitch', 'M-180 260Q-162 224 0 216Q160 222 182 256');
  return pen.take();
}

function contents(pen: Pen): string {
  // A few loose sheets, a ruler and a pencil.
  pen.add('ink-paper', 'M44 330L38 172L66 146L158 152L156 330Z').add('ink-line', 'M38 172L64 172L66 146').add('ink-fine', 'M76 170L142 174M74 188L144 192M60 206L145 210M60 224L120 227');
  pen.add('ink-shape', 'M-150 330L-164 96L-122 93L-108 330Z').add('ink-fine', ticks([-122.5, 98], [-109, 320], 11, 18, 5)).add('ink-fine', 'M-147 112a6 6 0 1 0 0.1 0Z');
  pen.add('ink-shape', 'M-62 330L-50 150L-37 116L-26 152L-36 330Z').add('ink-fine', 'M-53 330L-42 152M-50 150Q-44 158 -42 151Q-34 160 -26 152').add('ink-accent', 'M-43 133L-37 116L-32 134Q-38 138 -43 133Z');
  return pen.take();
}

/** The body of the bag from the front, soft at the shoulders and heavier below. */
const BODY = 'M-192 264Q-184 292 0 300Q184 292 194 260Q212 280 216 340Q246 520 242 762Q240 866 142 882Q-10 902 -162 880Q-244 864 -240 762Q-242 520 -208 344Q-206 284 -192 264Z';
const POCKET = 'M-158 648Q-158 608 -116 604L122 602Q168 604 168 648L166 800Q162 846 118 849L-108 851Q-156 847 -158 802Z';

function front(pen: Pen, near: boolean): string {
  // At the right side a pocket with a bottle in it, behind the body's edge.
  pen.add('ink-shape', 'M256 640L256 580Q256 556 270 550L300 549Q312 556 313 580L314 640Z').add('ink-shape', 'M266 550L265 516L304 514L305 549Z');
  pen.add('ink-shape', 'M226 618Q286 604 314 632Q326 720 314 822Q300 862 230 862Z');
  if (near) {
    pen.add('ink-fine', `${ticks([266, 545], [265, 518], 6, 38)}M268 580Q284 586 302 579M266 594L266 606M274 562Q266 570 266 588`);
    pen.add('ink-line', 'M240 632Q290 620 316 646').add('ink-fine', ticks([246, 616], [310, 628], 8, 14)).add('ink-fine', 'M288 660Q300 730 290 812M268 664Q276 700 272 742M240 838Q280 846 306 826');
    pen.add('ink-line', 'M284 514Q270 484 292 476Q312 482 296 513').add('ink-fine', 'M287 508Q280 488 292 484Q302 488 293 508');
  }
  pen.add('ink-shape', BODY);
  if (near) {
    // The rim: a hem the drawcord runs in, gathered.
    pen.add('ink-line', 'M-206 296Q-180 326 0 334Q184 326 209 292');
    let gathers = '';
    for (let i = 0; i < 27; i++) {
      const t = (i + 0.5 + pen.jitter(0.25)) / 27, x = -190 + 382 * t, sag = 1 - (2 * t - 1) ** 2, y = 268 + sag * 34;
      gathers += `M${tenth(x)} ${tenth(y)}l${tenth(-(2 * t - 1) * 5)} ${tenth(24 + pen.jitter(4))}`;
      if (i % 2) gathers += `M${tenth(x + 2)} ${tenth(y + 40)}q${tenth(4 * (2 * t - 1))} ${tenth(14)} ${tenth(9 * (2 * t - 1))} ${tenth(30 + pen.random() * 46)}`;
    }
    pen.add('ink-fine', gathers);
    // The cord out of its two eyelets, through a toggle.
    pen.add('ink-line', 'M-20 326a6 6 0 1 0 0.1 0ZM26 326a6 6 0 1 0 0.1 0Z');
    pen.add('ink-line', 'M-19 332Q-12 352 0 364M27 332Q20 352 10 364M-4 402Q-16 436 -34 462M12 402Q18 440 40 470');
    pen.add('ink-shape', 'M-10 364L20 364L22 402L-12 402Z').add('ink-fine', 'M-10 374L20 374M-11 392L21 392M5 378a5 5 0 1 0 0.1 0Z');
    pen.add('ink-shape', 'M-34 456L-26 466L-38 488L-50 480Z').add('ink-shape', 'M36 466L46 462L58 484L46 492Z');
    // Folds where the canvas hangs, seams down both sides, and the leather foot.
    pen.add('ink-fine', 'M-196 372Q-150 430 -158 520M-206 430Q-186 480 -190 548M192 380Q158 420 164 500M-60 520Q0 540 64 518M205 440Q190 500 196 560M-214 600Q-200 660 -206 720M208 610Q198 660 204 716M-120 420Q-108 470 -112 516');
    pen.add('stitch', 'M-196 350Q-226 540 -224 764M202 346Q230 540 226 764');
    pen.add('ink-line', 'M-240 778Q-200 790 -157 794M242 776Q206 788 167 792').add('stitch', 'M-238 788Q-200 800 -157 804M240 786Q206 798 167 802');
    pen.hatch('ink-fine', [-226, 860], [-168, 874], 8, 9, -34).hatch('ink-fine', [176, 872], [232, 846], 8, -8, -36);
  }
  // The front pocket and its zip.
  pen.add('ink-shape', POCKET);
  if (near) {
    pen.add('ink-line', 'M-140 646Q0 652 150 642M-140 658Q0 664 150 654').add('ink-fine', `${ticks([-138, 647], [4, 650], 7, 10)}${ticks([4, 650], [148, 643], 7, 10)}`);
    pen.add('stitch', 'M-145 676L-145 800Q-142 836 -106 838L116 836Q152 834 154 800L155 672');
    pen.add('ink-fine', 'M-128 690Q-118 730 -126 776M138 690Q128 740 136 782M-60 824Q0 812 60 822M-104 616Q0 610 110 614');
    const badge = leaf(5, 786, 84);
    pen.add('ink-line', badge.outline).add('ink-fine', badge.veins);
    // The pull, with a bit of cord on it.
    pen.add('ink-shape', 'M118 640L140 639L141 662L119 663Z').add('ink-shape', 'M124 660L135 660L137 688L123 688Z').add('ink-accent', 'M130 684Q118 712 126 734Q134 740 138 730Q142 706 130 684');
  } else {
    pen.add('ink-fine', 'M-124 652L134 648M-128 822Q0 834 134 818');
    pen.add('ink-line', 'M134 636L142 694L126 696');
  }
  // The buckles the flap is held by.
  for (const x of STRAPS) {
    pen.add('ink-shape', `M${x - WEBBING} 566L${x + WEBBING} 566L${x + WEBBING - 1} 640L${x - WEBBING + 1} 640Z`);
    if (near) {
      pen.add('ink-fine', ticks([x - WEBBING, 594], [x - WEBBING + 1, 638], 6, -34));
      pen.add('bag-buckle', `M${x - 25} 545L${x + 24} 543Q${x + 31} 543 ${x + 31} 550L${x + 31} 584Q${x + 31} 591 ${x + 24} 591L${x - 25} 592Q${x - 32} 592 ${x - 32} 585L${x - 32} 552Q${x - 32} 545 ${x - 25} 545ZM${x - 21} 555L${x - 21} 581L${x + 20} 580L${x + 20} 554Z`);
      pen.add('ink-line', `M${x - 21} 568L${x + 20} 567M${x - 3} 550L${x - 3} 574L${x + 4} 574L${x + 4} 550Z`);
    } else pen.add('ink-accent', `M${x - 29} 546L${x + 28} 544L${x + 29} 590L${x - 30} 591Z`);
  }
  pen.hatch('ink-fine', [215, 520], [230, 760], near ? 34 : 9, -34, near ? 24 : 26);
  return pen.take();
}

function flapClosed(pen: Pen, near: boolean): string {
  pen.add('ink-paper', 'M-222 376Q-214 218 -120 200Q0 180 122 199Q216 216 226 376Q228 456 206 512Q0 560 -208 514Q-230 456 -222 376Z');
  if (near) {
    pen.add('stitch', 'M-207 380Q-200 236 -114 216Q0 198 116 215Q202 232 211 380M-196 496Q0 542 194 494');
    pen.add('ink-line', 'M-214 484Q0 530 212 482');
    pen.add('ink-fine', 'M-176 262Q-196 320 -190 392M164 250Q196 300 194 376M-60 232Q0 224 58 232M-150 440Q-60 466 -40 462M46 466Q90 466 146 444M-26 420Q0 426 30 420');
    pen.hatch('ink-fine', [204, 330], [208, 480], 20, -30, 22);
  } else pen.add('ink-fine', 'M-190 478Q0 530 188 474M-154 266Q-178 330 -180 390M142 252Q184 300 192 372');
  for (const x of STRAPS) {
    pen.add('ink-shape', `M${x - WEBBING} 404L${x + WEBBING} 402L${x + WEBBING + 1} 566L${x - WEBBING - 1} 566Z`);
    if (near) pen.add('stitch', `M${x - 12} 412L${x + 12} 411L${x + 12} 446L${x - 12} 447ZM${x - 12} 412L${x + 12} 446M${x + 12} 411L${x - 12} 447`).add('ink-fine', ticks([x - WEBBING, 456], [x - WEBBING, 562], 6, -36));
  }
  return pen.take();
}

/** Open it stands up behind the bag, foreshortened, the ends of its straps fallen over the edge. */
function flapOpen(pen: Pen): string {
  pen.add('ink-shape', 'M-190 262C-218 200 -226 128 -186 84C-140 44 -60 38 0 38C64 38 146 44 190 84C228 128 218 200 192 260Q0 206 -190 262Z');
  pen.add('ink-line', 'M-186 240C-206 190 -210 134 -174 98C-134 62 -60 56 0 56C64 56 138 62 178 98C212 134 206 190 188 238').add('stitch', 'M-178 230C-196 186 -200 138 -166 106C-130 72 -58 66 0 66C62 66 134 72 170 106C202 138 196 186 180 228');
  pen.add('ink-fine', 'M-150 108Q-166 160 -152 214M150 108Q168 158 154 212M-96 88Q-40 98 0 96M20 96Q64 98 104 86M-30 200Q0 196 34 200');
  // The pocket in the lid, and its zip.
  pen.add('ink-line', 'M-118 138Q0 126 122 136M-118 146Q0 134 122 144').add('ink-fine', ticks([-116, 139], [120, 137], 7, 7));
  pen.add('ink-shape', 'M-116 134L-98 133L-97 150L-115 151Z').add('ink-line', 'M-108 150L-112 176L-102 177L-103 150');
  pen.hatch('ink-fine', [188, 118], [180, 226], 14, -28, 14);
  for (const [i, x] of STRAPS.entries()) {
    const sway = i ? 10 : -12;
    const foot = 132 + i * 18, side = (dx: number, y: number) => `${tenth(x + dx + (sway * (y - 40)) / (foot - 40))} ${y}`;
    pen.add('ink-shape', `M${side(-WEBBING, 48)}Q${side(-WEBBING, 26)} ${side(0, 25)}Q${side(WEBBING, 26)} ${side(WEBBING, 48)}L${side(WEBBING - 1, foot)}L${side(1 - WEBBING, foot + 2)}Z`);
    pen.add('ink-fine', ticks([x - WEBBING, 48], [x + sway - WEBBING, foot], 7, -35));
  }
  return pen.take();
}

const SEED = 327;

/** The bag seen from close by. */
export function backpackNear(): BackpackDrawing {
  const pen = new Pen(SEED);
  return { back: back(pen, true), contents: contents(pen), front: front(pen, true), flapClosed: flapClosed(pen, true), flapOpen: flapOpen(pen) };
}

/** The closed bag from across the clearing, in one piece. */
export function backpackFar(): string {
  const pen = new Pen(SEED);
  return back(pen, false) + front(pen, false) + flapClosed(pen, false);
}
