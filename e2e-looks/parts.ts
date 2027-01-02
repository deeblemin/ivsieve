/**
 * The same page in two versions of a browser: what of it got cut off, paler, squeezed or moved apart? Every letter differs by some pixels
 * then, so this compares the parts of the page one by one: the size of each, and how much is drawn in it.
 */
import type { Page } from '@playwright/test';

export type Part = { name: string; wide: number; tall: number; ink: number };

const PARTS = 'button,select,input:not([type=radio],[type=checkbox]),textarea,summary,label,legend,h1,h2,h3,h4,p,li,a,code,b';

/** Every part that shows, in the order of the page. `picture` is of all that the window shows, at one pixel to a CSS pixel. */
export async function partsOf(page: Page, picture: Buffer): Promise<Part[]> {
  const boxes = await page.evaluate((parts) => {
    const found: { name: string; box: number[] }[] = [];
    for (const e of document.querySelectorAll<HTMLElement>(parts)) {
      const r = e.getBoundingClientRect();
      if (r.width < 8 || r.height < 8 || r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) continue;
      if (!e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      // Not under a panel, or under the bar at the bottom.
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!at || !(e.contains(at) || at.contains(e))) continue;
      const words = (e as HTMLInputElement).placeholder || e.getAttribute('aria-label') || e.textContent || '';
      found.push({ name: `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''} "${words.replace(/\s+/g, ' ').trim().slice(0, 40)}"`, box: [r.left, r.top, r.width, r.height] });
    }
    return found;
  }, PARTS);
  // Read on an empty page, as the site's own doesn't allow pictures from elsewhere.
  const blank = await page.context().newPage();
  const ink = await blank.evaluate(async ({ src, boxes }) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }), g = canvas.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0);
    return boxes.map(([x, y, w, h]) => {
      const { data } = g.getImageData(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
      const many = new Map<number, number>();
      for (let i = 0; i < data.length; i += 4) { const c = data[i] << 16 | data[i + 1] << 8 | data[i + 2]; many.set(c, (many.get(c) ?? 0) + 1); }
      const back = [...many].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
      let sum = 0;
      for (const [c, n] of many) sum += n * (Math.abs((c >> 16) - (back >> 16)) + Math.abs((c >> 8 & 255) - (back >> 8 & 255)) + Math.abs((c & 255) - (back & 255))) / 765;
      return Math.round(sum);
    });
  }, { src: `data:image/png;base64,${picture.toString('base64')}`, boxes: boxes.map((b) => b.box) });
  await blank.close();
  return boxes.map(({ name, box }, i) => ({ name, wide: Math.round(box[2]), tall: Math.round(box[3]), ink: ink[i] }));
}

/** What a person would notice, a line for each part. Letters alone change a part's size by a few pixels, and its ink by a tenth. */
export function changed(was: Part[], now: Part[]): string[] {
  const keyed = (parts: Part[]) => { const seen: Record<string, number> = {}; return new Map(parts.map((p) => [`${p.name} ${seen[p.name] = (seen[p.name] ?? 0) + 1}`, p])); };
  const before = keyed(was), after = keyed(now), out: string[] = [];
  for (const [key, a] of before) {
    const b = after.get(key);
    if (!b) { out.push(`${a.name} no longer shows`); continue; }
    if (Math.abs(b.wide - a.wide) > Math.max(8, a.wide * 0.1) || Math.abs(b.tall - a.tall) > Math.max(8, a.tall * 0.1)) out.push(`${a.name} was ${a.wide} by ${a.tall} px, and is ${b.wide} by ${b.tall}`);
    else if (Math.max(a.ink, b.ink) > 30 && (b.ink < a.ink * 0.8 || a.ink < b.ink * 0.8)) out.push(`${a.name} has ${b.ink < a.ink ? 'less' : 'more'} drawn in it: ${Math.round(100 * b.ink / Math.max(1, a.ink))}% of what it had`);
  }
  for (const [key, b] of after) if (!before.has(key)) out.push(`${b.name} didn't show before`);
  return out;
}
