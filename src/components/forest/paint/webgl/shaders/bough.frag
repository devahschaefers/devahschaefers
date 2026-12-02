#version 300 es
// One bough, one pass: its paper fill (pass 0), its outline (pass 1) or its
// bark grain (pass 2). The bough master's segments are in master units (x
// 0-100 along, y in thirds of the width); each is bent onto this bough as
// the Canvas2D painter's outline is (paint/canvas/bough.ts), and the pixel's
// coverage worked out from its distance to them (and, for the fill, whether
// the outline winds round it).
precision highp float;

in vec2 vLocal;
flat in vec3 vShape;
const int MAX_BOUGH_SEGMENTS = 8;
// each segment: its start (xy) and end (zw)...
uniform vec4 uSegmentEnds[MAX_BOUGH_SEGMENTS];
// ...and its control point (xy), and whether it is a quadratic (z > 0.5) or a line
uniform vec4 uSegmentControls[MAX_BOUGH_SEGMENTS];
// [outline start, outline end, grain start, grain end) into the segments
uniform ivec4 uRanges;
uniform int uPass;
uniform float uPenWidth, uDensity;
// the pass's colour and alpha (straight, not premultiplied)
uniform vec4 uColor;
out vec4 outColor;

#include "curves.glsl"
#include "winding.glsl"
#include "pen.glsl"

const int PASS_FILL = 0;
const int PASS_GRAIN = 2;
// Master x runs 0-100 along the bough; y is in thirds of its width.
const float MASTER_LENGTH = 100.0;
const float MASTER_WIDTH = 3.0;
// An on-curve point bows 2 x bend x length x t(1 - t); a control point 4 x.
const float POINT_BOW = 2.0;
const float CONTROL_BOW = 4.0;

// A master point bent onto this bough.
vec2 bent(vec2 q, float bow) {
  float along = q.x / MASTER_LENGTH;
  return vec2(along * vShape.x, q.y * vShape.z / MASTER_WIDTH + bow * vShape.y * vShape.x * along * (1.0 - along));
}

void main() {
  int first = uPass == PASS_GRAIN ? uRanges.z : uRanges.x, last = uPass == PASS_GRAIN ? uRanges.w : uRanges.y;
  float d = 1e9, winding = 0.0;
  for (int i = first; i < last; i++) {
    vec2 A = bent(uSegmentEnds[i].xy, POINT_BOW), C = bent(uSegmentEnds[i].zw, POINT_BOW);
    if (uSegmentControls[i].z > 0.5) {
      vec2 B = bent(uSegmentControls[i].xy, CONTROL_BOW);
      d = min(d, distanceToQuad(vLocal, A, B, C));
      if (uPass == PASS_FILL) winding += windingQuad(vLocal, A, B, C);
    } else {
      d = min(d, distanceToSegment(vLocal, A, C));
      if (uPass == PASS_FILL) winding += windingLine(vLocal, A, C);
    }
  }
  d *= uDensity;
  // The fill covers inside the outline (half a device pixel of ramp across its edge); a pen covers along the line.
  float coverage = uPass == PASS_FILL ? clamp(0.5 - (winding != 0.0 ? -d : d), 0.0, 1.0) : pen(d, uPenWidth * 0.5 * uDensity);
  float a = uColor.a * coverage;
  outColor = vec4(uColor.rgb * a, a);
}
