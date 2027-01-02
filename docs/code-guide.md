# A guide to the code

Two kinds of reader come here: players who want to see for themselves how IV Sieve avoids transferring a keeper, and
people who want to change something. The first section is for both. The rest is mostly for the second.

IV Sieve is a web page with no server code. Everything, including the keeper check, runs in your browser.

## How the keeper check works

If you read only one thing, read `keeperCheck` in [`src/engine/verify.ts`](../src/engine/verify.ts). It takes the
finished strings and the IVs you keep, and tries every keeper against every string:

- in every species and form the strings cover;
- at every level from 1 to 51, half levels included, for as long as it is under its league's CP cap. If you say your
  catches were never powered up, only the levels catches can arrive at are tried;
- with either value, where the game's rounding could show one CP or HP or the next.

It also checks that forms you didn't ask to sort are never selected. If a string has no CP or HP terms, one level is enough,
because nothing else in it that the check relies on changes with level.

Setups for all species have a check of their own, `selectsKept` in [`src/app/all/job.ts`](../src/app/all/job.ts), as they are built another way: every
string against all 4,096 IVs of every Pokédex number, those it isn't for included, with that same copy of the search. Their strings have no CP or HP terms,
so one level is enough. If any would select a keeper, none are shown.

For species you pick: if any string would select a keeper, that set of strings is dropped and the next best is checked. If none passes, `show` in
[`src/app/results.ts`](../src/app/results.ts) says so and shows no strings.

To decide what a string selects, the check uses [`src/engine/simulate.ts`](../src/engine/simulate.ts), a small copy of the game's
search bar. Comments there note which rules were confirmed by trying them in the game. A search term it doesn't know, or a
blank one, is an error, never a guess.

### What the check can't promise

- **It is only as right as that copy of the search.** If a game update changes how searches work, the check won't know. A daily
  comparison with the game's own text does point out search words that changed or are new.
- **It tests ordinary Pokémon.** Shiny, lucky, favorite and the rest are kept by terms such as `!shiny`, added to every
  string while that protection is on. Tests cover those terms; the check on the page doesn't.
- **It can't see your tags.** A tag in the game with the same name as a search word breaks that word: with a tag named “shadow”,
  `!shadow` may leave no Shadow out, even if nothing has the tag. Tags named “special”, “fairy” or “183” break `!@special`,
  `!@3fairy` and `!183` the same way, and “4*” breaks `!4*`, which “3 stars or better” adds. With a tag named “183” the strings
  can select even the Marill you keep for PvP. No string can work around it, so the first time you copy, the page lists the
  names in your strings and asks about your tags (`tagNamesHtml` in `src/app/beforeCopying.ts`). “Which tag names should
  I avoid?”, among the questions, lists every name that could break any string of this site, whatever your settings
  (`everyTagRisk`). The search beside each list finds Pokémon with such a tag, and with longer names that start the same way, which do no harm. It misses a tag no
  Pokémon has, so the page says to look for those in the game's list.
- **It reads the strings in English**, before they are written in your game's language. That is why the page asks you to
  check the words in your game first (or, where others have checked a language, lets you skip that).
- **For all species, “keeper” means what the rules say.** They go by PvPoke's rankings of a certain day, which the page names. A species ranked low today may be
  good after the next move update. That is why some of the best IVs also stay for every species that can come near a league's CP cap (`generalRules` in
  `src/app/all/wants.ts` says how often one rose). It won't keep them all.
- **It shares code with the part that builds the strings**, such as the CP formula. So the tests also judge strings with
  [`test/integration/second-opinion.ts`](../test/integration/second-opinion.ts), written separately from the game's rules. It
  shares only the data files with the site. New species data is released only after that check has passed strings for every
  species, and every related pair, in a few common setups. It hasn't seen the strings for your own mix of species and limits.

## How to read a string

Every string has the same parts, joined by `&` (and). A comma means "or". These are from the example setup, the top 100
Azumarill for Great League:

| Part | Means |
| --- | --- |
| `183,184,298` | Only Marill, Azumarill and Azurill. |
| `!184,2-4attack,0-3defense,0-3hp,0*,1*,3*,4*` | If it's an Azumarill, it doesn't have 0 to 5 attack, 15 defense and 15 HP. |
| `!shiny` | Not shiny. The protections come last, each with its own terms. |

The middle part repeats, once for each group of keepers. The game's appraisal shows each stat as one of five steps (0, 1-5, 6-10,
11-14 or 15) and the total as stars, so keepers are gathered into "boxes" of neighboring steps, and each part says "outside this
box". A Pokémon is selected only if it is outside all of them. The box above is there for the keepers 0/15/15, 1/15/15 and
2/15/15. Attack 1 to 5 is a single step, so 3/15/15 to 5/15/15 stay too, for you to check by hand. Added terms such as `cp63-80`
let some boxes select more: they are values no keeper in that box can have.

