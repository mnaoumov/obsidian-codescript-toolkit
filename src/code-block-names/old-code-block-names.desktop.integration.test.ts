import { evalInObsidian } from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

const FOLDER = '_int-test-old-names';
const NOTE_PATH = `${FOLDER}/old-names.md`;
const CANVAS_PATH = `${FOLDER}/old-names.canvas`;
const PLUGIN_ID = 'fix-require-modules';
const INTERVAL_IN_MILLISECONDS = 50;
const TIMEOUT_IN_MILLISECONDS = 10_000;

// Every way to write the fence that Obsidian renders as a button, and two that it does not.
const NOTE = [
  '```code-button\nbackticks\n```',
  '~~~code-button\ntildes\n~~~',
  '````code-button\nlonger\n````',
  '~~~~  code-button\nspaces\n~~~~',
  '   ```code-button\n   indent\n   ```',
  '- item\n\n  ```code-button\n  list\n  ```',
  '- item\n\t```code-button\n\ttab\n\t```',
  '> ```code-button\n> quote\n> ```',
  '> [!note] Callout\n> > [!tip] Nested\n> > ```code-button\n> > callout\n> > ```',
  'text\n\n    ```code-button\n    code, not a button\n    ```',
  '````md\n```code-button\nan example\n```\n````',
  ''
].join('\n\n');
const RENDERED_BUTTON_COUNT = 9;
// Live preview shows a plain quote as text, whatever the language of the block in it is.
const RENDERED_BUTTON_COUNT_IN_LIVE_PREVIEW = 8;

const EXPECTED_NOTE = NOTE
  .replaceAll('code-button', 'codescript-toolkit-button')
  .replace('    ```codescript-toolkit-button', '    ```code-button')
  .replace('````md\n```codescript-toolkit-button', '````md\n```code-button');

const CANVAS = '{\n\t"nodes":[\n\t\t{"id":"a","type":"text","text":"```code-button\\ncard\\n```","x":0,"y":0,"width":400,"height":200}\n\t],\n\t"edges":[]\n}';

beforeAll(async () => {
  await evalInObsidian({
    async callback({ app, canvas, canvasPath, folder, note, notePath }) {
      await app.vault.createFolder(folder);
      await app.vault.create(notePath, note);
      await app.vault.create(canvasPath, canvas);
    },
    input: { canvas: CANVAS, canvasPath: CANVAS_PATH, folder: FOLDER, note: NOTE, notePath: NOTE_PATH },
    vaultPath: vaultPath()
  });
});

afterAll(async () => {
  await evalInObsidian({
    async callback({ app, folder }) {
      const abstractFile = app.vault.getAbstractFileByPath(folder);
      if (abstractFile) {
        await app.fileManager.trashFile(abstractFile);
      }
    },
    input: { folder: FOLDER },
    vaultPath: vaultPath()
  });
});

async function countRenderedButtons(language: string): Promise<number> {
  return await evalInObsidian({
    async callback({ app, language: blockLanguage, notePath, obsidianModule: { Component, MarkdownRenderer } }) {
      const file = app.vault.getFileByPath(notePath);
      if (!file) {
        throw new Error('The note is missing');
      }
      const component = new Component();
      component.load();
      const el = createDiv();
      try {
        await MarkdownRenderer.render(app, await app.vault.read(file), el, notePath, component);
        return el.querySelectorAll(`:scope .block-language-${blockLanguage}`).length;
      } finally {
        component.unload();
      }
    },
    input: { language, notePath: NOTE_PATH },
    vaultPath: vaultPath()
  });
}

function vaultPath(): string {
  return getTemporaryVault().path;
}

