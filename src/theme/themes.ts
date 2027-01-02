import { contrast, fitContrast, fromHsl, hsl, mix, normHex, readableOn } from './color';

export type Theme = {
  name: string;
  /** Dark background (light text): the status bar and the preview follow it. */
  dark: boolean;
  bg: string;
  s1: string;
  s2: string;
  line: string;
  ink: string;
  mute: string;
  dim: string;
  acc: string;
  on: string;
  well: string;
  plate: string;
  up: string;
  down: string;
};

type Raw = Omit<Theme, 'on' | 'plate' | 'dark' | 'name'> & { on?: string; plate?: string };

/**
 * A theme with its text made readable: body text (ink) 7:1, secondary text, the accent and up/down 4.5:1 (WCAG AA for
 * body text) on the background and on cards, placeholders 3:1, and text on the accent 4.5:1. A colour that already
 * reads well is kept as it is; one that doesn't is made lighter or darker in its own hue.
 */
function finish(name: string, dark: boolean, r: Raw, exact = false): Theme {
  if (exact) return { name, dark, on: r.acc, plate: r.s2, ...r };
  const surfaces = [r.bg, r.s1];
  const ink = fitContrast(r.ink, surfaces, 7);
  let acc = fitContrast(r.acc, [r.bg, r.s1, r.well], 4.5);
  const on = r.on && contrast(r.on, acc) >= 4.5 ? r.on : readableOn(acc, dark ? r.bg : ink, '#ffffff');
  // Neither dark nor white text reads on it: move the accent away from the text.
  if (contrast(on, acc) < 4.5) acc = fitContrast(acc, [on], 4.5);
  return {
    name, dark, ...r, ink, acc, on,
    mute: fitContrast(r.mute, surfaces, 4.5),
    dim: fitContrast(r.dim, [r.bg, r.well], 3),
    up: fitContrast(r.up, surfaces, 4.5),
    down: fitContrast(r.down, surfaces, 4.5),
    plate: r.plate ?? mix(r.s1, acc, dark ? 0.2 : 0.16),
  };
}

const dark = (name: string, r: Raw, exact = false) => finish(name, true, r, exact);
const light = (name: string, r: Raw) => finish(name, false, r);

/**
 * Presets from the most popular editor themes, with their published palettes mapped to the app: bg = the page, s1 = cards,
 * s2 = buttons, line = borders, well = text boxes, acc = the theme's signature accent, up/down = its red and green.
 * The ids are saved and synced: never rename one (an old id goes in LEGACY).
 */
