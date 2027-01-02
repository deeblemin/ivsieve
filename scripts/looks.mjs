// Shows what a change does to how the page looks: builds the page as it was and as it is now, takes the same pictures of both
// (e2e-looks/looks.spec.ts) and compares them. Fails if any differs, unless a commit message says it is meant to: see looks-lib.mjs.
// Usage: npm run looks [-- --since=<commit>]   (by default, since this branch left origin/main; changes not committed count too)
// It uses Playwright's own Chromium, or the one at the path in LOOKS_BROWSER. With LOOKS_ENGINE=firefox or webkit, that engine instead.
// Both are built with today's species data and drawn by the same browser on the same machine, so new data, a new browser or
// another machine never makes a difference. It works in a temporary folder; your files and dist/ are not touched.
// A new version of Playwright brings new browsers, which can draw a page that didn't change differently. So when a change brings one, it also
// draws the page as it is now in the browser from before and in the new one, and compares them part by part (e2e-looks/parts.ts).
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { meantIn, playwrightIn } from './looks-lib.mjs';

const { values: opt } = parseArgs({ options: { since: { type: 'string', default: 'origin/main' } } });
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1e9 }).trim();
const since = git('merge-base', opt.since, 'HEAD');
const meant = meantIn(git('log', '--format=%B', `${since}..HEAD`));

const tmp = mkdtempSync(join(tmpdir(), 'ivsieve-looks-'));
process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
const old = join(tmp, 'old'), pages = { before: join(tmp, 'before'), after: join(tmp, 'after') };
mkdirSync(old);
execFileSync('git', ['archive', '--output', join(tmp, 'old.tar'), since]);
execFileSync('tar', ['-xf', join(tmp, 'old.tar'), '-C', old]);
for (const f of ['src/data/species.json', 'src/data/names']) { rmSync(join(old, f), { recursive: true, force: true }); cpSync(f, join(old, f), { recursive: true }); } // what the daily refresh writes
// A package can change the page too (the font is one), so the old page gets the packages it had.
const lock = (dir) => readFileSync(join(dir, 'package-lock.json'), 'utf8');
if (lock(old) === lock('.')) symlinkSync(resolve('node_modules'), join(old, 'node_modules'));
else execFileSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: old, stdio: 'inherit' });

const build = (dir, out) => execFileSync('npx', ['vite', 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn'], { cwd: dir, stdio: 'inherit' });
build(old, pages.before);
build('.', pages.after);

const run = (turn, page, cwd = '.') => spawnSync('npx', ['playwright', 'test', '--config', 'playwright.looks.config.ts'], {
  cwd, stdio: 'inherit', env: { ...process.env, LOOKS_TURN: turn, LOOKS_PAGE: page, LOOKS_PICTURES: join(tmp, 'pictures'), LOOKS_MEANT: meant.join(',') },
}).status;
const engine = process.env.LOOKS_ENGINE ?? 'chromium', was = since.slice(0, 7);
const HELP = `If it is an accident, fix it. If it is meant, say so in a commit message, on a line of its own with the names of the pictures: \`Looks-different: first-visit, all-open\` (or \`all\`).`;
const report = (folder) => `\`npx playwright show-report playwright-report/${folder}\`, or in CI the file \`playwright-report-looks-${engine}\` attached to the run`;
let failed = false;

if (spawnSync('git', ['diff', '--no-index', '--quiet', pages.before, pages.after]).status === 0) say(`The built page is the same, byte for byte, as at ${was}, so it looks the same.`);
else {
  console.log(`\nPictures of the page as it was at ${was}:`);
  if (run('before', pages.before)) console.log('Not every picture could be taken of the page as it was. The comparison names those.');
  console.log('\nThe same pictures of the page now, compared:');
  if (!run('after', pages.after)) say(meant.length ? `Nothing looks different but what is meant to: ${meant.join(', ')}.` : 'Every picture is the same as before.');
  else {
    failed = true;
    say(`Some pictures differ from the page as it was at ${was}, or could not be taken. The report shows each one before, after, and what changed: ${report('looks')}.\n\n${HELP}`);
  }
}

const [from, to] = [lock(old), lock('.')].map(playwrightIn);
if (from !== to && !process.env.LOOKS_BROWSER) {
  console.log(`\nThe page as it is now, in the ${engine} of Playwright ${from}:`);
  // Without PLAYWRIGHT_SKIP_BROWSER_GC it may take away the new one, as a browser that nothing uses.
  execFileSync('npx', ['playwright', 'install', '--only-shell', engine], { cwd: old, stdio: 'inherit', env: { ...process.env, PLAYWRIGHT_SKIP_BROWSER_GC: '1' } });
  for (const f of ['e2e-looks', 'playwright.looks.config.ts']) { rmSync(join(old, f), { recursive: true, force: true }); cpSync(f, join(old, f), { recursive: true }); }
  if (run('old-browser', pages.after, old)) console.log('Not every picture could be taken in the browser from before. The comparison names those.');
  console.log(`\nAnd in that of Playwright ${to}, compared:`);
  if (!run('new-browser', pages.after)) say(`The page looks the same in the new version of ${engine}, or differs only where it is meant to.`);
  else {
    failed = true;
    say(`The new version of ${engine} draws parts of the page differently, or couldn't draw it. Players get that version whether or not this is merged. The list above names the parts, and the report has both pictures: ${report('looks-browser')}.\n\n${HELP}`);
  }
}
process.exitCode = failed ? 1 : 0;

/** Prints it, and in CI puts it on the run's own page. */
function say(text) {
  console.log(`\n${text}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}