## From a tap to a string

1. [`src/main.ts`](../src/main.ts) hears nearly every tap and keystroke, changes the settings, and calls `refresh`, which redraws the page, saves,
   and starts a build.
2. `compute` in [`src/app/build.ts`](../src/app/build.ts) stops if something needs an answer first, such as a field it can't
   read or a word not checked yet.
3. `plan` in [`src/app/plan.ts`](../src/app/plan.ts) turns the settings into a list of keeper IVs for each species.
4. [`src/app/pool.ts`](../src/app/pool.ts) shares the work among background workers. They build the strings in a few different ways
   (`buildTransfer` in [`src/engine/build.ts`](../src/engine/build.ts)), and
   [`src/app/strategy.ts`](../src/app/strategy.ts) picks the best: by default the fewest pastes, then the fewest left to check by hand.
5. The best goes through the keeper check above.
6. [`src/app/results.ts`](../src/app/results.ts) writes the strings in the game's language and shows them.

[`src/app/optimize.ts`](../src/app/optimize.ts) has steps 4 and 5 in one short function, `optimize`. It is the easiest place to follow
them, and what the page runs if the browser can't use background workers.

## All species at once

A setup of this kind has `state.all` (the rules), and its cards are exceptions to them. A first visit starts with one (`firstForAll` in `src/app/state.ts`); the example of picked species is one tap away, and neither is saved until it is changed. [`src/main.ts`](../src/main.ts) and the rest of the page reach what is
special about it through `forAll` in `src/app/kind.ts`: all of it is in `src/app/all/`, and loads the first time such a setup opens.

1. `asksOf` in [`src/app/all/wants.ts`](../src/app/all/wants.ts) turns the rules, exceptions and rankings into what each species keeps. An exception takes the place of the rule for its
   league. A Mega's rules go by its own stats, not by those of the form it is stored as. A species that no ranking has counts as a top one in each league where it has the CP. A number too new to have a ranking (for its first 30 days), or that is Legendary, Mythical or an Ultra Beast, is left out of the strings altogether. An exception for a Legendary one or the like puts it in, and its card warns of that.
2. `solveAll` in [`src/app/all/solve.ts`](../src/app/all/solve.ts) has the workers find those IVs, build the strings and check them.
3. [`src/engine/many.ts`](../src/engine/many.ts) builds them. Species that keep much the same IVs share a paste: it leaves out the boxes any of them needs, then a few boxes for one
   number alone (`!183,…`). Forms without a Mega are let past the term for Mega Evolved ones (`!26,alola,mega0`). Unlike in a setup for picked species, `!xxl` keeps Super Size Pumpkaboo.

[`src/app/all/view.ts`](../src/app/all/view.ts) draws it. A species can be looked up in two places. “See what's kept for a species”, beside the exceptions, is for setting the rules: it goes by `asksOf` alone, so it answers before there are strings (only “no room in a paste” comes from the last ones built). The one under “After you transfer” is for going through what stayed: it goes by the strings on screen, and checks IVs. Its search for what stayed is the pastes without their IVs: the same numbers, age and protections. The rankings and raid attackers are in `src/data/rankings.json`, built by `scripts/build-rankings.mjs`.

## Where things are

| Folder | What it holds |
| --- | --- |
| `src/engine/` | The rules: stats, keepers, building strings, checking them. Knows nothing of the page. |
| `src/data/` | Species, names and search words. The JSON files are built by `scripts/`, except `overrides.json`, which is for fixes by hand. |
| `src/app/` | The page, one file per part of it. `src/app/all/` has what only a setup for all species needs. |
| `src/main.ts` | Starts the page, and answers taps, typing and changes made in another tab. |
| `scripts/` | Rebuild the data, check the size, speed and live site, and plant mistakes to see whether the tests notice. |
| `test/`, `e2e/`, `e2e-looks/`, `e2e-live/` | Tests: see below. |

Every file in `src/` says near its top what it is for. The ones to know first in `src/app/`:

- **Settings:** `state.ts` defines them, and reads and writes links. `session.ts` holds the ones on screen and saves them.
  `setups.ts` and `setupStore.ts` keep the named setups.
