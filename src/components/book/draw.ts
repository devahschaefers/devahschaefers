// The book in ink, in any pose (poses.ts): its shape (shape.ts) as the eye
// sees it, the far parts first, each hiding what is behind it. Styled by
// styles/ink.css.
//
// Every mark has a hand-drawn waver of its own that stays the same from pose
// to pose, so that the book can be drawn again and again while it moves and
// is always the one book.

import { Pen, type Point } from '../ink/pen';
import { sideOf, type Pose } from './poses';
import { boardSection, BOOK, foreEdge, leafSection, onBoard, spineSection, type Half, type InSection } from './shape';
import { add, dot, seen, times, TO_EYE } from './space';

const WAVER = 0.35;
/** A face turned this far from the eye or less is not seen. */
const EDGE_ON = 0.03;
/** The pages' edges: this many lines on each half. */
const PAGE_LINES = 2;
/** Where the pages begin and end between the book's foot and head. */
const PAGE_ENDS = [BOOK.overhang * 0.8, BOOK.height - BOOK.overhang * 0.8] as const;

// What is tooled on the leather, from the hinge or the foot, px.
const GROOVE = 4;
const BORDER = { hinge: 8, edge: 4, ends: 4.5 };
const BANDS = [0.16, 0.8];
const BAND_WIDE = 2.3;
const LEAF = { along: (BOOK.width + 4) / 2, up: BOOK.height * 0.52 };

const path = (points: readonly Point[], closed = false) => `M${points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}${closed ? 'Z' : ''}`;

/** The points of a section where the surface along it is turned to the eye. */
function facing(section: readonly InSection[], outward: 1 | -1, toOut: number, toSide: number): InSection[] {
  const shown = new Set<number>();
  for (let i = 1; i < section.length; i++) {
    const [ao, as] = section[i - 1], [bo, bs] = section[i], long = Math.hypot(bo - ao, bs - as);
    if ((((bs - as) * toOut - (bo - ao) * toSide) / long) * outward > EDGE_ON) { shown.add(i - 1); shown.add(i); }
  }
  return section.filter((_, i) => shown.has(i));
}

/** Where a point of the section is in the picture, `v` up from the book's foot. */
function inPicture(pose: Pose) {
  const { foot, out, up } = pose, side = sideOf(pose);
  return ([o, s]: InSection, v: number): Point => seen(add(foot, times(out, o), times(side, s), times(up, v)));
}

