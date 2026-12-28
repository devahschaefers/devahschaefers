# Forest: composing the page as the clearing

> A design log from when the clearing was made. Since then the home page has
> lost its sheet and gained a campfire, and Work has become a tree you travel
> to: see [places.md](places.md). The sheet, the signpost and the plank are as
> described here, and Blogs and Classes still use them.

Branch `ux/forest`, built on `world/forest`. This doc is written before the
code and updated after each screenshot round.

## The idea in two sentences

You are standing in a clearing; the words are what you find there. Everything
that was page chrome becomes something a forest actually has: the navigation
is a wooden fingerpost planted in the grass at the left edge of the clearing
with the owl perched on the board for wherever you are; the copy sits in the
sunbeam; lists are ruled like a trail register; the footer icons rest on a
fallen log; reading progress is the woodpecker climbing its trunk.

## Owner correction, and what it changes here

After round 3 the owner rejected the first world to land (train) for framing
the scene and putting copy on a plain dark area. The hard rules now: the
world fills the whole viewport on every page; copy and nav live inside the
scene on surfaces drawn as part of the illustration; if one straight
rectangle cleanly separates world from text the page fails; on long posts
the reading surface is itself a thing in the world and the world stays
alive around it.

Checked against that, rounds 1 to 3 here pass on the nav and fail on the
copy. The fingerpost and plank are things in the scene. The words were not:
they sat in a darkened column (a canvas scrim, 0.52 on short pages and 0.9
on posts) with nothing drawn, and on a post that column is a plain charcoal
band you can box with a ruler. So the column scrim goes, and the copy gets a
surface that belongs to the clearing.

### The sheet

A notice hung in the clearing: a long sheet of paper on two strings that run
up into the canopy (on phones, up to the plank, which is already nailed
between the two trunks). Every page's copy is written on it. It is drawn,
not styled: paper a shade lighter than the night around it, a wavering pen
outline, torn top and bottom edges, a split pin at each top corner, the
strings. The paper is one element in three drawn pieces (top edge, stretch
middle, bottom edge) so it can be as tall as a post. Nothing else sits on
the page but the sheet, the fingerpost, and the log.

```
                 ∿∿∿ canopy ∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿
   ║   ┃            │                        │              ║
   ║ ◁Home          │  strings               │            ║ ║
   ║   ┣ Work ▷   ⌐─┴────────────────────────┴─╮  🍂       ║ ║
   ║ ◁Blogs       │  Still awake? I'm Devah      │          ║ ║
   ║ 🦉┣ Classes ▷ ┤                              │   🦋     ║ ║
   ║   ┃          │  I'm an undergraduate @ …    │          ║ ║
   ║   ┃          │                              │  🐦     ║ ║
   ║   ┃          ╰~~~~~~~~ torn edge ~~~~~~~~~~~╯          ║ ║
   ║   ┃                    ✉  in  gh  gl                   ║ ║
   ╨╨╨╨┷╨╨╨╨╨╨╨╨╨╨╨╨╨══════log══════╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨
```

### The world in front as well as behind

One canvas behind the page was the reason the copy could only ever sit on
top of the world. There are now two canvases sharing the one animation
loop: the forest behind (sky, beams, trunks, branches, leaves, dapples,
mist, ground, owl, woodpecker, fox, deer) and a thin layer in front of the
page (falling leaves and petals, rain, fireflies, butterflies, the grass
under the column, and the bear with its prints). Leaves drift across the
sheet, a butterfly crosses the title, fireflies pass over a paragraph at
night, the bear walks in front of whatever you are reading. The board tips
of the fingerpost overlap the sheet's left edge. No ruler-straight
rectangle separates the two.

### Scrolling moves through the world

The woodpecker climbs with reading progress (kept). New: scrolling stirs
the air. Scroll speed feeds the wind field as a gust, so when you move down
a post the canopy sways and leaves let go in front of you, and settle when
you stop. The key sunbeam follows the sheet.

### Pages

- Home: a short sheet (a note, 30rem) hanging mid-clearing; the log with
  the contact icons rests in the grass at the viewport floor.
- Lists (blogs, work, a category, classes): a sheet hung from the canopy,
  title, leaf rule, rows; the log at the floor on short pages, after the
  sheet on long ones.
