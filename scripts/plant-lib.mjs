// Planted mistakes: small changes to the code, one at a time, to see whether the tests notice (scripts/plant.mjs runs them).
// This file finds the mistakes to plant, tells which are in new code, and writes the report.
import { parseSync } from 'vite';

/** The code to plant mistakes in: everything the page runs, and what builds its data. This tool leaves itself out. */
export const inScope = (path) => (/^src\/.+\.ts$/.test(path) && !path.endsWith('.d.ts')) || (/^scripts\/([\w-]+-lib|pack-species)\.mjs$/.test(path) && path !== 'scripts/plant-lib.mjs');

const SWAP = {
  '<': '<=', '<=': '<', '>': '>=', '>=': '>', '===': '!==', '!==': '===', '&&': '||', '||': '&&',
  '+': '-', '-': '+', '*': '/', '/': '*', '%': '*', '+=': '-=', '-=': '+=', '&=': '|=',
};
const METHOD = { some: 'every', every: 'some', min: 'max', max: 'min', floor: 'ceil', ceil: 'floor', round: 'floor', startsWith: 'endsWith', endsWith: 'startsWith', indexOf: 'lastIndexOf', find: 'findLast' };
const REMOVE = new Set(['sort', 'reverse', 'slice', 'filter', 'trim', 'toLowerCase', 'normalize', 'toFixed']);
/** Mistakes that are often harmless even when no test notices: the report folds them away below the others. */
const SMALL = new Set(['number', 'text', 'boundary', 'pattern', 'tidying']);
const TYPE_WRAPPERS = new Set(['TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'TSInstantiationExpression']);
const squash = (s) => s.replace(/\s+/g, ' ').trim();

/**
 * Every mistake that can be planted in a file, in the order of the code. Each has:
 * start, end, text: what to replace with what; kind; line; was: the code around it, for the report;
 * site: where the nearest statement or function body starts (a test reaches the mistake by reaching that);
 * keys: names for it that don't change when the code moves to another file or line (see newOnes).
 */
export function mistakes(file, src) {
  const { program, errors } = parseSync(file, src);
  if (errors.length) throw new Error(`${file}: ${errors[0].message}`);
  const lineStarts = [0, ...[...src.matchAll(/\n/g)].map((m) => m.index + 1)];
  const lineOf = (pos) => { let a = 0, b = lineStarts.length; while (b - a > 1) { const m = (a + b) >> 1; if (lineStarts[m] <= pos) a = m; else b = m; } return a + 1; };
  const found = [], sites = new Map();
  const T = (n) => src.slice(n.start, n.end);
  const isBlock = (n) => n && (n.type === 'BlockStatement' || n.type === 'Program' || n.type === 'StaticBlock');
  const isBareArrow = (n) => n?.type === 'ArrowFunctionExpression' && n.body.type !== 'BlockStatement';

  /** Climbs from a node (last of `path`) to what identifies it, what records that it ran, and the function it is in. */
  const place = (path) => {
    let context, site, fn = '';
    for (let i = path.length - 1; i > 0; i--) {
      const n = path[i], up = path[i - 1];
      // Never a whole function or block, or any edit inside it would make all of its code new.
      if (!context && (/Statement$/.test(up.type) || isBlock(up) || (isBareArrow(up) && up.body === n)
        || up.type === 'SwitchCase')) context = n;
      else if (!context && ((up.type === 'VariableDeclarator' && up.init === n) || (up.type === 'Property' && up.value === n))) context = up; // with its name
      if (!site && (isBlock(up) || (isBareArrow(up) && up.body === n))) site = { start: n.start, end: n.end, body: !isBlock(up) };
      if (!fn && /Function/.test(n.type)) fn = n.id?.name ?? (up.type === 'VariableDeclarator' ? up.id.name : (up.key?.name ?? '')) ?? '';
    }
    return { context: context ?? path[1], site: site ?? { start: path[1].start, end: path[1].end, body: false }, fn: fn ?? '' };
  };
  const add = (path, kind, start, end, text) => {
    if (src.slice(start, end) === text) return;
    const { context: c, site, fn } = place(path);
    if (!sites.has(site.start + ':' + site.end)) sites.set(site.start + ':' + site.end, site);
    const around = `${squash(src.slice(c.start, start))}⟦${squash(src.slice(start, end))}→${squash(text)}⟧${squash(src.slice(end, c.end))}`;
    const keys = [`${fn}|${around}`];
    if (squash(T(c)).length >= 30) keys.push(around); // long enough to know again anywhere, even in another function
    const own = path.at(-1);
    found.push({ file, start, end, text, kind, line: lineOf(start), was: squash(T(own)), now: squash(src.slice(own.start, start) + text + src.slice(end, own.end)), site: `${site.start}:${site.end}`, siteLine: lineOf(site.start), keys });
  };
  /** Text only a developer reads: errors, console output, and the data build's warnings. */
  const forDevelopers = (path) => path.some((n) => n.type === 'ThrowStatement' || (n.type === 'CallExpression' && /^(warnings|problems|report|console|log)\b/.test(T(n.callee))));
  const isText = (n) => n.type === 'Literal' && typeof n.value === 'string';

  const visit = (n, parents) => {
    const path = [...parents, n], up = parents.at(-1), put = (kind, text, on = n) => add([...path, ...(on === n ? [] : [on])], kind, on.start, on.end, text);
    if ((n.type.startsWith('TS') && !TYPE_WRAPPERS.has(n.type)) || n.type === 'ImportDeclaration' || n.type === 'ThrowStatement') return;
    if (n.type === 'BinaryExpression' || n.type === 'LogicalExpression' || n.type === 'AssignmentExpression') {
      const to = SWAP[n.operator], at = src.indexOf(n.operator, n.left.end);
      if (to && !(n.operator === '+' && (isText(n.left) || isText(n.right) || n.right.type === 'TemplateLiteral' || n.left.type === 'TemplateLiteral')))
        add(path, /^[<>]=?$/.test(n.operator) ? 'boundary' : 'operator', at, at + n.operator.length, to);
      if (n.type === 'LogicalExpression') {
        const fallback = n.operator === '??';
        put(fallback ? 'fallback' : 'condition', T(n.left));
        put(fallback ? 'fallback' : 'condition', T(n.right));
      }
    }
    if (n.type === 'IfStatement' || n.type === 'ConditionalExpression') { put('condition', 'true', n.test); put('condition', 'false', n.test); }
    if (n.type === 'UnaryExpression' && n.operator === '!') put('condition', `!!${T(n.argument)}`);
    if (n.type === 'Literal' && !(up.type === 'Property' && up.key === n && !up.computed)) {
      if (typeof n.value === 'number' && !(file.endsWith('cpm.ts') && !Number.isInteger(n.value))) put('number', String(!Number.isInteger(n.value) ? n.value * 10 : n.value < 1000 ? n.value + 1 : n.value * 2)); // one more millisecond says nothing
      if (typeof n.value === 'boolean') put('switch', String(!n.value));
      if (isText(n) && n.value && !/ .* /.test(n.value) && !forDevelopers(path) && up.type !== 'ExpressionStatement') put('text', "''"); // sentences are wording, not logic
      if (n.regex) {
        const { pattern: p, flags } = n.regex;
        if (p.startsWith('^')) put('pattern', `/${p.slice(1) || '(?:)'}/${flags}`);
        if (/(^|[^\\])\$$/.test(p)) put('pattern', `/${p.slice(0, -1) || '(?:)'}/${flags}`);
      }
    }
    if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && !n.callee.computed && !forDevelopers(path)) {
      const { object, property } = n.callee, name = property.name;
      if (Object.hasOwn(METHOD, name)) add(path, 'method', property.start, property.end, METHOD[name]);
      if (REMOVE.has(name) && !(name === 'slice' && !n.arguments.length)) put(/^(filter|sort|reverse|slice)$/.test(name) ? 'step left out' : 'tidying', T(object));
    }
    if (n.type === 'SpreadElement') { if (up.type === 'ArrayExpression') put('step left out', '...[]'); if (up.type === 'ObjectExpression') put('step left out', '...{}'); }
    if (n.type === 'ExpressionStatement' && up.type !== 'Program' && !forDevelopers([...path, n.expression])) put('step left out', ';');
    if (/^(Continue|Break|Return)Statement$/.test(n.type) && !(n.type === 'ReturnStatement' && isBlock(up))) put('step left out', ';');
    for (const [k, v] of Object.entries(n)) {
      if (k === 'typeAnnotation' || k === 'returnType' || k === 'typeParameters' || k === 'typeArguments') continue;
      for (const c of Array.isArray(v) ? v : [v]) if (c && typeof c === 'object' && typeof c.type === 'string' && typeof c.start === 'number') visit(c, path);
    }
  };
  visit(program, []);
  return { found, sites: [...sites.values()] };
}

/** The mistakes that could not have been planted in the old code, so are in code written or changed since. Moving code doesn't make it new. */
export function newOnes(now, old) {
  const known = new Set(old.flatMap((m) => m.keys));
  return now.filter((m) => !m.keys.some((k) => known.has(k)));
}

/** The file with a note taken each time one of the given sites runs: `globalThis.__ran` gets its number, from `idOf`. */
export function recording(src, sites, idOf) {
  const parts = sites.flatMap((s) => {
    const note = `globalThis.__ran?.(${Number(idOf(s))})`;
    // At one position, what closes goes before what opens, and an outer site opens before one inside it.
    return s.body ? [[s.start, 1, -s.end, `(${note},`], [s.end, 0, s.start, ')']] : [[s.start, 1, -s.end, `;${note};`]];
  }).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  let out = '', at = 0;
  for (const [pos, , , text] of parts) { out += src.slice(at, pos) + text; at = pos; }
  return out + src.slice(at);
}

/** Groups of up to `size` mistakes that can be planted at the same time: none touches another in its group. */
export function together(list, size) {
  const groups = [];
  const clash = (a, b) => a.file === b.file && a.start <= b.end && b.start <= a.end;
  for (const m of list) {
    const g = groups.find((g) => g.length < size && !g.some((o) => clash(o, m)));
    if (g) g.push(m); else groups.push([m]);
  }
  return groups;
}

const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
/** Code in a line of Markdown, whatever backticks it has. */
const code = (s) => { const fence = '`'.repeat(Math.max(0, ...[...s.matchAll(/`+/g)].map((m) => m[0].length)) + 1); return fence.length > 1 ? `${fence} ${s} ${fence}` : `\`${s}\``; };

/** The issue's text, from what each machine found: the issue itself, then comments on it if that is too long. None when there is nothing to report. `link` gives a line's address. */
export function report(results, link = (file, line) => `${file}:${line}`) {
  const gaps = results.flatMap((r) => r.gaps).sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.start - b.start));
  const sum = (k) => results.reduce((t, r) => t + r[k], 0);
  const untried = sum('untried');
  if (!gaps.length && !untried) return [];
  const byFile = (list, row) => [...Map.groupBy(list, (g) => g.file)].map(([f, l]) => `**${f}**\n${l.map(row).join('\n')}`).join('\n\n');
  const at = (g, line = g.line) => `[line ${line}](${link(g.file, line)})`;
  /** One line for each piece of code, with everything it was changed to. */
  const rows = (list) => byFile([...Map.groupBy(list, (g) => `${g.file}:${g.line}:${g.was}`).values()].map((same) => ({ ...same[0], same })), (g) => `- ${at(g)}: ${code(cut(g.was, 140))} became ${g.same.map((m) => code(cut(m.now, 140))).join(' or ')}`);
  const unreached = [...new Map(gaps.filter((g) => !g.tests).map((g) => [`${g.file}:${g.site}`, g])).values()];
  const missed = gaps.filter((g) => g.tests), big = missed.filter((g) => !SMALL.has(g.kind)), small = missed.filter((g) => SMALL.has(g.kind));
  const out = [`${sum('planted')} small mistakes were planted, one at a time, in code written or changed since ${results[0].since.slice(0, 7)}. The tests noticed ${sum('caught')} of them.${untried ? ` **${untried} more were not tried, because time ran out**, and later runs leave them out too. Start the workflow by hand with \`since\` set to ${results[0].since} and more machines to try them.` : ''} The site itself is unchanged, and nothing here is a known bug: these are places where a later mistake could go unnoticed.`];
  if (unreached.length) out.push(`### Code no test runs (${unreached.length})\n\n${byFile(unreached, (g) => `- ${at(g, g.siteLine)}: ${code(cut(g.siteText, 140))}`)}`);
  if (big.length) out.push(`### Mistakes no test noticed (${big.length})\n\n${rows(big)}`);
  if (small.length) out.push(`<details><summary>Smaller ones: limits, numbers, short texts and patterns (${small.length})</summary>\n\n${rows(small)}\n\n</details>`);
  out.push('Some are harmless: the change makes no difference a player could notice. Add a test for each that would matter, then close this issue. They are not reported again unless that code changes. The browser tests (`e2e/`) were not run, so code only they cover is listed too.');
  return inParts(out.join('\n\n'));
}
/** GitHub refuses an issue or comment of more than 65,536 characters. Whole lines only, and the folded part closed and opened again. */
function inParts(text, most = 59000) {
  const parts = [];
  while (text.length > most) {
    const cut = text.slice(0, text.lastIndexOf('\n', most)), folded = cut.lastIndexOf('<details>') > cut.lastIndexOf('</details>');
    parts.push(`${cut}${folded ? '\n\n</details>' : ''}\n\nThe list goes on in the next comment.`);
    text = `${folded ? '<details><summary>More of the smaller ones</summary>\n\n' : ''}${text.slice(cut.length + 1)}`;
  }
  return [...parts, text];
}

