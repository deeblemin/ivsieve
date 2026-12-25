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

/** What the page listens to on the document and window, so that opening it again leaves no trace of the last time. */
let listening: (() => void)[] = [];
/** Opens the page anew, as a reload or another visit does: what the device keeps stays, everything else starts over. */
export async function reopen(search = '') {
  document.querySelector<HTMLElement>('#undo-close')?.click(); // the last page's Undo timer would close this one's note
  listening.forEach((stop) => stop());
  listening = [];
  vi.resetModules();
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (this: EventTarget, ...args: Parameters<typeof add>) {
    add.apply(this, args);
    if (!(this instanceof Element)) listening.push(() => this.removeEventListener(args[0], args[1], args[2]));
  };
  // The window's own version of it (the test runner puts one there), or the pages opened before would go on answering its events.
  const win: EventTarget = window, onWindow = win.addEventListener;
  win.addEventListener = (...args: Parameters<typeof add>) => {
    onWindow.apply(win, args);
    listening.push(() => win.removeEventListener(args[0], args[1], args[2]));
  };
  try { await boot(search); } finally { EventTarget.prototype.addEventListener = add; win.addEventListener = onWindow; }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The page saves and builds after a frame and then a task (afterPaint in main.ts): waits for the same, so for any it has asked for already. */
const painted = () => new Promise<void>((r) => { requestAnimationFrame(() => setTimeout(r, 0)); });

/** Wait for debounced input and the background computation to finish. */
export async function settle() {
  await sleep(300);
  await painted(); // on a busy machine the 300 ms can be over before the page got its turn, with nothing saved yet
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
