# CodeScript Toolkit

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/mnaoumov) [![GitHub release](https://img.shields.io/github/v/release/mnaoumov/obsidian-codescript-toolkit)](https://github.com/mnaoumov/obsidian-codescript-toolkit/releases) [![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%27fix-require-modules%27%5D.downloads&label=Obsidian%20downloads)](https://community.obsidian.md/plugins/fix-require-modules) [![Minimum Obsidian version](https://img.shields.io/github/manifest-json/minAppVersion/mnaoumov/obsidian-codescript-toolkit?label=Obsidian)](https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/main/manifest.json) [![Coverage: 100%](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://github.com/mnaoumov/obsidian-codescript-toolkit)

Run JavaScript and TypeScript from code buttons in notes, commands, hotkeys and startup scripts, and `require` vault modules, `npm` packages and Node built-ins.

> formerly known as `Fix Require Modules`, see [Rebranding](#rebranding) section for more details

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/HEAD/images/films/code-buttons.mp4"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/mnaoumov/obsidian-codescript-toolkit/HEAD/images/films/code-buttons.png"><img src="images/films/code-buttons.gif" alt="Clicking two code buttons in a note, one JavaScript and one TypeScript, shows each script's result under its button" width="600"></picture></a>

<!-- markdownlint-enable MD033 -->

- Runnable JavaScript and TypeScript buttons, written as code blocks right in your notes.
- `require()` for vault modules, `npm` packages, JSON, `WebAssembly` and URLs, on desktop and mobile.
- Every script in your scripts folder becomes a command, with its own hotkey.
- One helper module shared by `Dataview`, `Templater`, `QuickAdd` and your other scripting plugins.

## Quick start

1. Install the plugin from [the official Community Plugins repository](https://community.obsidian.md/plugins/fix-require-modules) and enable it.
2. Paste this block into a note, switch to Reading view, and click **Count my notes**. The script's last expression appears under the button.

   ````markdown
   ```codescript-toolkit-button
   ---
   caption: Count my notes
   ---
   `This vault has ${app.vault.getMarkdownFiles().length} notes`;
   ```
   ````

The documentation is an interactive demo vault, with a button beside every example that runs it for real. You can open it by:

1. [Browsing it online](https://mnaoumov.dev/obsidian-codescript-toolkit/), with nothing installed.
2. Running the `CodeScript Toolkit: Open demo vault` command, on desktop.
3. Downloading `fix-require-modules-demo-vault.zip` from the [Releases](https://github.com/mnaoumov/obsidian-codescript-toolkit/releases).

## Feature tour

### Code buttons

A ` ```codescript-toolkit-button ` block turns its JavaScript or TypeScript into a button in Reading view, and its output appears under it. The script lives in the note that explains it, so it is versioned and synced with the note. A button can have a caption, run on its own when the note opens, or show its source beside it.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/HEAD/images/screenshots/screenshot-desktop-3.png"><img src="images/screenshots/screenshot-desktop-3.png" alt="Written as a fenced block, versioned with the note" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Code buttons](https://mnaoumov.dev/obsidian-codescript-toolkit/guides/code-buttons/)

### Modules

`require()` and `await requireAsync()` load CommonJS and ES modules, TypeScript, JSON, Markdown, `npm` packages, Node built-ins, `WebAssembly` and URLs. Paths can be relative to the note, to the vault root or to your scripts folder, and `requireAsync()` works on mobile too.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/HEAD/images/screenshots/screenshot-desktop-5.png"><img src="images/screenshots/screenshot-desktop-5.png" alt="A note can import a TypeScript module living in your vault" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Core functions](https://mnaoumov.dev/obsidian-codescript-toolkit/guides/core-functions/)

### Scripts as commands

Every script in your scripts folder becomes an Obsidian command, so a chore you repeat gets a hotkey without writing a plugin. A startup script runs when Obsidian opens, a scratch script runs a throwaway job, and an `obsidian://` URL runs a script from outside Obsidian. For a one-line experiment, the `CodeScript Toolkit: Run current line or selection and insert its output` command runs the JavaScript under the cursor and writes its result below it ([Run code under the cursor](https://mnaoumov.dev/obsidian-codescript-toolkit/vault/running-scripts-without-a-button/run-code-under-the-cursor/)).

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/HEAD/images/screenshots/screenshot-desktop-4.png"><img src="images/screenshots/screenshot-desktop-4.png" alt="Every script in your folder becomes a command, hotkey and all" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Invocable scripts](https://mnaoumov.dev/obsidian-codescript-toolkit/vault/running-scripts-without-a-button/invocable-scripts/)

### DevTools console

The DevTools console gets the same `require()` as a button, so you can try the Obsidian API, public and internal, or a plugin idea before building anything. A leading `/` loads from your scripts folder, as in `require('/helpers.ts')`.

More: [DevTools console](https://mnaoumov.dev/obsidian-codescript-toolkit/guides/devtools-console/)

### Working with other plugins

Write a helper once, in TypeScript if you like, and `require()` it from `CustomJS`, `Datacore`, `Dataview`, `JS Engine`, `Modules`, `QuickAdd` or `Templater`, instead of pasting a copy into each.

More: [Working with other plugins](https://mnaoumov.dev/obsidian-codescript-toolkit/vault/working-with-other-plugins/readme/)

## Documentation

- [Documentation](https://mnaoumov.dev/obsidian-codescript-toolkit/): the demo vault as a website, one page per feature.
- [Requirements](https://mnaoumov.dev/obsidian-codescript-toolkit/#requirements): the iOS and Android versions the plugin needs on mobile.
- [Where your code lives](https://mnaoumov.dev/obsidian-codescript-toolkit/vault/where-your-code-lives/readme/), [What you can load](https://mnaoumov.dev/obsidian-codescript-toolkit/vault/what-you-can-load/readme/), [Modules you did not write](https://mnaoumov.dev/obsidian-codescript-toolkit/vault/modules-you-did-not-write/readme/), [Loading from somewhere else](https://mnaoumov.dev/obsidian-codescript-toolkit/vault/loading-from-somewhere-else/readme/), [Behavior and performance](https://mnaoumov.dev/obsidian-codescript-toolkit/vault/behavior-and-performance/readme/), [Running scripts without a button](https://mnaoumov.dev/obsidian-codescript-toolkit/vault/running-scripts-without-a-button/readme/) and [Code buttons in depth](https://mnaoumov.dev/obsidian-codescript-toolkit/vault/code-buttons-in-depth/readme/): the rest of the guide, folder by folder.
- [Debugging](https://mnaoumov.dev/obsidian-lib/guides/debugging/): debug messages for this plugin (id: `fix-require-modules`) are hidden by default.
- [Changelog](https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/HEAD/CHANGELOG.md)
- [Contributing](https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/HEAD/CONTRIBUTING.md)
- [Beta versions](https://github.com/mnaoumov/obsidian-codescript-toolkit/releases): install the latest beta with [BRAT](https://community.obsidian.md/plugins/obsidian42-brat), by clicking [Install via BRAT](https://intradeus.github.io/http-protocol-redirector?r=obsidian://brat?plugin=https://github.com/mnaoumov/obsidian-codescript-toolkit).

## See also

[My other Obsidian resources](https://mnaoumov.dev/obsidian/)

| Plugin | Features | How `CodeScript Toolkit` differs |
| --- | --- | --- |
| [`Code Runner`](https://community.obsidian.md/plugins/code-runner) | Code blocks in 17 languages; Python in `WebAssembly`; stdin input; playground APIs | Narrower language scope: JavaScript/TypeScript inside Obsidian, with its API and modules |
| [`Code Suite`](https://community.obsidian.md/plugins/code-suite) | Highlighted, runnable code blocks; shared variables; inline plots; Jupyter and PDF export | Narrower language scope: JavaScript/TypeScript inside Obsidian; no highlighting or export |
| [`Cron`](https://community.obsidian.md/plugins/cron) | Runs commands or user functions on a cron schedule; job locks; sync check | Covers a different trigger: no schedule; script entry points, which `Cron` can run as commands |
| [`CustomJS`](https://community.obsidian.md/plugins/customjs) | Vault JavaScript classes; global object; startup and hotkey scripts | Broader module shapes: TypeScript and ordinary modules; no one-class-per-file requirement |
| [`Execute Code`](https://community.obsidian.md/plugins/execute-code) | Code blocks in 20+ languages; external interpreters | Narrower language scope: JavaScript/TypeScript inside Obsidian, with its API |
| [`Freeform`](https://community.obsidian.md/plugins/freeform) | `freeform` blocks in an isolated iframe; ESM imports from URLs; `display()` | Alternative trust model: full Obsidian access; `require()`, TypeScript and vault modules |
| [`JavaScript Init`](https://community.obsidian.md/plugins/obsidian-javascript-init) | One settings-stored JavaScript snippet at startup | Broader entry points: vault-file startup script, buttons, commands, hotkeys and URLs |
| [`JS Engine`](https://community.obsidian.md/plugins/js-engine) | `js-engine` blocks; Markdown results; view-building API | Overlaps on in-note code; module system and script entry points beyond blocks |
| [`Manta Code Blocks`](https://community.obsidian.md/plugins/runnable-code-blocks) | Editable `run-*` blocks in 24 languages; browser, local-container and remote runtimes | Narrower language scope: JavaScript/TypeScript inside Obsidian; no remote execution |
| [`Modules`](https://community.obsidian.md/plugins/modules) | Vault/Internet JavaScript and TypeScript modules; Markdown modules; source maps | Overlaps on module loading; also code buttons, commands, hotkeys and startup scripts |
| [`Plugin REPL`](https://community.obsidian.md/plugins/plugin-repl) | Evaluates editor lines/selections; inserts results; editor helpers | Alternative execution scope: whole scripts and modules |
| [`Run Code Blocks`](https://community.obsidian.md/plugins/run-code-blocks) | Run button on code blocks via installed interpreters; streaming output; Stop; time limit | Narrower language scope: JavaScript/TypeScript inside Obsidian, with its API; no external process |
| [`RunJS`](https://community.obsidian.md/plugins/runjs) | Named JavaScript snippets; code list, picker, commands, ribbon and startup | Overlaps on script entry points; also TypeScript compilation and `npm` packages |
| [`Safe JS`](https://community.obsidian.md/plugins/safe-js) | Isolated Web Workers; permission-gated API; no DOM, Node.js or app access | Alternative trust model: full Obsidian access; no sandbox |
| [`User Plugins`](https://community.obsidian.md/plugins/obsidian-user-plugins) | Vault JavaScript as small plugins; `onload` instance; commands | Alternative script shape: ordinary modules; notes and commands as entry points |

Last searched for similar plugins on 2026-11-27.

## Rebranding

This plugin was formerly known as `Fix Require Modules`.

The plugin quickly overgrew its original purpose and got way more features than just fixing [`require()`](https://nodejs.org/api/modules.html#requireid) calls. That's why it got a new name.

However, for the backward compatibility, the previous id `fix-require-modules` is still used internally and you might find it

- in plugin folder name;
- in plugin URL;
- in the [Debugging](https://mnaoumov.dev/obsidian-lib/guides/debugging/) entry under [Documentation](#documentation).

## Support

<!-- markdownlint-disable MD033 -->

<a href="https://www.buymeacoffee.com/mnaoumov" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="60" width="217"></a>

<!-- markdownlint-enable MD033 -->

### Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-codescript-toolkit/issues/new/choose), not as blank issues.

To report a bug from inside Obsidian, run the `CodeScript Toolkit: Report a bug` command. It opens the bug form with the plugin version, the Obsidian version and your operating system already filled in. `CodeScript Toolkit: Request a feature` opens the feature request form with the plugin version filled in, and `CodeScript Toolkit: Start a discussion` opens a new question in the repository's Discussions.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-codescript-toolkit/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## License

© [Michael Naumov](https://github.com/mnaoumov/)
