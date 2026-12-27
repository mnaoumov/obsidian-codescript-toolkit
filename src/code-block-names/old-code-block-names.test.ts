import {
  describe,
  expect,
  it
} from 'vitest';

import {
  replaceOldCodeBlockNames,
  replaceOldCodeBlockNamesInCanvas
} from './old-code-block-names.ts';

describe('replaceOldCodeBlockNames', () => {
  it.each([
    ['backticks', '```code-button\nx\n```\n', '```codescript-toolkit-button\nx\n```\n'],
    ['tildes', '~~~code-button\nx\n~~~\n', '~~~codescript-toolkit-button\nx\n~~~\n'],
    ['longer backticks', '````code-script\nx\n````\n', '````codescript-toolkit-script\nx\n````\n'],
    ['longer tildes', '~~~~code-script\nx\n~~~~\n', '~~~~codescript-toolkit-script\nx\n~~~~\n'],
    ['spaces before the name and text after it', '```  code-button  Run raw\nx\n```\n', '```  codescript-toolkit-button  Run raw\nx\n```\n'],
    ['an indent of three spaces', '   ```code-button\n   x\n   ```\n', '   ```codescript-toolkit-button\n   x\n   ```\n'],
    ['a list item', '- a\n\n  ```code-button\n  x\n  ```\n', '- a\n\n  ```codescript-toolkit-button\n  x\n  ```\n'],
    ['a list item indented with a tab', '- a\n\t```code-button\n\tx\n\t```\n', '- a\n\t```codescript-toolkit-button\n\tx\n\t```\n'],
    ['a numbered list item', '1. a\n   ```code-button\n   x\n   ```\n', '1. a\n   ```codescript-toolkit-button\n   x\n   ```\n'],
    ['a quote', '> ```code-button\n> x\n> ```\n', '> ```codescript-toolkit-button\n> x\n> ```\n'],
    ['a list in a nested callout', '> [!note] A\n> > [!tip]\n> > - a\n> >   ~~~ code-button\n> >   x\n> >   ~~~\n', '> [!note] A\n> > [!tip]\n> > - a\n> >   ~~~ codescript-toolkit-button\n> >   x\n> >   ~~~\n'],
    ['a script hidden in a comment', '%%\n\n```code-script\nx\n```\n\n%%\n', '%%\n\n```codescript-toolkit-script\nx\n```\n\n%%\n'],
    ['an unclosed fence', '```code-button\nx', '```codescript-toolkit-button\nx'],
    ['CRLF line endings', '---\r\na: 1\r\n---\r\n\r\n```code-button\r\nx\r\n```\r\n', '---\r\na: 1\r\n---\r\n\r\n```codescript-toolkit-button\r\nx\r\n```\r\n']
  ])('should replace the name in %s', (_name, markdown, expected) => {
    expect(replaceOldCodeBlockNames(markdown)).toEqual({ content: expected, exampleCount: 0, replacedCount: 1 });
  });

  it.each([
    ['prose', 'Use `code-button` or code-script.\n'],
    ['a longer name', '```code-button-2\nx\n```\n'],
    ['the new names', '```codescript-toolkit-button\nx\n```\n'],
    ['another language', '```ts\nconst name = "code-button";\n```\n'],
    ['no names at all', 'Hello\n']
  ])('should leave %s alone', (_name, markdown) => {
    expect(replaceOldCodeBlockNames(markdown)).toEqual({ content: markdown, exampleCount: 0, replacedCount: 0 });
  });

  it('should replace every block and nothing else', () => {
    const markdown = 'code-button\n\n```code-button\ncode-button\n```\n\n  tail  \n\n~~~code-script\ncode-script\n~~~\n';

    expect(replaceOldCodeBlockNames(markdown)).toEqual({
      content: 'code-button\n\n```codescript-toolkit-button\ncode-button\n```\n\n  tail  \n\n~~~codescript-toolkit-script\ncode-script\n~~~\n',
      exampleCount: 0,
      replacedCount: 2
    });
  });

  it('should count a fence indented as code as an example', () => {
    const markdown = 'a\n\n    ```code-button\n    x\n    ```\n';

    expect(replaceOldCodeBlockNames(markdown)).toEqual({ content: markdown, exampleCount: 1, replacedCount: 0 });
  });

  it('should count the examples inside another code block and leave them alone', () => {
    const example = '````md\n```code-button\nx\n```\n\n- ~~~ code-script\n````\n';

    expect(replaceOldCodeBlockNames(`${example}\n\`\`\`code-button\nx\n\`\`\`\n`)).toEqual({
      content: `${example}\n\`\`\`codescript-toolkit-button\nx\n\`\`\`\n`,
      exampleCount: 2,
      replacedCount: 1
    });
  });
});

describe('replaceOldCodeBlockNamesInCanvas', () => {
  it('should replace the names in the text cards and keep the formatting of the file', () => {
    const canvas = '{\n\t"nodes":[\n\t\t{"id":"1","type":"text","text":"```code-button\\nx \\u0041 \\"q\\"\\n```","x":0},\n\t\t{"id":"2","type":"text","text":"code-button \\u0041"},\n\t\t{"id":"3","type":"file","file":"code-button.md"}\n\t],\n\t"edges":[]\n}';

    expect(replaceOldCodeBlockNamesInCanvas(canvas)).toEqual({
      content: canvas.replace('```code-button\\nx \\u0041', '```codescript-toolkit-button\\nx A'),
      exampleCount: 0,
      replacedCount: 1
    });
  });

  it.each([
    ['a canvas with no old name', '{"nodes":[{"type":"text","text":"Hello"}]}'],
    ['a canvas that only mentions a name', '{"nodes":[{"type":"text","text":"code-button"},{"type":"text"}]}'],
    ['a file with no nodes', '{"code-button":1}'],
    ['a file holding null', 'null'],
    ['a broken file', '{"code-button"']
  ])('should leave %s alone', (_name, canvas) => {
    expect(replaceOldCodeBlockNamesInCanvas(canvas)).toEqual({ content: canvas, exampleCount: 0, replacedCount: 0 });
  });
});
