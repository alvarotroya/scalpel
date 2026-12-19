// The popup and options page share one source of truth for colour themes:
// each theme is a plain object with a palette, and `themeCss()` turns the
// list into a stylesheet injected into the page at load. No per-theme CSS
// file; adding a theme is one entry in THEMES.
//
// Two things fall out of that:
//
//   - Every :root rule is wrapped in `:where()`, which has zero specificity.
//     A user's custom CSS in `:root { --mauve: ... }` always wins without
//     having to reach for !important.
//   - Each rule sets `color-scheme: light|dark`. That tells the browser how
//     to render native widgets - the date and datetime-local pickers, the
//     scrollbar, the text-input caret colour - so they match the theme
//     without extra CSS gymnastics.
//
// The `system` pseudo-theme follows the OS preference via
// prefers-color-scheme: light -> paper, dark -> graphite.

export interface Palette {
  // Three ground layers.
  base: string;
  mantle: string;
  crust: string;
  // Three accent layers.
  surface0: string;
  surface1: string;
  surface2: string;
  // Two text layers.
  text: string;
  muted: string;
  mauve: string;
  lavender: string;
  blue: string;
  green: string;
  peach: string;
  yellow: string;
  red: string;
  teal: string;
  pink: string;
  /** Edited-but-uncommitted. */
  staged: string;
}

export interface Theme {
  id: string;
  label: string;
  kind: 'light' | 'dark';
  palette: Palette;
}

export const SYSTEM_THEME: Readonly<{ id: 'system'; label: string }> = Object.freeze({ id: 'system', label: 'System' });

export const THEMES: ReadonlyArray<Theme> = Object.freeze([
  {
    id: 'graphite',
    label: 'Graphite',
    kind: 'dark',
    palette: {
      base: '#0b0c0e', mantle: '#15171b', crust: '#1c1f25',
      surface0: '#262a31', surface1: '#353a43', surface2: '#6b7079',
      text: '#ededef', muted: '#a0a6ae',
      mauve: '#b9a3e3', lavender: '#a7c3ec', blue: '#7aa8e0', green: '#8fc99a',
      peach: '#c9b48a', yellow: '#d4c38a', red: '#d48a8a', teal: '#a0c3ec',
      pink: '#c99ab4', staged: '#d4c38a',
    },
  },
  {
    id: 'midnight',
    label: 'Midnight',
    kind: 'dark',
    palette: {
      base: '#0a0f1e', mantle: '#111730', crust: '#0f1529',
      surface0: '#1c243d', surface1: '#2b3453', surface2: '#6e7799',
      text: '#e8ebf5', muted: '#9ba2bb',
      mauve: '#76e4f7', lavender: '#9fe8f8', blue: '#b6a6ed', green: '#86d7a5',
      peach: '#ffcb8b', yellow: '#e8d294', red: '#e88aa0', teal: '#5fd0c4',
      pink: '#d3a6ed', staged: '#e8d294',
    },
  },
  {
    id: 'catppuccin',
    label: 'Catppuccin Mocha',
    kind: 'dark',
    palette: {
      base: '#1e1e2e', mantle: '#181825', crust: '#11111b',
      surface0: '#313244', surface1: '#45475a', surface2: '#585b70',
      text: '#cdd6f4', muted: '#a6adc8',
      mauve: '#cba6f7', lavender: '#b4befe', blue: '#89b4fa', green: '#a6e3a1',
      peach: '#fab387', yellow: '#f9e2af', red: '#f38ba8', teal: '#94e2d5',
      pink: '#f5c2e7', staged: '#f9e2af',
    },
  },
  {
    id: 'tokyonight',
    label: 'Tokyo Night',
    kind: 'dark',
    palette: {
      base: '#1a1b26', mantle: '#16161e', crust: '#13131a',
      surface0: '#292e42', surface1: '#3b4261', surface2: '#737aa2',
      text: '#c0caf5', muted: '#a9b1d6',
      mauve: '#bb9af7', lavender: '#b4befe', blue: '#7aa2f7', green: '#9ece6a',
      peach: '#ff9e64', yellow: '#e0af68', red: '#f7768e', teal: '#7dcfff',
      pink: '#ff79c6', staged: '#e0af68',
    },
  },
  {
    id: 'dracula',
    label: 'Dracula',
    kind: 'dark',
    palette: {
      base: '#282a36', mantle: '#21222c', crust: '#191a21',
      surface0: '#343746', surface1: '#44475a', surface2: '#6272a4',
      text: '#f8f8f2', muted: '#bdbec4',
      mauve: '#bd93f9', lavender: '#d6b7fa', blue: '#8be9fd', green: '#50fa7b',
      peach: '#ffb86c', yellow: '#f1fa8c', red: '#ff5555', teal: '#80ffea',
      pink: '#ff79c6', staged: '#f1fa8c',
    },
  },
  {
    id: 'nord',
    label: 'Nord',
    kind: 'dark',
    palette: {
      base: '#2e3440', mantle: '#3b4252', crust: '#2b313c',
      surface0: '#434c5e', surface1: '#4c566a', surface2: '#7b8699',
      text: '#eceff4', muted: '#d8dee9',
      mauve: '#88c0d0', lavender: '#b48ead', blue: '#96b1cd', green: '#a3be8c',
      peach: '#d9a392', yellow: '#ebcb8b', red: '#d18b91', teal: '#8fbcbb',
      pink: '#b48ead', staged: '#ebcb8b',
    },
  },
  {
    id: 'gruvbox',
    label: 'Gruvbox Dark',
    kind: 'dark',
    palette: {
      base: '#282828', mantle: '#32302f', crust: '#1d2021',
      surface0: '#3c3836', surface1: '#504945', surface2: '#928374',
      text: '#ebdbb2', muted: '#bdae93',
      mauve: '#d3869b', lavender: '#d3869b', blue: '#83a598', green: '#b8bb26',
      peach: '#fe8019', yellow: '#fabd2f', red: '#fb5340', teal: '#8ec07c',
      pink: '#d3869b', staged: '#fabd2f',
    },
  },
  {
    id: 'paper',
    label: 'Paper',
    kind: 'light',
    palette: {
      base: '#faf8f5', mantle: '#f0ece5', crust: '#e4ddd1',
      surface0: '#d7cfc0', surface1: '#c0b6a3', surface2: '#7a7366',
      text: '#2d2a26', muted: '#595347',
      mauve: '#ad4c2c', lavender: '#d6774a', blue: '#4a6b8a', green: '#4b724e',
      peach: '#87641a', yellow: '#a67c20', red: '#a63e3e', teal: '#397272',
      pink: '#a24b6b', staged: '#a67c20',
    },
  },
  {
    id: 'catppuccin-latte',
    label: 'Catppuccin Latte',
    kind: 'light',
    palette: {
      base: '#eff1f5', mantle: '#e6e9ef', crust: '#dce0e8',
      surface0: '#ccd0da', surface1: '#bcc0cc', surface2: '#acb0be',
      text: '#4c4f69', muted: '#636679',
      mauve: '#8437e8', lavender: '#7287fd', blue: '#1b5de0', green: '#2f7621',
      peach: '#b0460b', yellow: '#df8e1d', red: '#d20f39', teal: '#107278',
      pink: '#ea76cb', staged: '#df8e1d',
    },
  },
]);

