// Distance from a point to a mark's curves. Every mark is a run of straight
// segments and quadratic Bezier curves (the SVG masters' L and Q commands),
// so a pixel's ink is worked out from how far its centre is from them.

float dot2(vec2 v) { return dot(v, v); }

// Distance from p to the segment a-b.
float distanceToSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-12), 0.0, 1.0);
  return length(pa - ba * h);
}

// Distance from pos to the quadratic Bezier A, B (control), C, after Inigo
// Quilez's sdBezier. The nearest point's parameter t solves a cubic
// (d/dt |curve(t) - pos|^2 = 0); with one real root it is found with
// Cardano's formula, with three by the trigonometric method, and the
// nearest of the candidates (and of the two end points) wins. A curve whose
// control point lies on its chord is a segment, measured as one.
float distanceToQuad(vec2 pos, vec2 A, vec2 B, vec2 C) {
  vec2 a = B - A, b = A - 2.0 * B + C, c = a * 2.0, d = A - pos;
  float bb = dot(b, b);
  if (bb < 1e-6 * max(dot(a, a), 1e-9)) return distanceToSegment(pos, A, C);
  float kk = 1.0 / bb, kx = kk * dot(a, b), ky = kk * (2.0 * dot(a, a) + dot(d, b)) / 3.0, kz = kk * dot(d, a);
  float p = ky - kx * kx, q = kx * (2.0 * kx * kx - 3.0 * ky) + kz;
  float h = q * q + 4.0 * p * p * p, res;
  if (h >= 0.0) {
    // one real root
    h = sqrt(h);
    vec2 x = (vec2(h, -h) - q) / 2.0;
    vec2 uv = sign(x) * pow(abs(x), vec2(1.0 / 3.0));
    float t = clamp(uv.x + uv.y - kx, 0.0, 1.0);
    res = dot2(d + (c + b * t) * t);
  } else {
    // three real roots (the middle one is a maximum, so two are tried); 1.732... is sqrt(3)
    float z = sqrt(-p);
    float v = acos(clamp(q / (p * z * 2.0), -1.0, 1.0)) / 3.0;
    float m = cos(v), n = sin(v) * 1.732050808;
    vec3 t = clamp(vec3(m + m, -n - m, n - m) * z - kx, 0.0, 1.0);
    res = min(dot2(d + (c + b * t.x) * t.x), dot2(d + (c + b * t.y) * t.y));
  }
  return sqrt(min(res, min(dot2(d), dot2(C - pos))));
}