- **Species cards:** `cardView.ts` draws them, `cardText.ts` and `cardNotes.ts` write what they say, and `speciesBox.ts` is the name search.
- **Options:** `options.ts` draws Which catches, What to keep and This device. What belongs to the device and not to a setup is in `device.ts`.
- **Strings:** `build.ts`, `results.ts`, and `beforeCopying.ts` for the notes beside them. `borrow` in `src/app/plan.ts` works out
  what “Protect them here too” adds when these strings would take another setup's keepers: only rules, species, and hundos and nundos, never other protections.
- **Game languages:** `translate.ts` writes the strings, `wordCheck.ts` and `wordPanel.ts` ask the player to check the words.

Three habits explain a lot of the code:

- **Any change redraws everything that shows the settings.** `paint.ts` then changes only what differs, so nothing on screen is left out
  of date and the player keeps their place.
- **Shared values are replaced through functions.** Any file can read `state` from `session.ts` and change a setting in it, but only
  `session.ts` can put other settings in its place, so others call `setState`.
  Where `session.ts` needs the page to redraw, it calls what `main.ts` gave it in `connect`.
- **Nothing moves under the player's finger.** What a tap adds goes below what was tapped, a mark such as ✓ has its place before it is there, and
  what comes and goes has room kept for it. For the rest, `stayPut` in `src/app/stay.ts` scrolls by as much as a redraw moved what was tapped.
  If what was tapped is gone after the redraw, what took its place comes there, or what it was in stays put, so the result of a tap is never off the screen.
  `e2e/stay-put.spec.ts` measures it.

## Where something new goes on the page

Each part of the page has one job, so that a new feature has a place without moving what players know:

- **About one species:** its card. **About every species in the setup:** Which catches (this batch) or What to keep, in one of its groups.
  **About every setup on the device:** This device. Saving, sharing and adding setups: the panel at the top.
- **A link to one setup shows its strings before anything is saved; a link to several asks which to add.** From there, both save
  setups through one panel (`src/app/bulkPanel.ts`), where each can be renamed and its settings read first. For a link to several, it also says whose keepers here each would take, or that it is still checking
  (the page says that above Copy too, once a setup is open). Two cases have no panel: editing what a link shows
  saves it, and on a device with no setups a link to one is saved as it opens. The note at the top then offers Rename, and
  so does a message at the bottom after an edit (`tellSaved`), when the top may be out of sight.
- **Settings that shape the strings come before the strings**, on a phone too.
- **What two setups disagree on is settled in the open one**, by the button beside that warning. It only adds, says all it adds first, and never
  changes the other setup, which isn't in sight. There is no move or merge.
- **A note goes above Copy only if the player must act on it.** Anything that explains goes under “What stays, and what was checked”.
  What is the same whatever the settings goes among the questions, in `index.html`.
- **A list beside the strings never looks complete when it isn't.** It names the first few, the ones players would regret most, then “and 3 more”
  (`few` in `src/app/beforeCopying.ts`). All of it is under “What stays, and what was checked”.

## Changing something

| To change | Start in | Also |
| --- | --- | --- |
| A species' stats or a missing form | `src/data/overrides.json` | Give the whole row, as in `species.json`, then `npm run data`. Don't edit `species.json` itself: the daily refresh rebuilds it. |
| How the game's search works | `src/engine/simulate.ts` | Make the same change in `second-opinion.ts` by hand. Never import from `src` there. |
| A protection | `DEFAULT_GUARDS` in `src/engine/writer.ts` and `GUARD_LABELS` in `src/app/state.ts` | Also `CHECK_GUARDS` in `src/app/i18n.ts`. Tests fail until the lists agree. A new search word also goes in `scripts/terms-lib.mjs` (then `npm run terms`), in `WORD_LIST`, `WORD_INFO` and `ADDED_SINCE` in `src/app/i18n.ts`, and in `src/engine/simulate.ts`. The list of tag names to avoid gets it by itself. The page lists it under “Rare or special”, unless you add it to `MARKED` in `src/app/options.ts`. |
| A search word the game changed or added | `scripts/terms-lib.mjs` | The daily refresh opens an issue for each, and leaves the site alone. Try the word in the game, then `npm run terms` for a changed one. A new one is either a protection (above) or goes in the list of words not used. |
| What “All species” keeps by default | `AMOUNTS` in `src/app/state.ts` for the numbers, `generalRules` for how they are used | Setups and links hold the level (“Most”), not its numbers, so everyone who didn't type their own gets the new ones. Also the question “Which Pokémon does “All species” keep?” in `index.html`, and `test/integration/all-species.ts`, which has them by hand. |
| The rankings, or the raid attackers | `scripts/rankings-lib.mjs` | `npm run rankings`. The daily refresh takes them whenever something changed on PvPoke's master branch, so never its preview of the next season. A new species that has no ranking yet waits 30 days before it counts as unranked. The refresh opens an issue if they look wrong. |
| A guide, or a new one | The `.html` files in `public/guides/` | They are plain pages without scripts, with `guide.css`. A new one also goes in `public/sitemap.xml`, in the list in `public/guides/index.html`, in the list under “Guides” in the main `index.html`, and under “More guides” in the others. Tests fail until those agree. The numbers in them are dated, and don't follow the daily data. |
| A setting, or its default | `src/app/state.ts` | Read [compatibility.md](compatibility.md) first: old links must keep working. |

