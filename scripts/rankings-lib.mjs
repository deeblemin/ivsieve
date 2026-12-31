// Pure helpers for scripts/build-rankings.mjs: what "All species" keeps by default, from pvpoke's rankings and the game's own data.

const MEGA_ID = /_(mega|mega_x|mega_y|primal)$/;
const LEAGUE_OF = { 500: 'little', 1500: 'great', 2500: 'ultra', 10000: 'master' };
/** The open leagues, and pvpoke's file for each. Little Cup is one for Pokémon that haven't evolved. */
export const OPEN = [['great', 'all', 1500], ['ultra', 'all', 2500], ['master', 'all', 10000], ['little', 'little', 500]];
/** Species kept from each limited cup: past that, a cup's ranking says little. */
export const CUP_SPECIES = 50;
/** Lists pvpoke has that aren't a cup to tick: the open and Mega leagues (above), one that players fill in, and one that repeats Great League. */
const NOT_CUPS = new Set(['all', 'mega', 'little', 'custom', 'championshipseries']);

/**
 * One of pvpoke's rankings as [id, score] rows, best first: whole scores, rounded down so that "75 or more" still means that. A
 * Shadow Pokémon counts as its species, at the better of their two places: a search by IVs doesn't tell them apart. known: ids the site has.
 */
export function rows(ranking, known, megas = false) {
  const seen = new Map();
  ranking.forEach((r, i) => {
    const id = r.speciesId.replace(/_shadow$/, '');
    if (!known.has(id) || MEGA_ID.test(id) !== megas || seen.has(id)) return;
    seen.set(id, megas ? [id, Math.floor(r.score), i + 1] : [id, Math.floor(r.score)]);
  });
  return [...seen.values()];
}

/** The limited cups pvpoke offers now: [{ id, name, league, cp }]. */
export const cupsIn = (formats) => formats
  .filter((f) => f.showFormat && !f.hideRankings && !NOT_CUPS.has(f.cup) && LEAGUE_OF[f.cp])
  .map((f) => ({ id: `${f.cup}-${f.cp}`, name: f.title.replace(/\s+/g, ' ').trim().slice(0, 60), league: LEAGUE_OF[f.cp], file: [f.cup, f.cp] }));

/**
 * Cups as saved: those taken now, then those there were, with the ranking they had last. A player who ticked one still has it. One that is
 * no longer offered has ended. offered: the ids pvpoke offers, in its order; one of those that wasn't taken stays as it was.
 */
export function mergeCups(taken, before = [], offered = taken.map((c) => c.id)) {
  const ids = new Set(taken.map((c) => c.id)), at = (c) => { const i = c.ended ? -1 : offered.indexOf(c.id); return i < 0 ? offered.length : i; };
  return [...taken, ...before.filter((c) => !ids.has(c.id)).map((c) => (offered.includes(c.id) ? c : { ...c, ended: true }))].sort((a, b) => at(a) - at(b));
}

/* ---------- raid attackers ---------- */
/** Attackers this share of the best of their type, or better, count. */
export const RAID_SHARE = 0.8;
export const RAID_MOST = 15, RAID_MEGAS = 5;
const TYPE = (t) => (t ?? '').replace('POKEMON_TYPE_', '').toLowerCase();
const LEVEL_40 = 0.7903;

/** What one attacker does with its best two moves of each type: damage per second first, how long it lasts second, as players rank them. */
function attacks({ base, types }, fast, charged) {
  const A = (base.atk + 15) * LEVEL_40, D = (base.def + 15) * LEVEL_40, H = (base.hp + 15) * LEVEL_40;
  const best = {};
  for (const f of fast) for (const c of charged) {
    const against = c.type; // a boss weak to the charged attack's type
    const damage = (m) => 0.5 * m.power * A / 160 * (types.includes(m.type) ? 1.2 : 1) * (m.type === against ? 1.6 : 1) + 0.5;
    const times = -c.energy / f.energy * (c.energy === -100 ? 1.12 : 1); // a full bar is reached with energy to spare, which is lost
    const dps = (times * damage(f) + damage(c)) / (times * f.seconds + c.seconds);
    const lasts = dps * H * D / 900;
    best[against] = Math.max(best[against] ?? 0, dps ** 0.775 * lasts ** 0.225);
  }
  return best;
}

/**
 * The best raid attackers of each type but Normal (which nothing is weak to), as Pokédex numbers, best first. Legendary, Mythical and
 * Ultra Beast ones are left out: they are kept anyway, and would take the places of ones players catch by the dozen.
 */
