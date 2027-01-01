# Code buttons

A code button is a runnable snippet inside a note: you write JavaScript or TypeScript in a ` ```codescript-toolkit-button ` block, and in Reading view it becomes a button with a results panel underneath. It is the fastest way to keep a one-off script *where it makes sense* — beside the note that explains it — instead of in a folder of files whose names you have to remember. Every button in this vault is one.

```codescript-toolkit-button
---
caption: Click me!
---
import { Notice } from 'obsidian';

new Notice('Hello from a code button');
'the last expression is shown in the results panel below';
```

![Code Button](./attachments/code-button.png)

## The `</>` toggle beside the button

Click it and the button's own source unfolds underneath, syntax-highlighted, so nothing in this vault is a black box — the code you are reading about is the code that just ran. Click it again to fold it away. Right-click the button instead and choose **Copy source** to take that code with you.

You will not see the toggle in your own vault until you ask for it: a button renders alone by default, and `sourceVisibility` turns the toggle on — per button, or for every button at once through **Default code button config** in the plugin's settings, which is what this vault does. [Code button config](<./07 Code buttons in depth/44 Code button config.md>) covers both.

Everything the rest of this vault demonstrates works inside a button: `require()`, `import`, top-level `await`, and TypeScript syntax.

```codescript-toolkit-button
---
caption: Everything at once
---
// CommonJS (cjs) style
const { relativePath } = require('./_assets/CodeScriptToolkit/Paths/relativePath.js');

// ES Modules (esm) style
import { Notice } from 'obsidian';

// Top-level await
const answer = await Promise.resolve(42);

// TypeScript syntax
function describe(value: number): string {
  return `the answer is ${value}`;
}

new Notice(describe(answer));
```

Two companion notes cover the details: [Code button config](<./07 Code buttons in depth/44 Code button config.md>) for every option a button accepts, and [Code button context](<./07 Code buttons in depth/45 Code button context.md>) for the API a running button can call.

## Buttons with no caption

Omit `caption` and the button says `(no caption)`. Fine for a scratch button; name the ones you keep.

```codescript-toolkit-button
import { Notice } from 'obsidian';
const message = 'Button with default caption';
new Notice(message);
console.log(message);
```

## Buttons that remove themselves

`removeAfterExecution` deletes the block from the note once it has run — for a migration you only ever want to perform once. `shouldKeepGap` decides whether the surrounding blank line survives.

after removing button the gap will be left

```codescript-toolkit-button
---
caption: Button in removeAfterExecution mode, keep gap
removeAfterExecution:
  when: always
  shouldKeepGap: true
---
import { Notice } from 'obsidian';
const message = 'Button in removeAfterExecution mode, keep gap';
new Notice(message);
console.log(message);
```

after removing button the gap will be left

after removing button the gap will NOT be left

```codescript-toolkit-button
---
caption: Button in removeAfterExecution mode, no gap
removeAfterExecution:
  when: always
  shouldKeepGap: false
---
import { Notice } from 'obsidian';
const message = 'Button in removeAfterExecution mode, no gap';
new Notice(message);
console.log(message);
```

after removing button the gap will NOT be left

It can also be conditional — remove on success only, so a failed run leaves the button there to retry:

```codescript-toolkit-button
---
caption: Button in removeAfterExecution mode, on success only
removeAfterExecution:
  when: onSuccess
---
import { Notice } from 'obsidian';
new Notice('Ran successfully - this button removes itself on success');
```

```codescript-toolkit-button
---
caption: Button in removeAfterExecution mode, on error only
removeAfterExecution:
  when: onError
