import { readFileSync } from 'node:fs';
import { vi } from 'vitest';

/** Load the real page markup into jsdom, stub browser APIs jsdom lacks, then start the app. */
export async function boot(search = '') {
  const html = readFileSync(process.cwd() + '/index.html', 'utf8');
  const body = /<body>([\s\S]*)<\/body>/.exec(html)![1].replace(/<script[^>]*src=[^>]*><\/script>/, '');
  document.body.innerHTML = body;
  document.documentElement.lang = /<html lang="([^"]+)"/.exec(html)![1];
  document.title = /<title>([^<]+)<\/title>/.exec(html)![1];
  history.replaceState(null, '', '/' + search);
  const clip: string[] = [];
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(async (t: string) => { clip.push(t); }) } });
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn() as typeof window.scrollTo;
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  await import('../../src/main');
  await settle();
  return { clip };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Wait for debounced input and the background computation to finish. */
export async function settle() {
  await sleep(300);
  for (let i = 0; i < 600; i++) {
    const r = document.querySelector('#result')!;
    if (!r.classList.contains('busy') && !r.classList.contains('stale')) return; // stale: a change is waiting to be built
    await sleep(25);
  }
  throw new Error('result never settled');
}

/** Open the word check (its code loads the first time) and wait for it. */
export async function openWords() {
  (document.querySelector('#words-open') as HTMLButtonElement).click();
  for (let i = 0; i < 400; i++) {
    if ((document.querySelector('#word-panel') as HTMLDialogElement | null)?.open) return;
    await sleep(10);
  }
  throw new Error('the word check did not open');
}
export const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T;
export const $$ = <T extends Element = HTMLElement>(s: string) => [...document.querySelectorAll(s)] as T[];
export function type(el: HTMLInputElement | HTMLSelectElement, value: string) {
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
export function tick(el: HTMLInputElement, on: boolean) {
  el.checked = on;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
export const pieces = () => $$('.piece > code').map((c) => c.textContent!);
