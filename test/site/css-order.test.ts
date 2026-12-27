import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// A rule for wide or narrow screens does nothing if a plain rule for the same thing comes after it in the file: that was why "This
// device" touched the box above it on every wide screen. Pictures of before and after can't show it, as both are wrong.
const postcss = createRequire(import.meta.url)('postcss');
interface Decl { type: string; prop: string; important?: boolean }
interface Rule { selectors: string[]; parent: { type: string; name?: string; params?: string }; nodes: Decl[] }

function overruled(css: string): string[] {
  const rules: Rule[] = [], found: string[] = [];
  postcss.parse(css).walkRules((r: Rule) => rules.push(r));
  rules.forEach((r, i) => {
    if (r.parent.name !== 'media') return;
    for (const d of r.nodes.filter((x) => x.type === 'decl' && !x.important)) for (const later of rules.slice(i + 1)) {
      if (later.parent.type !== 'root') continue;
      const same = later.selectors.find((s) => r.selectors.includes(s));
      if (same && later.nodes.some((x) => x.type === 'decl' && (x.prop === d.prop || d.prop.startsWith(`${x.prop}-`)))) found.push(`${same} { ${d.prop} } in @media ${r.parent.params}`);
    }
  });
  return found;
}

describe('rules for some screens only', () => {
  it('are not undone by a plain rule further down', () => {
    expect(overruled(readFileSync('src/style.css', 'utf8'))).toEqual([]);
    expect(overruled('@media (min-width:9px){.a{margin-top:1px;color:red}}.a,.b{margin:0}')).toEqual(['.a { margin-top } in @media (min-width:9px)']); // it would notice
  });
});
