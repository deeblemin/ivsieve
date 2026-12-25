// Plants small mistakes, one at a time, in code that is new since a commit, and lists those the tests don't notice.
// Usage: node scripts/plant.mjs --since=<commit> [--shard=1/4] [--minutes=300] [--out=plant-results]
//        node scripts/plant.mjs --report [--out=plant-results]   (writes plant-report.md from every machine's results, if there is anything to say)
// It works on copies in a temporary folder; your files are not touched. The monthly run is .github/workflows/plant-mistakes.yml.
import { execFileSync, fork, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { inScope, mistakes, newOnes, recording, report } from './plant-lib.mjs';

const { values: opt } = parseArgs({ options: { since: { type: 'string' }, shard: { type: 'string', default: '1/1' }, minutes: { type: 'string', default: '300' }, out: { type: 'string', default: 'plant-results' }, report: { type: 'boolean' }, runner: { type: 'boolean' } } });
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1e9 });
/** These time the code, so a busy machine would fail them whatever was planted. */
const TIMED = /^(unit\/perf|ui\/responsiveness)\./;

if (opt.runner) await runner();
else if (opt.report) writeReport();
else await plant();

function writeReport() {
  const results = readdirSync(opt.out).filter((f) => /^\d+\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(opt.out, f), 'utf8')));
  if (!results.length) throw new Error(`no results in ${opt.out}`);
  const { GITHUB_SERVER_URL: site, GITHUB_REPOSITORY: repo } = process.env;
  const text = report(results, repo ? (file, line) => `${site}/${repo}/blob/${results[0].at}/${file}#L${line}` : undefined);
  if (text) writeFileSync('plant-report.md', text);
  console.log(text || 'Nothing to report: the tests noticed every mistake planted in new code.');
}

