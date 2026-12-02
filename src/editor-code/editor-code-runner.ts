/**
 * @file
 *
 * Runs the current line or selection of an editor as JavaScript, and optionally inserts its output below it.
 *
 * Adapted from `Plugin REPL` (https://github.com/talwrii/plugin-repl), its `Execute the current line or selection`
 * and `Execute current line or selection (without printing result)` commands: the selection, or the current line when
 * nothing is selected, is the code, and the output goes on the line after it. That plugin's license:
 *
 * Copyright 2024 @readwithai
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the “Software”), to deal in the Software without restriction, including without limitation the
 * rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
 * permit persons to whom the Software is furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
 * Software.
 *
 * THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
 * WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
 * COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
 * OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */

// cspell:words readwithai -- The licensor's handle in the copyright line above.

import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type {
  App,
  Editor,
  TFile
} from 'obsidian';
import type { Promisable } from 'type-fest';

import { printError } from '@mnaoumov/typescript-lib/error';
import {
  basename,
  dirname
} from '@mnaoumov/typescript-lib/path';
import { ensureNonNullable } from '@mnaoumov/typescript-lib/type-guards';
import { getDataAdapterEx } from '@obsidian-typings/obsidian-public-latest/implementations';

import type { RequireHandlerFactoryComponent } from '../require-handlers/require-handler-factory.ts';

import { formatConsoleArgument } from '../code-buttons/console-wrapper.ts';
import { makeWrapperScript } from '../code-buttons/make-wrapper-script.ts';

type ConsoleMethod = 'debug' | 'error' | 'info' | 'log' | 'warn';

const CONSOLE_METHODS: readonly ConsoleMethod[] = ['debug', 'error', 'info', 'log', 'warn'];

/**
 * The suffix of the module path the code runs under, after the note's own path.
 */
export const EDITOR_CODE_PATH_SUFFIX = '.editor-code.ts';

/**
 * What the wrapped code receives: the same `app` and console redirection a code button gives its code.
 */
interface EditorCodeContext {
  readonly app: App;
  readonly console: Console;
}

interface EditorCodeRunnerConstructorParams {
  readonly app: App;
  readonly pluginNoticeComponent: PluginNoticeComponent;
  readonly requireHandlerFactoryComponent: RequireHandlerFactoryComponent;
}

interface EditorCodeRunnerRunParams {
  readonly editor: Editor;
  readonly file: null | TFile;
  readonly shouldInsertOutput: boolean;
}

/**
 * Runs the editor's current line, or its selection, as JavaScript with the same `require()`, `app` and auto-output a
 * code button gives its code.
 */
export class EditorCodeRunner {
  private readonly app: App;
  private readonly pluginNoticeComponent: PluginNoticeComponent;
  private readonly requireHandlerFactoryComponent: RequireHandlerFactoryComponent;

  public constructor(params: EditorCodeRunnerConstructorParams) {
    this.app = params.app;
    this.pluginNoticeComponent = params.pluginNoticeComponent;
    this.requireHandlerFactoryComponent = params.requireHandlerFactoryComponent;
  }

  /**
   * Runs the selection, or the current line when nothing is selected.
   *
   * What the code prints, and the value of its last expression, is its output: the same lines a code button shows in
   * its results panel. With {@link EditorCodeRunnerRunParams.shouldInsertOutput}, the output goes on the lines after
   * the code; otherwise it is shown in a notice. An error is shown in a notice and printed to the console, and nothing
   * is inserted.
   *
   * @param params - The parameters.
   */
  public async run(params: EditorCodeRunnerRunParams): Promise<void> {
    const { editor, file, shouldInsertOutput } = params;
    const selection = editor.getSelection();
    const code = selection || editor.getLine(editor.getCursor().line);
    const lastCodeLine = editor.getCursor(selection ? 'to' : 'head').line;

    if (!code.trim()) {
      this.pluginNoticeComponent.showNotice('Nothing to run: the current line is empty.');
      return;
    }

    const outputLines: string[] = [];
    try {
      const notePath = file?.path ?? 'Untitled.md';
      const script = makeWrapperScript({
        shouldAutoOutput: true,
        shouldAutoOutputUndefined: false,
        source: code,
        sourceFileName: `${basename(notePath)}${EDITOR_CODE_PATH_SUFFIX}`,
        sourceFolder: file ? dirname(file.path) : ''
      });
      type EditorCodeWrapper = (context: EditorCodeContext) => Promisable<void>;
      const fullPath = file ? getDataAdapterEx(this.app).getFullPath(file.path).replaceAll('\\', '/') : notePath;
      const wrapper = await this.requireHandlerFactoryComponent.requireStringAsync({
        code: script,
        path: `${fullPath}${EDITOR_CODE_PATH_SUFFIX}`
      }) as EditorCodeWrapper;
      await wrapper({
        app: this.app,
        console: makeCapturingConsole(outputLines)
      });
    } catch (error) {
      printError(new Error('Error running the current line or selection', { cause: error }));
      const reason = error instanceof Error ? error.message : String(error);
      this.pluginNoticeComponent.showNotice(`Error running the current line or selection: ${reason}\nSee console for details.`);
      return;
    }

    const output = outputLines.join('\n');
    if (!output) {
      this.pluginNoticeComponent.showNotice('The code ran and printed nothing.');
      return;
    }

    if (!shouldInsertOutput) {
      this.pluginNoticeComponent.showNotice(output);
      return;
    }

    const lineEnd = { ch: editor.getLine(lastCodeLine).length, line: lastCodeLine };
    editor.replaceRange(`\n${output}`, lineEnd);
    // A formatted value can span lines itself, so count the inserted text's lines, not the console calls.
    const insertedLines = output.split('\n');
    editor.setCursor({ ch: ensureNonNullable(insertedLines.at(-1)).length, line: lastCodeLine + insertedLines.length });
  }
}

/**
 * Builds a console that both prints as usual and records each call's formatted text.
 *
 * The original console is captured now, because the wrapped code replaces `window.console` with this one while it
 * runs.
 *
 * @param outputLines - Where each call's formatted text is recorded.
 * @returns The console.
 */
function makeCapturingConsole(outputLines: string[]): Console {
  const originalConsole = console;
  const capturingConsole = { ...originalConsole };
  for (const method of CONSOLE_METHODS) {
    capturingConsole[method] = (...$arguments: unknown[]): void => {
      originalConsole[method](...$arguments);
      outputLines.push($arguments.map((argument) => formatConsoleArgument(argument)).join(' '));
    };
  }
  return capturingConsole;
}