To test it:

- `npm test` runs everything in `test/` but the sweep: small parts (`unit`), the page in a simulated browser (`ui`), whole strings, many
  for random setups (`integration`), the page's HTML and styles (`site`), and the scripts (`scripts`). To run one file: `npx vitest run test/unit/paint.test.ts`.
  A page test waits with the functions in `test/ui/setup.ts`, never for a set time alone: that passes here and fails on a busy machine.
- `test/unit/many.test.ts` compares the strings for all species with saved ones, as players keep theirs in the game. When a change is meant to alter them, run it with `-u` and look at how much each setup leaves.
- [`test/integration/advice.ts`](../test/integration/advice.ts) holds what the page says beside the strings (other evolutions, other setups, what stays)
  against what the strings do, for random setups. If you reword one of those sentences, it may have to read the new words. A test fails until a new protection
  has a Pokémon to try it on there.
- `npm run build`, then `npm run test:e2e`, runs the built site in real browsers.
- `npm run looks` takes the same pictures of the page before and after your change, on a phone and a desktop, light and dark, and
  fails if a single pixel differs by more than a rounding. If the difference is meant, say so on a line of its own in a commit message, with the names of the
  pictures: `Looks-different: first-visit, all-open`. The pictures are scenes in [`e2e-looks/looks.spec.ts`](../e2e-looks/looks.spec.ts): add one
  for a part of the page that none shows. No pictures are kept in the repository, so there are none to update.
  It uses Chromium; `LOOKS_ENGINE=webkit npm run looks` uses Safari's engine, and `LOOKS_ENGINE=firefox` Firefox. Pull requests get all three. When a change updates
  Playwright, which brings new browsers, it also compares the page as it is now in the old and the new version of each, part by part
  ([`e2e-looks/parts.ts`](../e2e-looks/parts.ts)): a new browser can cut off text on a page nobody touched.
- `scripts/oldest-browsers.mjs` does the main tasks in Chrome 111, Safari 16.4 and Firefox 115, the oldest that [package.json](../package.json) names.
  It needs an older Playwright, which [`ci.yml`](../.github/workflows/ci.yml) has in a container, so let the pull request run it.
- `npm run sweep` builds strings for every species, and every related pair, and judges them with `second-opinion.ts` too (about 6 to 13
  minutes). Run it after changing how strings are built. The daily data refresh runs it when the data has changed, and holds the new data
  back if any strings would select a keeper. The sweep also tries what the page says on many more setups; a mistake there only opens an issue ([`refresh-data.yml`](../.github/workflows/refresh-data.yml)).

The first three run on every pull request. A change merged to `main` goes live once they pass, and `e2e-live/` then tries the live site
([`ci.yml`](../.github/workflows/ci.yml)).

### Trying it on a real iPad and phone

No test here taps as an iPad does, or types as an Android keyboard does. Both have hidden a bug that left the species suggestions useless. So when
a change touches tapping, typing, focus or copying, put this list in the pull request with the link to its preview, and have it tried in Safari on an
iPad or iPhone, and in Chrome on an Android phone, before it is merged:

1. For all species, type "tre" under "See what's kept for a species", and tap Treecko. Its name fills the box, and the answer shows below.
2. Copy a string, answer the question about tags, and paste it into the game or a note. It is all there.
3. Switch to "Species I pick", tap a suggestion for the first species, add a second the same way, then remove one and tap Undo. (With only one, there is no button to remove it.)
4. Under "After you transfer: check what stayed", pick a species and type its three IVs. The answer follows, and the keyboard doesn't cover what you type in.
5. Copy a link to the setup, and open it in a new tab.

Leave out what the change can't affect, and add what it is about.

### Keeping this guide right

`test/site/code-guide.test.ts` fails when this guide names a file, function or command that is gone, when its sample string is no
longer what the site writes, when a folder is missing from it, or when a file in `src/` doesn't say what it is for. No test can tell
whether an explanation is still true. So a change to anything explained here updates the guide in the same pull request, above all
a change to the keeper check.