export function raidAttackers(gm, { released, special }) {
  const moves = new Map();
  for (const t of gm) {
    const m = t.data?.moveSettings;
    if (!m) continue;
    const move = { type: TYPE(m.pokemonType), power: m.power ?? 0, energy: m.energyDelta ?? 0, seconds: (m.durationMs ?? 0) / 1000 };
    moves.set(String(m.movementId), move);
    const n = /^V0*(\d+)_/.exec(t.templateId ?? '');
    if (n) moves.set(n[1], move);
  }
  const found = [];
  for (const t of gm) {
    const s = t.data?.pokemonSettings, m = /^V(\d{4})_POKEMON_(.*)$/.exec(t.templateId ?? '');
    if (!s?.stats?.baseAttack || !m || /_(NORMAL|SHADOW|PURIFIED)$/.test(m[2]) || /ZEN/.test(m[2])) continue; // a Zen Mode is only taken on in battle
    const dex = +m[1];
    if (!released.has(dex) || special.has(dex)) continue;
    const pick = (ids, ok) => (ids ?? []).map((id) => moves.get(String(id))).filter((x) => x && ok(x));
    const fast = [...pick(s.quickMoves, (x) => x.energy > 0), ...pick(s.eliteQuickMove, (x) => x.energy > 0)];
    const charged = [...pick(s.cinematicMoves, (x) => x.energy < 0 && x.power), ...pick(s.eliteCinematicMove, (x) => x.energy < 0 && x.power)];
    const add = (stats, types, mega) => {
      const base = { atk: stats.baseAttack, def: stats.baseDefense, hp: stats.baseStamina };
      for (const [type, score] of Object.entries(attacks({ base, types: types.filter(Boolean) }, fast, charged))) found.push({ type, dex, mega, score });
    };
    add(s.stats, [TYPE(s.type), TYPE(s.type2)], false);
    for (const e of s.tempEvoOverrides ?? []) if (e.stats?.baseAttack) add(e.stats, [TYPE(e.typeOverride1), TYPE(e.typeOverride2)], true);
  }
  const lists = (mega, most) => Object.fromEntries([...new Set(found.map((x) => x.type))].filter((t) => t && t !== 'normal').sort().map((type) => {
    const of = found.filter((x) => x.type === type && x.mega === mega).sort((a, b) => b.score - a.score || a.dex - b.dex);
    const best = [...new Map([...of].reverse().map((x) => [x.dex, x])).values()].sort((a, b) => b.score - a.score || a.dex - b.dex);
    return [type, best.filter((x) => mega || x.score >= RAID_SHARE * best[0].score).slice(0, most).map((x) => x.dex)];
  }));
  return { types: lists(false, RAID_MOST), megas: lists(true, RAID_MEGAS) };
}

/** Legendary, Mythical and Ultra Beast numbers, from pvpoke's tags. */
export const SPECIAL = ['legendary', 'mythical', 'ultrabeast'];
export const specialIn = (pokemon) => Object.fromEntries(SPECIAL.map((tag) => [tag, [...new Set(pokemon.filter((p) => p.tags?.includes(tag)).map((p) => p.dex))].sort((a, b) => a - b)]));

/** The numbers in the data that no ranking has, nor anything they evolve into, such as Ditto. Named one by one, so that a species which is
 * newer than these rankings, and than the raid attackers beside them, is told apart from them. */
export function unrankedIn(species, { open, mega }) {
  const ids = new Set([...Object.values(open), ...Object.values(mega)].flatMap((l) => l.map((r) => r[0])));
  const ranked = new Set(species.filter((s) => ids.has(s.id)).map((s) => s.dex));
  for (const d of ranked) for (const s of species) if (s.dex === d && s.from) ranked.add(s.from); // grows while it is read
  return [...new Set(species.map((s) => s.dex))].filter((d) => !ranked.has(d)).sort((a, b) => a - b);
}