- Posts: one long sheet, torn edge at the end, the fern back-to-top, then
  the log.
- Phone: plank, two short strings, the sheet, the log.

Contrast is measured on the paper tone, not the charcoal, and muted text is
lifted on paper where it would fall under 4.5:1.

## Why the current page feels like two things

Before: a 48rem centred column with a centred top nav, and a forest painted
around it. At 1440 px the gutters are 67 px, so the "forest" is two slivers of
bark and a canopy fringe, the nav floats in the canopy, and the clearing is a
void with text in the middle. Nothing in the world answers anything in the
type; the owl watches the cursor but has no relationship to where you are.

Three moves fix that:

1. **Narrow the clearing, open the gutters.** The column drops from 48rem to
   36rem (about 64 characters of JetBrains Mono at 15px, which is also better
   for the long posts). At 1440 px that gives roughly 200 px of forest per
   side instead of 67; at 2000 px about 500 px. The trees become trees.
2. **Put the navigation in the scene.** A fingerpost stands in the left
   gutter, planted at the viewport floor, boards at eye height. The owl sits
   on the active board and hops when you change page.
3. **Give the type one ornament vocabulary drawn from the botanical plate.**
   A pen rule with a leaf under page titles, a fiddlehead for back-to-top,
   a log under the contact icons, season leaves on the classes trail. All
   ink on charcoal, all from `public/worlds/forest/botanical.svg` or drawn
   to match it. Nothing else.

## Layout

Zoom is 1.7 at lg, so CSS px below are 1/1.7 of screen px.

Desktop (lg and up, screen width >= 1024):

```
 screen 1440 x 900  (CSS 847 x 529)
 ┌──────────────────────────────────────────────────────────────────────┐
 │ canopy ∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿ │
 │ ║        ┃                                                      ║ ║  │
 │ ║  ◁Home ┃        ╎                                             ║ ║  │
 │ ║        ┣ Work ▷ ╎ sunbeam                                     ║ ║  │
 │ ║ ◁Blogs ┃        ╎                                             ║ ║  │
 │ ║   owl→ ┣ Classes▷                                             ║ ║  │
 │ ║        ┃  Still awake? I'm Devah                              ║ ║  │
 │ ║        ┃  I'm an undergraduate @ UC Berkeley (go bears!) …    ║ ║  │
 │ ║        ┃  Currently, I'm conducting ML research at …          ║ ║  │
 │ ║        ┃                                                     🐦║ ║  │
 │ ║        ┃            ✉  in  gh  gl                              ║ ║  │
 │ ║        ┃          ══════log═══════                             ║ ║  │
 │ ╨╨grass╨╨┷╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨ │
 └──────────────────────────────────────────────────────────────────────┘
   ║ trunk   ┃ fingerpost   ╎ beam   🐦 woodpecker (climbs as you read)
```

- (Rounds 1 to 3; superseded by the sheet above where they differ.) `main` is `max-width: 36rem`, left margin `max(8rem, 50% - 18rem)`, so the
  clearing is centred on wide screens and keeps an 8rem left gutter on narrow
  laptops (the right gutter shrinks first; the trail comes in from the left).
- The fingerpost is `position: fixed`, post centreline at `colL - 3.5rem`,
  bottom at the viewport floor, boards from 28% down. Boards alternate
  direction: Home points left, Work right, Blogs left, Classes right. That is
  how a real fingerpost fans, it keeps top-to-bottom reading order, and it
  leaves the owl headroom above whichever board it sits on (the next board on
  the same side is two pitches up).
- Right gutter keeps one or two trunks; the woodpecker lives on the innermost.

List page (blogs, work category, /experience):

```
 ┃          Blogs
 ┃          ────────────────────────────────────────────────────🍃
 ┃          The full write-ups behind my work, and other thoughts.
 ┃
 ┃          NeuroTech EEG Gait Decoder · NeuroTech @ Berkeley · Jan 2026 —   →
 ┃          Resume Editing Agent · Project                                   →
 ┃
 ┃                       ✉  in  gh  gl
 ┃                     ═══════log════════
```

The title gets the leaf rule. Rows stay plain text with the trailing arrow
and hover tint; they already read as a register.

Post page:

