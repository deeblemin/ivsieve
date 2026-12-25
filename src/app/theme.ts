/* The color theme: one per device. */

export const THEME = 'ivsieve-theme';
export function applyTheme(t: string) {
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
}

export const THEMES: [string, string][] = [['system', 'Match my device'], ['light', 'Light'], ['dark', 'Dark']];
let theme = 'system';
/** As chosen on this device. */
export const themeNow = () => { try { theme = localStorage.getItem(THEME) ?? 'system'; } catch { /* this visit's */ } return ['light', 'dark'].includes(theme) ? theme : 'system'; };
export function setTheme(t: string) {
  theme = t;
  applyTheme(t);
  try { if (t === 'system') localStorage.removeItem(THEME); else localStorage.setItem(THEME, t); } catch { /* this visit only */ }
}
