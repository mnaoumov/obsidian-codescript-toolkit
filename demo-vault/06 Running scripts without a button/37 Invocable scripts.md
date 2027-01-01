# Invocable scripts

Turn a script into a real Obsidian command. Export an `invoke()` function and the script appears in the `Command Palette`, ready to be run, bound to a [hotkey](<./42 Hotkeys.md>), or called from anywhere commands can be called — no plugin to write, no manifest, no reload.

Every script below lives in this vault's invocable-scripts folder. Open the `Command Palette` and run any of them:

- `CodeScript Toolkit: Invoke script: cjsSync.cjs`
- `CodeScript Toolkit: Invoke script: cjsAsync.cjs`
- `CodeScript Toolkit: Invoke script: mjsSync.mjs`
- `CodeScript Toolkit: Invoke script: mjsAsync.mjs`
- `CodeScript Toolkit: Invoke script: ctsSync.cts`
- `CodeScript Toolkit: Invoke script: ctsAsync.cts`
- `CodeScript Toolkit: Invoke script: mtsSync.mts`
- `CodeScript Toolkit: Invoke script: mtsAsync.mts`
- `CodeScript Toolkit: Invoke script: InvokeCommands/callback.ts`
- `CodeScript Toolkit: Invoke script: InvokeCommands/checkCallback.ts`
- `CodeScript Toolkit: Invoke script: InvokeCommands/editorCallback.ts`
- `CodeScript Toolkit: Invoke script: InvokeCommands/editorCheckCallback.ts`
- `CodeScript Toolkit: Custom name`
- `CodeScript Toolkit: Async built command`

## Options

A script becomes invocable by exporting one of:

- `export function invoke(app: App): void`
- `export async function invoke(app: App): Promise<void>`
- `export function buildInvokeCommand(app: App): Partial<Command>`
- `export async function buildInvokeCommand(app: App): Promise<Partial<Command>>`

in any supported module format:

```ts
// cjs sync
exports.invoke = (app) => {
  console.log('cjs sync');
};

// cjs async
exports.invoke = async (app) => {
  console.log('cjs async');
  await Promise.resolve();
};

// mjs sync
export function invoke(app) {
  console.log('mjs sync');
}

// mjs async
export async function invoke(app) {
  console.log('mjs async');
  await Promise.resolve();
}

// cts sync
import type { App } from 'obsidian';
exports.invoke = (app: App): void => {
  console.log('cts sync');
};

// mts async
import type { App } from 'obsidian';
export async function invoke(app: App): Promise<void> {
  console.log('mts async');
  await Promise.resolve();
}
```

## `buildInvokeCommand()`

