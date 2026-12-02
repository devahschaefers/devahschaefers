#version 300 es
// One leaf, composed as Canvas2D stamps it (paint/canvas/ink.ts): its paper
// fill, its outline over that, its veins over both, each at its own alpha,
// and the whole laid over what is there.
precision highp float;

in vec2 vLocal;
flat in vec4 vStyle;
const int MAX_LEAF_SEGMENTS = 40;
// the masters' segments, as in bough.frag
uniform vec4 uSegmentEnds[MAX_LEAF_SEGMENTS];
uniform vec4 uSegmentControls[MAX_LEAF_SEGMENTS];
// per master: [outline start, outline end, veins start, veins end)
uniform ivec4 uRanges[2];
// per master: outline and vein pen widths (units), outline and vein alphas
uniform vec4 uMasterInk[2];
uniform float uDensity;
// the night's dimming, and a leaf's and an accent leaf's alpha (paint/style.ts)
uniform float uDimming, uLeafAlpha, uAccentLeafAlpha;
uniform vec3 uInk, uViolet, uPaper;
out vec4 outColor;

#include "curves.glsl"
#include "winding.glsl"
#include "pen.glsl"

void main() {
  int master = int(vStyle.x + 0.5);
  ivec4 range = uRanges[master];
  float dOutline = 1e9, winding = 0.0, dVeins = 1e9;
  for (int i = range.x; i < range.y; i++) {
    vec2 A = uSegmentEnds[i].xy, C = uSegmentEnds[i].zw;
    if (uSegmentControls[i].z > 0.5) { dOutline = min(dOutline, distanceToQuad(vLocal, A, uSegmentControls[i].xy, C)); winding += windingQuad(vLocal, A, uSegmentControls[i].xy, C); }
    else { dOutline = min(dOutline, distanceToSegment(vLocal, A, C)); winding += windingLine(vLocal, A, C); }
  }
  for (int i = range.z; i < range.w; i++) {
    vec2 A = uSegmentEnds[i].xy, C = uSegmentEnds[i].zw;
    dVeins = min(dVeins, uSegmentControls[i].z > 0.5 ? distanceToQuad(vLocal, A, uSegmentControls[i].xy, C) : distanceToSegment(vLocal, A, C));
  }
  // device px per master unit
  float pxPerUnit = vStyle.w * uDensity, weight = vStyle.z;
  dOutline *= pxPerUnit; dVeins *= pxPerUnit;
  float coverFill = clamp(0.5 - (winding != 0.0 ? -dOutline : dOutline), 0.0, 1.0);
  float coverOutline = pen(dOutline, uMasterInk[master].x * weight * 0.5 * pxPerUnit);
  float coverVeins = pen(dVeins, uMasterInk[master].y * weight * 0.5 * pxPerUnit);
  bool accent = vStyle.y > 0.5;
  float a = uDimming * (accent ? uAccentLeafAlpha : uLeafAlpha);
  vec3 ink = accent ? uViolet : uInk;
  // premultiplied: the fill, the outline over it, the veins over both
  vec4 under = vec4(uPaper, 1.0) * (a * uMasterInk[master].z * coverFill);
  vec4 over = vec4(ink, 1.0) * (a * uMasterInk[master].z * coverOutline);
  under = over + under * (1.0 - over.a);
  over = vec4(ink, 1.0) * (a * uMasterInk[master].w * coverVeins);
  outColor = over + under * (1.0 - over.a);
}