/** What looks wrong in new rankings, compared with the ones before: said, and nothing is written. */
export function rankingProblems(data, before = null) {
  const out = [], share = (a, b) => a.filter((x) => b.has(x)).length / Math.max(1, a.length);
  const least = { great: 700, ultra: 500, master: 250, little: 80 };
  for (const [league, min] of Object.entries(least)) {
    const list = data.open[league] ?? [];
    if (list.length < min) out.push(`${league}: only ${list.length} species, fewer than ${min}`);
    if (list.some((r, i) => i && r[1] > list[i - 1][1] + 1)) out.push(`${league}: not in order of score`);
    if (list.length && (list[0][1] < 85 || list[0][1] > 100)) out.push(`${league}: the best scores ${list[0][1]}, where 85 to 100 is usual`);
    const was = before?.open[league];
    if (was) {
      const gone = was.length - was.filter((r) => list.some((x) => x[0] === r[0])).length;
      if (gone > was.length * 0.05) out.push(`${league}: ${gone} species from last time are missing`);
      const top = share(was.slice(0, 100).map((r) => r[0]), new Set(list.slice(0, 100).map((r) => r[0])));
      if (top < 0.6) out.push(`${league}: only ${Math.round(top * 100)}% of last time's top 100 are still in it`);
    }
  }
  for (const league of ['great', 'ultra', 'master']) if ((data.mega[league] ?? []).length < 40) out.push(`Mega ${league}: only ${(data.mega[league] ?? []).length} species`);
  for (const [tag, min] of [['legendary', 60], ['mythical', 15], ['ultrabeast', 8]]) if (data.special[tag].length < min) out.push(`${tag}: only ${data.special[tag].length} species`);
  if (data.unranked.length > 30) out.push(`${data.unranked.length} species that no ranking has, where fewer than 10 is usual`);
  if (Object.keys(data.raid.types).length !== 17) out.push(`raid attackers: ${Object.keys(data.raid.types).length} types, not 17`);
  for (const [type, list] of Object.entries(data.raid.types)) if (list.length < 3) out.push(`raid attackers: only ${list.length} for ${type}`);
  if (before) {
    const was = [...new Set(Object.values(before.raid.types).flat())], now = new Set(Object.values(data.raid.types).flat());
    if (share(was, now) < 0.7) out.push(`raid attackers: only ${Math.round(share(was, now) * 100)}% of last time's are still among them`);
  }
  return out;
}

/** Days a number has to be here without a ranking before it counts as one that is never ranked. */
export const WAIT_DAYS = 30;
/**
 * Splits the numbers no ranking has. Those known as unranked before stay so. One that is new may just not be ranked yet, and nothing is known of
 * it: it waits, with the day it was first seen, and until then no string selects it.
 */
export function waitingIn(unranked, before, today) {
  if (!before) return { unranked };
  const known = new Set(before.unranked), since = (d) => before.waiting?.[d] ?? today;
  const waits = (d) => !known.has(d) && (Date.parse(today) - Date.parse(since(d))) / 86400e3 < WAIT_DAYS;
  const waiting = unranked.filter(waits).map((d) => [d, since(d)]);
  return { unranked: unranked.filter((d) => !waits(d)), ...(waiting.length ? { waiting: Object.fromEntries(waiting) } : {}) };
}

/** Whether these say the same but for the days they were read. The day in the file is the one something last changed, so most nights write nothing. */
export function sameRankings(a, b) {
  const plain = (x) => JSON.stringify(x, (k, v) => (k === 'date' ? undefined : v));
  return !!a && !!b && plain(a) === plain(b);
}

/** One line per list, so a refresh can be read as a diff. */
export function serializeRankings(data) {
  const line = (v) => JSON.stringify(v);
  const block = (o) => `{\n${Object.entries(o).map(([k, v]) => `  ${line(k)}: ${line(v)}`).join(',\n')}\n }`;
  return `{\n ${Object.entries(data).map(([k, v]) => `${line(k)}: ${v && typeof v === 'object' && !Array.isArray(v) ? block(v) : Array.isArray(v) ? `[\n${v.map((x) => `  ${line(x)}`).join(',\n')}\n ]` : line(v)}`).join(',\n ')}\n}\n`;
}

/* ---------- packing, for the page ---------- */
/** Species as places in the species table, and scores as steps down from the one before: about a third of the size. */
export function packRankings(data, ids) {
  const at = new Map(ids.map((id, i) => [id, i]));
  const pack = (list) => { let last = 100; const kept = list.filter((r) => at.has(r[0])); return [kept.map((r) => at.get(r[0])), kept.map((r) => { const step = last - r[1]; last = r[1]; return step; }), ...(kept[0]?.length > 2 ? [kept.map((r) => r[2])] : [])]; };
  const each = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, pack(v)]));
  const { waiting, ...page } = data; // the page only needs to know that nothing is known of those
  return { ...page, open: each(data.open), mega: each(data.mega), cups: data.cups.map((c) => ({ ...c, species: c.species.filter((id) => at.has(id)).map((id) => at.get(id)) })) };
}
