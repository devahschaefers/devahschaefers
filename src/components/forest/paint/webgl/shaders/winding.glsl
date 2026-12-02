// Winding numbers, for the paper fills: a point is inside an outline when the
// outline winds round it (nonzero rule), counted as the signed crossings of a
// ray from the point to the right.

// One crossing at parameter t of the quadratic A, B, C, whose y is
// a t^2 + b t + c: +1 or -1 by the way the curve goes there, 0 if t is off
// the curve or the crossing is left of p.
float crossingAt(vec2 p, vec2 A, vec2 B, vec2 C, float t, float a, float b) {
  if (t < 0.0 || t >= 1.0) return 0.0;
  float mt = 1.0 - t;
  float x = mt * mt * A.x + 2.0 * mt * t * B.x + t * t * C.x;
  return x > p.x ? sign(2.0 * a * t + b) : 0.0;
}

// Signed crossings of the ray with the quadratic A, B, C: the roots of its
// y(t) = p.y (one when it is all but straight in y, else up to two).
float windingQuad(vec2 p, vec2 A, vec2 B, vec2 C) {
  float a = A.y - 2.0 * B.y + C.y, b = 2.0 * (B.y - A.y), c = A.y - p.y;
  if (abs(a) < 1e-7 * (abs(b) + 1e-7)) return abs(b) > 1e-12 ? crossingAt(p, A, B, C, -c / b, 0.0, b) : 0.0;
  float disc = b * b - 4.0 * a * c;
  if (disc < 0.0) return 0.0;
  float s = sqrt(disc);
  return crossingAt(p, A, B, C, (-b - s) / (2.0 * a), a, b) + crossingAt(p, A, B, C, (-b + s) / (2.0 * a), a, b);
}

// Signed crossing of the ray with the segment A-C (half-open in y, so a
// vertex shared by two segments counts once).
float windingLine(vec2 p, vec2 A, vec2 C) {
  if ((A.y <= p.y) == (C.y <= p.y)) return 0.0;
  float x = A.x + (p.y - A.y) / (C.y - A.y) * (C.x - A.x);
  return x > p.x ? sign(C.y - A.y) : 0.0;
}