---
throw new Error('Failed on purpose - this button removes itself on error');
```

## Buttons that run themselves

`shouldAutoRun` runs the block as soon as the note is rendered — for a note that should show live data the moment you open it.

Such a button also wants `shouldAutoScrollToConsoleMessages: false`. The results panel normally scrolls itself into view as output arrives — right after a click, wrong on render, where nobody clicked anything and the note would jump down to the button the moment you opened it. Like `sourceVisibility`, this vault sets it once for every button rather than per block, which is why you will not find it in the source below. [Code button config](<./07 Code buttons in depth/44 Code button config.md>) covers it.

```codescript-toolkit-button
---
caption: Button in shouldAutoRun=true mode
shouldAutoRun: true
---
import { Notice } from 'obsidian';
const message = 'Button in shouldAutoRun=true mode';
new Notice(message);
console.log(message);
```

`isRaw` goes further: the block renders *only* what your code puts on the page — no button, no console output, no status messages — so a code button can generate part of the note itself. The sentence right below this one is not written in the note; a raw button prints it every time the note is rendered, through the `codeButtonContext` API that [Code button context](<./07 Code buttons in depth/45 Code button context.md>) documents.

```codescript-toolkit-button
---
isRaw: true
---
await codeButtonContext.renderMarkdown(`*Rendered by a raw code button at ${new Date().toLocaleTimeString()}.*`);
```

A raw block whose code renders nothing therefore shows nothing at all. The next one runs on every render and its only trace is the notice it pops:

```codescript-toolkit-button
---
isRaw: true
---
import { Notice } from 'obsidian';
const message = 'Raw button that renders nothing - this notice is its only trace';
new Notice(message);
console.log(message);
```

That is the thing to know about raw blocks: in Reading view an invisible one cannot be clicked, read or deleted, because there is nothing on the page to aim at. Switch to Editing view — `Ctrl + E`, or `Cmd + E` on macOS — and the ` ```codescript-toolkit-button ` block is there in the markdown, where you can edit it or remove it.

## Buttons with less noise

`shouldAutoOutput: false` stops the last expression being echoed; `shouldShowSystemMessages: false` hides the *Executing…* / *Executed successfully* banners; `shouldWrapConsole: false` sends `console.log()` back to DevTools instead of the results panel.

```codescript-toolkit-button
---
caption: Button in shouldAutoOutput=false mode
shouldAutoOutput: false
---
import { Notice } from 'obsidian';
const message = 'Button in shouldAutoOutput=false mode';
new Notice(message);
console.log(message);
```

```codescript-toolkit-button
---
caption: Button in shouldShowSystemMessages=false mode
shouldShowSystemMessages: false
---
import { Notice } from 'obsidian';
const message = 'Button in shouldShowSystemMessages=false mode';
new Notice(message);
console.log(message);
```

```codescript-toolkit-button
---
caption: Button in shouldWrapConsole=false mode
shouldWrapConsole: false
---
import { Notice } from 'obsidian';
const message = 'Button in shouldWrapConsole=false mode';
new Notice(message);
console.log(message);
```

## Old-block-names

Before version 16.1.0 a button was a `code-button` block, and a [script kept in a note](<./02 What you can load/14 Markdown files.md>) was a `code-script` block. Now every block name starts with the plugin's name, so it cannot clash with a block of another plugin:

| Old name      | New name                    |
| ------------- | --------------------------- |
| `code-button` | `codescript-toolkit-button` |
| `code-script` | `codescript-toolkit-script` |

Blocks with the old names still work, but the next major version drops them. If your vault has any, a notice at startup offers to replace them. **Replace...** opens the list of files and changes nothing until you confirm, **Later** asks again at the next start, and **Don't ask again** turns the notice off. You can also run the `CodeScript Toolkit: Replace old code block names` command at any time.

Only the names change, and only in:

- notes, including templates kept as notes;
- text cards of Canvas files.

These you change yourself:

- files in hidden folders, such as `.obsidian`;
- scripts that write a block into a note, because the name is part of their code;
- examples shown inside another code block, which are left as they are and counted in the list;
- CSS snippets that style a button by its block: `.block-language-code-button` is now `.block-language-codescript-toolkit-button`.

If the vault syncs to other devices, update the plugin on all of them first: an older version does not know the new names.

## Caveats

> [!WARNING]
>
> To run a button, the plugin has to match what you clicked back to its source in the note. Two blocks with byte-identical source in the same note cannot be told apart, and the plugin shows an error instead of a button.
>
> ````markdown
> > [!NOTE]
> >
> > ```codescript-toolkit-button
> > // Identical code button source
> > ```
> >
> > ```codescript-toolkit-button
> > // Identical code button source
> > ```
> ````
>
> Change either one — a comment, a config key, anything — and both work again:
>
> ````markdown
> > [!NOTE]
> >
> > ```codescript-toolkit-button
> > // No longer identical code button source
> > ```
> >
> > ```codescript-toolkit-button
> > ---
> > someKey: someValue
> > ---
> > // No longer identical code button source
> > ```
> ````

## Platform support

| Desktop | Mobile |
| ------- | ------ |
| ✅      | ✅     |
