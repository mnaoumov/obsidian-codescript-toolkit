# Markdown files

Keep code in a note and require it like a module. The code lives in a ` ```codescript-toolkit-script ` block, so the note stays readable, linkable and searchable — you can write the explanation and the implementation in the same place instead of splitting them across a note and a `.js` file.

```codescript-toolkit-button
---
caption: Require Markdown files
---
const { markdown } = require('/ModuleTypes/module.md');
markdown();
```

## Options

One note can hold several script blocks. The first is the default; any block whose first line is `// codeScriptName: <name>` can be requested by name with `?codeScriptName=<name>`:

```codescript-toolkit-button
---
caption: Require Markdown files with named script block
---
const { markdownWithNamedScriptBlock } = require('/ModuleTypes/module.md?codeScriptName=namedScriptBlock');
markdownWithNamedScriptBlock();
```

The note this loads looks like:

````markdown
```codescript-toolkit-script
export function charlie(): void {
}
```

```codescript-toolkit-script
// codeScriptName: bravo
export function delta(): void {
}
```
````

Properties change which block is the default and whether the note is invocable:

````markdown
---
codeScriptToolkit:
  defaultCodeScriptName: alpha
  invocableCodeScriptName: bravo
  isInvocable: true
---
````

| Key                       | Meaning                                                                                                                       |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `defaultCodeScriptName`   | which block to use when `?codeScriptName=...` is omitted                                                                      |
| `invocableCodeScriptName` | which block to run via [Invoke scripts](<../06 Running scripts without a button/38 Invoke scripts.md>)                        |
| `isInvocable`             | whether this note appears in the [Invoke scripts](<../06 Running scripts without a button/38 Invoke scripts.md>) command list |

```codescript-toolkit-button
---
caption: Require Markdown files with default named script block
---
const { markdownWithDefaultNamedScriptBlock } = require('/ModuleTypes/defaultNamedModule.md');
markdownWithDefaultNamedScriptBlock();
```

## The old block name

Before version 16.1.0 this block was called `code-script`. The old name works until the next major version, and the plugin can replace it across your vault: see [Old block names](<../01 Code buttons.md#old-block-names>).

## Invocable markdown modules

Two notes in this vault set `isInvocable: true`, so they show up as commands you can run from the `Command Palette`:

- `CodeScript Toolkit: Invoke script: invocableMarkdownModule.md`
- `CodeScript Toolkit: Invoke script: namedInvocableMarkdownModule.md`

## Platform support

|                                      | Desktop | Mobile |
| ------------------------------------ | ------- | ------ |
| **[`require()`][require]**           | ✅      | ✅     |
| **[`requireAsync()`][requireAsync]** | ✅      | ✅     |

[require]: <../02 Core functions.md#require>
[requireAsync]: <../02 Core functions.md#requireasync>
