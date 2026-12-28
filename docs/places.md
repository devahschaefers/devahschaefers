# Places, and the trip between them

The site is one wood. Home is the clearing; Work is a tree at its edge, read
from the newest work at the top down to the roots; a write-up is read
standing at that tree. Blogs is the book at the foot of the trunk on the
right. Following a board goes there. This note explains how that is built. The forest itself (the live trees, the creatures,
the weather) is in [forest.md](forest.md).

The one rule for how it all looks: as light and calm as the clearing was
before. Trunks may be many; leaves stay few. At rest the camera is
completely still.

## Where things are

```
src/
  data/work.ts            the pieces of work, and the months each one spans
  components/
    classes/              the backpack, its notebook, the page of Classes
    camp/                 the campfire on the home page
    work/                 the Work tree: plan, wood, objects, write-up
    book/                 the book: the small one in the clearing, the large
                          one that is read, and its way between them
    post/                 a post in it: the drawings among its words, and the
                          margin that shows how far it is read
    trip/                 the trip: camera.ts (what is where), route.ts (the way),
                          planes.ts (what it moves), trip.ts (with the router),
                          underway.ts (the trip now), places.ts and places/
                          (what is particular to each place)
    forest/world/wood.ts, work-tree.ts, belongings.ts
                          the still wood round the clearing, the Work tree
                          seen from there, the book and the backpack
    forest/present/plates.ts, bitmap.ts
                          the bitmaps a trip moves
    Moved.astro           the page an old address answers with
  pages/
    index.astro           the clearing
    experience/index.astro           the tree
    experience/[piece].astro         a write-up, or an old category address
    experience/[category]/[post].astro   old write-up addresses
    blogs/index.astro                the book, open at the list
    blogs/[post].astro               the book, open at a post
```

`Layout.astro` writes on `<main>` where a page is (`data-place`, `clearing`
or the name of a place) and which write-up it is, if any (`data-open-piece`). Everything
else reads it from there.

## The clearing

The live trees, creatures and signpost are the forest engine's and are not
touched by any of this. Added round them:

- **The deep wood** (`forest/world/wood.ts`): two rings of still trees and a
  light fringe of leaves overhead, grown by the live trees' own generator
  from seeds of their own. They are SVG, drawn once. `openMiddle()` is the
  part that must stay empty; it follows the real place of the words in every
  window, so if you move the words, check that it still agrees.
- **The Work tree** (`forest/world/work-tree.ts`): the very trunk of the Work
  page, `WORK_ZOOM` times smaller. It should not be noticed.
- **The book and the backpack** (`forest/world/belongings.ts`). They are not
  links and have no label. When their board is pointed at, they answer.
- **The kettle** (`camp/kettle.ts`) boils when it is clicked: it swings, the
  lid rattles, it steams and boils over into the fire. All of it is short
  animations that are gone when it is done.
- **The campfire** (`camp/`). `flicker.ts` moves it on one slow timer. Do not
  turn that into CSS animations, not even stepped ones: while any of them
  runs, Firefox composites the whole page 60 times a second.

### The book

`src/components/book/` is the one book there is. `shape.ts` is the solid (two
boards on hinges, a rounded spine, the pages between them), `poses.ts` how it
is held, `draw.ts` draws it in ink:

```ts
drawBook(leaning)       // closed, leaning to the right
drawBook(reading)       // open towards the reader
drawBook(faceDown)      // put down open on its face
drawBook(between(leaning, reading, 0.4))   // on the way: turned, carried and opened evenly
pageCorners(reading, 1) // where a page is in the picture; -1 the other one
```

Each gives SVG markup (or points) in the book's own px, y down, with 0 0 where
the pose stands on the ground; put it in a `<g transform>` inside an
`svg.ink`. A pose is plain numbers, so any other can be made of the same
parts, and `moved(pose, [x, y, z])` is the same one elsewhere. Every mark
keeps its waver from one pose to the next, so the book may be drawn again on
every frame of a movement.

In the clearing `life.ts` decides how it is left. On a fresh visit it leans
closed against the nearest trunk. Once a page that is read in it has been open
(`isRead()`, the one place that says which: Blogs and its posts) it lies face
down there for the rest of the visit (`sessionStorage`). While such a page is
up it is not in the clearing: it is in the visitor's hands (on a trip there it
stays in the picture until it is picked up). `bookInClearing()` tells
where it is or was, for a camera that goes to it. Coming home from one
without a trip it is put down (`settling.ts`): once, only then, and only when
the clearing is really to be seen, after the page's own transition. On a trip
home it is put down on the way, by `flight.ts` through `bring()`, with the
same end to the movement. With reduced motion it simply lies there.

