# IV Sieve

Build Pokémon GO search strings that select only Pokémon whose IVs cannot meet your PvP stat requirements, so you can transfer quickly without ever losing a keeper.

Unofficial fan tool. Not affiliated with Niantic, Scopely, Nintendo, Creatures, GAME FREAK or The Pokémon Company.

## How it works

1. For the target species, league cap and max level, compute every IV combination (of 4,096) whose stats at its best level meet the requirements. With Best Buddy on, an IV also counts if it qualifies one level higher.
2. Map keepers to the in-game appraisal grid (per-stat digits 0 to 4, optionally star ratings) and cover them with as few boxes as possible.
3. Write one OR-group of "outside this box" terms per box. The game's search is AND of OR-groups, so the string matches exactly the Pokémon outside every keeper box.
4. Split long strings by partitioning the IV space (adding a positive term to each piece), never by dropping groups, and keep each piece under the length limit (Android silently truncates pasted text at 5,000 characters).
5. Simulate the game's search over every keeper IV at every level (1 to 51) for every Pokédex number the string covers, and refuse to show a string that matches any keeper.

Strings scope by Pokédex number, so they work in every game language.

## Development

```
npm install
npm run dev        # local site
npm test           # unit and property tests (zero false negatives)
npm run data       # rebuild src/data/species.json from pvpoke
```

`node scripts/build-data.mjs --source=pokeminers` builds from PokeMiners' raw game master instead. Add or fix species by hand in `src/data/overrides.json`. The weekly GitHub Action refuses data that looks wrong (species disappearing, base stats jumping by more than 20%) and opens an issue instead.

## Credits

Species data and CP multipliers come from [pvpoke](https://github.com/pvpoke/pvpoke) (MIT License, © 2019 pvpoke).

## License

MIT. See LICENSE.
