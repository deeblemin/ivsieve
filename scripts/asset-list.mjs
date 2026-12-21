// Lists every built file under assets/ in a meta tag of index.html, so the offline cache (public/sw.js) can keep a
// page together with every file that release's page may load. The list sits in the page itself, so it can never
// belong to another release than the page it came with.
export const ASSET_META = 'ivsieve-assets';

export function assetListPlugin() {
  return {
    name: 'ivsieve-asset-list',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html; // the dev server has no built files
        const files = Object.keys(ctx.bundle).filter((f) => f.startsWith('assets/')).sort();
        return html.replace('</head>', `<meta name="${ASSET_META}" content="${files.join(' ')}">\n</head>`);
      },
    },
  };
}