`ground.ts` finds both places: leaning, its head touches the trunk; lying, it
is moved along until no fern stands in front of it. The forest engine only
carries these places to the page (`data-book`), since it alone knows where the
trunks are; the drawing is made by the page, before the first picture.

## The Work tree

`work/plan.ts` is the single plan of the tree: how tall each year is, where
each limb leaves the trunk, where each object stands. Two drawings are made
from it, the page (`WorkTree.astro`, `scenery.ts`) and the tree in the
clearing. That is why the camera lands on the trunk it flew to.

The years are cut into the bark (`work/carving.ts`). They are drawings, not
type: each digit is a few V-shaped knife cuts with a dark wall towards the
light and a lit one across from it, made anew every time so that no two are
alike. A date stands at the foot of its year, below everything done in it, and
a notch in each edge of the trunk under it is where that year began. `dateRoom`
in the plan keeps the limbs clear of it. On a phone the date is cut in two
rows. For screen readers the years are a line of text in `WorkTree.astro`. How
long a job lasted is told only by the dates on its tag.

There are two layouts: `wide` (work on the left limbs, projects on the
right) and `narrow` (a phone: all on the right, in date order).

### Adding a piece of work

1. Write `src/content/work/<slug>/<slug>.mdx` (and the `[TLDR]` one).
2. Add it to `WORK_PIECES` in `src/data/work.ts`, newest first, with its
   months. The build stops if these and the write-up's `context` line
   disagree.
3. For a job, say where its limb leaves the trunk in `plan.ts` (`limbAt`,
   both layouts). It has to be inside the job's own dates, or the build stops.
   A project's limb leaves at its month.
4. Draw its object in `work/objects/` and name it in `objects/index.ts`.
   Without one it is a parcel.
5. Look at the page at 2560, 1440 and phone width: tags and objects need
   clear air round them. If a year is too crowded, give it more height
   (`monthsHeights`). In a new year, raise `LATEST_YEAR` and give it a height;
   the carving can already cut 0 to 6, a 7 needs its cuts in `DIGITS`.

## The trip

The router still changes the page. The trip is laid over it:

1. **`astro:before-preparation`**: `trip.ts` works out where the camera has to
   go and sets off at once, before the new page is here.
2. **`astro:before-swap`**: what was on the old page is set aside exactly
   where it is on screen (`.left-behind`), with its styles, until the camera
   has passed it.
3. **`astro:after-swap`**: the new page is measured, and the rest of the way is
   played with it in the picture.
4. **Arrival**: every animation is removed. The page is an ordinary page.

`camera.ts` and `route.ts` are numbers only. There is one camera in one space:
it looks straight ahead and is somewhere before the drawings, so far into the
wood (`z`) and so far to the side and up (`x`, `y`). Each drawing has a depth
(`DEPTH`), from which its size and place on screen follow for any camera
(`poseAt()`), and a strength (`STRENGTH`). `planes.ts` finds the elements and
their depths. How near the camera is to a place is told by `u`, 0 in the
clearing and 1 there.

### Between two places

From the clearing to every place leads a way of its own (`wayTo()` in
`camera.ts`), which is the trip from Home, there and back. The one rule for
everything else is in `route.ts`: **from wherever the camera is, as fast as it
is going, it goes to where it is told in one line, begun and ended softly.** So:

- From Blogs or Classes to Work is one walk forward, past the trunk and into
  the tree, and back is one walk back. There is no table, and no code for any
  pair.
- Only when a straight line would sweep too fast across the window, as between
  two places next to each other at the same depth, the camera eases back a
  little on the way, by just so much that it does not. `CALM` says how fast is
  too fast, in windows a second; where the line is calm enough the easing is 0.
  It eases back towards the clearing, so the wood always reaches the edges.
- It can be told to go elsewhere, or home, at any moment. The line then begins
  with the speed it has, and every `u` goes on from where it is.
- What a place does (the book opening, the flap, the words) goes by its own `u`
  only. It cannot know which other place is involved, and need not. What is
  left is put away sooner than on the way home, and what is ahead comes out a
  little later, so that the two do not meet.