```
 ┃          ← Back to blogs
 ┃          NeuroTech @ Berkeley · Jan 2026 — Present
 ┃          NeuroTech EEG Gait Decoder
 ┃          ────────────────────────────────────────────────────🍃
 ┃
 ┃          body … (36rem, scrim 0.9, text-secondary 6.9:1)
 ┃          …
 ┃          ᘓ back to top          ← fiddlehead that uncurls on hover
 ┃                       ✉  in  gh  gl
 ┃                     ═══════log════════
```

Phone (390 x 844, zoom 1):

```
 ┌──────────────────────────────┐
 │ ∿∿ canopy ∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿ │
 │ ║        owl                ║│
 │ ║•Home   Work  Blogs Classes•║│   ← one plank nailed between the two trunks
 │ ║                            ║│
 │ ║ Still awake? I'm Devah     ║│
 │ ║ I'm an undergraduate @ …   ║│
 │ ║                            ║│
 │ ║ Currently, I'm …           ║│
 │ ║                            ║│
 │ ║      ✉  in  gh  gl         ║│
 │ ║    ═════log══════          ║│
 │ ╨╨╨grass╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨╨ │
 └──────────────────────────────┘
```

Below lg there is no gutter to stand a post in, so the same four links sit on
a single plank nailed between the two edge trunks, in flow at the top (it
scrolls away, like now). The owl perches on the plank above the active word
while the plank is on screen; with reduced motion it stays on its branch.
Tablets (md) get the plank too.

## What the navigation becomes

Same markup everywhere: `<nav aria-label="Trail">` with four real `<a>`
elements, `aria-current="page"` on the active one, visible focus ring, a
skip link before it. Each link's wood is an inline SVG generated in Astro from
the label length (board width in `ch`), so the ink outline, grain and nail sit
exactly under the text with no stretching. The post is three SVGs (cap, shaft
with `preserveAspectRatio="none"` and non-scaling stroke, base with grass).

Ink colour follows the scene: the canvas sets `--forest-ink` and
`--forest-lm` on `<html>` when its night index changes, so the boards dim and
tint violet with the trunks after dark.

States:

| state | treatment |
| --- | --- |
| rest | label `text-secondary`, outline `--forest-ink` |
| hover / focus | label `text`, board swings about its nail by -1.5°, the woodpecker taps |
| active | label `--color-pop`, outline `text`, the owl perched on it |
| focus-visible | 2px violet outline on the board |

## Micro-interactions

| existing | decision | why |
| --- | --- | --- |
| staggered `.reveal` | keep | still right for copy arriving in a clearing |
| sliding nav ink (view-transition morph) | retire, replaced by the owl hop | the owl moving to the board you chose is the same idea in the world's language |
| copy-email whisper | keep, now under the log | |
| tab title | keep | |
| scroll hairline | retire, replaced by the woodpecker climbing and the scroll gust | a 1px violet bar is chrome; a woodpecker working its way up the trunk as you read, and the canopy stirring when you scroll, are the same signal in the world's language |
| greetings | keep | |
| signature replay | unused on any page; left as is | |
| back-to-top | replace arrow with a fiddlehead that uncurls | |
| "go bears!" paw pop + bear summon | keep | |
| bear triggers, reduced-motion still, persist, one rAF | keep | |
| owl watches cursor, blinks, hoots on click | keep, on its new perch | |
| column scrim behind the copy | retire, replaced by the sheet | a darkened band is not a surface; the hung paper is |
| woodpecker taps on a timer | keep, plus tap on board hover | |
| classes typewriter and stagger | keep | |

## Ornaments (all of them)

- Leaf rule: a hand-wavering pen line ending in a beech leaf. Under page
  titles only.
- Fiddlehead: back-to-top on long posts; draws out along its spiral on hover.
- Log: a short fallen bough under the contact icons, cut end showing rings.
- Season leaves: the classes trail replaces its dots with a spring leaf,
  summer leaf, autumn oak leaf (violet) or an acorn for high school.

If a round shows any of these not earning its place it goes.

## Measurements to keep

- Body text contrast measured in the browser against the scrimmed canvas,
  not the token alone.
- Phone: no horizontal overflow, plank fits 390 with the owl above it.
- `bun run build` passes.

