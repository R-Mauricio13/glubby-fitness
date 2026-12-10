export type Theme = {
  name: string;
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

export const THEMES: Record<string, Theme> = {
  ice: { name: 'Ice', bg: '#0b0c0e', s1: '#141619', s2: '#1b1e22', line: '#23262b', ink: '#ecedef', mute: '#8a8f98', dim: '#565b63', acc: '#7cc4ff', on: '#06121c', well: '#090a0c', plate: '#1f2a35', up: '#ff7b7b', down: '#6fdc9a' },
  nord: { name: 'Nord', bg: '#2e3440', s1: '#3b4252', s2: '#434c5e', line: '#4c566a', ink: '#eceff4', mute: '#aeb7c6', dim: '#7b88a1', acc: '#88c0d0', on: '#2e3440', well: '#272c36', plate: '#34495a', up: '#bf616a', down: '#a3be8c' },
  dracula: { name: 'Dracula', bg: '#282a36', s1: '#2f3142', s2: '#383a4d', line: '#44475a', ink: '#f8f8f2', mute: '#b0b3cc', dim: '#6272a4', acc: '#bd93f9', on: '#1e1f29', well: '#21222c', plate: '#3b3352', up: '#ff5555', down: '#50fa7b' },
  mocha: { name: 'Catppuccin Mocha', bg: '#1e1e2e', s1: '#252537', s2: '#313244', line: '#45475a', ink: '#cdd6f4', mute: '#a6adc8', dim: '#6c7086', acc: '#fab387', on: '#1e1e2e', well: '#181825', plate: '#3d3030', up: '#f38ba8', down: '#a6e3a1' },
  gruvbox: { name: 'Gruvbox', bg: '#1d2021', s1: '#282828', s2: '#32302f', line: '#3c3836', ink: '#ebdbb2', mute: '#a89984', dim: '#7c6f64', acc: '#fabd2f', on: '#1d2021', well: '#161819', plate: '#3a3220', up: '#fb4934', down: '#b8bb26' },
  rose: { name: 'Rosé Pine', bg: '#191724', s1: '#1f1d2e', s2: '#26233a', line: '#33304a', ink: '#e0def4', mute: '#908caa', dim: '#6e6a86', acc: '#ebbcba', on: '#191724', well: '#14121d', plate: '#362a33', up: '#eb6f92', down: '#9ccfd8' },
  tokyo: { name: 'Tokyo Night', bg: '#1a1b26', s1: '#1f2335', s2: '#24283b', line: '#2f3549', ink: '#c0caf5', mute: '#9aa5ce', dim: '#565f89', acc: '#7aa2f7', on: '#1a1b26', well: '#16161e', plate: '#283457', up: '#f7768e', down: '#9ece6a' },
  monokai: { name: 'Monokai Pro', bg: '#2d2a2e', s1: '#363337', s2: '#403e41', line: '#4a474b', ink: '#fcfcfa', mute: '#c1c0c0', dim: '#727072', acc: '#ffd866', on: '#2d2a2e', well: '#221f22', plate: '#4a4030', up: '#ff6188', down: '#a9dc76' },
  solarized: { name: 'Solarized Dark', bg: '#002b36', s1: '#073642', s2: '#0c4150', line: '#164d5c', ink: '#eee8d5', mute: '#93a1a1', dim: '#657b83', acc: '#2aa198', on: '#002b36', well: '#00212b', plate: '#0d4a4a', up: '#dc322f', down: '#859900' },
  everforest: { name: 'Everforest', bg: '#2d353b', s1: '#343f44', s2: '#3d484d', line: '#475258', ink: '#d3c6aa', mute: '#aab5ac', dim: '#7a8478', acc: '#a7c080', on: '#2d353b', well: '#272e33', plate: '#3f4a3a', up: '#e67e80', down: '#83c092' },
  synthwave: { name: 'Synthwave ’84', bg: '#262335', s1: '#2a2139', s2: '#34294f', line: '#463465', ink: '#f4f1ff', mute: '#b6b1d0', dim: '#848bbd', acc: '#ff7edb', on: '#262335', well: '#1e1a2b', plate: '#4a2a52', up: '#fe4450', down: '#72f1b8' },
  mono: { name: 'Mono', bg: '#0a0a0a', s1: '#151515', s2: '#1e1e1e', line: '#2a2a2a', ink: '#f2f2f2', mute: '#9a9a9a', dim: '#5c5c5c', acc: '#f2f2f2', on: '#0a0a0a', well: '#050505', plate: '#2a2a2a', up: '#ff6b6b', down: '#69db7c' },
};

export const themeOf = (id?: string | null): Theme => THEMES[id ?? 'ice'] ?? THEMES.ice;

/** Hex colour with alpha (0–1), for tints such as the accent wash behind a selected chip. */
export const alpha = (hex: string, a: number) =>
  hex + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0');
