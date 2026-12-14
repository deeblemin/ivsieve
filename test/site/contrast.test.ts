import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// WCAG 2 contrast from the CSS color tokens, in both light and dark schemes.
const css = readFileSync(process.cwd() + '/src/style.css', 'utf8');
const root = /:root\{([^}]*)\}/.exec(css)![1];
const token = (name: string, scheme: 0 | 1): string => {
  const v = new RegExp(`--${name}:([^;]+)`).exec(root)![1].trim();
  const m = /^light-dark\(([^,]+),([^)]+)\)$/.exec(v);
  return (m ? m[1 + scheme] : v).trim();
};
const rgb = (hex: string) => {
  let h = hex.replace('#', '').toLowerCase();
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
const lum = (hex: string) => {
  const [r, g, b] = rgb(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('color contrast (WCAG AA, 4.5:1 for text)', () => {
  for (const [scheme, name] of [[0, 'light'], [1, 'dark']] as const) {
    it(`meets AA in ${name} mode`, () => {
      const t = (n: string) => token(n, scheme);
      const pairs: [string, string, string][] = [
        ['ink on bg', t('ink'), t('bg')], ['ink on plane', t('ink'), t('plane')],
        ['mute on bg', t('mute'), t('bg')], ['mute on plane', t('mute'), t('plane')],
        ['bad on bg', t('bad'), t('bg')], ['good on bg', t('good'), t('bg')],
        ['dark text on accent', '#111111', t('acc')],
      ];
      for (const [label, fg, bg] of pairs) expect(ratio(fg, bg), `${label}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    });
  }
  it('lets the page follow the device and a manual override', () => {
    expect(root).toMatch(/color-scheme:light dark/);
    expect(css).toMatch(/:root\[data-theme=light\]\{color-scheme:light\}/);
    expect(css).toMatch(/:root\[data-theme=dark\]\{color-scheme:dark\}/);
  });
  it('respects reduced motion and forced colors', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion:reduce\)/);
    expect(css).toMatch(/@media \(forced-colors:active\)/);
  });
  it('shows a visible focus ring on interactive elements', () => {
    expect(css).toMatch(/button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible/);
  });
});
