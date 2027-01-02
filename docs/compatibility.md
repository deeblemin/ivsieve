# Keeping shared links and saved setups working

People share links and save setups. Both must keep opening as the same settings after every release. A link
someone posted a year ago has to work, and so does a setup saved on a phone that hasn't opened the site in months.

## How settings are stored

- **The version.** `SCHEMA` in `src/app/state.ts` is the version of the settings: their fields, what each field
  means, and the defaults that links leave out. It is 6 today.
- **Links.** `#s=6.<data>` (after the `#`, which browsers never send to the server) holds the version, a dot, and the settings as URL-safe base64 JSON. Every value that
  equals that version's frozen default is left out (`compact`). The example setup is a 44-character link.
- **Short links to one setup.** `#z=6.<data>` (`src/app/zip.ts`): exactly what the `s` link holds, zlib-compressed. "Copy link to
  this setup" gives this one. On opening, the page unpacks it and puts the `s` form in the address, so every later step is the
  same. The zlib checksum refuses a link that was cut off or changed. Pages from before it (24 Dec 2026) ignore it.
- **Links to several setups.** `#b=6.<data>` (`src/app/bundle.ts`): the settings version, a dot, and zlib-compressed JSON as
  URL-safe base64. The JSON is `{ s: [...], l, w }`: each setup as in a link of its own, plus `n`, its name if the player typed
  one; then the game language and word fixes, once. The zlib checksum refuses a link that was cut off or changed. "Never
  powered up" is never in it. A new shape needs a new letter in the address, as pages that don't know it ignore it.
- **Setups for all species** have one more field, `all`, and their `targets` are exceptions. In a link, exceptions that ask the same are written once,
  with all their species (`x`). A link fixes what the player chose: leagues, cups, their own numbers, exceptions. It follows the site for the rest: the numbers behind
  "Most", "Fewer" and "Fewest", and the rankings. So the same link keeps other Pokémon after a ranking refresh, and that is meant.
- **Saved setups.** The list in localStorage (`ivsieve-setups`) holds full settings and a `schema` stamp. A list
  saved before the stamp existed counts as version 1.
- **Reading either one** goes through the same steps:
  1. Fill in that version's frozen defaults (links only).
  2. Run the upgrade steps up to the current version (`upgradeState`).
  3. Run `migrate`, which keeps only known fields of the right type and size.
- **Word check answers.** localStorage `ivsieve-words` holds, per game language and word, the word the player
  checked and their answer (`ok`, `none` or `wrong`), and whether that word was their own fix. An answer holds only
  while that word is still the one in use, so a changed default or a new fix asks about that word alone. These are
  never part of a link. Confirmations from the earlier check (`ivsieve-langok`) are carried over once, then removed.
