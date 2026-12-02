// How much of a pixel (a 1 px box across the line) a pen halfWidth px either
// side of a centreline covers, when the pixel's centre is d px from it: the
// overlap of [d - 0.5, d + 0.5] with [-halfWidth, halfWidth]. This is the
// antialiasing: exact for a straight pen, and good enough for a curved one.
float pen(float d, float halfWidth) { return clamp(min(halfWidth, d + 0.5) - max(-halfWidth, d - 0.5), 0.0, 1.0); }
