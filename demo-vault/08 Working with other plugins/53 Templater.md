# [`Templater`](https://silentvoid13.github.io/Templater/) scripts

`Templater` scripts live inside templates, where long inline code is hard to maintain. Requiring a module instead keeps the template readable, and a code button can render a template on demand.

## Prerequisite

`Templater` is not bundled with this demo vault. Install and enable it first:

```codescript-toolkit-button
---
caption: Install and enable Templater
---
await require('/demoSetup.ts').installConfigureEnable(app, 'templater-obsidian');
```

## Run `CodeScript Toolkit` from `Templater`

Invoke `Templater: Open insert template modal` → `RunCodeScriptToolkitFromTemplater` command.

## Run `Templater` from `CodeScript Toolkit`

```codescript-toolkit-button
---
caption: Run Templater from CodeScript Toolkit
---
const message = 'Run Templater from CodeScript Toolkit. See parsed template in the console';
new Notice(message);
console.log(message);
const templateFile = app.vault.getFileByPath('_assets/Templater/TestTemplate.md');;
const template = await app.plugins.plugins['templater-obsidian'].templater.read_and_parse_template({
  run_mode: 4,
  target_file: templateFile,
  template_file: templateFile
});
console.log(template);
```
