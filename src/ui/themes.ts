// The stylesheet for every theme in src/core/themes.ts.

import { THEMES, themeById, type Palette, type Theme } from '../core/themes';

// The palettes are data; existing imports from here keep working.
export { SYSTEM_THEME, THEMES, type Theme, themeById, themeIds } from '../core/themes';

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
