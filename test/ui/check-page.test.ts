// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';

const clip: string[] = [];
const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const flush = () => new Promise((r) => setTimeout(r, 20));
const type = (el: HTMLInputElement | HTMLSelectElement, v: string, ev = 'input') => { el.value = v; el.dispatchEvent(new Event(ev, { bubbles: true })); };

beforeAll(async () => {
  const html = readFileSync(process.cwd() + '/check.html', 'utf8');
  document.body.innerHTML = /<body>([\s\S]*)<\/body>/.exec(html)![1].replace(/<script[^>]*src=[^>]*><\/script>/, '');
  history.replaceState(null, '', '/check.html?lang=german');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(async (t: string) => { clip.push(t); }) } });
  await import('../../src/check');
});

describe('language check page', () => {
  it('opens on the language in the address, with blocked languages unavailable', () => {
    expect($<HTMLSelectElement>('#lang').value).toBe('german');
    expect($<HTMLOptionElement>('#lang option[value="thai"]').disabled).toBe(true);
    expect($('#rows').textContent).toContain('!schillernd');
    expect($('#built').textContent).toMatch(/Thai and Hindi aren't available/);
  });
  it('marks matching and differing counts, and remembers them', () => {
    type($<HTMLInputElement>('[data-count="en|stars"]'), '120');
    type($<HTMLInputElement>('[data-count="german|stars"]'), '1 2 0');
    expect($('[data-status="stars"]').textContent).toBe('✓');
    type($<HTMLInputElement>('[data-count="en|cphp"]'), '0');
    type($<HTMLInputElement>('[data-count="german|cphp"]'), '0');
    expect($('[data-status="cphp"]').textContent).toBe('– none to compare');
    type($<HTMLInputElement>('[data-count="german|cphp"]'), '5');
    type($<HTMLInputElement>('[data-count="en|cphp"]'), '6');
    expect($('[data-status="cphp"]').textContent).toBe('✗');
    expect(JSON.parse(localStorage.getItem('ivsieve-langcheck')!).german.stars).toBe('120');
  });
  it('copies strings and a summary of results', async () => {
    ($('[data-row="stars"] button.copy') as HTMLButtonElement).click();
    await flush();
    expect(clip.at(-1)).toBe('3*,4*');
    ($('#copy-results') as HTMLButtonElement).click();
    await flush();
    expect(clip.at(-1)).toMatch(/Deutsch:\n {2}✓ Stars: English 120, 120\n {2}✗ CP and HP: English 6, 5/);
  });
  it('switches language and clears only that language', () => {
    type($<HTMLSelectElement>('#lang'), 'spanish', 'change');
    expect(location.search).toBe('?lang=spanish');
    expect($('#rows').textContent).toContain('!variocolor');
    expect($<HTMLInputElement>('[data-count="en|stars"]').value).toBe('120'); // English counts are shared
    type($<HTMLInputElement>('[data-count="spanish|stars"]'), '7');
    ($('#clear') as HTMLButtonElement).click();
    expect($<HTMLInputElement>('[data-count="spanish|stars"]').value).toBe('');
    expect(JSON.parse(localStorage.getItem('ivsieve-langcheck')!).german.stars).toBe('120');
  });
});
