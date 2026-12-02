# CodeScript Toolkit

> formerly known as `Fix Require Modules`, see [Rebranding](#rebranding) section for more details

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/mnaoumov) [![GitHub release](https://img.shields.io/github/v/release/mnaoumov/obsidian-codescript-toolkit)](https://github.com/mnaoumov/obsidian-codescript-toolkit/releases) [![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%27fix-require-modules%27%5D.downloads&label=Obsidian%20downloads)](https://community.obsidian.md/plugins/fix-require-modules) [![Minimum Obsidian version](https://img.shields.io/github/manifest-json/minAppVersion/mnaoumov/obsidian-codescript-toolkit?label=Obsidian)](https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/main/manifest.json) [![Coverage: 100%](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://github.com/mnaoumov/obsidian-codescript-toolkit)

An [Obsidian](https://obsidian.md/) plugin that lets you write and run modern JavaScript and TypeScript inside Obsidian — in a note, as a command, on a hotkey, at startup — with a rich module system, bringing you the best practices from the modern development ecosystem.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/HEAD/images/screenshots/screenshot-desktop-1.png"><img src="images/screenshots/screenshot-desktop-1.png" alt="Runnable JavaScript and TypeScript, right in the note" width="600"></a>

<details>
<summary>More screenshots</summary>

<div>
<a href="https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/HEAD/images/screenshots/screenshot-desktop-2.png"><img src="images/screenshots/screenshot-desktop-2.png" alt="Click it and the result appears underneath" width="600"></a>
<a href="https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/HEAD/images/screenshots/screenshot-desktop-3.png"><img src="images/screenshots/screenshot-desktop-3.png" alt="Written as a fenced block, versioned with the note" width="600"></a>
<a href="https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/HEAD/images/screenshots/screenshot-desktop-4.png"><img src="images/screenshots/screenshot-desktop-4.png" alt="Every script in your folder becomes a command, hotkey and all" width="600"></a>
<a href="https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/HEAD/images/screenshots/screenshot-desktop-5.png"><img src="images/screenshots/screenshot-desktop-5.png" alt="A note can import a TypeScript module living in your vault" width="600"></a>
<a href="https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/HEAD/images/screenshots/screenshot-mobile-1.png"><img src="images/screenshots/screenshot-mobile-1.png" alt="Runnable JavaScript and TypeScript, on your phone" width="270"></a>
<a href="https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/HEAD/images/screenshots/screenshot-mobile-2.png"><img src="images/screenshots/screenshot-mobile-2.png" alt="Tap it and the result appears underneath" width="270"></a>
<a href="https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/HEAD/images/screenshots/screenshot-mobile-3.png"><img src="images/screenshots/screenshot-mobile-3.png" alt="Written as a fenced block, versioned with the note" width="270"></a>
<a href="https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/HEAD/images/screenshots/screenshot-mobile-4.png"><img src="images/screenshots/screenshot-mobile-4.png" alt="Every script in your folder becomes a command" width="270"></a>
<a href="https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/HEAD/images/screenshots/screenshot-mobile-5.png"><img src="images/screenshots/screenshot-mobile-5.png" alt="A note can import a TypeScript module living in your vault" width="270"></a>
</div>

</details>

<!-- markdownlint-enable MD033 -->

## Demo vault

**The documentation is an interactive demo vault.** Every feature has a note that explains what it does and why you would want it, followed by a button that runs it for real — so you can read the explanation and execute the example in the same place.

**[Start reading here](<./demo-vault/00 Start.md>)** — it is plain markdown, so it works on `GitHub` with nothing installed.

A copy of the vault ships with every release. You can access it via any of the following:

1. Running the **`CodeScript Toolkit`: Open demo vault** command, on desktop. The command is not available on mobile, so use the next option there.
2. Downloading `fix-require-modules-demo-vault.zip` from the [Releases](https://github.com/mnaoumov/obsidian-codescript-toolkit/releases). It unzips into a single `fix-require-modules-demo-vault-<version>` folder.
3. Browsing its source in [`demo-vault/`](./demo-vault/README.md) in this repository.

If you are not sure where to start, three notes cover most of it: [Core functions](<./demo-vault/02 Core functions.md>) (which of `require()` / `requireAsync()` / `requireAsyncWrapper()` to use), [Code buttons](<./demo-vault/01 Code buttons.md>) (runnable snippets inside a note), and [Invocable scripts](<./demo-vault/06 Running scripts without a button/37 Invocable scripts.md>) (turning a script into an Obsidian command).

## What it does

- Loads CJS/ES modules, TypeScript, JSON, `npm` packages, Node built-ins, `WebAssembly`, ASAR archives and URLs with `require()` — or `await requireAsync()`, which also works on mobile.
- Runs your scripts from a note, an Obsidian command, a hotkey, a startup script, or an `obsidian://` URL.
- Lets you prototype a plugin, and explore the Obsidian API — public and internal — at runtime.
- Enriches scripting capabilities of [DevTools console](https://developer.chrome.com/docs/devtools/console).
- Enriches the scripting plugins you already use:
  - [`CustomJS`](https://community.obsidian.md/plugins/customjs)
  - [`Datacore`](https://blacksmithgu.github.io/datacore/code-views)
  - [`Dataview`](https://blacksmithgu.github.io/obsidian-dataview/api/intro/)
  - [`JS Engine`](https://www.moritzjung.dev/obsidian-js-engine-plugin-docs/)
  - [`Modules`](https://community.obsidian.md/plugins/modules)
  - [`QuickAdd`](https://quickadd.obsidian.guide/)
  - [`Templater`](https://silentvoid13.github.io/Templater/)
  - `My favorite scripting plugin not listed above` — most likely, this plugin can enrich it too.

## Use cases

- **A button in a note that does a job.** Put a ` ```code-button ` block in your daily note template that moves finished tasks, renames attachments or fills in a property, and click it when you need it. See [Code buttons](<./demo-vault/01 Code buttons.md>).
- **A script you run from the command palette or a hotkey.** Every script in your scripts folder becomes a command, so a one-off chore becomes a hotkey without writing a plugin. See [Invocable scripts](<./demo-vault/06 Running scripts without a button/37 Invocable scripts.md>) and [Hotkeys](<./demo-vault/06 Running scripts without a button/42 Hotkeys.md>).
- **A scratch script for the job you will do once.** One note holds a throwaway script you rewrite for whatever comes up, and the `Run scratch script` command runs it without opening the note. See [Scratch script](<./demo-vault/06 Running scripts without a button/40 Scratch script.md>).
- **A one-line experiment right in the note.** Put the cursor on a line of JavaScript, or select a few, and the `Run current line or selection and insert its output` command runs it and writes the result below, with the same `require()` and `app` a code button gets. See [Run code under the cursor](<./demo-vault/06 Running scripts without a button/41 Run code under the cursor.md>).
- **One helper module shared by every scripting plugin.** Write a function once, in TypeScript if you like, and `require()` it from `Dataview`, `Templater`, `QuickAdd` or `CustomJS`, instead of pasting a copy into each. See [Working with other plugins](<./demo-vault/08 Working with other plugins/README.md>).
- **Using an `npm` package in the vault**, such as a date library or a parser. See [NPM modules](<./demo-vault/03 Modules you did not write/25 NPM modules.md>).
- **Trying out the Obsidian API, or a plugin idea, before building anything.** The DevTools console gets the same `require()` as a button. If your scripts folder holds `helpers.ts`, open the console (`Ctrl/Command + Shift + I`) and run:

  ```js
  require('/helpers.ts').summarize(app.workspace.getActiveFile());
  ```

  The leading `/` means the scripts folder. See [DevTools Console](<./demo-vault/03 DevTools Console.md>).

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

## Installation

The plugin is available in [the official Community Plugins repository](https://community.obsidian.md/plugins/fix-require-modules).

### Requirements

On mobile, the plugin runs on the device's own web engine, and it needs a modern one:

- **iOS / iPadOS 16.4 or later.** Older versions cannot even load the plugin: it fails to enable with `Plugin failure: fix-require-modules`. Devices that cannot update past iOS 15, such as the iPad mini 4, are not supported.
- **Android: an up-to-date [Android System WebView](https://play.google.com/store/apps/details?id=com.google.android.webview)** (version 97 or later). If the plugin fails to enable on Android, update that app first.

### Beta versions

To install the latest beta release of this plugin (regardless if it is available in [the official Community Plugins repository](https://community.obsidian.md) or not), follow these steps:

1. Ensure you have the [BRAT plugin](https://community.obsidian.md/plugins/obsidian42-brat) installed and enabled.
2. Click [Install via BRAT](https://intradeus.github.io/http-protocol-redirector?r=obsidian://brat?plugin=https://github.com/mnaoumov/obsidian-codescript-toolkit).
3. An Obsidian pop-up window should appear. In the window, click the `Add plugin` button once and wait a few seconds for the plugin to install.

## Debugging

By default, debug messages for this plugin are hidden. Its debug namespace is its plugin id, `fix-require-modules`, not `codescript-toolkit`: the id kept the plugin's old name (see [Rebranding](#rebranding)). To show the messages, run this in the DevTools console:

```js
window.DEBUG.enable('fix-require-modules');
```

The [debugging guide](https://mnaoumov.dev/obsidian-lib/guides/debugging/) explains how to narrow or widen that namespace.

## Rebranding

This plugin was formerly known as `Fix Require Modules`.

The plugin quickly overgrew its original purpose and got way more features than just fixing [`require()`](https://nodejs.org/api/modules.html#requireid) calls. That's why it got a new name.

However, for the backward compatibility, the previous id `fix-require-modules` is still used internally and you might find it

- in plugin folder name;
- in plugin URL;
- in [Debugging](#debugging) section;

## Changelog

All notable changes to this project will be documented in the [CHANGELOG](./CHANGELOG.md).

## Contributing

Contributions are welcome — see [CONTRIBUTING](./CONTRIBUTING.md) to get set up.

## Support

<!-- markdownlint-disable MD033 -->

<a href="https://www.buymeacoffee.com/mnaoumov" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="60" width="217"></a>

<!-- markdownlint-enable MD033 -->

### Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-codescript-toolkit/issues/new/choose), not as blank issues.

To report a bug from inside Obsidian, run the **`CodeScript Toolkit`: Report a bug** command. It opens the bug form with the plugin version, the Obsidian version and your operating system already filled in.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-codescript-toolkit/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## License

© [Michael Naumov](https://github.com/mnaoumov/)