describe('Old code block names', () => {
  it('should still render the blocks with the old name', async () => {
    expect(await countRenderedButtons('code-button')).toBe(RENDERED_BUTTON_COUNT);
  });

  it('should render the same blocks in live preview', async () => {
    const count = await evalInObsidian({
      async callback({ app, expectedCount, intervalInMilliseconds, lib: { waitUntil }, notePath, timeoutInMilliseconds }) {
        const file = app.vault.getFileByPath(notePath);
        if (!file) {
          throw new Error('The note is missing');
        }
        const leaf = app.workspace.getLeaf(true);
        try {
          await leaf.openFile(file, { active: true, state: { mode: 'source', source: false } });
          // The editor renders only what is near the viewport, so make the whole note fit in it.
          leaf.view.containerEl.setCssProps({ height: '10000px' });
          leaf.onResize();
          await waitUntil({
            intervalInMilliseconds,
            message: 'The blocks must render in live preview',
            predicate: (): boolean => countButtons() >= expectedCount,
            timeoutInMilliseconds
          });
          return countButtons();
        } finally {
          leaf.detach();
        }

        function countButtons(): number {
          return leaf.view.containerEl.querySelectorAll(':scope .markdown-source-view .block-language-code-button').length;
        }
      },
      input: {
        expectedCount: RENDERED_BUTTON_COUNT_IN_LIVE_PREVIEW,
        intervalInMilliseconds: INTERVAL_IN_MILLISECONDS,
        notePath: NOTE_PATH,
        timeoutInMilliseconds: TIMEOUT_IN_MILLISECONDS
      },
      vaultPath: vaultPath()
    });

    expect(count).toBe(RENDERED_BUTTON_COUNT_IN_LIVE_PREVIEW);
  });

  it('should tell about the old names after a restart of the plugin', async () => {
    const noticeText = await evalInObsidian({
      async callback({ app, intervalInMilliseconds, lib: { waitUntil }, pluginId, timeoutInMilliseconds }) {
        const dataPath = `${app.vault.configDir}/plugins/${pluginId}/data.json`;
        await app.plugins.disablePlugin(pluginId);
        const data = await app.vault.adapter.exists(dataPath) ? JSON.parse(await app.vault.adapter.read(dataPath)) as object : {};
        await app.vault.adapter.write(dataPath, JSON.stringify({ ...data, oldCodeBlockNamesNoticeState: 'Pending' }));
        await app.plugins.enablePlugin(pluginId);

        await waitUntil({
          intervalInMilliseconds,
          message: 'The notice about the old names must appear',
          predicate: (): boolean => findNotice() !== null,
          timeoutInMilliseconds
        });
        const noticeEl = findNotice();
        const text = noticeEl?.textContent ?? '';
        const laterButtonEl = [...(noticeEl?.querySelectorAll<HTMLButtonElement>(':scope button') ?? [])].find((buttonEl) => buttonEl.textContent === 'Later');
        laterButtonEl?.click();
        await waitUntil({
          intervalInMilliseconds,
          message: 'The notice must close on Later',
          predicate: (): boolean => findNotice() === null,
          timeoutInMilliseconds
        });
        return text;

        function findNotice(): HTMLElement | null {
          return [...activeDocument.querySelectorAll<HTMLElement>('.notice')].find((el) => el.textContent.includes('have new names')) ?? null;
        }
      },
      input: { intervalInMilliseconds: INTERVAL_IN_MILLISECONDS, pluginId: PLUGIN_ID, timeoutInMilliseconds: TIMEOUT_IN_MILLISECONDS },
      vaultPath: vaultPath()
    });

    expect(noticeText).toContain('2 files in this vault still use them.');
  });

  it('should list the files, then replace the names and nothing else', async () => {
    const result = await evalInObsidian({
      async callback({ app, canvasPath, intervalInMilliseconds, lib: { waitUntil }, notePath, pluginId, timeoutInMilliseconds }) {
        app.commands.executeCommandById(`${pluginId}:replace-old-code-block-names`);
        await waitUntil({
          intervalInMilliseconds,
          message: 'The confirmation must open',
          predicate: (): boolean => findReplaceButton() !== null,
          timeoutInMilliseconds
        });
        const listedFiles = [...activeDocument.body.querySelectorAll(':scope .modal .old-code-block-names-file-list li')].map((el) => el.textContent);
        findReplaceButton()?.click();

        await waitUntil({
          intervalInMilliseconds,
          message: 'The names must be replaced',
          predicate: async (): Promise<boolean> => {
            const canvasContent = await app.vault.adapter.read(canvasPath);
            const noteContent = await app.vault.adapter.read(notePath);
            return canvasContent.includes('codescript-toolkit-button') && noteContent.includes('codescript-toolkit-button');
          },
          timeoutInMilliseconds
        });
        return { canvas: await app.vault.adapter.read(canvasPath), listedFiles, note: await app.vault.adapter.read(notePath) };

        function findReplaceButton(): HTMLButtonElement | null {
          return [...activeDocument.body.querySelectorAll<HTMLButtonElement>(':scope .modal button')].find((buttonEl) => buttonEl.textContent === 'Replace') ?? null;
        }
      },
      input: {
        canvasPath: CANVAS_PATH,
        intervalInMilliseconds: INTERVAL_IN_MILLISECONDS,
        notePath: NOTE_PATH,
        pluginId: PLUGIN_ID,
        timeoutInMilliseconds: TIMEOUT_IN_MILLISECONDS
      },
      vaultPath: vaultPath()
    });

    expect(result.listedFiles).toEqual([`${CANVAS_PATH} (1)`, `${NOTE_PATH} (9; 2 in examples, left as is)`]);
    expect(result.note).toBe(EXPECTED_NOTE);
    expect(result.canvas).toBe(CANVAS.replace('code-button', 'codescript-toolkit-button'));
    expect(await countRenderedButtons('codescript-toolkit-button')).toBe(RENDERED_BUTTON_COUNT);
    expect(await countRenderedButtons('code-button')).toBe(0);
  });

  it('should load beside a plugin that already uses the old name, and leave it alone', async () => {
    const result = await evalInObsidian({
      async callback({ app, obsidianModule: { MarkdownPreviewRenderer }, pluginId }) {
        await app.plugins.disablePlugin(pluginId);
        const processors: Record<string, unknown> = MarkdownPreviewRenderer.codeBlockPostProcessors;
        function otherHandler(): void {
          // Stands in for the other plugin.
        }
        MarkdownPreviewRenderer.registerCodeBlockPostProcessor('code-button', otherHandler);
        try {
          await app.plugins.enablePlugin(pluginId);
          return {
            isLoaded: app.plugins.getPlugin(pluginId) !== null,
            isNewNameRegistered: Object.hasOwn(processors, 'codescript-toolkit-button'),
            isOtherHandlerKept: processors['code-button'] === otherHandler
          };
        } finally {
          MarkdownPreviewRenderer.unregisterCodeBlockPostProcessor('code-button');
          await app.plugins.disablePlugin(pluginId);
          await app.plugins.enablePlugin(pluginId);
        }
      },
      input: { pluginId: PLUGIN_ID },
      vaultPath: vaultPath()
    });

    expect(result).toEqual({ isLoaded: true, isNewNameRegistered: true, isOtherHandlerKept: true });
  });
});
