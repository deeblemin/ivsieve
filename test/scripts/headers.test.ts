import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';

// The Content-Security-Policy allows exactly one inline script (the theme loader, and the message for when the app's own script can't load) by its hash.
// If that script changes, this fails so the hash in public/_headers is updated with it.
describe('security headers', () => {
  const headers = readFileSync('public/_headers', 'utf8');
  const html = readFileSync('index.html', 'utf8');
  it('allows the inline script by its current hash', () => {
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    expect(inline).toHaveLength(1);
    const hash = 'sha256-' + createHash('sha256').update(inline[0]).digest('base64');
    expect(headers).toContain(`'${hash}'`);
  });
  it('blocks framing, plugins and third-party scripts', () => {
    const csp = /Content-Security-Policy: (.*)/.exec(headers)![1];
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval/);
    // The only outside addresses: Cloudflare's anonymous visit counter (script, and where it reports).
    expect([...csp.matchAll(/https?:\/\/[^\s;]+/g)].map((m) => m[0])).toEqual(['https://static.cloudflareinsights.com', 'https://cloudflareinsights.com']);
    expect(/script-src ([^;]*)/.exec(csp)![1]).not.toContain('https://cloudflareinsights.com');
  });
});
