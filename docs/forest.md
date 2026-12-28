# The forest renderer

The inked forest behind the site lives in `src/components/forest/`. This
note explains how it is put together and how to change it without breaking
it. The places in it (the clearing, the Work tree) and the camera's trip
between them are in [places.md](places.md).

## Three parts and a conductor

```
src/components/forest/
  world/     what is where: state and maths, no drawing
  paint/     how it looks: the ink style, Canvas2D and WebGL2 painters
  present/   how it reaches the screen: canvases, tiles, density, pinch, frame rate
  stage.ts   which painter draws on which layer, in what order
  scene.ts   the conductor: steps the world, sizes the layers, draws, posts
```

The parts talk through small typed interfaces. No part reaches into the
inside of another.

**`world/`** knows the layout, the flora, the weather, the sky, what falls,
and the creatures. It moves them on each frame with `World.step(dt, …)`. It
has no canvas, colour or pixel density in it. Coordinates are CSS (screen)
px in the viewport, and time is seconds.

- `world.ts` owns the whole state.
- `flora.ts` and `grow.ts` hold the trees, boughs and leaves. `grow.ts` lays
  them out once per layout from a fixed seed.
- `canopy.ts` turns the canopy into a **draw list** each frame (see below).
- `wood.ts`, `work-tree.ts` and `belongings.ts` hold what stands still round
  the clearing: the deep wood, the Work tree seen from afar, the book and the
  backpack. They have seeds of their own, so the live scenery is where it was.
- `owl.ts`, `pecker.ts`, `insects.ts`, `walkers.ts` and `bear.ts` each hold
  one kind of resident. `creatures.ts` makes them and steps them in a fixed
  order.
- `owl-flight.ts` is the owl's one flight, as a function of time. When the
  home page is loaded the owl first sits on the name in the greeting
  (`[data-name-perch]`), and flies to its board on the signpost to draw the eye
  there. `present/host.ts` decides when it waits and when it goes: once per
  load of the home page, not with reduced motion, and not when home is reached
  from another page (the owl is then on its board). A trip that starts sooner
  puts it on its board at once. When it lands the page hears
  `forest:owl-landed`, and the board gives under it (`Nav.astro`).

**`paint/`** turns world state into marks.

- `style.ts` is the single source of the ink look: every pen width and alpha.
- `palette.ts` reads the colours from the site's CSS.
- `masters.ts` reads the drawn SVG masters: the botanical parts and each
  animal's parts.
- `canvas/` holds one Canvas2D painter per layer family.
- `webgl/` holds the WebGL2 canopy painter. It draws in place on the
  canopy's sheets, one WebGL2 context per sheet (see "How the GPU canopy
  reaches the screen" below). Its shaders are in
  `webgl/shaders/*.vert|frag`, with shared snippets in `*.glsl`, pulled in
  by `#include "name.glsl"` (see `webgl/program.ts`).
- `svg/` holds what is drawn once, as SVG on the page: the trunks, the deep
  wood, the Work tree, the book and the backpack.

**`present/`** knows nothing about what is drawn. It gives each layer
canvases at the screen's real density, keeps each canvas within 4096 px a
side, and moves the canvases into place without moving one that is shown. It
also handles pinch zoom, the quality governor, the worker protocol and the
host script that `Forest.astro` loads.

- `host.ts` runs on the page. It reads `?forest=` and installs
  `window.forest`.
- `worker.ts` runs the scene off the main thread when the browser can hand
  canvases to a worker. Otherwise the same `Scene` runs on the main thread,
  with the same messages.
- `layer.ts`, `box-layer.ts`, `cell-layer.ts` and `sheet-layer.ts` are the
  three ways a layer can hold canvases:
  - **box:** one canvas round a moving thing, such as the owl, the moon or a
    butterfly;
  - **cells:** small canvases only where something is, such as stars, the
    Canvas2D canopy or what falls;
  - **sheets:** a few large canvases over the part of the view the canopy
    reaches, each drawn on by its own WebGL2 context, for the GPU canopy.
- `governor.ts` holds the frame-rate tiers.
- `pinch.ts` handles pinch zoom.
- `presenter.ts` and `tile.ts` handle the canvas bookkeeping and the frame
  message.