`invoke()` gives you a command that always runs. `buildInvokeCommand()` gives you the full [Obsidian command](https://docs.obsidian.md/Plugins/User+interface/Commands) instead — so the command can name itself, decide whether it is currently available, or act on the active editor. Unlike a real plugin command, `id` and `name` may be omitted and are generated for you.

Specify one of `callback` / `checkCallback` / `editorCallback` / `editorCheckCallback`. The `app` is passed in, so callbacks simply close over it — lambdas are fine, no `this` binding involved.

```ts
import type {
  App,
  Command
} from 'obsidian';

export function buildInvokeCommand(app: App): Partial<Command> {
  return {
    checkCallback: (checking: boolean): boolean => {
      const file = app.workspace.getActiveFile();
      if (!file) {
        return false;
      }

      if (!checking) {
        console.log(file.path);
      }

      return true;
    }
  };
}
```

It may be `async`, which lets you build the command from data you have to load first — such as its own name:

```ts
import type {
  App,
  Command
} from 'obsidian';

export async function buildInvokeCommand(app: App): Promise<Partial<Command>> {
  const config = JSON.parse(await app.vault.adapter.read('config.json')) as { commandName: string };

  return {
    callback: (): void => {
      console.log(`Invoked ${config.commandName}`);
    },
    name: config.commandName
  };
}
```

`buildInvokeCommand()` is called once, when the script is registered.

## When a script runs

> [!WARNING]
>
> Registering a script runs it. To read a script's exports, the plugin loads the whole module, so its top-level code and `buildInvokeCommand()` run as soon as the script is registered, before you invoke anything. Registration happens when the plugin loads, when its settings change, and whenever a file in the folder changes. Scripts have full access to the app and, on desktop, to Node.js. Anyone who can write to this folder, for example through a synced or shared vault, can run code on your device.

That is why nothing in the folder is registered until you trust it on this device. The first time the plugin finds an untrusted folder, it asks whether to trust it. Answer **Don't trust** and none of its scripts is registered; you are asked again after a restart, or when you choose a script with the `Invoke script: <<Choose>>` command. You can trust the folder, or untrust it, at any time with the **Trust invocable scripts folder** button in the plugin's settings, or with the `CodeScript Toolkit: Trust invocable scripts folder` and `CodeScript Toolkit: Untrust invocable scripts folder` commands.

Trust is stored in this device's `localStorage`, which is never synced, so every device asks on its own. The device keeps a list of the folders you trusted, the way VS Code's workspace trust does:

- pointing the setting at a folder you have not trusted asks again, but switching back to a folder you trusted before does not;
- a folder inside a trusted folder is trusted too, since whoever can write the outer folder can already write the inner one;
- the **Trusted folders** section of the settings lists every trusted folder, with a **Remove** button for each. Removing the one that covers the current folder stops its scripts until you trust it again;
- untrusting the current folder also removes every trusted folder that contains it, otherwise it would stay trusted through them.

The two buttons in the next section trust this vault's folder for you, since you clicked them.

## Caveats

> [!NOTE]
>
> A script that exports none of the above still gets a command registered. The missing export is reported to the console and shown as a notice when the script is registered, and again whenever the command is invoked — so a broken script stays visible instead of silently disappearing.

A script whose `buildInvokeCommand()` fails behaves the same way:

> [!WARNING]
>
> If `buildInvokeCommand()` throws, the error is reported right away, when the script is registered. Its command is still registered and stays in the [`Command Palette`](https://help.obsidian.md/Plugins/Command+palette), but invoking it only repeats that error.

`Deprecated/deprecatedInvokeCommand.ts` in this vault fails on purpose: it exports the removed `invokeCommand` object instead of a `buildInvokeCommand()` function. It is kept outside the invocable scripts folder, so nothing registers it — and nothing fails — while you are reading. Copy it in and the plugin registers it like any other script, which is the moment the deprecation is reported:

```codescript-toolkit-button
---
caption: 'Add the deliberately broken script'
---
const { waitForInvocableCommand } = require('/demoSetup.ts');

const RELATIVE_SCRIPT_PATH = 'InvokeCommands/deprecatedInvokeCommand.ts';
const PARKED_PATH = '_assets/CodeScriptToolkit/Deprecated/deprecatedInvokeCommand.ts';
const INVOCABLE_PATH = `_assets/CodeScriptToolkit/Invocables/${RELATIVE_SCRIPT_PATH}`;

await app.vault.adapter.write(INVOCABLE_PATH, await app.vault.adapter.read(PARKED_PATH));
await waitForInvocableCommand(app, RELATIVE_SCRIPT_PATH, true);

'the deprecation has just been reported — as a notice, and as a full stack in the DevTools console';
```

That is the registration half. For the other half, open the [`Command Palette`](https://help.obsidian.md/Plugins/Command+palette) and run `CodeScript Toolkit: Invoke script: InvokeCommands/deprecatedInvokeCommand.ts`: the command is there like any other, but invoking it only repeats the same error, and the `callback` the script exports never runs. [DevTools Console](<../03 DevTools Console.md>) shows you where to read the stack.

When you have seen enough, take it back out:

```codescript-toolkit-button
---
caption: 'Remove the deliberately broken script'
---
const { waitForInvocableCommand } = require('/demoSetup.ts');

const RELATIVE_SCRIPT_PATH = 'InvokeCommands/deprecatedInvokeCommand.ts';
const INVOCABLE_PATH = `_assets/CodeScriptToolkit/Invocables/${RELATIVE_SCRIPT_PATH}`;

await app.vault.adapter.remove(INVOCABLE_PATH);
await waitForInvocableCommand(app, RELATIVE_SCRIPT_PATH, false);

'the command is gone, and the script is back to being inert';
```

> [!WARNING]
>
> Until you remove it, the script really is in the invocable scripts folder — so this vault reports that same error on every load, before you have clicked anything.

## Migrating from `invokeCommand`

A script could once export an `invokeCommand` object rather than a function building it:

```ts
// No longer supported.
export const invokeCommand: Partial<Command> = {
  checkCallback(checking: boolean): boolean { // concise method syntax, so that `this.app` is available
    // ...
  }
};
```

Rewrite it as a `buildInvokeCommand()` function, using the `app` argument in place of `this.app`:

```ts
import type {
  App,
  Command
} from 'obsidian';

export function buildInvokeCommand(app: App): Partial<Command> {
  return {
    checkCallback: (checking: boolean): boolean => { // lambdas are fine now, no `this` binding is involved
      // ...
    }
  };
}
```

## Platform support

| Desktop | Mobile |
| ------- | ------ |
| ✅      | ✅     |
