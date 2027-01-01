# AGENTS.md

## Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-codescript-toolkit/issues/new/choose), not as blank issues.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-codescript-toolkit/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## The demo vault IS the documentation

There is no separate prose documentation. `demo-vault/` is the plugin's documentation, read either in Obsidian (where the buttons run) or on `GitHub` (where it is plain markdown). `docs/` still exists, but every page there is a one-line redirect stub — kept permanently so no `blob/main/docs/*.md` link from an old issue, forum post, or release ever 404s. **Never add new content under `docs/`.**

Why: the notes used to be a `[Docs](url)` line plus code fences, with all the prose in `docs/`. Neither surface was complete on its own, the two feature lists drifted, and a first-time reader in Reading mode saw only a purple button. A reviewer read it cold and could learn nothing from it; issue #58 is an unrelated user reporting the same thing.

### Note conventions

- Every note opens with an `# H1`, then one to three sentences of **what the feature does and why you would want it** — behavior, not technical nouns.
- Then the runnable ` ```codescript-toolkit-button ` example(s), then `## Options` / `## Caveats` as needed, then `## Platform support` with the Desktop/Mobile table.
- Links between notes are `[Text](<./NN Name.md>)` — or `<../NN Name.md>` / `<../0X Group/NN Name.md>` now the notes sit in folders — **never `[[wikilinks]]`**: wikilinks do not render on `GitHub`, which is now a primary reading surface. The only `[[…]]` left in the vault are inside the code fences of `01 Where your code lives/09 Wikilinks.md`, where they are the subject.
- Platform tables use reference links (`[require]: <../02 Core functions.md#require>`) so the table columns stay narrow enough to align. There are two per grouped note, and they re-base with everything else. **Never re-align a platform table programmatically by code-point width:** `markdownlint`'s `MD060/table-column-style` counts `✅`/`❌` as **two** columns, so any alignment pass measuring `[...cell].length` adds one stray space per emoji cell and reddens `lint:md`. The rule is not auto-fixable — leave those tables exactly as they are.
- **The notes are grouped into numbered folders, one per `00 Start.md` section.** Each group folder carries a `README.md` folder note — `# <section heading>` + the section's intro + that section's table, which lives there and NOT in `00 Start.md`. `README.md` is not a free choice of name: `GitHub` renders it under the file list when the folder is browsed as a repository, and the `Folder Notes` plugin (installed for every demo vault by `@mnaoumov/obsidian-dev-toolkit`'s `bootstrapDemoVault`) is configured to look for the same name, so one file serves both surfaces.
- `00 Start.md` is a getting-started guide — what the vault is, a concrete first success, the introductory root notes, then a table linking the eight group READMEs. Every note must still be reachable from it, now via its folder note.
- The `NN` prefixes encode **reading order, not creation order**: they run `01`…`53` in exactly the order the notes appear when the folders are read in order, so the file explorer and the index agree. **Numbers are globally unique and do not restart per folder** — a note keeps one stable id wherever it sits. Insert a note in the middle and every following note is renumbered — cheap to do with a scripted rename plus a link rewrite that resolves each target against the note's OLD folder and re-relativizes it from the new one. Do NOT pattern-match `./` prefixes: the stems also appear in `docs/` stubs, `README.md`, this file, and JSDoc URLs in `src/`, where they are `%20`-encoded.
- `_assets/` holds code fixtures, not documentation; it is excluded from the vault's `markdownlint` config. `_assets/CodeScriptToolkit` groups them by the note group that loads them — `Paths/` (01), `ModuleTypes/` (02), `Behavior/` (05) — and keeps `url.js` with its `fileUrl.js` / `resourceUrl.js` siblings at its root on purpose: `27 URLs.md` loads `url.js` from `raw.githubusercontent.com/.../main/...`, so moving it would break every copy of that note already in someone's vault. `Folder/` is a fixture too — it exists so `04 Relative path.md` has a second folder to demonstrate the `../` hop from.
- **`_assets/CodeScriptToolkit/demoSetup.ts` and `startup.ts` are our own setup code, not examples, so they are linted and type-checked like `src/`.** Every other script under `demo-vault/` stays out of `ESLint`, because it shows unusual module and `require` styles on purpose: `scripts/eslint-config.ts` ignores `demo-vault/**/*`. `@mnaoumov/obsidian-dev-toolkit`'s shared `defineEslintConfigs` (11.0.0 and later) re-includes the two files past that ignore, puts them on the source rules and relaxes `no-extraneous-dependencies`, `unicorn/filename-case` and `prefer-dedent` for them, so the repo carries none of that by hand. They have their own `tsconfig.json`, referenced from the root one, because the vault's `package.json` has no `"type"` and so makes them CommonJS under the root's `node16`. The toolkit knows only these two names: a new setup file needs its own un-ignore and source-file entry in `scripts/eslint-config.ts`, and a line in that `tsconfig.json`.
- **A note-relative `require('./_assets/…')` breaks silently when its note moves.** It resolves against the NOTE, not the vault root, so a moved note's buttons fail at click time. The demo-vault execution project is what catches it — provided the note is still in its walk.

### Gotcha: a heading that is a link target must be kebab-case

Obsidian and `GitHub` resolve `#fragment` differently, and the vault is read on both. Obsidian's `resolveSubpath` compares `stripHeading(heading).toLowerCase()` against the same of the fragment, where `stripHeading` replaces `` !"#$%&()*+,.:;<=>?@^`{|}~/[]\ `` (and newlines) with a space and collapses runs of whitespace. `GitHub` instead builds a slug: lowercase, **spaces → hyphens**, punctuation dropped. So a heading is linkable from both surfaces only when its `GitHub` slug already equals its Obsidian-normalized form:

- `` ## `require()` `` → `#require` works on both — backticks and parens are in Obsidian's strip set and `GitHub` drops them too. This is why the platform tables have always worked.
- `## Migrate to async` cannot: `GitHub` wants `#migrate-to-async`, Obsidian wants `#Migrate to async`, and **hyphens are not in the strip set**, so neither fragment satisfies the other.

Hence: any heading that something links to is written kebab-case (`## Migrate-to-async`) and linked with the lowercase slug. Case is free — both sides fold it — but word separators are not. Prose headings nothing links to (`## Platform support`) stay prose. `markdownlint`'s `relative-links` rule enforces the `GitHub` half of this; the Obsidian half has no linter, so it is on you.

### Gotcha: table alignment with emoji

`MD060` aligns on **display width**, and the `✅` / `❌` in every platform table are two columns wide while a naive `.Length` says one. A script that re-pads tables must use a display-width function, or every table in the vault comes out one column short.

## The documentation site is the demo vault

`https://mnaoumov.dev/obsidian-codescript-toolkit/` is built from `demo-vault/` by `npm run docs:build` (`buildPluginDocsSite` from `@mnaoumov/obsidian-dev-toolkit/docs-site/plugin-docs-site`, configured in `scripts/docs-site-config.ts`), and deployed by `.github/workflows/build-pages.yml` on each release or a dispatch on `main`. A numbered vault-root note becomes `guides/<slug>/` with its number dropped (`02 Core functions.md` is `guides/core-functions/`), `00 Start.md` is the home page, `README.md` is `guides/demo-vault/`, and a note in a group folder is a page under `vault/<folder slug>/<note slug>/` (`06 Running scripts without a button/37 Invocable scripts.md` is `vault/running-scripts-without-a-button/invocable-scripts/`). Renaming a note or a group folder therefore moves its URL, which the README links to. The generated pages under `docs/src/content/docs/` are gitignored.

**`.github/workflows/ci.yml` runs the gate, then `npm run docs:build`, on every push to `main` and every pull request**, so a documentation page that does not build fails there and not after a release. It calls the toolkit's `obsidian-plugin-ci.yml`.

**The site never publishes anything under `_assets/`**: the generator skips that folder, so an image a note embeds lives in `demo-vault/attachments/` instead, and a link to an `_assets/` fixture renders as plain text there. `codeBlockLanguages` maps the other plugins' block languages (`dataviewjs`, `datacorejs`, `js-engine` and the like) to the language they hold, so the site highlights them. The `docs/*.md` redirect stubs sit outside `docs/src` and are not on the site.

## The code block names, old and new

The blocks are `codescript-toolkit-button` and `codescript-toolkit-script`. A block name is global to the vault, so it starts with the plugin's name. The names before that, `code-button` and `code-script`, are aliases until the next major version, and everything about them lives in `src/code-block-names/`:

- `code-block-languages.ts` holds the four names. An old name is registered only if no other plugin holds it (`isCodeBlockLanguageTaken`), because a second registration throws.
- `old-code-block-names.ts` rewrites the word after the fence and nothing else. It finds the fences with Obsidian's own reading-view parser (`parseRemark`) **and** with `CommonMark`, because each sees blocks the other does not: only `CommonMark` sees a `code-script` inside a `%%` comment, which `require()` can load. A sample inside another code block is counted and left as is.
- The replacement covers notes and the text cards of Canvas files, so templates kept as notes too. It does not reach hidden folders such as `.obsidian`, or scripts that write a block into a note.
- The search runs after layout ready on each start, only while `oldCodeBlockNamesNoticeState` is `Pending`. No old names found sets it to `Done`, `Don't ask again` sets it to `Dismissed`, `Later` changes nothing.

Two names did not change: the virtual paths `*.code-button.*` / `*.code-script.*` in stack traces, and the CSS classes `code-button-source-*`. Obsidian's own class did, from `.block-language-code-button` to `.block-language-codescript-toolkit-button`.

**Before removing the old names in the next major version**, remember that published demo vault archives install the latest `CodeScript Toolkit`, so an archive with old blocks stops working on that day.

## The bundled libraries vault scripts can require

`src/special-modules/library-modules.ts` serves two libraries to vault scripts as special modules: `@mnaoumov/obsidian-lib` and `@mnaoumov/typescript-lib`. Each one is registered under its root name, under every non-wildcard export path, and under each export of those, read off its own `package.json` `exports`. A vault has no `node_modules`, so this is the only way a script gets them.

**The retired `obsidian-dev-utils` is no longer bundled, and requiring it throws on purpose.** `src/special-modules/retired-library-module.ts` resolves `obsidian-dev-utils` and every `obsidian-dev-utils/...` id as a special module whose require throws an error naming the replacement (`obsidian/<x>` → `@mnaoumov/obsidian-lib/<x>`, anything else → `@mnaoumov/typescript-lib/<x>`). It matches by prefix rather than registering each export, because the package is no longer installed to read the exports from. Do not "fix" that by letting such an id fall through to `node_modules` resolution: a vault that happens to carry its own copy would then load it silently, and every other vault would get a bare "module not found".

## The bundle must stay under 5 MB

The Obsidian Sync Standard plan does not sync a file over 5 MB, so a `main.js` above that breaks the plugin on every other device of such a user, and the community directory reports it as a Releases warning. `Babel` is most of the bundle, and `@mnaoumov/obsidian-dev-toolkit` keeps identifier names in production builds, so 15.6.0 shipped 6.9 MB (15.5.0, built with mangled names, was 4.85 MB).

`scripts/build.ts` therefore takes every piece of `Babel` from ONE pre-minified copy, through a small `esbuild` plugin: `@babel/standalone` resolves to its own `babel.min.js`, and the runtime imports of `@babel/types` and `@babel/core` (only `template` is used) resolve to the copies `@babel/standalone` carries in its `packages` export, instead of a second `Babel` bundled beside it. That brought `main.js` to about 4.6 MB. Type-checking and unit tests still use the real packages; only the bundle changes. Two traps: an `esbuild` `alias` for `@babel/standalone` cannot point at `@babel/standalone/babel.min.js`, because `alias` matches by prefix and rewrites the target again; and `packages.template` is the `@babel/template` namespace, so the `@babel/core` stand-in exports `packages.template.default`, which is what `@babel/core`'s `template` is.

A new runtime import from another `@babel/*` package brings a second `Babel` back: route it through the same plugin, or check the `main.js` size after the build.

## Nothing in `onload` may load Prism

The first `loadPrism()` of a session evaluates Obsidian's whole Prism bundle, and `onload` waits for its child components, so the time lands on this plugin's row of "Check startup time". Registering the `codescript-toolkit-script` fence that way cost 124 to 204 ms on each of five desktop starts (Obsidian 1.16.2). `CodeScriptCodeHighlighterComponent` therefore registers only the CodeMirror half while loading (about 0.1 ms). The Prism half waits for the first rendered `codescript-toolkit-script` fence: a markdown post-processor registers the language, then highlights that fence itself, because Obsidian may already have passed over it while the language was unknown. After that, Obsidian highlights every later fence.

This was chosen over registering after layout ready and calling `rerenderPreviews`, which would load Prism on every start and leaves embeds, hover popovers and canvas cards plain. Two traps: a post-processor whose promise rejects keeps the whole view's render open, so failures go through `addErrorHandler`; and a desktop test cannot import the component for its language constant, because that pulls in `obsidian`, which does not exist at runtime there.

## Testing layout

Five logical `vitest` test groups:

| Project                        | Script                        | What it covers                                                         |
| ------------------------------ | ----------------------------- | ---------------------------------------------------------------------- |
| `unit-tests`                   | `npm test`                    | Everything mockable, against `obsidian-test-mocks`                     |
| `integration-tests:no-app`     | `test:integration:no-app`     | Demo-vault coverage: every public API member is demonstrated in a note |
| `integration-tests:android`    | `test:integration:android`    | Real Obsidian on an Android emulator over Appium                       |
| `integration-tests:desktop`    | `test:integration:desktop`    | Real Obsidian over CDP                                                 |
| `integration-tests:demo-vault` | `test:integration` (included) | Clicks **every button in every note** and asserts none errors          |

The desktop group runs twice: `integration-tests:desktop` enables the plugin before layout readiness, and `integration-tests:desktop:after-layout-ready` enables it afterwards. The shared runner includes both through the desktop group's `:*` project selector. Keep both timings when validating an older Obsidian version; they exercise different plugin startup paths.

The demo-vault execution project has no dedicated `npm` script — it runs as the last of the four `test()` calls in `scripts/test-integration.ts`. It is what stops a rewritten note from shipping a broken example.

**The button walk is `@mnaoumov/obsidian-dev-toolkit`'s shared `registerDemoVaultButtonSuite`, configured in `src/demo-vault/demo-vault.demo-vault.integration.test.ts`.** Until 2026-09-24 that file was a ~560-line specialized copy, kept separate by four gaps the library has since closed: a fence scanner that skips the ` ```codescript-toolkit-button ` samples this vault nests inside longer fences and the `isRaw` fences that render no button (`countRenderedButtons` — `44 Code button config.md` is 15 fences of which **2** are real), `excludedFolders` (`08 Working with other plugins/`, whose notes each install a third-party plugin first), `expectedNonOkButtons` (the error demo and the `shouldShowSystemMessages: false` button in `01 Code buttons.md`, which sit below the fold), and `shouldDismissModals` (so a button that `await`s an `alert` resolves). The library also owns the rest of what that copy learned: one transport call per button (the settle and result budgets are spent inside one ~30 s `Runtime.evaluate`, so their SUM is refused at registration), buttons addressed by CAPTION, and a scroll walk that accumulates captions because reading view evicts the sections it scrolls past. **The run clicks 78 buttons across 40 notes** — 41 cases counting the suite's non-empty check. If a change here or a library bump drops that count, that is the defect: check the count, not just the green tick.

What the copy had and the shared suite does not, dropped on purpose: the `DEMO_NOTES` filter (use `vitest`'s `-t 'runs every code button in <note>'` instead), and the JSON execution report written to the OS temp folder, which nothing read — a failing button's captured output is already in the assertion message. The `shows the source toggle` case is this plugin's own feature and lives in `src/code-buttons/code-button-source-toggle.demo-vault.integration.test.ts`.

**Every independent project that should run must be named explicitly in `scripts/test-integration.ts`.** `test`'s `projects` option expands each name to `--project=<name>` and `--project=<name>:*` only, so `integration-tests:desktop` includes its timing variant but does NOT pull in `integration-tests:demo-vault`. Adding an independent group means adding its own `test()` call; forget it and the suite silently never runs. (That is exactly what happened to the demo-vault project: it was absent from the runner and sat inert until 2026-08-09, despite this file claiming it ran.)

**A test that clicks a second button after a first must scroll to that button's own line.** The first click writes into the vault, reading view re-renders and keeps only the sections near the viewport, and an open source panel can fill that viewport. `deprecated-invoke-command-demo` scrolled to one approximate line for both of its buttons and timed out now and then, until it looked up each button's line by its caption.

Known flake: on 2026-08-09 one demo-vault run failed 3 of 43 with CDP `ECONNREFUSED` against the owned instance's port, then passed 43/43 twice in a row (standalone and in the aggregate). It is the only failure seen in that suite, cause not established. Re-run once before investigating — but if it recurs, chase it rather than retrying forever, because this project is now part of `npm run test:integration` and a flake here reddens the whole aggregate.

Integration tests run the built `dist/build` bundle, not `node_modules`: **`npm run build` before running them**, or the suite silently exercises a stale build.

### A call into Obsidian's internal API needs a desktop test

A unit test mocks the internal API, so it keeps passing after Obsidian removes the method. The hotkeys `Configure` button called `updateHotkeyVisibility`, which Obsidian 1.13 dropped, and only a click in the real app showed it. `plugin-settings-tab.desktop.integration.test.ts` now makes that click. The second guard is `@obsidian-typings/obsidian-public-latest`: it describes one Obsidian version, so keep it on the version `minAppVersion` follows, and a removed method becomes a compile error.

### In-flight loads, cycles and the request graph

A module's cache entry stays `loaded: false` for the whole of its load, and seeing that flag alone does not tell you whether the require is a cycle. So `requireAsync` keys each top-level load by its resolved id in `inFlightLoads`. A second require of that id waits for the same promise, without a time limit, unless it is a cycle. A failed load rejects every waiter with that load's own error, and it leaves no cache entry behind.

A cycle is decided by a request graph (`trackModuleRequester` / `findRequireCycle`): each module being loaded records who asked for it. That covers a module required while it loads, an id that resolved to a file (`./Note` -> `Note.ts`), a note that resolved to its code script, a dependency the timestamp walk reloads, and a require waiting on an in-flight load. A require is circular only when a chain of those edges leads from the caller back to the module. The warning prints that chain, with each id collapsed to the file it resolved to. Anything else that finds a not-loaded entry gets a message saying the module is still loading. A sync require of an async load in flight cannot wait, and its message says how long the load has been running. **Every path that loads code must keep the graph current:** a load that runs a file without recording its requester makes a real cycle wait forever on itself.

**`inFlightLoads` and the request graph live on the module cache, not on the handler.** The cache is Node's own `require.cache`, so every plugin instance shares it, and a plugin update loads the new instance while the old one may still be loading the same vault scripts. With per-instance maps, each instance found the other's `loaded: false` placeholder with no load of its own in flight, and returned its partial exports. Startup then logged "is required from the top level while it is still loading" and "does not export invoke()" for most invocable scripts, each warning twice. So `getSharedLoadState` keeps both maps on the cache under `Symbol.for('fix-require-modules:shared-load-state')`, as a non-enumerable property. Another plugin version reads that object, so its shape may only grow. `ScriptManager.registerInvocableScripts` is single-flight for the same reason: a second register pass must not run over the first.

**A scripts folder the vault is too busy to read is read again, never given up.** Obsidian rejects a file operation that waits too long with `File system operation timed out.`. The reads behind registration go through the library's `retryOnFileSystemTimeout`. When they still time out, `ScriptFolderWatcherComponentBase` applies the settings again a minute later instead of failing the plugin's load, and the mobile watcher keeps polling and forgets its modification times, so the next check reports a change. Requiring a script is not retried, because it runs the script's top-level code.

`currentModulesTimestampChain` is shared by every dependency walk. It is cleared when the last concurrent walk ends (`beginDependencyWalk` / `endDependencyWalk`), not when the walk that found it empty ends. That older rule let one concurrent walk leave its entries in the chain for good, and a module in the chain is never reloaded.

### Native addons share Node's module cache

`RequireHandlerComponentBase.modulesCache` shares the original Node require cache. Before delegating a `.node` file to Node, `RequireHandlerDesktopComponent.requireNodeBinary` removes an unloaded placeholder so Node actually initializes the addon. Keep already loaded native entries intact. JavaScript circular-dependency placeholders still belong to the toolkit's normal initializer.

`native-addon.desktop.integration.test.ts` calls a real native function from Sharp's Node-API addon through global require, asynchronous require, patched `Module.require`, and a nested CommonJS module. Sharp is already a development dependency; the test loads the installed binary in place so its companion libraries remain available. Windows normalizes toolkit paths to forward slashes while Node caches native paths with backslashes. The shared-key regression temporarily aliases those keys on Windows so Node's real native loader encounters the same placeholder collision as on POSIX; it restores the native key afterward. Keep this case as well as the ordinary entry-point checks: those checks alone pass on Windows even when the POSIX collision is broken.

### Gotcha: a root-level `include` makes every project collect every test file

Measured 2026-09-03 on `vitest` `5.0.0`, and **fixed in the library since — this section is here so the symptom is recognizable if it ever comes back, not because anything needs doing.** `npm run test:integration:desktop` collected all **63** `src/**/*.test.ts` in the repo, not the **9** its project's `include` names — every one labelled `|integration-tests:desktop|`. `obsidian-dev-utils`' shared config then declared a root-level `include: ['src/**/*.test.ts']` as well as a per-project one; `vitest` 4 let the project glob replace it, `vitest` 5 does not, and the root glob is a superset of every project glob.

Three things it did, in order of how much damage they do:

- **It rewrites the five checked-in `images/screenshots/screenshot-desktop-*.png`,** because the capture suites get collected too. That is precisely what naming them `*.desktop-capture.` was meant to prevent (see `scripts/vitest-config.ts`).
- It fails ~21 unit suites on `Failed to resolve entry for package "obsidian"`. That error is correct and not a bug in the test: `obsidian` is types-only (`"main": ""`), so only the `unit-tests` project's alias to `obsidian-test-mocks` makes it importable at runtime.
- It runs the Android and demo-vault suites under the desktop transport, which both slows the run by minutes and reports failures that are pure mis-routing.

**The library owns this and has fixed it.** `defineObsidianPluginVitestConfig` declares no root-level `include` at all — its `test` block carries a comment saying so and saying that restoring one breaks every project — so `scripts/vitest-config.ts` calls the factory directly, with no local wrapper. A repo-local `dropRootInclude` wrapper covered the gap from 2026-09-03 until the library fix landed; it was deleted on 2026-09-20 once it had become a delete of an already-absent key.

**How to check it, if a future `vitest` or shared-config bump makes you suspect it again:** `npx vitest list --filesOnly --project=<name>` per project. Compare each project's files against its configured glob. The two desktop timing variants deliberately collect the same desktop files; independent test groups and capture projects must remain separate. A desktop project collecting unit, Android, demo-vault or capture files is this gotcha.

**Still check `git status` after an integration run.** The screenshots no longer move (measured: a full desktop + demo-vault pass left the tree clean bar the config edit), but that habit is what caught this.

### Gotcha: the authoring checks see `_assets/` as notes

`@mnaoumov/obsidian-dev-toolkit` runs always-on authoring checks in `registerDemoVaultCoverageSuite` — every note must open with an `# H1`, carry intro prose before its first code fence, and be reachable from `00 Start.md`. They apply to **every** `*.md` under `demo-vault/` (bar a vendored `node_modules`), so the fixtures under `_assets/` — `codescript-toolkit-script` modules, `Templater` templates — failed all three the moment the library was bumped. `src/demo-vault/demo-vault.no-app.integration.test.ts` therefore derives their paths and passes them as `authoring.excludedNotes`, mirroring the `_assets/**` ignore the vault's own `.markdownlint-cli2.jsonc` already carries.

Two traps in that option: it matches **exact relative paths, not globs** (hence the run-time walk, so a new fixture cannot redden the suite), and it **replaces** the checker's default rather than adding to it — drop `README.md` from the list and the vault's own readme starts failing the checks it was exempt from.

### Gotcha: verifying a `08 Working with other plugins/` note by hand

Those notes are excluded from the demo-vault walk (they install a third-party plugin first), so nothing automated ever clicks them — a broken button there ships green. Drive them with a throwaway `*.demo-vault.integration.test.ts` against `getTemporaryVault()`, and delete it after. Three things cost time when doing that:

- **`evalInObsidian`'s callback is serialized into Obsidian**, so module-scope constants are not in scope there — pass them through `input`. And one `Runtime.evaluate` is capped at **30 s**: a callback that installs a plugin *and* renders two notes blows it, so split the work across several `evalInObsidian` calls (state persists — it is the same instance).
- **Reading view renders on demand, and keeps only the sections near the viewport.** A block below the fold never runs until scrolled to, and once scrolled past, its section is evicted from the DOM again — so "scroll to the bottom, then query" finds nothing and reads as a broken block. Creep down in increments and accumulate what you see.
- **A `.block-language-dataviewjs` element that never updates is the Live Preview copy, not a bug.** In preview mode a markdown leaf holds both renderings; only the one under `.markdown-reading-view` is live (`checkVisibility()` tells them apart). `Dataview` also repaints on its own **2.5 s** `refreshInterval`, so an already-open note lags a frontmatter change unless something triggers `dataview:refresh-views`.

### Gotcha: a hand-started Android emulator has no DNS

`obsidian-integration-testing` starts the emulator itself and passes it `-dns-server <list>`, but if the AVD is **already running** it reuses that device as-is. Since 17.7.1 the list is the host's own resolvers, read at launch (Node's `dns.getServers()`), unless the Android transport's `emulatorDnsServers` option overrides it. Before that the harness forced `8.8.8.8`. That worked only on a network that answers public DNS. On a network that does not, the emulator never reached a validated network, and the run stalled before any test.

So which resolver works depends on the network the host is on at the moment. An emulator started by hand (`emulator -avd obsidian_test`) gets no `-dns-server` at all, and on Windows it can inherit a host DNS it cannot reach: IP routing works (`adb shell ping 8.8.8.8` succeeds) while **every hostname fails** (`adb shell ping cdn.jsdelivr.net` → `unknown host`). A hard-coded public resolver is not a fix either: it fails the same way on a network that blocks it.

The only android test that touches the network is the HTTP-URL `requireAsync` case (`cdn.jsdelivr.net/npm/is-number`), so the symptom is a single confusing failure — `Request Failed. UnknownHostException Unable to resolve host` — in an otherwise green suite. Fix: `adb emu kill`, then let the harness boot the emulator itself. Do not "fix" the test.

### Gotcha: the Android project can fail before a single test runs, and that is not this repo

Observed 2026-09-03, twice in a row on a clean machine (no leftover `qemu`/`emulator`/`appium` processes, `adb devices` showing only a physical phone). The harness auto-started Appium, booted `obsidian_test`, reported "boot completed" and "device is idle" — and then `POST /session` failed: once with the device dropping out of adb's list mid-handshake (`device offline` → `Device emulator-5554 was not in the list of connected devices`), once with `adb shell getprop ro.build.version.sdk` timing out at 20 s twice before the session creation aborted.

That is a wedged emulator during Appium session creation — the transport's problem, not the suite's (filed against `obsidian-integration-testing`, along with the teardown half that can leave a zombie emulator behind). The tell is that **no test ever ran**: `Tests 1 failed | 24 skipped`, every failure an `IntegrationSetupFailedError` with the same `Original error`. Do not read it as an Android regression in this plugin, and do not go editing the android suites. Re-run once; if it wedges again, check whether something else on the machine is driving adb (a second AVD, a concurrent Android session), then leave it for the harness.

`scripts/demo-vault-global-setup.ts` mirrors the `CodeScript Toolkit` settings that `@mnaoumov/obsidian-dev-toolkit`'s `demo-vault-helper` writes, including the `defaultCodeButtonConfig` that turns the code-button source panel on. Two copies of one contract — keep them in sync.

## Obsidian compatibility

**The plugin supports only the latest public Obsidian, and every normal release raises `minAppVersion` to it.** That is a deliberate support policy, not a compatibility claim: supporting one app version is what keeps the support burden small, so a release never keeps an older floor because the plugin might still run there. Catalyst builds are not public and are never the minimum.

`@mnaoumov/obsidian-dev-toolkit` enforces it through `scripts/version.ts`, which is the plain parse-and-update call. The toolkit's default reads `latestVersion` from Obsidian's `desktop-releases.json` (Catalyst builds sit under that feed's separate `beta` key). A feed that cannot be read or carries no valid version fails the release rather than shipping a stale floor. An explicit `--min-app-version` still wins, for the rare release that must say something else.

Between releases the manifest can lag the latest public version, because only a release raises it: 16.0.0 raised it from 1.13.6 to 1.16.2. Historical `versions.json` entries are never rewritten.

## Releasing

### The generated changelog section ships commit subjects verbatim

`npm run release` builds the new `CHANGELOG.md` section from the first-parent commit subjects since the last tag — one bullet per commit, each one the subject line as written — and then opens that section in an editor before anything is committed. (The review is on by default; `--no-changelog-editing` accepts the generated text as is, and `--changelog-file <path>` supplies prepared notes instead.) `@mnaoumov/obsidian-dev-toolkit` runs this repo's own `lint:md` and `spellcheck` over the section and aborts the release on a finding, so a misspelling is caught for you — **wording is not**. A subject written for whoever wrote it reads as a release note to everyone else: an in-house shorthand, an abbreviation for another repository, a reference to a tracker this project does not have. Rewrite such an entry in that editor, where it is still an ordinary file. The commit it came from is pushed history and stays exactly as it is.

## Testing notes

### The mobile screenshot capture suite

The mobile frames are captured by **two different routes**, and which route a frame takes is a decision about that frame rather than a style choice:

- **A frame whose subject is not a focused field captures the PAGE** (`captureObsidianScreenshot`), which is byte-reproducible: no status bar and no clock, so re-capturing an unchanged frame leaves no diff. A real phone shows no keyboard on such a screen either, so raising one would make the frame *less* true.
- **A frame whose subject IS a focused field captures the DEVICE** (`captureDeviceScreenshot`), with the soft keyboard raised first. A page capture cannot show a keyboard: it drives Appium in the WebView context, so it photographs the page, and the IME is a system window that is not part of the page. That left the command-palette frame as a search field over a large empty band, with the caption band — drawn across the bottom of the image — landing on the field and clipping the typed text. `paintOutStatusBar` (from `obsidian-integration-testing`) then fills the status-bar band, whose clock, battery and radio icons change on every run, with the flat color under it, measured at 48px on the `obsidian_screenshots` AVD, so the device frame is byte-reproducible too. The harness refuses to paint a band whose bottom row is not one flat color, so a stale height fails the capture instead of painting over the app. Do not put it back on the page capture, and do not switch the other frames over for consistency.
- **Raising the keyboard takes TWO things**, which is why both belong to `obsidian-integration-testing` rather than being copied in here. The AVD is built with a hardware keyboard attached, so Android suppresses the on-screen one entirely — `withSoftKeyboardEnabled` lifts that for the duration of a shot and restores the device exactly, including restoring a setting that had never been written, which takes a delete rather than a write. And a WebView will not ask for an IME on programmatic focus alone: `raiseSoftKeyboard` lands a real touch on the field and then proves geometrically that it lifted, because nothing in the page reports the keyboard — `innerHeight`, `visualViewport` and the modal container all keep their full height with it shown. A failure writes the device framebuffer and the device's own input-method state to `dist/screenshots/`, because a bare assertion failure here is unreadable.
- **A passing lift check is not the same as a good frame.** The check asks whether the FIELD moved clear of the bottom; it cannot tell you the keyboard covered the thing the shot is evidence for. So look at a switched frame, every time, rather than trusting the measurement alone.
- **The field it touches is read off the suite, not assumed.** The command palette renders `.prompt input`, which is not the `.prompt-input` a suggester renders.
- **The setup saves the trust BEFORE the sync and reloads the plugin AFTER it.** On the device the plugin is already loaded when `syncToDevice` lands the staged `data.json`, and it does not re-read its settings: on 2026-12-19 the file on the device named `Scripts` while the running plugin still held the empty default, so registration found no folder, resolved, and registered nothing, and `waitForScriptCommands` timed out with all six tests skipped. Trusting through the plugin's own `trustInvocableScriptsFolder` could not fix that, which is why that path was misread as a trust-prompt problem. The trust goes in with `app.saveLocalStorage` first, as the desktop suite does, so the reload raises no prompt. A timeout now prints the plugin's in-memory folder, its trust keys and any open modal, so read those before changing anything.
