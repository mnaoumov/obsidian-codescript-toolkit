import { evalInObsidian } from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

const NOTE_PATH = 'EditorCode/Note.md';
const HELPER_PATH = 'EditorCode/helper.js';
const PLUGIN_ID = 'fix-require-modules';
const INTERVAL_MS = 50;
const TIMEOUT_MS = 10_000;

interface RunInNoteParams {
  readonly commandId: string;
  readonly content: string;
  readonly cursorLine: number;
}

beforeAll(async () => {
  const vault = getTemporaryVault();

  vault.populate({
    [HELPER_PATH]: 'exports.double = (x) => x * 2;\n',
    [NOTE_PATH]: ''
  });

  await evalInObsidian({
    async callback({ app, pluginId }) {
      await app.plugins.disablePlugin(pluginId);
      await app.plugins.enablePlugin(pluginId);
    },
    input: { pluginId: PLUGIN_ID },
    vaultPath: vault.path
  });
}, 30_000);

async function runInNote(params: RunInNoteParams): Promise<string> {
  return await evalInObsidian({
    async callback({ app, commandId, content, cursorLine, intervalMs, lib: { waitUntil }, notePath, pluginId, timeoutMs }) {
      const file = app.vault.getFileByPath(notePath);
      if (!file) {
        throw new Error(`${notePath} is missing`);
      }
      await app.vault.modify(file, content);
      const leaf = app.workspace.getLeaf(false);
      await leaf.openFile(file, { state: { mode: 'source' } });
      const editor = app.workspace.activeEditor?.editor;
      if (!editor) {
        throw new Error('No active editor');
      }
      await waitUntil({
        intervalInMilliseconds: intervalMs,
        message: 'The editor must show the note',
        predicate: (): boolean => editor.getValue() === content,
        timeoutInMilliseconds: timeoutMs
      });
      editor.setCursor({ ch: 0, line: cursorLine });

      app.commands.executeCommandById(`${pluginId}:${commandId}`);

      await waitUntil({
        intervalInMilliseconds: intervalMs,
        message: 'An inserting command must change the note',
        predicate: (): boolean => editor.getValue() !== content || commandId === 'run-editor-code',
        timeoutInMilliseconds: timeoutMs
      });
      return editor.getValue();
    },
    input: { ...params, intervalMs: INTERVAL_MS, notePath: NOTE_PATH, pluginId: PLUGIN_ID, timeoutMs: TIMEOUT_MS },
    vaultPath: getTemporaryVault().path
  });
}

describe('Run current line or selection', () => {
  it('should insert the value of the current line below it', async () => {
    const value = await runInNote({
      commandId: 'run-editor-code-and-insert-output',
      content: 'Text\nMath.max(3, 7) * app.vault.getName().length / app.vault.getName().length\nMore',
      cursorLine: 1
    });

    expect(value).toBe('Text\nMath.max(3, 7) * app.vault.getName().length / app.vault.getName().length\n7\nMore');
  });

  it('should resolve a relative require from the note\'s folder', async () => {
    const value = await runInNote({
      commandId: 'run-editor-code-and-insert-output',
      content: 'require(\'./helper.js\').double(21)',
      cursorLine: 0
    });

    expect(value).toBe('require(\'./helper.js\').double(21)\n42');
  });

  it('should leave the note unchanged when the output is not inserted', async () => {
    const value = await runInNote({
      commandId: 'run-editor-code',
      content: '1 + 1',
      cursorLine: 0
    });

    expect(value).toBe('1 + 1');
  });
});
