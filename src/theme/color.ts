/** Colour maths for themes: contrast (WCAG 2), mixing and lightness. Pure, no React. */

type RGB = [number, number, number];

export const isHex = (s: unknown): s is string => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);

/**
 * A colour as '#rrggbb' (lowercase), from '#rrggbb', '#rgb' or either without '#'; null for anything else. Every theme
 * colour has this form: `alpha()` and code adding an alpha suffix depend on it.
 */
export function normHex(s: unknown): string | null {
  if (typeof s !== 'string') return null;
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1];
  return '#' + h.toLowerCase();
}

const rgb = (hex: string): RGB => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const hexOf = ([r, g, b]: RGB) => '#' + [r, g, b].map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');

const lin = (c: number) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const luminance = (hex: string) => { const [r, g, b] = rgb(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

/** WCAG contrast ratio, 1–21. AA body text needs 4.5, large text and shapes 3. */
export function contrast(a: string, b: string) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** `a` with `w` (0–1) of `b` mixed in. */
export function mix(a: string, b: string, w: number) {
  const x = rgb(a), y = rgb(b);
  return hexOf([0, 1, 2].map(i => x[i] + (y[i] - x[i]) * w) as RGB);
}

/** Hue (0–360), saturation and lightness (0–1). */
export function hsl(hex: string): [number, number, number] {
  const [r, g, b] = rgb(hex).map(c => c / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

export function fromHsl(h: number, s: number, l: number) {
  s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return hexOf([(r + m) * 255, (g + m) * 255, (b + m) * 255]);
}

/** Same hue with the lightness set to `l` (0–1). */
export const withLightness = (hex: string, l: number) => { const [h, s] = hsl(hex); return fromHsl(h, s, l); };

/**
 * `hex`, made lighter or darker (same hue) until it reaches `min` contrast with every colour in `against`. Away from the
 * background: lighter on a dark one, darker on a light one. Unchanged if it already does.
 */
export function fitContrast(hex: string, against: string[], min: number) {
  const ok = (c: string) => against.every(a => contrast(c, a) >= min);
  if (ok(hex)) return hex;
  const [h, s, l] = hsl(hex);
  const up = luminance(against[0]) < 0.18;
  for (let i = 1; i <= 100; i++) {
    const c = fromHsl(h, s, up ? l + (1 - l) * i / 100 : l * (1 - i / 100));
    if (ok(c)) return c;
  }
  return up ? '#ffffff' : '#000000';
}

/** Whichever of the two reads better on `bg`. */
export const readableOn = (bg: string, dark: string, light: string) => (contrast(dark, bg) >= contrast(light, bg) ? dark : light);