- `plates.ts` and `bitmap.ts` paint the SVG drawings onto canvases for a trip
  to move (see [places.md](places.md)). At rest they are not shown.
- `debug.ts` is the `?forest=debug` overlay.

**`stage.ts`** wires them together. It says which layer each painter draws
on, how big each box is, and the paint order. **`scene.ts`** is the
conductor. It takes messages from the host, steps the world, asks the stage
to draw, times the frame for the governor, and posts the canvases.

## The frame description (the canopy's draw list)

The canopy is the one part with two painters, Canvas2D and WebGL2. Both draw
from the same list, so what the canopy holds is decided once. Which leaves
are oak, which turn violet and which ones winter keeps are all settled in
`world/canopy.ts`. Neither painter repeats any of that.

The list is a struct-of-arrays. It is allocated once per layout and refilled
in place each frame, with no allocation per frame:

```ts
class CanopyDrawList {
  count; boughCount;      // marks this frame; the first boughCount are boughs
  generation;             // changes when the boughs' shapes do (a new layout)
  shape: Uint8Array;      // Shape.Bough | Shape.Leaf | Shape.Oak
  style: Uint8Array;      // InkStyle.RootBough | Bough | Leaf | AccentLeaf
  batch: Uint8Array;      // marks sharing a batch are inked together (a bough's depth; leaves 255)
  x, y, angle, scale: Float64Array;          // where and how it lies this frame (screen px, radians)
  length, bend, width: Float64Array;         // a bough's shape
  bounds: Float64Array;   // n*4: x0, y0, x1, y1, its box including the pen
  describe(flora, season, W, H);             // refill from the world
}
```

The list order is the paint order: boughs by depth, then leaves. Each
painter keeps whatever it builds from the bough shapes until `generation`
changes:

- Canvas2D keeps one `Path2D` per bough.
- WebGL keeps the shape buffer in each context, so a frame uploads only the
  poses, once per context.

`style` says *what kind* of ink a mark takes. `paint/style.ts` says *what
that looks like*.

The other layers (sky, ground, creatures, what falls) have one painter each.
They read their world module directly, such as `Particles`' typed arrays or
the `Bear`'s state, instead of going through a list. Their drawing is a rig
of transforms (a leg on a hip on a body), and a list for each would cost
more than it saves. If one of them ever gets a second painter, give it a
draw list like the canopy's first.

## Changing the ink look

Every pen width and alpha is in `paint/style.ts`. Each one is named with its
units and the reason for its value. The GPU canopy gets the same values as
uniforms, such as `uLeafAlpha` and `uStrokeWeightMin/Max`, so a change there
shows in both painters. A few things are not in `style.ts`:

- **Line widths and vein opacities that a master SVG already defines.**
  These are read from the master in `public/worlds/forest/*.svg`. Change
  them there.
- **Colours.** These are the site's CSS custom properties, read by
  `paint/palette.ts`.
- **A layer's own geometry and motion.** A ripple's growth or the bear's
  gait, for example, is named at the top of that layer's painter or world
  module.

Night works in two parts:

- The ink steps toward violet (`NIGHT_INK_STEPS`).
- Everything dims toward `NIGHT_DIMMING`.

Both are in `style.ts`, and the DOM wood (nav, sheets) shares the same
values through the `ink` message.

## Adding a plant or a creature

A plant on the canopy (another leaf form, say):

1. Draw its master in `public/worlds/forest/botanical.svg` and give it a
   part id.
2. Add a `Shape` to `world/canopy.ts`. Choose where it appears in
   `CanopyDrawList.describe`, which works like `OAK_EVERY` does.
3. Canvas2D: map the shape to its master in `paint/canvas/canopy.ts`.
4. WebGL: in `paint/webgl/canopy.ts`, add the master to `leafMasters` in
   `masterUniforms()` (built by `leafMaster()` in `webgl/shapes.ts`), and map
   the shape to its index where the leaves are packed
   (`list.shape[n] === Shape.Oak ? 1 : 0`).
   If you skip this step, the GPU canopy will not draw the new shape.
5. Run `bun run test:visual`. Expect the canopy configs to change. Look at
   the diffs, then regenerate the goldens (see below).

A creature:

1. **World.** Add `world/<name>.ts` with a class that holds its state and an
   `update(dt, t, …)`. Use only `world/math.ts` and the `Layout`, with no
   canvas. Create it and step it in `world/creatures.ts`, or in `world.ts`
   for something like the bear that is not in the clearing.
   - Add it at the **end** of the constructor and of `update`. The
     residents share `Math.random`, so their order is part of how a visit
     plays out. Inserting in the middle changes every visit after it, and
     every golden.
2. **Paint.** Add `paint/canvas/<name>.ts`. Name its rig constants at the
   top in master units, and take alphas from `style.ts`; add new ones there.
3. **Present.** Add a slot for it in `present/tile.ts` (`SLOTS`, and also
   `FRONT` if it goes in front of the page). Usually a `BoxLayer` fits: one
   canvas that follows it.
4. **Stage.** Build its painter in `Stage.build`, then in `Stage.draw`
   either `follow()` it and `draw()` it, or `hide()` the layer when it is
   away. Put it where it belongs in the back-to-front order.
5. **Hook (optional).** Add `summonX` to `CALLS` in `present/protocol.ts`, a
   method on `Scene`, and a `window.forest.x()` in `host.ts`.

## The rules

These hold on every machine. Every change must keep them.

- **Real density, no caps.** Every canvas is drawn at the screen's own
  device pixel ratio, times the pinch scale while zoomed in. Nothing is
  drawn smaller and scaled up.
- **The governor lowers frame rate, never sharpness.** On a slow machine
  `present/governor.ts` steps from 60 fps down to 30, 20, 15 and 12. It
  also redraws the soft light less often. It never reduces resolution.
- **Memory scales with what is drawn.** Canvases cover only what is there:
  the cells round the boughs, stars and drops, the boxes round each animal,
  and the GPU canopy's sheets over the part of the view it reaches. No canvas is a full-page buffer at full
  density. A canvas is at most 4096 px a side (`MAX_SIDE`), and a bigger
  area becomes a grid.
- **Canvases never move while shown.** A canvas is given a new place or
  size only after the page has hidden it. When a layer needs a canvas
  somewhere new, it draws on a spare one. In a single frame, the page shows
  the spare and hides the canvas it replaces (`present/tile.ts`, `Sync`).
  A moving thing gets a box larger than itself, so its canvas is swapped now
  and then rather than every frame.
- **Pinch redraws at density × scale.** Pinch zoom is drawn sharp for the
  part in view, not stretched.
- **Away, it pauses.** A hidden tab, or a window left for another one, stops
  drawing. Never ask `document.hasFocus()` whether to start: a phone can say no
  until it is tapped. On touch screens only a hidden page is away. At
  the Work tree, the layers of the clearing are `idle` (set in `stage.ts`):
  hidden and not drawn.
- **Reduced motion.** With `prefers-reduced-motion`, a still frame is drawn.
  It is drawn again when the page scrolls or resizes, and nothing animates.
- **When WebGL is lost, the canopy falls back** to the Canvas2D painter
  mid-run.
- **The GPU canopy draws in place.** A WebGL frame is never handed to
  another canvas (`transferToImageBitmap`), and it holds at most
  `GL_CONTEXT_BUDGET` contexts (see below).

- **Ask a canvas for its WebGL context once.** Use `webgl2Context()` / `existingWebgl2Context()` in `present/surface.ts`, never `getContext('webgl2')` directly. Firefox re-runs its context hand-over on every `getContext` of a canvas transferred to a worker, which flickers and, in some versions, throws "Cannot update created context to different thread".
- **A failure never stops the forest.** If the GPU canopy throws, the stage falls back to the Canvas2D canopy. If a whole frame throws, the loop reports it once, counts it in `inspect().failedFrames` and carries on with the next frame.

## How the GPU canopy reaches the screen

The WebGL canopy draws straight onto page canvases, the canopy's **sheets**
(`present/sheet-layer.ts`), with one WebGL2 context on each. Nothing is
copied on the way to the screen.

It used to draw one 1024 px square at a time on a canvas of its own and
hand each square to the page with `transferToImageBitmap()`. Chromium hands
that over on the GPU, in a small fraction of a millisecond. Firefox reads
every square back to the CPU, waits for it, and sends it to be uploaded
again: about 9 ms a square, 47 ms of a 77 ms frame at 1512x864@2 and 126 ms
at 2560x1540@2. Drawn in place, the canopy costs Firefox about 0.5 ms. A
canvas drawn in place is presented by Firefox's compositor without the
forest waiting on it. On macOS that goes through an IOSurface shared with the
GPU process. On Linux without DMA-BUF (NVIDIA, for one), the parent process
copies it, on its own thread.