- Half way the wood is all there is to see. It gives way to a place only when
  that is in the picture (`nearForTheWood()`), and what the camera walks
  through or past is gone before it would fill the window (`notTooNear()`,
  `SEEN_UP_TO`, `OF_A_PLACE`).

How long it takes and how far it eases back is in `trip/manner.ts`.

`bun run test:trip` checks the line in numbers, between the
real places and with many made-up ones: that place and speed never jump, also
when told to go elsewhere half way, and that it is no less direct than it says.

The browser's own view transition is skipped during a trip, because it would
hold a photograph of the old page over it. With reduced motion there is no
trip; the page changes.

The forest is told through events on `document`: `forest:depart` and
`forest:arrive`, with whether the clearing is in the picture. It sends
`forest:drawn` when the still wood has been drawn. At a place that does not
see the clearing its live layers are idle: hidden, not drawn, not stepped to
the screen.

### Adding a place

`trip.ts` knows no place by name. Everything particular to one is in a file of
its own that exports a `TripPlace`; the type, in `trip/places.ts`, says what
each part is for. Until a section has a place, its pages open in the clearing
as they always did, without a trip.

1. Write `trip/places/<name>.ts`. The least it needs, here for a page the
   camera reaches by going down to the book:

   ```ts
   export const blogs: TripPlace = {
     name: 'blogs',
     holds: (path) => /^\/blogs(\/|$)/.test(path),
     // what is walked up to: how deep in the wood it stands, how many times nearer it ends up
     target: { depth: 'clearing', zoom: 7 },
     strength: { blogsPage: (u) => smoothstep(0.7, 1, u) },
     seesClearing: false,
     page: (root) => root.querySelector<HTMLElement>(':scope > main[data-place="blogs"]'),
     aim() {
       const book = bookInClearing(), { W, H } = frame();
       return book && { from: book, to: [W / 2, H / 2] };
     },
     planes(root) {
       const page = this.page(root);
       return page ? [{ el: page, strength: 'blogsPage', transform: null }] : [];
     },
   };
   ```

2. Add it to `PLACES` in `trip/places.ts`: one line, and its import.
3. Give its pages `place="<name>"` on `<Layout>`. They then have the small
   boards in the corner instead of the signpost.

That is a working trip, there and back, and to and from every other place:
those need nothing (see "Between two places"). What to know for a good one:

- Everything on the page that is a thing in the wood takes its transform from
  `poseAt(camera, depth)`, never from `u`: the camera also comes by from the
  side, on its way to or from another place. `camera.there` is where it is once
  at the place, for a drawing that has to end up exactly as the page has it.
  What the thing *does* goes by `camera.u`.
- What the clearing holds up on the way from Home (the bag's tree) is not in the
  picture on the way from another place. If the page draws its own a little
  later, `strengthFromAnother` has it there sooner. `isCovered` on a plane is for
  what must not show through something that is still faint.
- A place that draws something itself while the camera moves (the book in
  flight) asks `cameraNow(place)` in `underway.ts` on every frame. It is null, or
  its `u` is 0, while the camera has nothing to do with the place: draw nothing
  then, the clearing shows its own.
- `aim()` has two points. `from` is a point of the target as the clearing
  shows it, in screen px **as if the camera were at home**; `to` is where that
  same point is once the camera is there. Whenever `aim()` is called the
  forest's drawings lie where they do at home, so they can be measured, from
  any place and in the middle of a trip. What is on the clearing's page (the
  words, the fire) is not always there: measure an element that is, as Work
  does with the ruler in `Layout.astro`. For the page itself it is called twice,
  first without it (`page` null, `scrolled` px down), then with it.
- A thing that is both in the clearing and on the page (the trunk, for Work)
  has to be the same drawing `zoom` times larger, and its plane gives its
  transform from `poseAt(camera, depth)`. `standsFor` names the strength of the
  far one, which then waits until the page is there.
- `strength` goes by `u`, and also overrides what the forest does on this way (`far`, `mid`,
  `clearing`, ...). What is left of it at `u` = 1 stays in the picture behind
  the page. `seesClearing: true` keeps the live trees and creatures drawn
  there: give `clearing` and `grass` a strength that leaves something of them.
- Large SVG that moves needs a bitmap: `prepare()` is the time to paint it,
  `beforeMoving()` to lay it over the drawing.
