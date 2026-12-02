import type {
  Editor,
  MarkdownFileInfo,
  TFile
} from 'obsidian';

import { noopAsync } from '@mnaoumov/typescript-lib/function';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { EditorCodeRunner } from '../editor-code/editor-code-runner.ts';

import { RunEditorCodeAndInsertOutputCommandHandler } from './run-editor-code-and-insert-output-command-handler.ts';

interface RunEditorCodeAndInsertOutputCommandHandlerPrivateApi {
  readonly executeEditor: (editor: Editor, context: MarkdownFileInfo) => Promise<void>;
}

describe('RunEditorCodeAndInsertOutputCommandHandler', () => {
  it('should run the code and insert its output for the editor and its note', async () => {
    const run = vi.fn<EditorCodeRunner['run']>(async () => {
      await noopAsync();
    });
    const handler = new RunEditorCodeAndInsertOutputCommandHandler(strictProxy<EditorCodeRunner>({ run }));
    const editor = castTo<Editor>({});
    const file = castTo<TFile>({ path: 'Note.md' });

    await castTo<RunEditorCodeAndInsertOutputCommandHandlerPrivateApi>(handler).executeEditor(editor, castTo<MarkdownFileInfo>({ file }));

    expect(run).toHaveBeenCalledWith({ editor, file, shouldInsertOutput: true });
  });
});
