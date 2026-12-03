import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type {
  App,
  Editor as EditorOriginal,
  TFile
} from 'obsidian';
import type { Mock } from 'vitest';

import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  Editor,
  App as ObsidianTestApp
} from 'obsidian-test-mocks/obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { RequireHandlerFactoryComponent } from '../require-handlers/require-handler-factory.ts';
import type { RequireStringAsyncParams } from '../require-handlers/require-handler.ts';

import {
  EDITOR_CODE_PATH_SUFFIX,
  EditorCodeRunner
} from './editor-code-runner.ts';

const mockPrintError = vi.fn();

// Only `printError` is stubbed, so the test can assert what was reported; every other export stays real.
vi.mock('@mnaoumov/typescript-lib/error', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mnaoumov/typescript-lib/error')>()),
  printError: (...$arguments: unknown[]): unknown => (mockPrintError as (...a: unknown[]) => unknown)(...$arguments)
}));

interface CreateFixtureParams {
  readonly content: string;
  readonly hasFile?: boolean;
}

interface Fixture {
  readonly app: App;
  readonly editor: EditorOriginal;
  readonly file: null | TFile;
  readonly requireStringAsync: Mock<(params: RequireStringAsyncParams) => Promise<unknown>>;
  readonly runner: EditorCodeRunner;
  readonly showNotice: Mock<PluginNoticeComponent['showNotice']>;
}

class TestEditor extends Editor {}

function createFixture(params: CreateFixtureParams): Fixture {
  const app = ObsidianTestApp.createConfigured__({ files: { 'Folder/Note.md': params.content } }).asOriginalType__();
  const file = params.hasFile === false ? null : app.vault.getFileByPath('Folder/Note.md');
  const editor = new TestEditor().asOriginalType__();
  editor.setValue(params.content);
  const showNotice = vi.fn<PluginNoticeComponent['showNotice']>();
  // Evaluates the wrapped CommonJS module the way the real require handler does, minus the module resolution.
  const requireStringAsync = vi.fn<(params: RequireStringAsyncParams) => Promise<unknown>>((requireParams) => {
    const $module = { exports: {} as unknown };
    // eslint-disable-next-line no-new-func, @typescript-eslint/no-implied-eval -- The test stands in for the require handler, which evaluates the transpiled module.
    const evaluateModule = new Function('module', 'exports', requireParams.code) as (moduleObject: object, moduleExports: unknown) => void;
    evaluateModule($module, $module.exports);
    return Promise.resolve($module.exports);
  });
  const runner = new EditorCodeRunner({
    app,
    pluginNoticeComponent: strictProxy<PluginNoticeComponent>({ showNotice }),
    requireHandlerFactoryComponent: strictProxy<RequireHandlerFactoryComponent>({ requireStringAsync })
  });
  return { app, editor, file, requireStringAsync, runner, showNotice };
}

describe('EditorCodeRunner', () => {
  beforeEach(() => {
    mockPrintError.mockClear();
    vi.spyOn(console, 'log').mockImplementation(() => {
      // Keeps the test output clean; the runner still records what it prints.
    });
  });

  it('should run the current line and insert its value below it', async () => {
    const { editor, file, runner } = createFixture({ content: 'before\n1 + 2\nafter' });
    editor.setCursor({ ch: 2, line: 1 });

    await runner.run({ editor, file, shouldInsertOutput: true });

    expect(editor.getValue()).toBe('before\n1 + 2\n3\nafter');
    expect(editor.getCursor()).toEqual({ ch: 1, line: 2 });
  });

  it('should run the selection and insert its output after the selection\'s last line', async () => {
    const { editor, file, runner } = createFixture({ content: 'const a = 2;\nconsole.log(\'a is\', a);\na * 10\nrest' });
    editor.setSelection({ ch: 0, line: 0 }, { ch: 6, line: 2 });

    await runner.run({ editor, file, shouldInsertOutput: true });

    expect(editor.getValue()).toBe('const a = 2;\nconsole.log(\'a is\', a);\na * 10\na is 2\n20\nrest');
  });

  it('should insert a value that formats to several lines and put the cursor at its end', async () => {
    const { editor, file, runner } = createFixture({ content: '({ b: 1, a: [1] })' });

    await runner.run({ editor, file, shouldInsertOutput: true });

    const lines = editor.getValue().split('\n');
    expect(lines[0]).toBe('({ b: 1, a: [1] })');
    expect(lines.length).toBeGreaterThan(2);
    expect(editor.getCursor()).toEqual({ ch: (lines.at(-1) ?? '').length, line: lines.length - 1 });
  });

  it('should show the output in a notice and leave the note alone without insertion', async () => {
    const { editor, file, runner, showNotice } = createFixture({ content: '"hel" + "lo"' });

    await runner.run({ editor, file, shouldInsertOutput: false });

    expect(editor.getValue()).toBe('"hel" + "lo"');
    expect(showNotice).toHaveBeenCalledWith('hello');
  });

  it('should give the code app and run it under a path next to the note', async () => {
    const { app, editor, file, requireStringAsync, runner, showNotice } = createFixture({ content: 'app === globalThis.__testApp' });
    Object.assign(globalThis, { __testApp: app });

    await runner.run({ editor, file, shouldInsertOutput: false });

    expect(showNotice).toHaveBeenCalledWith('true');
    expect(requireStringAsync.mock.calls[0]?.[0].path).toMatch(new RegExp(String.raw`Folder/Note\.md${EDITOR_CODE_PATH_SUFFIX.replaceAll('.', '\\.')}$`, 'u'));
  });

  it('should run code in a note with no file under a placeholder path', async () => {
    const { editor, requireStringAsync, runner, showNotice } = createFixture({ content: '42', hasFile: false });

    await runner.run({ editor, file: null, shouldInsertOutput: false });

    expect(showNotice).toHaveBeenCalledWith('42');
    expect(requireStringAsync.mock.calls[0]?.[0].path).toBe(`Untitled.md${EDITOR_CODE_PATH_SUFFIX}`);
  });

  it('should say so when the code prints nothing', async () => {
    const { editor, file, runner, showNotice } = createFixture({ content: 'let x = 1;' });

    await runner.run({ editor, file, shouldInsertOutput: true });

    expect(editor.getValue()).toBe('let x = 1;');
    expect(showNotice).toHaveBeenCalledWith('The code ran and printed nothing.');
  });

  it('should refuse an empty line without running anything', async () => {
    const { editor, file, requireStringAsync, runner, showNotice } = createFixture({ content: ' '.repeat(3) });

    await runner.run({ editor, file, shouldInsertOutput: true });

    expect(requireStringAsync).not.toHaveBeenCalled();
    expect(showNotice).toHaveBeenCalledWith('Nothing to run: the current line is empty.');
  });

  it('should report an error and insert nothing', async () => {
    const { editor, file, runner, showNotice } = createFixture({ content: 'throw new Error("boom")' });

    await runner.run({ editor, file, shouldInsertOutput: true });

    expect(editor.getValue()).toBe('throw new Error("boom")');
    expect(showNotice).toHaveBeenCalledWith('Error running the current line or selection: boom\nSee console for details.');
    expect(mockPrintError).toHaveBeenCalledOnce();
  });

  it('should report a thrown non-error value', async () => {
    const { editor, file, runner, showNotice } = createFixture({ content: 'throw "plain"' });

    await runner.run({ editor, file, shouldInsertOutput: false });

    expect(showNotice).toHaveBeenCalledWith('Error running the current line or selection: plain\nSee console for details.');
  });
});
