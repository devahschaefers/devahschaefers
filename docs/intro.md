# The intro

A few seconds before the clearing is there: once a visit, on the home page.
Each intro is one file in `src/components/intro/scenes/`; its name is its
address (`/?intro=<name>`). `OWN_INTRO` in `config.ts` is the one visitors get.

| Address | |
|---|---|
| `/?intro=<name>` | that one, on every load |
| `/` | `OWN_INTRO`, on the first page of a visit, if that is the home page |
| `/?intro=0` | none |
| `/?intro=<name>&review` | with a bar to replay, slow down, scrub and switch |
| `/?intro=<name>&hold` | stopped at 0 s; `intro.seek(1.2)` in the console |

## The rules

1. **The site stays as it is, pixel for pixel.** An intro ends on the real
   page, at rest: the last picture of the scene *is* the page, so taking the
   scene away changes nothing. Nothing outside `components/intro` changes how
   the site looks, ever.
2. **The picture is a function of time.** Everything moves through
   `stage.animate()` or `stage.onFrame(t)`, with no state carried from frame to
   frame and no `Math.random()` (seed it). That is what makes a scene
   stoppable, scrubbable and filmable.
3. **The site's own ink.** Vectors in the live site's pen and colours
   (`components/ink/pen.ts`, the `.ink-*` classes, `forest/paint`), flat and
   light, never dense. No 3D look, no camera shake or idle sway, no emoji, no
   text the site does not have.
4. **Smooth in Firefox at a 2560x1540 window at density 2.** Move whole
   elements by transform and opacity (the compositor's work). Do not animate
   gradients, filters, masks, clip-paths, or anything inside a large SVG. A
   large thing that changes size is a bitmap ("plate", `forest/present/plates.ts`).
   At most one large canvas redrawn per frame. The forest is held still while
   a scene plays (`stage.forestLives`).
5. It looks right in all four windows (`devah` 2560x1540 and `narrow` 964x900,
   count most; `laptop`, `phone`), by day and by night, and in every season:
   the forest follows the visitor's clock.
6. **It starts dark and comes up to the page's brightness, never past it.** No
   flash, no flare, no ink brighter than the page's own, no glow larger or
   stronger than the page's fire has: settling down to the page afterwards
   looks odd. `tools/intro/brightness.mjs` measures it.
7. **The end is an event, not a fade-out:** one beat on which the page is there;
   not a cut either. And light behaves as light: it is seen on things, not on
   the air, falls off with distance and has no visible front.
8. Anything ends it (a click, a key, a scroll). The conductor does that.

## How it works

`Intro.astro` decides before the first paint and keeps the page dark.
`conductor.ts` waits for the forest's first frame, lets the scene set itself up
(`begin`), runs the clock, and strikes the stage. If the page is not ready to
play in 4 s, or anything fails, it is shown without an
intro. `stage.ts` is what a scene is given: `add`, `animate`, `onFrame`, `atEnd`, `find`, `places()`, `forestLives`.

The page's own things are animated in place, not copied: the forest's planes
(`[data-plane]`, back to front `far mid work clearing owl | grass air`), the
words (`[data-stands="words"]`), the fire and log (`[data-stands="camp"]`),
the signpost (`[data-trail]`, `[data-post]`, `[data-board]`), the book and the
backpack (`[data-belonging]`). `trip/camera.ts` knows how deep each stands and
where it is seen from anywhere (`poseAt`, `standing`).

The owl sits on the name when the page is first shown (`docs/forest.md`), so it
has to come in with the words, not with the wood. It flies off once the intro is
over; `intro:check` waits for it to land.

## Tools

All use `dist/`, so `bun run build` first (4 s). They take turns by
themselves: one browser on the machine at a time.

- `bun run intro:film <name>`: stills at exact moments, on one sheet.
  `--size=devah|laptop|narrow|phone`, `--at=0,0.4,1`, `--forest=hour:12,season:winter`.
- `bun run intro:check <name>`: afterwards the page is the page.
- `bun run intro:smooth <name>`: frame times in Chromium and Firefox, on the
  GPU display (`bash tools/forest-bench/start-gpu-display.sh`).
- `bun tools/intro/review-check.mjs`: nothing stays behind, whatever is done
  with the review bar. `bun tools/intro/words.mjs`: the words are there after.
- `bun tools/intro/brightness.mjs <name>`: how bright it is all through,
  against the page.
- `bun tools/intro/gate-check.mjs`: who gets the intro and who does not, and
  that the dark always lifts.
