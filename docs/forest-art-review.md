# Forest art review

The forest uses original SVG pen drawings on charcoal, with muted ink and violet accents. SVG paths are parsed once into `Path2D` parts. The scene keeps its wind field, weather, clock, particles, and resident state machines.

## Round 1

Captures: `/tmp/art-forest/round-1/`. Home, the published EEG article, and the bear walk and scratch were checked at 2000×1260, 1440×900, and 390×844. All 12 SVG masters rendered through Inkscape. The production build passed.

The three weakest details were faint foliage strokes, closed outlines at the bear's leg joins, and a canopy that crowded phone navigation. The new SVG silhouettes, veined leaves, bark knots, and fern fronds establish the drawing style. The next round addresses those three details.

The initial capture script used an unpublished article. Those images were replaced with `/blogs/neurotech-eeg` and checked for a 200 response. Baseline blog images were taken from the existing forest preview on port 4525 without changing that server.

## Round 2

Captures: `/tmp/art-forest/round-2/`. Foliage keeps a readable pen width at small scales, the bear's near legs have open shoulder joins, and phone canopy stems sit above navigation. Taller fern fronds now grow in the gutters. Article pages use a stronger column scrim, including over the bear, so illustrations remain quiet behind paragraphs.

The three remaining weaknesses are dense branch forks, falling leaves that do not yet match the botanical plates, and animal walk poses that need closer inspection. Profiling also exposed expensive separate branch draws at DPR 2. The next round batches their vector commands while keeping every wind hinge.

A shared Vite dependency cache caused one dev-toolbar fetch error during capture. This worktree now has its own `bun install --frozen-lockfile` dependencies. SVG text is embedded by Astro from the public masters. No dependencies or lockfile entries were added.

## Round 3

Captures: `/tmp/art-forest/round-3/`. Every viewport has a home, article, walking bear, and scratching bear capture. Additional DPR 2 crops check the owl's eyes and the bear's fur. The fox and deer were summoned together at dusk.

Branch contours now come directly from `branch.svg`. Cached numeric commands are batched by depth while the existing wind still rotates each branch. Falling leaves use the same oak and beech parts as the canopy. Forest TypeScript passes a scoped strict check. Browser captures report no page errors.

The three details still worth changing are the deer's closed neck seam, the fern's repetitive leaflet outlines, and the bear's recovering feet, which could bend more naturally. The owl changes yaw with the pointer and closes its lids during a blink. Its perch still follows its branch.

## Round 4

Captures: `/tmp/art-forest/round-4/`. The bear now has separate upper-leg and paw groups with a recovering knee bend. The deer's neck joins its chest without a closed collar line. Fern leaflets vary in length and angle, with smaller secondary veins.

Both bear triggers work. ClientRouter keeps one forest and the active bear between pages. Visibility changes stop and resume the loop. A reduced-motion bear is visible and its canvas pixels remain unchanged. A phone resize produces a 780px bitmap for a 390px viewport at DPR 2, with no horizontal overflow. Night and rain article captures remain readable.

The last three refinements are paired paw prints that match the wider rig, a named reduced-motion resting state, and fewer Canvas calls for leaf outlines. The dev toolbar intermittently reloads optimized modules; the final round will use the built site. Headless DPR 2 timing is slow for both the original and new forest, so it is not evidence of a hardware-browser frame rate.
