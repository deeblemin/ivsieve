import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// Checks every CSS feature in the stylesheet against the browsers in package.json "browserslist" (caniuse data).
const require = createRequire(import.meta.url);
const doiuse = require('doiuse');
const postcss = require('postcss');
const pkg = JSON.parse(readFileSync(process.cwd() + '/package.json', 'utf8'));

// Features that some supported browsers ignore, where ignoring them is harmless (progressive enhancement).
const HARMLESS = new Set([
  'text-size-adjust',   // prefixed version is also set; only stops iOS from enlarging text
  'css-clip-path',      // only partial for url() masks; we use inset(), which all targets support
  'css-masks',          // same as above
  'css-has',            // Firefox before 121 ignores it; only leaves the short steps showing above the open full ones
  'css-touch-action',   // desktop Safari ignores it; only removes the tap delay on phones
]);

describe('CSS browser support', () => {
  it('uses no CSS feature that a supported browser lacks, except harmless enhancements', async () => {
    const found: { id: string; msg: string }[] = [];
    await postcss(doiuse({ browsers: pkg.browserslist, onFeatureUsage: (u: { feature: string; message: string }) => found.push({ id: u.feature, msg: u.message }) }))
      .process(readFileSync(process.cwd() + '/src/style.css', 'utf8'), { from: undefined });
    expect(found.length).toBeGreaterThan(0); // the checker really ran
    const bad = found.filter((f) => !HARMLESS.has(f.id)).map((f) => f.msg);
    expect(bad).toEqual([]);
  });
  it('targets the same browsers in the build as in browserslist', async () => {
    const { TARGETS } = await import('../../vite.config');
    expect(TARGETS).toEqual(['chrome111', 'edge111', 'firefox115', 'safari16.4']);
    expect(pkg.browserslist).toContain('safari >= 16.4');
    expect(pkg.browserslist).toContain('ios_saf >= 16.4');
  });
});