async function plant() {
  if (!opt.since) throw new Error('--since=<commit> is needed');
  const started = Date.now(), [shard, shards] = opt.shard.split('/').map(Number);
  const since = git('rev-parse', '--verify', `${opt.since}^{commit}`).trim(), at = git('rev-parse', 'HEAD').trim();
  const sources = new Map(), sites = new Map(), now = [];
  for (const f of git('ls-files').split('\n').filter((f) => inScope(f) && existsSync(f))) {
    sources.set(f, readFileSync(f, 'utf8'));
    const m = mistakes(f, sources.get(f));
    sites.set(f, m.sites);
    now.push(...m.found);
  }
  const old = git('ls-tree', '-r', '--name-only', since).split('\n').filter(inScope).flatMap((f) => mistakes(f, git('show', `${since}:${f}`)).found);
  const fresh = newOnes(now, old), mine = fresh.filter((_, i) => i % shards === shard - 1);
  console.log(`${now.length} mistakes could be planted, ${fresh.length} of them in code that is new since ${since.slice(0, 7)}; ${mine.length} are for this machine.`);
  const result = { since, at, planted: 0, caught: 0, untried: 0, gaps: [] };
  const done = () => { mkdirSync(opt.out, { recursive: true }); writeFileSync(join(opt.out, `${shard}.json`), JSON.stringify(result, null, 1)); };
  if (!mine.length) return done();

  const tmp = mkdtempSync(join(tmpdir(), 'ivsieve-plant-'));
  process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
  const copy = (name) => {
    const dir = join(tmp, name);
    for (const f of git('ls-files').split('\n')) if (f && existsSync(f)) cpSync(f, join(dir, f));
    symlinkSync(resolve('node_modules'), join(dir, 'node_modules'));
    return dir;
  };

  // One run of all tests with nothing planted: which test files reach which code, how long each takes, and whether each passes here at all.
  const plain = copy('plain'), ran = join(tmp, 'ran');
  mkdirSync(ran);
  const siteId = (file, s) => `${file}|${s.start}:${s.end}`;
  for (const [f, src] of sources) writeFileSync(join(plain, f), recording(src, sites.get(f), (s) => siteId(f, s)));
  writeFileSync(join(plain, 'plant-setup.ts'), `import { writeFileSync } from 'node:fs';
const ran = new Set<string>();
(globalThis as any).__ran = (id: string) => { ran.add(id); };
afterAll(() => { const f = expect.getState().testPath!.split('/test/').pop()!; writeFileSync(${JSON.stringify(ran)} + '/' + f.replaceAll('/', '__'), JSON.stringify([...ran])); });
`);
  writeFileSync(join(plain, 'plant.config.ts'), `import { mergeConfig } from 'vitest/config';
import base from './vitest.config.ts';
export default mergeConfig(base, { test: { setupFiles: ['./plant-setup.ts'] } });
`);
  const json = join(tmp, 'plain.json');
  spawnSync(process.execPath, [resolve('node_modules/vitest/vitest.mjs'), 'run', '--config', 'plant.config.ts', '--reporter=json', `--outputFile=${json}`], { cwd: plain, stdio: 'ignore' });
  if (!existsSync(json)) throw new Error('The tests did not run with nothing planted. `npm test` may say why.');
  const tests = new Map(), failed = [];
  for (const t of JSON.parse(readFileSync(json, 'utf8')).testResults) {
    const name = t.name.split('/test/').pop(), hits = join(ran, name.replaceAll('/', '__'));
    if (t.status !== 'passed') failed.push(name);
    else if (!TIMED.test(name) && existsSync(hits)) tests.set(name, { seconds: (t.endTime - t.startTime) / 1000, reaches: new Set(JSON.parse(readFileSync(hits, 'utf8'))) });
  }
  console.log(`The tests ran in ${Math.round((Date.now() - started) / 1000)} s.${failed.length ? ` Left out, since they fail with nothing planted: ${failed.join(', ')}` : ''}`);
  if (!tests.size || failed.length > 5) throw new Error('Too many tests fail with nothing planted, so the results would mean little.');

  const jobs = mine.map((m) => ({ ...m, tests: [...tests.keys()].filter((t) => tests.get(t).reaches.has(`${m.file}|${m.site}`)) }));
  const keep = ({ keys, tests, ...m }) => ({ ...m, tests: tests.length, siteText: sources.get(m.file).slice(...m.site.split(':').map(Number)).replace(/\s+/g, ' ').slice(0, 200) });
  result.planted = jobs.length;
  result.gaps = jobs.filter((j) => !j.tests.length).map(keep);
  const cost = (j) => j.tests.reduce((s, t) => s + tests.get(t).seconds, 0);
  const queue = jobs.filter((j) => j.tests.length).sort((a, b) => cost(a) - cost(b));
  /** Quick tests first, then those that caught others in the same file: most mistakes are noticed by the first few. */
  const caught = new Map();
  const order = (j) => { const c = caught.get(j.file) ?? {}, score = (t) => ((c[t] ?? 0) + 0.3) / (tests.get(t).seconds + 0.6); return j.tests.sort((a, b) => score(b) - score(a)); };
  const deadline = started + +opt.minutes * 60_000, total = queue.length;
  let finished = 0;

  await Promise.all(Array.from({ length: Math.min(availableParallelism(), total) }, async (_, i) => {
    const dir = copy(String(i));
    let child;
    const stop = () => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ } child = undefined; };
    process.on('exit', () => child && stop());
    /** The test file that noticed, 'time' for one that never ended, or nothing. */
    const attempt = (job) => new Promise((settle, fail) => {
      child ??= fork(fileURLToPath(import.meta.url), ['--runner'], { cwd: dir, detached: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
      let clock;
      const end = (f, v) => { clearTimeout(clock); child?.removeAllListeners(); f(v); };
      child.on('message', (m) => {
        clearTimeout(clock);
        if ('trying' in m) clock = setTimeout(() => { stop(); end(settle, 'time'); }, 60_000 + tests.get(m.trying).seconds * 8000);
        else if (m.error) end(fail, new Error(m.error));
        else end(settle, m.noticed);
      });
      child.on('exit', (code) => { child = undefined; end(fail, new Error(`a test runner stopped (${code})`)); });
      child.send({ file: job.file, planted: sources.get(job.file).slice(0, job.start) + job.text + sources.get(job.file).slice(job.end), tests: order(job) });
    });
    for (let job; (job = queue.shift());) {
      if (Date.now() > deadline) { result.untried++; continue; }
      let by;
      // A mistake can bring the runner itself down (by using up its memory); once more, to tell that from a hiccup.
      try { by = await attempt(job); } catch (e) { if (child) stop(); console.warn(`${job.file}:${job.line}: ${e.message}`); try { by = await attempt(job); } catch { if (child) stop(); by = 'crash'; } }
      writeFileSync(join(dir, job.file), sources.get(job.file));
      if (by) { result.caught++; const c = caught.get(job.file) ?? {}; c[by] = (c[by] ?? 0) + 1; caught.set(job.file, c); }
      else { result.gaps.push(keep(job)); console.log(`Not noticed by ${job.tests.length} test files: ${job.file}:${job.line} ${job.was.slice(0, 100)} -> ${job.now.slice(0, 100)}`); }
      if (++finished % 50 === 0 || finished === total) console.log(`${finished} of ${total} tried, ${Math.round((Date.now() - started) / 60_000)} min`);
    }
    if (child) stop();
  }));
  result.planted -= result.untried;
  console.log(`Planted ${result.planted}: ${result.caught} noticed, ${result.gaps.length} not${result.untried ? `, ${result.untried} not tried` : ''}.`);
  done();
}

/** A separate process, in its own copy of the code: plants what it is sent and runs the tests until one fails. */
async function runner() {
  const { createVitest } = await import('vitest/node');
  const root = process.cwd();
  const vitest = await createVitest('test', { root, watch: false, pool: 'forks', maxWorkers: 1, fileParallelism: false, reporters: [{}], bail: 1, coverage: { enabled: false } });
  process.on('message', async ({ file, planted, tests }) => {
    try {
      const path = join(root, file), real = readFileSync(path, 'utf8');
      writeFileSync(path, planted);
      vitest.invalidateFile(path);
      let noticed = null;
      for (const t of tests) {
        process.send({ trying: t });
        vitest.state.filesMap.clear(); // or it reports the last mistake's failures again
        vitest.state.idMap.clear();
        vitest.state.errorsSet.clear();
        const { testModules, unhandledErrors } = await vitest.runTestSpecifications([vitest.projects[0].createSpecification(join(root, 'test', t))], false);
        const ran = testModules.find((m) => m.moduleId.endsWith(`/test/${t}`));
        if (!ran) throw new Error(`${t} did not run`);
        if (!ran.ok() || unhandledErrors.length) { noticed = t; break; }
      }
      writeFileSync(path, real);
      vitest.invalidateFile(path);
      process.send({ noticed });
    } catch (e) { process.send({ error: String(e?.stack ?? e) }); }
  });
}
