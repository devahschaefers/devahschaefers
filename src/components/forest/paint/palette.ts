// The forest is drawn in the site's own ink: the muted text colour for pen
// lines, the violet accent for blossoms, fireflies and the odd highlight.
// Tokens are oklch() strings in CSS, so we let the browser resolve them by
// painting a pixel and reading it back — no colour maths, always in sync with
// global.css.

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface Palette {
  ink: string;
  inkSoft: string;
  violet: string;
  bg: string;
  text: string;
  inkRGB: RGB;
  inkSoftRGB: RGB;
  violetRGB: RGB;
  bgRGB: RGB;
  textRGB: RGB;
  /** ink → ink-tinted-violet, 9 steps; index by how deep the night is. */
  nightInk: string[];
}

export const rgba = (c: RGB, a: number) => `rgba(${c.r},${c.g},${c.b},${a})`;
const rgb = (c: RGB) => `rgb(${c.r},${c.g},${c.b})`;

function mix(a: RGB, b: RGB, t: number): RGB {
  return {
    r: Math.round(a.r + (b.r - a.r) * t),
    g: Math.round(a.g + (b.g - a.g) * t),
    b: Math.round(a.b + (b.b - a.b) * t),
  };
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const probe = document.createElement('canvas');
  probe.width = probe.height = 1;
  const pc = probe.getContext('2d', { willReadFrequently: true })!;

  const resolve = (token: string, fallback: RGB): RGB => {
    const v = css.getPropertyValue(token).trim();
    if (!v) return fallback;
    pc.clearRect(0, 0, 1, 1);
    pc.fillStyle = '#000';
    pc.fillStyle = v;
    pc.fillRect(0, 0, 1, 1);
    const d = pc.getImageData(0, 0, 1, 1).data;
    if (d[3] === 0) return fallback;
    return { r: d[0], g: d[1], b: d[2] };
  };

  const inkRGB = resolve('--color-text-muted', { r: 150, g: 146, b: 138 });
  const inkSoftRGB = resolve('--color-text-secondary', { r: 175, g: 172, b: 165 });
  const violetRGB = resolve('--color-pop', { r: 120, g: 128, b: 215 });
  const bgRGB = resolve('--color-bg', { r: 30, g: 30, b: 34 });
  const textRGB = resolve('--color-text', { r: 235, g: 233, b: 228 });

  const nightInk: string[] = [];
  for (let i = 0; i <= 8; i++) nightInk.push(rgb(mix(inkRGB, violetRGB, (i / 8) * 0.45)));

  return {
    ink: rgb(inkRGB),
    inkSoft: rgb(inkSoftRGB),
    violet: rgb(violetRGB),
    bg: rgb(bgRGB),
    text: rgb(textRGB),
    inkRGB,
    inkSoftRGB,
    violetRGB,
    bgRGB,
    textRGB,
    nightInk,
  };
}