- **Game language.** localStorage `ivsieve-lang` holds the device's game language, its word fixes, each other
  language's fixes (`fixes`), and whether the player has chosen one (`chosen`). Settings and links still carry `lang`
  and `words` (a link shares the sharer's), but a setup's stored copy is ignored: the device's is used, and
  `canonical` leaves both out, so they never make two setups differ. On first run the setup last open sets it.
- **Used without checking.** localStorage `ivsieve-trust` lists languages (only those in `VERIFIED`, never English)
  whose default words this device uses without a word-by-word check. Changed words are still asked about.
- **Changes seen by other tabs.** Each saved setup has `rev`, a count of its changes, which tells a tab whether another
  tab's copy is newer than its own (`reconcile` in `setups.ts`). A setup without it counts as 0. It is never in a link.
- **The page's own addresses.** localStorage `ivsieve-own-addresses` holds short digests of the addresses this page gave
  each setup, and sessionStorage `ivsieve-tab-address` the one this tab has now. They tell a reload or an old bookmark
  from someone's link. Losing them only changes what the note says.
- **What new setups keep.** localStorage `ivsieve-starts` holds the player's own choices for what a new setup starts with
  (`src/app/starts.ts`), with a `schema` stamp. They are read like a link of that version: its frozen defaults, then the upgrade steps. Missing or empty: the site's
  defaults. Shadow Pokémon are never part of them. They are copied into a setup when it starts here (blank, "Start fresh", "Clear") and never read again for it. Links,
  saved setups and imports must never be read with them: what a link leaves out is always the frozen default of its version. A
  new setting under What to keep belongs in `Starts` too (`test/unit/starts.test.ts` fails until it is sorted).
- **Answers for this device.** localStorage `ivsieve-fresh-ok` says when "never powered up" was last ticked for a setup
  (it holds for 12 hours, then is asked again). `ivsieve-under-cap-ok`, `ivsieve-only-ok` and
  `ivsieve-tag-names-ok` list the questions already answered. Losing any of them only asks again. None are part of a link. (Older releases also wrote
  `ivsieve-raid-ok`; nothing reads it now, so the raid note always shows where it applies. Nor `ivsieve-tip-setups`, for a tip shown after a reset.)
- **What was copied.** localStorage `ivsieve-copied` holds, per setup, short digests of the strings last copied, when, and
  of what they keep (species, spreads and protections); `ivsieve-guards-known` lists the protections this player has been told about. They let the
  page say that a search saved in the game is out of date. Losing them only leaves that out. None are part of a link.
- **Setups for all species.** localStorage `ivsieve-last-of-kind` says which setup of each kind was open last, and `ivsieve-any-age-ok` for which
  setups the player said that catches of any age are meant. Losing them opens another setup of that kind, or asks again. A cup a setup has ticked keeps its last
  ranking in `src/data/rankings.json` after it ends: don't remove it there.
- **The single slot.** The page also keeps writing the open setup to `ivsieve2`, the slot older pages read.
  Settings found there are treated as version 1.

## Version history

- **1** (Dec 2026): the first versioned format.
- **2** (Dec 2026): spreads gained `bulkMin` (custom limits: Def × HP at least) and `topAtkMin` (Top N: rank only
  IVs with at least this Attack). The upgrade step sets both blank, which keeps every older spread's keepers the same.
- **3** (Dec 2026): 5,000 characters per paste by default (it was 4,999); the old default moves up, any other length stays.
- **4** (Dec 2026): links leave out the paste length (`DEVICE_ONLY` in state.ts), which each device keeps for itself.
  Nothing changes in meaning: the upgrade step does nothing, and a version 3 link's length is ignored as before.
- **5** (Dec 2026): `guardsOn`, the optional protections switched on (traded; near a league's CP cap) and `shadow`, which
  sorts only Shadow Pokémon. The upgrade step sets it empty, as before there were any.
- **6** (Dec 2026): `all`, for a setup for all species, and `how` and `stars` on its exceptions (`stars` is true, false or `'attack'`). Without `all` a setup means what it did, so the upgrade step
  does nothing.

## Changes that need no new version

- New code that reads existing settings in a new way, as long as the same settings still mean the same thing to
  the player.
- A new optional field whose missing value means exactly what happened before the field existed. Add it to
  `migrate`, but **not** to the defaults links leave out. Prefer bumping the version anyway, because it's cheap and
  the contract test asks for it.

## Changes that need a new version

You need a new version when you add, remove or rename a field, change a field's type or what its values mean, or
change any default (including the example setup). Steps:

1. **Bump `SCHEMA`** to n + 1.
2. **Freeze the new defaults.** Add `RULE_V2`, `TOP_V2` and so on as literals, plus `expandV2`, and register it in
   `EXPANDERS`. Never edit the version 1 literals: old links depend on them.
3. **Add the upgrade step** `UPGRADES[n]`. It takes full version n settings and returns version n + 1. Fill in a
   new field with the value that keeps the old behaviour, which is not always the new default. Never change or
   remove an old step.
4. **Record the fields.** Add the new version's field lists and frozen defaults to the maps in
   `test/unit/compat.test.ts`.
5. **Add fixtures.** Generate `test/fixtures/links-v<n+1>.json` and `setups-v<n+1>.json` with the new release, and
   register them in `LINKS` and `SAVED` in the compat test. The same for `bundles-v<n+1>.json` (links to several setups) and
   `BUNDLES` in `test/unit/bundle.test.ts`, and `short-links-v<n+1>.json` and `SHORT` in `test/unit/zip.test.ts`. Never edit an older fixture: the test runs each one
   through the upgrade steps and expects exactly that result.
6. **Update `compact`** to diff against the new defaults and write `2.`.

The contract test fails until steps 1 to 4 are done. It fails when the field list or defaults no longer match the
recorded ones for `SCHEMA`.

## Safety nets

- **Backups.** When the page reads a list saved by a different version, it first copies the exact saved text to
  `ivsieve-setups-v<n>` (once per version). A bad upgrade step can be fixed in a later release that restores from
  it.
- **A failed upgrade** keeps the setup with whatever `migrate` can still read, rather than dropping it.
- **A newer list.** If a stale tab of an older release reads a list from a newer release, it backs the list up
  first, then opens the fields it knows. If that tab then saves, the newer fields are lost from the live list but
  remain in the backup. Service worker updates make this window short.
- **Unknown link versions**, and links from before versioning, are ignored. The page then opens the player's own
  setup.
- **Size.** No limit: the part after `#` never reaches the server, so no address is too long to reload.
  Realistic setups are a few hundred characters.

## Never

- Change a frozen default, an expander or an upgrade step after it has shipped.
- Delete a fixture to make a test pass.
- Reuse a version number.