export function drawBook(pose: Pose): string {
  const { out, up, open } = pose, side = sideOf(pose), at = inPicture(pose), { height, width } = BOOK;
  const toOut = dot(out, TO_EYE), toUp = dot(up, TO_EYE), toSide = dot(side, TO_EYE);
  const marks: string[] = [];
  /** One part, with a pen of its own. */
  const part = (seed: number, draw: (pen: Pen) => void) => { const pen = new Pen(seed); draw(pen); marks.push(pen.take()); };
  /** The surface a line of the section leaves from `low` to `high`. */
  const swept = (line: readonly InSection[], low: number, high: number): Point[] => [...line.map((p) => at(p, low)), ...[...line].reverse().map((p) => at(p, high))];
  const headShows = toUp > EDGE_ON, footShows = toUp < -EDGE_ON;

  function board(half: Half) {
    const section = boardSection(half, open), on = (along: number, v: number) => at(onBoard(half, open, along, 0), v);
    const out2 = -toOut * Math.sin(open) + half * toSide * Math.cos(open), end = toOut * Math.cos(open) + half * toSide * Math.sin(open);
    part(20 + half, (pen) => {
      if (headShows || footShows) pen.shape('ink-shape', section.map((p) => at(p, headShows ? height : 0)), WAVER);
      if (end > EDGE_ON) pen.shape('ink-shape', swept([section[1], section[2]], 0, height), WAVER);
      if (out2 < -EDGE_ON) pen.shape('ink-paper', swept([section[2], section[3]], 0, height), WAVER);
    });
    if (out2 <= EDGE_ON) return;
    part(30 + half, (pen) => {
      pen.shape('ink-paper', swept([section[0], section[1]], 0, height), WAVER);
      pen.add('ink-line', path([on(GROOVE, 0.4), on(GROOVE, height - 0.4)]));
      const { hinge, edge, ends } = BORDER;
      pen.shape('ink-fine', [on(hinge, ends), on(width - edge, ends), on(width - edge, height - ends), on(hinge, height - ends)], WAVER);
      if (half < 0) return;
      const leaf = (x: number, y: number) => on(LEAF.along + x, LEAF.up + y), curve = (a: Point, b: Point) => `Q${a.join(' ')} ${b.join(' ')}`;
      const tip = leaf(0, 12), stem = leaf(0, -9);
      pen.add('ink-line', `M${stem.join(' ')}${curve(leaf(-10, 0), tip)}${curve(leaf(10, 0), stem)}Z`);
      pen.add('ink-fine', path([leaf(0, -14), leaf(0, 9)]) + path([leaf(-4, 1.5), leaf(0, -3), leaf(4, 1.5)]) + path([leaf(-3, 6), leaf(0, 2.5), leaf(3, 6)]));
    });
  }

  function pages(half: Half) {
    const [low, high] = PAGE_ENDS, top = leafSection(half, open, 0), last = leafSection(half, open, 1), edge = foreEdge(half, open);
    part(40 + half, (pen) => {
      const lines = Array.from({ length: PAGE_LINES }, (_, i) => (i + 0.5) / PAGE_LINES);
      const fore = facing(edge, half > 0 ? -1 : 1, toOut, toSide);
      const begins = lines.map(() => pen.random() * 0.25), stops = lines.map(() => pen.random() * 0.2);
      if (fore.length) {
        pen.add('ink-shape', path(swept(fore, low, high), true));
        for (const [i, depth] of lines.entries()) { const p = edge[Math.round((1 - depth) * (edge.length - 1))]; pen.add('ink-fine', path([at(p, low + (high - low) * begins[i]), at(p, high - (high - low) * stops[i])])); }
      }
      if (headShows || footShows) {
        const v = headShows ? high : low;
        pen.add('ink-shape', path([...top.map((p) => at(p, v)), ...[...edge].reverse().map((p) => at(p, v)), ...[...last].reverse().map((p) => at(p, v))], true));
        for (const depth of lines) pen.add('ink-fine', path(leafSection(half, open, depth).slice(1).map((p) => at(p, v))));
      }
      // The page that lies open, and what is written on it.
      const page = facing(top, half > 0 ? 1 : -1, toOut, toSide);
      if (page.length > 1) pen.add('ink-paper', path(swept(page, low, high), true));
    });
    if (toOut * Math.sin(open) - half * toSide * Math.cos(open) > EDGE_ON) writing(half, top);
  }

  /** Lines of writing on an open page. */
  function writing(half: Half, page: readonly InSection[]) {
    const [low, high] = PAGE_ENDS, lines = 9, first = 3, last = page.length - 1;
    part(50 + half, (pen) => {
      for (let i = 0; i < lines; i++) {
        const v = high - 7 - (i * (high - low - 14)) / (lines - 1), short = i % 4 === 3 ? 0.45 : 0.12, whole = page.slice(first, last);
        const [a, b] = [page[last - 1], page[last]], stop = [a[0] + (b[0] - a[0]) * (1 - short * 2.2), a[1] + (b[1] - a[1]) * (1 - short * 2.2)] as const;
        pen.add('ink-fine', path([...whole, stop].map((p) => at(p, v))));
      }
    });
  }

  function spine() {
    part(60, (pen) => {
      const section = spineSection(open), back = facing(section, -1, toOut, toSide);
      if (headShows || footShows) pen.add('ink-shape', path(section.map((p) => at(p, headShows ? height : 0)), true));
      if (back.length < 2) return;
      pen.add('ink-shape', path(swept(back, 0, height), true));
      for (const band of BANDS) for (const wide of [0, BAND_WIDE]) pen.add('ink-line', path(back.map((p) => at(p, height * band + wide))));
      // The title, too small to read.
      const m = section[section.length >> 1], n = section[(section.length >> 1) + 3];
      if (back.includes(m) && back.includes(n)) pen.add('ink-fine', path([at(m, height * 0.42), at(m, height * 0.62)]) + path([at(n, height * 0.46), at(n, height * 0.58)]));
    });
  }

  // Whatever is on the far side of the middle first, and on each side what the open page looks away from.
  function half(which: Half) {
    const pagesInFront = toOut * Math.sin(open) - which * toSide * Math.cos(open) > 0;
    if (pagesInFront) { board(which); pages(which); } else { pages(which); board(which); }
  }
  if (toOut >= 0) spine();
  if (toSide > 0) { half(-1); half(1); } else { half(1); half(-1); }
  if (toOut < 0) spine();
  return marks.join('');
}

/** What the book covers in the picture: the corners of its boards. */
export function outline(pose: Pose): Point[] {
  const at = inPicture(pose);
  return ([1, -1] as const).flatMap((half) => [0, BOOK.width].flatMap((along) => [0, BOOK.height].map((v) => at(onBoard(half, pose.open, along, 0), v))));
}

/** The corners of an open page in the picture: head at the gutter, head and foot at the edge, foot at the gutter. */
export function pageCorners(pose: Pose, half: Half): Point[] {
  const at = inPicture(pose), page = leafSection(half, pose.open, 0), gutter = page[0], edge = page[page.length - 1], [low, high] = PAGE_ENDS;
  return [at(gutter, high), at(edge, high), at(edge, low), at(gutter, low)];
}