## Rounds

Captures live under `/tmp/ux-forest/` (`before/`, `r1/` … ). Each round:
screenshot, name the three things that feel least "one", fix, repeat.

### Round 1 (`r1/`)

Fingerpost, 36rem clearing, owl on the active board, woodpecker climbing. The
three: the per-board arrow SVGs leaked onto the phone plank (a `.trail svg`
specificity slip), the owl had no headroom above a board when the board two
pitches up was on the same side, and the page titles were bare violet words.

### Round 2 (`r2/`)

Pitch 3em and a smaller owl, plank fixed, leaf rule under titles, blog rows
as title over context. The three: the leaf rule was too airy and the leaf too
small to read as a leaf, the post header had a hole between the back link
and the title, and the classes dots were still UI.

### Round 3 (`r3/`)

Leaf rule tightened, season marks on the classes trail, back-to-top and the
contact log wired to inline the drawings when they land. Behaviour checks in
`hop.mjs`: the owl lands within 1px of the Blogs perch after a client-side
navigation (`hop-mid.png` catches it mid-air), the phone owl moves with the
plank under scroll, three tabs from load focus Work (skip link, Home, Work),
no horizontal overflow at 390, no page errors.

### Rounds 4 to 7 (`r4/` … `r7/`, plus `r7-night/`, `r7-rm/`, `r7-tablet/`)

Round 4 was the wide, night and reduced-motion check of the column design,
and the owner correction landed on top of it: the column failed rule 3.
Round 5 built the sheet and the front canvas and removed the scrim; the
sheet's middle piece rendered at its intrinsic height (an absolutely
positioned SVG ignores `bottom` with `height: auto`), so only the top and
bottom were paper. Round 6 fixed that and tidied the "(go bears!)" wrap,
the role rows (role over context), the classes trail inside the paper, the
post header gap, and moved the fingerpost in so its right-hand tips touch
the torn edge. Round 7 made the tears real (generated jagged runs with the
odd deep notch), dropped the hero's stray bottom margin so the home note is
sized to its five lines, and checked 2000 px, night, reduced motion and a
tablet. The last change was letting the reduced-motion still frame repaint
on scroll so the phone owl rides the plank there too.

The ruler test on the final captures: every sheet has a butterfly, a
falling leaf or a firefly over it, the fingerpost's Work and Classes tips
overlap its left edge, the strings leave its top into the canopy, and the
grass under the column is painted in front of its foot. The bear walks in
front of the paragraph you are reading.

## Final state

- Nav: fingerpost (lg+) / plank (below lg), real links, `aria-current`,
  skip link first in the body, visible violet focus ring, owl on the active
  board, woodpecker taps on hover.
- Copy: on the sheet, every page type. Paper `oklch(26.6% 0.0105 285.6)`;
  muted ink lifted to `oklch(67.5% 0.0105 78.2)` on paper.
- Contrast on paper, measured in the browser: text 12.47:1, secondary
  6.36:1, muted 5.19:1, violet 5.21:1.
- World: back canvas (sky, beams, trunks, branches, leaves, dapples,
  puddles, mist, gutter grass, owl, woodpecker, fox, deer) and front canvas
  (column grass, bear and prints, falling leaves, rain, fireflies,
  butterflies) on one rAF loop; `--forest-ink` / `--forest-lm` shared with
  the DOM wood and ornaments.
- Checks (`/tmp/ux-forest/hop.mjs`): owl lands on the new board after a
  client-side navigation, phone owl moves with the plank, tab order is skip
  link then Home then Work, no horizontal overflow at 390, no page errors.
- `bun run build` passes, 28 pages.

## What I would still change

- The classes trail could use its own drawn line (a dotted path) instead of
  the CSS border it inherited; it is the one straight CSS line left on the
  site besides the related-links divider on category pages.
- The home note is centred in the clearing; a slight lean, a few degrees,
  would hang more naturally, but rotated text blurs under the site zoom.
- A hardware-browser profile of the two-canvas scene on a phone; headless
  timings on this host are not evidence either way.
- (Done, December 2026.) The owl had no wings. It has now, and flies from the
  name to the signpost; see `world/owl-flight.ts` and `docs/forest.md`. From
  board to board it still hops.
