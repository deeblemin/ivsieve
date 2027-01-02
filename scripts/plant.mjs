// Plants small mistakes, one at a time, in code that is new since a commit, and lists those the tests don't notice.
// Usage: node scripts/plant.mjs --since=<commit> [--shard=1/4] [--minutes=300] [--out=plant-results]
//        node scripts/plant.mjs --report [--out=plant-results]   (writes plant-report-1.md and so on from every machine's results, if there is anything to say)
// It works on copies in a temporary folder; your files are not touched. The monthly run is .github/workflows/plant-mistakes.yml.
import { execFileSync, fork, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { inScope, mistakes, newOnes, recording, report, together } from './plant-lib.mjs';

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
  const parts = report(results, repo ? (file, line) => `${site}/${repo}/blob/${results[0].at}/${file}#L${line}` : undefined);
  parts.forEach((text, i) => writeFileSync(`plant-report-${i + 1}.md`, text));
  console.log(parts.join('\n\n') || 'Nothing to report: the tests noticed every mistake planted in new code.');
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
  const ids = new Map([...sites].flatMap(([f, list]) => list.map((s) => `${f}|${s.start}:${s.end}`)).map((name, i) => [name, i]));
  for (const [f, src] of sources) writeFileSync(join(plain, f), recording(src, sites.get(f), (s) => ids.get(`${f}|${s.start}:${s.end}`)));
  writeFileSync(join(plain, 'plant-setup.ts'), `import { writeFileSync } from 'node:fs';
const ran = new Set<number>();
(globalThis as any).__ran = (id: number) => { ran.add(id); };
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
    // Starting a test file takes about 1.5 s more than its tests do.
    else if (!TIMED.test(name) && existsSync(hits)) tests.set(name, { seconds: (t.endTime - t.startTime) / 1000 + 1.5, reaches: new Set(JSON.parse(readFileSync(hits, 'utf8'))) });
  }
  console.log(`The tests ran in ${Math.round((Date.now() - started) / 1000)} s.${failed.length ? ` Left out, since they fail with nothing planted: ${failed.join(', ')}` : ''}`);
  if (!tests.size || failed.length > 5) throw new Error('Too many tests fail with nothing planted, so the results would mean little.');

  const jobs = mine.map((m) => ({ ...m, tests: [...tests.keys()].filter((t) => tests.get(t).reaches.has(ids.get(`${m.file}|${m.site}`))) }));
  const keep = ({ keys, tests, ...m }) => ({ ...m, tests: tests.length, siteText: sources.get(m.file).slice(...m.site.split(':').map(Number)).replace(/\s+/g, ' ').slice(0, 200) });
  result.planted = jobs.length;
  result.gaps = jobs.filter((j) => !j.tests.length).map(keep);
  const cost = (j) => j.tests.reduce((s, t) => s + tests.get(t).seconds, 0);
  const queue = jobs.filter((j) => j.tests.length).sort((a, b) => cost(a) - cost(b));
  /** Quick tests first, then those that caught others in the same file: most mistakes are noticed by the first few. */
  const caught = new Map();
  const order = (j) => { const c = caught.get(j.file) ?? {}, score = (t) => ((c[t] ?? 0) + 0.3) / tests.get(t).seconds; return j.tests.sort((a, b) => score(b) - score(a)); };
  const deadline = started + +opt.minutes * 60_000, total = queue.length;
  let finished = 0;
  const settled = (job, by) => {
    if (by === undefined) result.untried++;
    else if (by) { result.caught++; const c = caught.get(job.file) ?? {}; c[by] = (c[by] ?? 0) + 1; caught.set(job.file, c); }
    else { result.gaps.push(keep(job)); console.log(`Not noticed by ${job.tests.length} test files: ${job.file}:${job.line} ${job.was.slice(0, 100)} -> ${job.now.slice(0, 100)}`); }
    if (++finished % 50 === 0 || finished === total) console.log(`${finished} of ${total} settled, ${Math.round((Date.now() - started) / 60_000)} min`);
  };
  /** Runs `work` on each item of `list`, one at a time in each copy of the code. */
  const copies = Array.from({ length: Math.min(availableParallelism(), total) }, (_, i) => testRunner(copy(String(i)), sources, tests));
  const share = (list, work) => Promise.all(copies.map(async (run) => { for (let item; (item = list.shift());) await work(item, run); }));

  // First each mistake alone, against the tests likeliest to notice it, for about 20 seconds of them.
  const left = [];
  await share(queue, async (job, run) => {
    if (Date.now() > deadline) return settled(job, undefined);
    order(job);
    let n = 0;
    for (let s = 0; n < job.tests.length && (n < 3 || s < 20); n++) s += tests.get(job.tests[n]).seconds;
    const { by } = await run([job], job.tests.slice(0, n));
    if (by || n === job.tests.length) settled(job, by);
    else left.push({ ...job, rest: job.tests.slice(n) });
  });
  // Most of those left will pass everything, and page tests take minutes in all, so the rest of the tests see several planted at once.
  const groups = together(left, Math.max(1, Math.min(8, Math.ceil(left.length / copies.length))));
  if (left.length) console.log(`${left.length} got past the likeliest tests; the other tests see them in ${groups.length} groups.`);
  await share(groups, async (group, run) => {
    let list = [...new Set(group.flatMap((j) => j.rest))].sort((a, b) => tests.get(a).seconds - tests.get(b).seconds);
    while (group.length) {
      if (Date.now() > deadline) return group.forEach((j) => settled(j, undefined));
      const { by, at } = await run(group, list);
      if (!by) return group.forEach((j) => settled(j, null));
      // Which of them was it? The tests before this one passed with all of them planted.
      const innocent = [];
      for (const j of group) {
        const alone = at && (await run([j], [at])).by;
        if (alone) settled(j, alone); else innocent.push(j);
      }
      if (innocent.length === group.length) { // only together, so each has to be tried alone
        for (const j of group) settled(j, Date.now() > deadline ? undefined : (await run([j], j.rest)).by);
        return;
      }
      group = innocent;
      list = list.slice(list.indexOf(at) + 1);
    }
  });
  copies.forEach((run) => run.stop());
  result.planted -= result.untried;
  console.log(`Planted ${result.planted}: ${result.caught} noticed, ${result.gaps.length} not${result.untried ? `, ${result.untried} not tried` : ''}.`);
  done();
}

/** Starts a process that plants mistakes in its own copy of the code and runs tests there, and starts it anew if it hangs or stops. */
function testRunner(dir, sources, tests) {
  let child;
  const stop = () => { try { if (child) process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ } child = undefined; };
  process.on('exit', stop);
  /** What noticed (by: a test file, 'time' if it never ended, 'crash' if it broke the runner, or null) and during which test file (at). */
  const run = async (jobs, files) => {
    const planted = {};
    for (const j of [...jobs].sort((a, b) => b.start - a.start)) { const s = planted[j.file] ?? sources.get(j.file); planted[j.file] = s.slice(0, j.start) + j.text + s.slice(j.end); }
    const once = () => new Promise((settle) => {
      child ??= fork(fileURLToPath(import.meta.url), ['--runner'], { cwd: dir, detached: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
      let clock, at;
      const end = (by, broken) => { clearTimeout(clock); child?.removeAllListeners(); if (broken) stop(); settle({ by, at }); };
      child.on('message', (m) => {
        clearTimeout(clock);
        if (m.trying) { at = m.trying; clock = setTimeout(() => end('time', true), 60_000 + tests.get(at).seconds * 8000); }
        else if (m.error) { console.warn(`${jobs[0].file}:${jobs[0].line}: ${m.error}`); end('crash', true); }
        else end(m.noticed);
      });
      child.on('exit', () => end('crash', true));
      child.send({ planted, tests: files });
    });
    let result = await once();
    if (result.by === 'crash') result = await once(); // to tell a mistake that breaks the runner (by using up its memory) from a hiccup
    for (const f of Object.keys(planted)) writeFileSync(join(dir, f), sources.get(f)); // a stopped process leaves its mistakes behind
    return result;
  };
  return Object.assign(run, { stop });
}

/** A separate process, in its own copy of the code: plants what it is sent and runs the tests until one fails. */
async function runner() {
  const { createVitest } = await import('vitest/node');
  const root = process.cwd();
  const vitest = await createVitest('test', { root, watch: false, pool: 'forks', maxWorkers: 1, fileParallelism: false, reporters: [{}], bail: 1, coverage: { enabled: false } });
  process.on('message', async ({ planted, tests }) => {
    try {
      const real = {}, write = (files) => { for (const [f, text] of Object.entries(files)) { writeFileSync(join(root, f), text); vitest.invalidateFile(join(root, f)); } };
      for (const f in planted) real[f] = readFileSync(join(root, f), 'utf8');
      write(planted);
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
      write(real);
      process.send({ noticed });
    } catch (e) { process.send({ error: String(e?.stack ?? e) }); }
  });
}