export const THEMES: Record<string, Theme> = {
  // The app's own, and the default: exactly as before 0.7.0 (its placeholder grey is 2.9:1).
  ice: dark('Ice', { bg: '#0b0c0e', s1: '#141619', s2: '#1b1e22', line: '#23262b', ink: '#ecedef', mute: '#8a8f98', dim: '#565b63', acc: '#7cc4ff', on: '#06121c', well: '#090a0c', plate: '#1f2a35', up: '#ff7b7b', down: '#6fdc9a' }, true),
  // Primer "dark default": canvas default / subtle / inset, neutral, border, fg default / muted / subtle, accent, danger, success.
  github: dark('GitHub Dark', { bg: '#0d1117', s1: '#161b22', s2: '#21262d', line: '#30363d', ink: '#e6edf3', mute: '#9198a1', dim: '#6e7681', acc: '#4493f8', well: '#010409', up: '#f85149', down: '#3fb950' }),
  // One Dark Pro: editor, tabs, selection, gutter; foreground and its brighter UI shade, comments; blue, red, green.
  onedark: dark('One Dark', { bg: '#21252b', s1: '#282c34', s2: '#323842', line: '#3e4451', ink: '#d7dae0', mute: '#abb2bf', dim: '#7f848e', acc: '#61afef', well: '#1d1f23', up: '#e06c75', down: '#98c379' }),
  // Dracula spec: background, background light / lighter, current line, foreground, comment, purple, red, green.
  dracula: dark('Dracula', { bg: '#282a36', s1: '#343746', s2: '#424450', line: '#44475a', ink: '#f8f8f2', mute: '#bfc3d9', dim: '#6272a4', acc: '#bd93f9', well: '#21222c', up: '#ff5555', down: '#50fa7b' }),
  // Tokyo Night (night): bg, bg_dark, bg_highlight, fg_gutter, fg, fg_dark, dark5, blue, bg_visual, red, green.
  tokyo: dark('Tokyo Night', { bg: '#1a1b26', s1: '#1f2335', s2: '#292e42', line: '#3b4261', ink: '#c0caf5', mute: '#a9b1d6', dim: '#737aa2', acc: '#7aa2f7', well: '#16161e', plate: '#283457', up: '#f7768e', down: '#9ece6a' }),
  // Catppuccin Mocha: base, surface 0–1, mantle, text, subtext 0, overlay 1, mauve, red, green.
  mocha: dark('Catppuccin Mocha', { bg: '#1e1e2e', s1: '#262637', s2: '#313244', line: '#45475a', ink: '#cdd6f4', mute: '#a6adc8', dim: '#7f849c', acc: '#cba6f7', well: '#181825', up: '#f38ba8', down: '#a6e3a1' }),

  // Primer "light default".
  'github-light': light('GitHub Light', { bg: '#f6f8fa', s1: '#ffffff', s2: '#eff2f5', line: '#d0d7de', ink: '#1f2328', mute: '#59636e', dim: '#818b98', acc: '#0969da', on: '#ffffff', well: '#f6f8fa', plate: '#ddf4ff', up: '#d1242f', down: '#1a7f37' }),
  // Atom One Light: syntax bg, mono 1–3, hue 2 (blue), hue 5 (red), hue 4 (green).
  onelight: light('One Light', { bg: '#fafafa', s1: '#ffffff', s2: '#eaeaeb', line: '#dbdbdc', ink: '#383a42', mute: '#696c77', dim: '#a0a1a7', acc: '#4078f2', well: '#f0f0f1', up: '#e45649', down: '#50a14f' }),
  // Catppuccin Latte: mantle, base, crust, surface 0, text, subtext 1, overlay 2, mauve, red, green.
  latte: light('Catppuccin Latte', { bg: '#e6e9ef', s1: '#eff1f5', s2: '#dce0e8', line: '#ccd0da', ink: '#4c4f69', mute: '#5c5f77', dim: '#7c7f93', acc: '#8839ef', well: '#e6e9ef', up: '#d20f39', down: '#40a02b' }),
  // Solarized light: base2 (page), base3 (cards), base02 / base01 / base0 text, blue, red, green.
  'solarized-light': light('Solarized Light', { bg: '#eee8d5', s1: '#fdf6e3', s2: '#e4ddc8', line: '#d3cdbb', ink: '#073642', mute: '#586e75', dim: '#839496', acc: '#268bd2', well: '#f5efdc', up: '#dc322f', down: '#859900' }),
  // Tokyo Night Day: bg_dark (page), bg (cards), bg_highlight, fg_gutter, fg, fg_dark, dark3, blue, red, green.
  'tokyo-day': light('Tokyo Night Day', { bg: '#d0d5e3', s1: '#e1e2e7', s2: '#c4c8da', line: '#a8aecb', ink: '#3760bf', mute: '#6172b0', dim: '#8990b3', acc: '#2e7de9', well: '#d7dae5', up: '#f52a65', down: '#587539' }),
  // Rosé Pine Dawn: base, surface, overlay, highlight med / low, text, subtle, muted, pine, love, foam.
  dawn: light('Rosé Pine Dawn', { bg: '#faf4ed', s1: '#fffaf3', s2: '#f2e9e1', line: '#dfdad9', ink: '#575279', mute: '#797593', dim: '#9893a5', acc: '#286983', well: '#f4ede8', up: '#b4637a', down: '#56949f' }),
};

export const DARK_THEMES = Object.keys(THEMES).filter(id => THEMES[id].dark);
export const LIGHT_THEMES = Object.keys(THEMES).filter(id => !THEMES[id].dark);

/** Themes from before 0.7.0, to the closest one kept. Still saved on phones, and may come from an older app through sync. */
export const LEGACY: Record<string, string> = {
  nord: 'onedark', everforest: 'onedark', gruvbox: 'mocha', rose: 'mocha', monokai: 'dracula', synthwave: 'dracula',
  solarized: 'tokyo', mono: 'github',
};

/** The preset a saved theme id stands for ('ice' for anything unknown, such as one from a newer app). */
export const presetId = (id?: unknown): string => {
  const s = typeof id === 'string' ? LEGACY[id] ?? id : '';
  return Object.prototype.hasOwnProperty.call(THEMES, s) ? s : 'ice';
};

/* ---------- Make your own ---------- */