export function themeById(id: string): Theme | undefined {
  return THEMES.find((t) => t.id === id);
}

/**
 * All theme ids (plain data themes + the `system` pseudo-theme).
 * Settings validate against this.
 */
export function themeIds(): string[] {
  return [SYSTEM_THEME.id, ...THEMES.map((t) => t.id)];
}

function variables(palette: Palette): string {
  return Object.entries(palette).map(([k, v]) => `--${k}: ${v};`).join(' ');
}

/** A theme themeCss cannot do without; THEMES always has it. */
function requireTheme(id: string): Theme {
  const theme = themeById(id);
  if (!theme) throw new Error(`Missing theme: ${id}`);
  return theme;
}

/**
 * CSS for every theme, ready to drop into a `<style>` tag at the top of the
 * document. Rules are wrapped in `:where()` so custom CSS wins by default.
 *
 * The `system` pseudo-theme picks graphite (dark) or paper (light) by
 * `prefers-color-scheme`. `graphite` is also the `:root` fallback so the
 * page has colours even before the data-theme attribute is set.
 */
export function themeCss(): string {
  const graphite = requireTheme('graphite');
  const paper = requireTheme('paper');
  const rules: string[] = [];
  // Fallback: graphite colours on the bare :root.
  rules.push(`:where(:root) { color-scheme: dark; ${variables(graphite.palette)} }`);
  for (const t of THEMES) {
    rules.push(
      `:where(:root[data-theme="${t.id}"]) { color-scheme: ${t.kind}; ${variables(t.palette)} }`,
    );
  }
  // System pseudo-theme: paper by default, graphite under prefers dark.
  rules.push(
    `:where(:root[data-theme="system"]) { color-scheme: light; ${variables(paper.palette)} }`,
  );
  rules.push(
    `@media (prefers-color-scheme: dark) { :where(:root[data-theme="system"]) { color-scheme: dark; ${variables(graphite.palette)} } }`,
  );
  return rules.join('\n');
}
