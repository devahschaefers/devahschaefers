#version 300 es
// One bough: a strip of quads along it (the cover its fragments run on),
// bowed like the bough and wide enough to hold its outline and the pen, in
// the pose the wind has put it in. Instanced: the strip is shared, each
// instance is one bough of the draw list.

// along the strip (0-1), and across it (-1 to 1)
layout(location = 0) in vec2 aStrip;
// the bough's foot (screen px) and its angle (radians)
layout(location = 1) in vec3 iPose;
// its length (px), bend (a share of the length) and width (px)
layout(location = 2) in vec3 iShape;
// the sheet: its top-left (screen px), device px per screen px, and its size (device px)
uniform vec2 uTileOrigin, uTileSize;
uniform float uDensity;
// this pass's pen width, px
uniform float uPenWidth;
// the fragment's place in bough-local px (x along it from the foot), and its shape
out vec2 vLocal;
flat out vec3 vShape;

// The outline lies up to 4/3 of the width either side of the centreline.
const float OUTLINE_REACH = 4.0 / 3.0;
// The control points of the outline bow twice as far as the centreline: this
// share of the bend times the length covers the difference.
const float BOW_SLACK = 0.05;
// Half a pixel more, for the pen's antialiasing; and 1.5 device px past both
// ends and sides.
const float HALF_PIXEL = 0.5;
const float AA_DEVICE_PX = 1.5;

void main() {
  float len = iShape.x, bend = iShape.y, width = iShape.z;
  float margin = uPenWidth * 0.5 + AA_DEVICE_PX / uDensity;
  float x = -margin + aStrip.x * (len + 2.0 * margin);
  float along = clamp(x / len, 0.0, 1.0);
  float halfHeight = OUTLINE_REACH * width + BOW_SLACK * abs(bend) * len + HALF_PIXEL + margin;
  vec2 local = vec2(x, 2.0 * bend * len * along * (1.0 - along) + aStrip.y * halfHeight);
  float c = cos(iPose.z), s = sin(iPose.z);
  vec2 tile = (iPose.xy + vec2(local.x * c - local.y * s, local.x * s + local.y * c) - uTileOrigin) * uDensity / uTileSize;
  gl_Position = vec4(tile.x * 2.0 - 1.0, 1.0 - tile.y * 2.0, 0.0, 1.0);
  vLocal = local;
  vShape = iShape;
}
