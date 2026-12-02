#version 300 es
// One leaf: a quad round its master's box (plus the pen), placed, turned and
// scaled as the leaf lies. Instanced: the quad is shared, each instance is
// one leaf of the draw list.

// the quad's corner (0-1, 0-1)
layout(location = 0) in vec2 aCorner;
// the leaf's stem (screen px), angle (radians) and scale (px per master unit)
layout(location = 1) in vec4 iLeaf;
// which master (0 leaf, 1 oak) and whether it is an accent leaf
layout(location = 2) in vec2 iStyle;
// each master's box (x0, y0, x1, y1), master units
uniform vec4 uMasterBox[2];
// each master's outline and vein pen widths (units), and their alphas
uniform vec4 uMasterInk[2];
uniform vec2 uTileOrigin, uTileSize;
uniform float uDensity;
// the pen is thickened as a mark is drawn smaller, by 1 / scale, held to this range (paint/style.ts)
uniform float uStrokeWeightMin, uStrokeWeightMax;
// the fragment's place in master units, and (master, accent, pen weight, scale)
out vec2 vLocal;
flat out vec4 vStyle;

// 1.5 device px round the box, for the antialiasing.
const float AA_DEVICE_PX = 1.5;

void main() {
  int master = int(iStyle.x + 0.5);
  float scale = iLeaf.w, weight = clamp(1.0 / scale, uStrokeWeightMin, uStrokeWeightMax);
  float margin = max(uMasterInk[master].x, uMasterInk[master].y) * weight * 0.5 + AA_DEVICE_PX / (scale * uDensity);
  vec4 box = uMasterBox[master] + vec4(-margin, -margin, margin, margin);
  vec2 local = mix(box.xy, box.zw, aCorner);
  float c = cos(iLeaf.z) * scale, s = sin(iLeaf.z) * scale;
  vec2 tile = (iLeaf.xy + vec2(local.x * c - local.y * s, local.x * s + local.y * c) - uTileOrigin) * uDensity / uTileSize;
  gl_Position = vec4(tile.x * 2.0 - 1.0, 1.0 - tile.y * 2.0, 0.0, 1.0);
  vLocal = local;
  vStyle = vec4(iStyle.x, iStyle.y, weight, scale);
}
