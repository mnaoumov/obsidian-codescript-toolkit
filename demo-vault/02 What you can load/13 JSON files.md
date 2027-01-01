# JSON files

Require a `.json` file and get the parsed object back — no `read` plus `JSON.parse`, no error handling around either. Convenient for configuration, lookup tables, or any data you would rather keep beside your scripts than inline in them.

```codescript-toolkit-button
---
caption: Require JSON files
---
require('/ModuleTypes/module.json');
```

## Platform support

|                                      | Desktop | Mobile |
| ------------------------------------ | ------- | ------ |
| **[`require()`][require]**           | ✅      | ✅     |
| **[`requireAsync()`][requireAsync]** | ✅      | ✅     |

[require]: <../02 Core functions.md#require>
[requireAsync]: <../02 Core functions.md#requireasync>
