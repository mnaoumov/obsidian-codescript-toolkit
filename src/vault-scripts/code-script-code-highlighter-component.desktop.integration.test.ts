import dedent from 'dedent';
import { evalInObsidian } from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

const CODE_SCRIPT_BLOCK_LANGUAGE = 'codescript-toolkit-script';
const EMBED_PATH = '_int-test-code-script-highlight/embed.md';
const FIXTURE_PATH = '_int-test-code-script-highlight/fence.md';
const PLUGIN_ID = 'fix-require-modules';
const POLL_INTERVAL_IN_MILLISECONDS = 50;
const POLL_TIMEOUT_IN_MILLISECONDS = 10_000;

beforeAll(() => {
  getTemporaryVault().populate({
    [EMBED_PATH]: '![[_int-test-code-script-highlight/fence]]',
    [FIXTURE_PATH]: dedent`
      \`\`\`codescript-toolkit-script
      const answer: number = 42;
      \`\`\`
    `
  });
});

describe('CodeScriptCodeHighlighterComponent', () => {
  // Registering the reading-view language loads Prism, which costs well over 100 ms, so the plugin must not do it while loading.
  it.each([
    ['a note', FIXTURE_PATH],
    ['an embed', EMBED_PATH]
  ])('should register the reading-view language only when %s renders a code-script fence, and highlight it', async (_name, notePath) => {
    const result = await evalInObsidian({
      async callback({ app, intervalInMilliseconds, language, lib: { waitUntil }, path, pluginId, timeoutInMilliseconds }) {
        app.workspace.detachLeavesOfType('markdown');
        await app.plugins.disablePlugin(pluginId);
        await app.plugins.enablePlugin(pluginId);
        const isEditorModeRegisteredOnLoad = Object.hasOwn(window.CodeMirror.modes, language);
        const isRegisteredOnLoad = isPrismLanguageRegistered();

        const leaf = app.workspace.getLeaf(true);
        await leaf.setViewState({ state: { file: path, mode: 'preview' }, type: 'markdown' });
        await waitUntil({
          intervalInMilliseconds,
          predicate: (): boolean => getKeywords().length > 0,
          timeoutInMilliseconds
        });

        return { isEditorModeRegisteredOnLoad, isRegisteredOnLoad, isRegisteredOnRender: isPrismLanguageRegistered(), keywords: getKeywords() };

        function getKeywords(): string[] {
          const keywordEls = leaf.view.containerEl.querySelectorAll(`:scope .markdown-reading-view code.language-${language} .token.keyword`);
          return [...keywordEls].map((keywordEl) => keywordEl.textContent);
        }

        function isPrismLanguageRegistered(): boolean {
          return Object.hasOwn(window, 'Prism') && Object.hasOwn(window.Prism.languages, language);
        }
      },
      input: {
        intervalInMilliseconds: POLL_INTERVAL_IN_MILLISECONDS,
        language: CODE_SCRIPT_BLOCK_LANGUAGE,
        path: notePath,
        pluginId: PLUGIN_ID,
        timeoutInMilliseconds: POLL_TIMEOUT_IN_MILLISECONDS
      },
      vaultPath: getTemporaryVault().path
    });

    expect(result).toEqual({
      isEditorModeRegisteredOnLoad: true,
      isRegisteredOnLoad: false,
      isRegisteredOnRender: true,
      keywords: ['const']
    });
  });
});
