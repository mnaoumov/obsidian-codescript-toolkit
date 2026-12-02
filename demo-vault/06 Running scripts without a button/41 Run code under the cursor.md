# Run code under the cursor

Sometimes you want to try one line of JavaScript, not write a script: check what a call returns, count something, or compute a value to paste into the note. Put the cursor on that line, or select several lines, and run a command. There is no code block to write and no button to click, and it works in any note.

Two commands do this:

- `CodeScript Toolkit: Run current line or selection and insert its output` runs the code and writes its output on the lines below it, where you can keep it or delete it;
- `CodeScript Toolkit: Run current line or selection` runs the code and shows its output in a notice, leaving the note as it was.

Switch this note to editing view, put the cursor on one of the lines below, and run the first command:

```js
app.vault.getMarkdownFiles().length
```

```js
new Date().toISOString().slice(0, 10)
```

With several lines selected, they run together as one piece of code:

```js
const notes = app.vault.getMarkdownFiles();
const largest = notes.reduce((a, b) => (a.stat.size >= b.stat.size ? a : b));
console.log('Notes:', notes.length);
largest.path
```

The command inserts `Notes: <count>` and then the path of the largest note: everything the code printed, followed by the value of its last expression.

## Options

The code runs the way a [code button](<../01 Code buttons.md>) runs it:

- `app` is available, and so are `require()` and `requireAsync()`. A relative path such as `require('./helper.ts')` resolves from the note's own folder;
- `import` and `await` work;
- the output is what a code button with the default [`autoOutput`](<../07 Code buttons in depth/44 Code button config.md>) would show in its results panel: each `console` call, then the value of the last expression unless it is `undefined`.

Bind either command to a [hotkey](<./42 Hotkeys.md>), and running a line is one keystroke.

## Caveats

- An error is shown in a notice and printed to the console with its stack, and nothing is inserted.
- A line holding only a string literal, such as `"hello"`, is a directive in JavaScript rather than an expression, so it prints nothing. Wrap it in parentheses, `("hello")`, to see its value.
- The code is whatever text is on the line, so a line inside a Markdown list or quote still carries its `-` or `>` marker, which becomes part of the code: it fails to run or computes something else. Select just the code instead.
- `codeButtonContext` is not available, because there is no button. `app` and `console` are the only parts of it the code gets.

## Platform support

| Desktop | Mobile |
| ------- | ------ |
| ✅      | ✅     |

The idea comes from the [`Plugin REPL`](https://github.com/talwrii/plugin-repl) plugin, released under the MIT license.