/** Saved as the setting 'theme_custom', used while 'theme' is 'custom'. */
export type CustomTheme = {
  /** The preset it started from: its surfaces and text, unless `shade` is set. */
  base: string;
  acc: string;
  up: string;
  down: string;
  /** Background, 0 (darkest) to 1 (lightest); null: the preset's own. */
  shade: number | null;
};

// The slider skips the middle: a mid-grey background reads badly with both light and dark text.
// 0–0.45 on the slider is the dark range, 0.55–1 the light one.
const DARK_L = [0.03, 0.2], LIGHT_L = [0.82, 0.97];
const shadeToL = (s: number) => isDarkShade(s)
  ? DARK_L[0] + (DARK_L[1] - DARK_L[0]) * Math.min(1, s / 0.45)
  : LIGHT_L[0] + (LIGHT_L[1] - LIGHT_L[0]) * Math.max(0, (s - 0.55) / 0.45);
export const isDarkShade = (s: number) => s < 0.5;
/** Where a preset's background sits on the shade slider. */
export function shadeOf(id: string) {
  const l = hsl(THEMES[presetId(id)].bg)[2];
  const k = l < 0.5 ? (l - DARK_L[0]) / (DARK_L[1] - DARK_L[0]) : (l - LIGHT_L[0]) / (LIGHT_L[1] - LIGHT_L[0]);
  const x = Math.max(0, Math.min(1, k)) * 0.45;
  return Math.round((l < 0.5 ? x : 0.55 + x) * 100) / 100;
}

export const customFrom = (id: string): CustomTheme => {
  const p = THEMES[presetId(id)];
  return { base: presetId(id), acc: p.acc, up: p.up, down: p.down, shade: null };
};

/** A custom theme as saved, or null if it isn't one (synced from elsewhere: don't trust its shape). */
export function parseCustom(v: unknown): CustomTheme | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const acc = normHex(o.acc), up = normHex(o.up), down = normHex(o.down);
  if (!acc || !up || !down) return null;
  const shade = typeof o.shade === 'number' && Number.isFinite(o.shade) ? Math.max(0, Math.min(1, o.shade)) : null;
  return { base: presetId(o.base), acc, up, down, shade };
}

/** The surfaces and text for a background lightness, in the hue of the preset's background. */
function shaded(p: Theme, s: number) {
  const [h, sat] = hsl(p.bg);
  const l = shadeToL(s), dk = isDarkShade(s), c = Math.min(sat, dk ? 0.3 : 0.4);
  const at = (d: number, cs = c) => fromHsl(h, cs, l + d);
  return dk
    ? { dark: true, bg: at(0), s1: at(0.035), s2: at(0.07), line: at(0.1), well: at(-Math.min(0.025, l - 0.01)), ink: fromHsl(h, Math.min(c, 0.25), 0.93), mute: at(0.4, c * 0.6), dim: at(0.25, c * 0.6) }
    : { dark: false, bg: at(0), s1: at((1 - l) * 0.7), s2: at(-0.05), line: at(-0.13), well: at(-0.025), ink: fromHsl(h, Math.min(c, 0.3), 0.15), mute: at(-0.45, c * 0.6), dim: at(-0.3, c * 0.6) };
}

/** The background at a shade, for the slider's bar. */
export const shadeBg = (base: string, s: number) => shaded(THEMES[presetId(base)], s).bg;

export function buildCustom(c: CustomTheme): Theme {
  const p = THEMES[presetId(c.base)];
  const { dark: dk, ...surfaces } = c.shade == null ? p : shaded(p, c.shade);
  const { bg, s1, s2, line, well, ink, mute, dim } = surfaces;
  const hex = (x: string, or: string) => normHex(x) ?? or;
  return finish('Your theme', dk, { bg, s1, s2, line, well, ink, mute, dim, acc: hex(c.acc, p.acc), up: hex(c.up, p.up), down: hex(c.down, p.down) });
}

/** Why a colour can't be used on this background, or null if it can. */
export function tooClose(color: string, t: Theme) {
  return contrast(color, t.bg) < 3 || contrast(color, t.s1) < 3 ? 'Too close to the background to read. Pick a stronger color.' : null;
}

export const themeOf = (id?: string | null, custom?: CustomTheme | null): Theme =>
  id === 'custom' && custom ? buildCustom(custom) : THEMES[presetId(id)];

/** Hex colour with alpha (0–1), for tints such as the accent wash behind a selected chip. */
export const alpha = (hex: string, a: number) =>
  hex + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0');
