---
codeScriptToolkit:
  invocableCodeScriptName: namedInvocableMarkdownModule
  isInvocable: true
---

```codescript-toolkit-script
// codeScriptName: namedInvocableMarkdownModule
export function invoke() {
  const message = 'Named invocable markdown module';
  new Notice(message);
  console.log(message);
}
```
