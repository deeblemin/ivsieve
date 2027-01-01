# IV Sieve

Live at [ivsieve.com](https://ivsieve.com/).

Build Pokémon GO search strings that select only Pokémon whose IVs cannot meet your PvP stat requirements, so you can transfer quickly without ever losing a keeper.

To see how the keeper check works, or find your way around the code, start with [the guide to the code](docs/code-guide.md).

Unofficial fan tool. Not affiliated with Niantic, Scopely, Nintendo, Creatures, GAME FREAK or The Pokémon Company.

## How it works

1. For the target species, league cap and max level, compute every IV combination (of 4,096) whose stats at its best level meet the requirements. With Best Buddy on, an IV also counts if it qualifies one level higher.
2. Map keepers to the in-game appraisal grid (per-stat digits 0 to 4, optionally star ratings) and cover them with as few boxes as possible.
3. Write one OR-group of "outside this box" terms per box. The game's search is AND of OR-groups, so the string matches exactly the Pokémon outside every keeper box.
4. Split long strings by partitioning the IV space (adding a positive term to each piece), never by dropping groups, and keep each piece under the length limit (Android silently truncates pasted text at 5,000 characters, though not a longer search saved as a favorite on an iPad).
5. Simulate the game's search over every keeper IV at every level (1 to 51) for every Pokédex number and form the string covers, and refuse to show a string that matches any keeper. Each species, and each form a search can tell apart (by region, size, gender, costume or type), is judged by its own keepers.

**All species at once** works from [PvPoke's rankings](https://pvpoke.com/rankings/) instead of a list of species: about 900 species in six strings, with exceptions for the ones you treat differently. Species that keep much the same IVs share a string (`src/engine/many.ts`), and every string is tried against every IV of every species before it is shown.

Strings scope species by Pokédex number, but words such as shiny, lucky and attack are read in the game's own language. The Game language option translates them using the game's text files (`npm run terms` rebuilds `src/data/terms.json` from them, and species names in each language in `src/data/names/`, which the daily refresh also rebuilds), and asks the player to check each word in their game, one at a time, before showing translated strings (with an optional side-by-side count against English for a word that seems off).

## Development

```
npm install
npm run dev        # local site
npm test           # unit and property tests (zero false negatives)
npm run rankings   # rebuild src/data/rankings.json (PvP rankings from pvpoke, raid attackers from the game's own data)
npm run data       # rebuild src/data/species.json from pvpoke (evolutions and pumpkin size classes from the game's own data)
```

`node scripts/build-data.mjs --source=game` builds the stats from the game's own data too, should pvpoke stop. Where that data and the game's text are downloaded from is set in `scripts/game-sources.mjs`. Add or fix species by hand in `src/data/overrides.json`. The daily GitHub Action refuses data that looks wrong (species disappearing, base stats jumping by more than 20%) and opens an issue instead. When the data changes, it also runs `npm run sweep` (about 8 minutes): every species alone and every pair of related species, built and safety-checked. It also reviews the data for new forms the search can't tell apart, or forms missing size classes. Anything it finds opens an issue, without holding back the update.

Once a month, from the 10th, the same run takes new rankings. Limited cups change more often, so a new one is taken the day after PvPoke lists it. If they look wrong it opens an issue, and the site keeps the ones it has.

The same daily run compares the search words in the game's text with those the site uses, in every language, and looks for search words new to the game. It opens an issue for what it finds and changes nothing: a word has to be tried in the game first.

After each release, the `live` job in `.github/workflows/ci.yml` waits until [ivsieve.com](https://ivsieve.com/) serves the files built from that commit, then opens it in a browser, builds a string and copies it. If that fails it opens an issue, and closes it once a later check passes. The check never loads the visit counter, so it isn't counted as a visit.

On the 1st of each month, `.github/workflows/plant-mistakes.yml` plants small mistakes, one at a time, in code written or changed since the last run, and opens an issue listing those no test noticed. Code that only moved to another file is not new. To try it on your own changes: `node scripts/plant.mjs --since=main`.

Shared links and saved setups carry a settings version so they keep working after updates. Before changing any setting, its default or what it means, read [docs/compatibility.md](docs/compatibility.md): `test/unit/compat.test.ts` fails until the change is versioned.

## Credits

Species data, CP multipliers and PvP rankings come from [pvpoke](https://github.com/pvpoke/pvpoke) (MIT License, © 2019 pvpoke). Evolutions, and search words and species names for other game languages, come from the game's data files as published in [alexelgt/game_masters](https://github.com/alexelgt/game_masters) and [sora10pls/holoholo-text](https://github.com/sora10pls/holoholo-text) (until December 2026, by [PokeMiners](https://github.com/PokeMiners)).

## License

MIT. See LICENSE.
