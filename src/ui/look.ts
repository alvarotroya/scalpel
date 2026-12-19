// Theme and custom CSS for the popup; the options page uses the theme only.

import { DEFAULT_SETTINGS, type Settings } from '../core/settings';
import { themeIds } from '../core/themes';
import { themeCss } from './themes';

/**
 * Injects the theme stylesheet (once) plus the user's custom CSS (as text, so
 * live updates do not reload stylesheets). The data-theme attribute on <html>
 * picks which of the stylesheet's palettes applies.
 */
export function applyLook(next: Pick<Settings, 'theme' | 'customCss'>): void {
  let themeStyle = document.getElementById('theme-styles');
  if (!themeStyle) {
    themeStyle = document.createElement('style');
    themeStyle.id = 'theme-styles';
    themeStyle.textContent = themeCss();
    document.head.prepend(themeStyle);
  }
  const theme = themeIds().includes(next.theme) ? next.theme : DEFAULT_SETTINGS.theme;
  document.documentElement.dataset.theme = theme;
  let customStyle = document.getElementById('custom-css');
  if (!customStyle) {
    customStyle = document.createElement('style');
    customStyle.id = 'custom-css';
    document.head.append(customStyle);
  }
  customStyle.textContent = next.customCss || '';
}