- `isInside`, `heading`, `turn` and `escape` are for pages within the place
  (Work's write-ups). Leave them out if there are none: a page change within
  the place is then a plain one.

### What a trip moves is a bitmap

A browser rasterises SVG again whenever its size on screen changes, and a
trip changes it every frame. At 2560x1540 and DPR 2 that is the difference
between about 40 frames a second and a few. So whatever is large and moves is
painted on a canvas beforehand, at an idle moment, and the canvas
(`.plate`) is shown in place of the drawing only while
`<html data-trip>` is set:

- `forest/present/plates.ts` does the deep wood, the Work tree as seen from
  the clearing, and the clearing's own trunks.
- `work/plate.ts` does the Work page's wood and its objects, only as much of
  the page as the camera will see (`stretchSeen()` in
  `trip/places/work.ts`), in tiles within `MAX_SIDE`. In the clearing, the
  Work page is fetched ahead for this (not when the visitor saves data).

If a plate is not ready the trip goes anyway, with the drawing. **Anything
large you add to either place needs a plate too.** At rest there are no
plates in the picture, so it is always sharp.

## A write-up

A write-up is a page of its own (`/experience/<slug>`), and it opens from its
object or its tag. `trip/piece.ts` plays it: the tree is set aside, dimmed,
behind the page (`.parked`), the object goes from its limb to the head of the
sheet, and the paper opens out from it. Closing is the same way round.

The plates serve here too: behind an open write-up, and on the way back from
one, the tree is shown as its bitmap, or the browser would redraw all of the
wood in the middle of the movement. The first picture of the new page still
takes a large window a moment, so the movement is held at its first frame
until that is up (`startOnceDrawn()`).

Closing goes back in the history to the tree it was opened from
(`treeEntry`), so its scroll is kept and Home stays one step away. Opened
straight from its address, a write-up has the tree fetched in behind it, and
closing scrolls the tree to that piece. All this is Work's own, and is in
`trip/places/work.ts`.

Full and TLDR are one page; the switch is `WriteUp.astro`'s.

## Blogs, the book

The page (`BookPlace.astro`) is the foot of the nearest trunk on the right,
large and quiet, with the open book in front of it. The reader leans in over
the right page: it has nearly all of the window, and of the left one only a
strip is seen. The page is as long as what is on it, and it is the page itself
that scrolls; the wood behind it stands still. On a phone it is the same book
without the free margin.

| file | what it is |
| --- | --- |
| `open-book.ts` | the open book's measures and its drawing, in three pieces: head, middle (as long as the page) and foot |
| `wear.ts`, `paper.ts` | the worn edges of the paper in numbers; and as pictures, with the light on it, made when the site is built |
| `Contents.astro` | the list of posts |
| `large.ts` | the same book on a canvas, in any pose, for the trip |
| `flight.ts` | the way between the clearing and the page |
| `turn.ts` | a page turned, for a post opened or put back |
| `scenery.ts`, `undergrowth.ts`, `pressed.ts` | trunk, ferns and grass; the twig |
| `plates.ts` | their bitmaps while the camera moves |
| `trip/places/blogs.ts` | the place as the trip knows it |
| `components/post/` | what goes on in a post while it is read (below) |

The small boards stand in a row above the book and scroll away with it. What
drifts in the wood (moths, snow) drifts behind the book on this page, never
over the words.

**The way there.** The camera goes to the foot of the trunk: the page's trunk
is lined up with the live one and comes in as that one goes. The book has a
way of its own. `bookAt(u)` in `flight.ts` is where it is and how it is held:
at 0 as the small one was left (leaning or face down), at 1 exactly as the
page's drawing. In between it is one movement, so it can be turned round
anywhere. Going home the same way ends lying down; below `TOUCHES_AT` the
clearing's own small book is shown, still settling. The canvas has a fixed
number of pixels, however large the book is on the screen, and is in the
picture only during a trip. If you change the look of one book, look at the
other two (`draw.ts` in the clearing, `large.ts` in the air).

**A page turned.** The leaf is made of upright strips, each hinged on the one
before, with copies of the two pages on its sides: the right one of the list
and the left one of the post. To the left of its free edge is the list, to the
right of it the post, whatever their lengths and however far down they are
read. Both are cut off there by an opening that slides one way while what is in
it slides the other, so the compositor does it all; a moving `clip-path` made
Firefox draw both books anew in every frame. Whoever reads on (wheel, touch or
a key) ends the turn at once.

All pages of a book are of one size, so the book's edges may not jump at a
turn. The list therefore never shows its foot (`isEndless`): its page runs out
of the window as a post's does. Where the old page is read some way down, it
glides as the leaf lifts to where the new one lies (`glideOf()`).
Pulled past its end by a trackpad, the window lifts the page off its foot for a moment, and what stands
still behind it shows: there `.runs-on` has the same pages once more. It is hidden on trips and turns.

**While a post is read** (`post/reading.ts`):

- The indicator in the free margin (`post/margin/`) shows how far it is read:
  signals down a net of nerve cells for the EEG post, a pencil line for every
  other. It is the only thing that goes with the scroll.
- The drawings among the words (`post/drawings/`) draw themselves in when they
  come into view, in their own time, and move for as long as any of them can be
  seen. A drawing beside a heading may only ask for what the reader has read up
  to that heading.
- With reduced motion everything is drawn from the start and stands still.

**A new post** needs nothing here: it is on the list and gets its page, with
the pencil in its margin, from its content file. At its head is the object of
the piece of work it belongs to. For drawings of its own write a file like
`post/drawings/neurotech.ts` (which heading or passage each belongs to, and how
it is drawn) and name it in `post/drawings/index.ts`.

## Classes

The page is the trunk the backpack hangs on, seen from close by, with the
spiral notebook out of it: two pages side by side where the window has room
for everything at once (from 2520 px), else one long page with the bag beside
it, or on a phone above it.

- **One bag** (`classes/backpack.ts`). The small one in the clearing and the
  large one are the same outlines; `near` adds what only shows from close by.
  Change an outline and both change. It is in pieces, because it opens.
- **Where it hangs** is in `classes/stand.css`, in one place: the page uses it,
  and so does a ruler in `Layout.astro`, from which the trip knows where it is
  going before the page is there. In the clearing the bag is sized to its trunk
  (`forest/world/belongings.ts`), so the trunk is right at both ends too.
- **The notebook** (`classes/Notebook.astro`) is ordinary text on drawn paper.
  The ruling and the line height are one number, `--pitch`. The list itself is
  `src/data/classes.ts`, the same as before.
- **The trip** (`trip/places/classes.ts`). `classes/opening.ts` says what the
  flap, the notebook and its cover do at any point of the way; the times at its
  top are shares of the trip. `classes/plates.ts` paints the bag at four sizes
  with the same pen, and one gives way to the next, so that its lines stay as
  thin as all others while it grows ten times.
- **The cover** turns on the wire in perspective (`onHinge()` in `opening.ts`).
  With two pages the left one is on its back and comes round with it. With one
  page its bare inside shows, and it goes on round behind the notebook. To be
  seen opening it needs time, so the trip here is longer than the others:
  `pace` in `trip/places/classes.ts`, which any place can have.

On a trip, a page longer than the window is only as long as what is seen of it
(`--shut-from`, `--shut-to`), so that it can be shut and put in the bag from
wherever it was being read.

## Old addresses

`/experience/ml`, `/swe`, `/agents`, `/data` lead to `/experience`, and
`/experience/<category>/<slug>` to `/experience/<slug>` (`Moved.astro`). They
have been shared; keep them.

## Keys

Esc closes a write-up or puts a post back, and goes home from the tree or the list. Back and Forward make the
same trips as the links.

## Before you merge a change here

- `bun run test:visual` for the clearing. The live forest must not move.
- `bun run test:trip` for the camera.
- `bun run test:phone` (after a build): a round of the places on a phone leaves
  the clearing as it was. Only a browser that behaves as a phone's does widens
  its window for what sticks out of the page, so a narrow window is no test.
- Go round the places by the small boards, both ways, and change your mind on
  the way.
- Go to Work and back in Firefox, on the largest window you have, and turn
  round half way (click Home while the camera is moving).
- Open and close a write-up from the middle of the page: the scroll must
  come back.
- Go to Blogs and back twice: the book leans the first time and lies on its
  face the second. Open a post, scroll, go Back and Forward, and home from the
  middle of it.
- Go to Classes and back, also from half way down a long page.
- Look at 2560x1540, 1440x900, a low window (1280x720) and a phone. The words
  at home have nothing behind them, and no tag touches another.
