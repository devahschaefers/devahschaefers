# Forest art review

The forest uses original SVG pen drawings on charcoal, with muted ink and violet accents. SVG paths are parsed once into `Path2D` parts. The scene keeps its wind field, weather, clock, particles, and resident state machines.

## Round 1

Captures: `/tmp/art-forest/round-1/`. Home, the published EEG article, and the bear walk and scratch were checked at 2000×1260, 1440×900, and 390×844. All 12 SVG masters rendered through Inkscape. The production build passed.

The three weakest details were faint foliage strokes, closed outlines at the bear's leg joins, and a canopy that crowded phone navigation. The new SVG silhouettes, veined leaves, bark knots, and fern fronds establish the drawing style. The next round addresses those three details.

The initial capture script used an unpublished article. Those images were replaced with `/blogs/neurotech-eeg` and checked for a 200 response. Baseline blog images were taken from the existing forest preview on port 4525 without changing that server.
