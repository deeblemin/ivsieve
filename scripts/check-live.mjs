// After a release: waits until the published site serves exactly the files built from this commit (in dist/).
// Usage: node scripts/check-live.mjs [https://ivsieve.com/] [minutes=15]   (needs `npm run build` first; exits 1 if it never does)
// Only fetches files and runs no scripts, so it is never counted as a visit.
// The build gives the same bytes every time, so no version number is needed in the page.
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { liveProblems, waitForRelease } from './live-lib.mjs';

const [site = 'https://ivsieve.com/', minutes = '15'] = process.argv.slice(2);
const sha = process.env.GITHUB_SHA;
/** Another release may go out while this one is checked; that release's own run checks it. */
const isNewest = () => {
  if (!sha) return true;
  try { return execFileSync('git', ['ls-remote', 'origin', 'refs/heads/production'], { encoding: 'utf8' }).startsWith(sha); } catch { return true; }
};
const { state, problems } = await waitForRelease({ check: () => liveProblems(site, 'dist'), isNewest, minutes: +minutes, everySeconds: 15, log: console.log });
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `state=${state}\n`);
if (state === 'served') console.log(`${site} serves this release: every file matches the build.`);
else if (state === 'replaced') console.log('A newer release has taken its place, and its own run checks the site.');
else {
  const report = problems.map((p) => `- ${p}`).join('\n');
  writeFileSync('live-report.txt', report);
  console.error(`${site} does not serve this release after ${minutes} minutes:\n${report}`);
  process.exitCode = 1;
}