How the sheets are laid out:

- Where the canopy reaches is marked on a grid of squares
  (`DEFAULT_GL_TILE` device px, `?forest=tile:`), as the other layers mark
  their cells. The sheets cover the bounding box of the marked squares, held
  to the viewport (or, pinched, the part in view), on whole device px. So a
  sheet changes only when the canopy sways into a new square, not every
  frame.
- That box is cut into as few sheets as `MAX_SIDE` allows, of even size.
  At 1512x864@2 it is one sheet, and at 2560x1540@2 it is two.
- Each sheet is a WebGL context, and **Chromium keeps only 4 contexts alive
  in a worker** (16 on a page), losing the oldest past that. So the layer
  never has more than `GL_CONTEXT_BUDGET` (4) canvases, counting those in
  use, those going and the spares. That is two sheets in use and two spare for
  a swap, enough for a view up to 8192 x 4096 device px.
- A context is made the first time a canvas is drawn on, and kept while the
  canvas waits in the pool. Each context compiles the programs and holds the
  bough shapes. The painter packs a frame's poses once (`frame()`), and each
  context uploads them the first time it draws that frame.

The sheets keep the rules like every other layer:

- **A pinch under way** changes the sheets' density in place, on the same
  screen box (each must stay within `MAX_SIDE`). Once the pinch settles,
  the density must land on whole device px, or the sheets are laid out
  again.
- **A new box** (a pan, a settled pinch, a sway into a new square or a new
  layout) is drawn on spare canvases, which the page shows in place of the
  old ones (`Sync`), as for any layer.
- **Past the budget.** If the sheets in use leave too few spares for a swap
  (more than two sheets, which is only on a view past 8192 x 4096 device px),
  they give up their canvases. The canopy is then missing for the two or
  three frames until the page has hidden them. If a view needs more than four
  sheets, the canopy goes to the Canvas2D painter, as on a lost context.

## Debugging

`?forest=` takes comma-separated options:

| Option | Effect |
|---|---|
| `hour:21` | the time of day |
| `season:winter` | the season |
| `weather:rain` | the weather |
| `canopy:2d` | draw the canopy with Canvas2D instead of WebGL2 |
| `tile:512` | the side of the GPU canopy's grid squares, in device px (where it reaches is marked on them) |
| `step:60` | the clock moves 1/60 s per drawn frame (for tests) |
| `debug` | outline every canvas, and show fps, tier, density, painter and bitmap memory |

From the console:

- `forest.inspect()`
- `forest.profile()`: ms per stage
- `forest.quality(tier)`: pins a tier; no argument releases it
- `forest.loseGl()`
- `forest.hour(h)`
- `forest.season(s)`
- `forest.weather(w)`
- `forest.bear()`, `forest.fox()`, `forest.deer()`

`inspect`, `profile` and `quality` return promises, because the scene may be
in a worker.

## Tests and the bench

```sh
bun run test:visual                # build, serve, compare against tests/visual/golden
bun run test:visual --only=night   # some configs
bun run test:visual --update       # regenerate the goldens (on a commit you trust)
```

The test pins everything that could vary:

- The scene runs on the main thread under a fake clock.
- `Math.random` is seeded.
- The forest steps 1/60 s per frame.
- The webfonts are left out.

The configs cover both painters, day, night, rain, winter and autumn, 1x
and 2x density, scrolled positions, pinch, and a worker smoke test. A shot
fails when more than 0.1 % of its pixels differ by more than 8 levels.
Same-build noise is 0 to 3 levels.

The goldens belong to the GPU and driver that made them, so regenerate them
on a new machine. Diffs go to `tests/visual/out/`.

```sh
bun run bench -- http://127.0.0.1:4568/ http://127.0.0.1:4572/
```

This measures frame rate, governor tier, frame time, bitmap memory, CPU and
GPU for each URL in headed Chromium and Firefox on a real GPU. Use it to
compare two builds. It needs an NVIDIA GPU and Xorg; see
`tools/forest-bench/README.md`.
