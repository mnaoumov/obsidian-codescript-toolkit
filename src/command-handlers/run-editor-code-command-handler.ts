import type {
  Editor,
  MarkdownFileInfo
} from 'obsidian';

import { EditorCommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/editor-command-handler';

import type { EditorCodeRunner } from '../editor-code/editor-code-runner.ts';

export class RunEditorCodeCommandHandler extends EditorCommandHandler {
  public constructor(private readonly editorCodeRunner: EditorCodeRunner) {
    super({
      icon: 'play',
      id: 'run-editor-code',
      name: 'Run current line or selection'
    });
  }

  protected override async executeEditor(editor: Editor, context: MarkdownFileInfo): Promise<void> {
    await this.editorCodeRunner.run({ editor, file: context.file, shouldInsertOutput: false });
  }
}
