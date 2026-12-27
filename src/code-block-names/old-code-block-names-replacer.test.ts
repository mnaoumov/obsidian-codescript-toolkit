import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type { ConfirmParams } from '@mnaoumov/obsidian-lib/modals/confirm';
import type { App as AppOriginal } from 'obsidian';
import type { Mock } from 'vitest';

import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { ensureNonNullable } from '@mnaoumov/typescript-lib/type-guards';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import { App } from 'obsidian-test-mocks/obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { PluginSettingsComponent } from '../settings/plugin-settings-component.ts';

import { PluginSettings } from '../settings/plugin-settings.ts';
import { OldCodeBlockNamesNoticeState } from './old-code-block-names-notice-state.ts';
import { OldCodeBlockNamesReplacer } from './old-code-block-names-replacer.ts';

const { mockConfirm, mockPrintError } = vi.hoisted(() => ({
  mockConfirm: vi.fn<(params: ConfirmParams) => Promise<boolean>>(),
  mockPrintError: vi.fn<(error: unknown) => void>()
}));

vi.mock('@mnaoumov/obsidian-lib/modals/confirm', () => ({ confirm: mockConfirm }));

vi.mock('@mnaoumov/typescript-lib/error', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mnaoumov/typescript-lib/error')>()),
  printError: mockPrintError
}));

const OLD_BLOCK = '```code-button\nx\n```\n';
const NEW_BLOCK = '```codescript-toolkit-button\nx\n```\n';

describe('OldCodeBlockNamesReplacer', () => {
  let app: AppOriginal;
  let replacer: OldCodeBlockNamesReplacer;
  let settings: PluginSettings;
  let mockEditAndSave: Mock<PluginSettingsComponent['editAndSave']>;
  let mockShowNotice: Mock<PluginNoticeComponent['showNotice']>;

  function setUp(files: Record<string, string>): void {
    app = App.createConfigured__({ files }).asOriginalType__();
    replacer = new OldCodeBlockNamesReplacer({
      app,
      pluginNoticeComponent: strictProxy<PluginNoticeComponent>({
        showNotice: mockShowNotice,
        showNoticeAfterDelay: vi.fn<PluginNoticeComponent['showNoticeAfterDelay']>(() => castTo({ dispose: vi.fn(), setContent: vi.fn() }))
      }),
      pluginSettingsComponent: strictProxy<PluginSettingsComponent>({ editAndSave: mockEditAndSave, settings }),
      resourceLockComponent: null
    });
  }

  async function read(path: string): Promise<string> {
    return await app.vault.read(ensureNonNullable(app.vault.getFileByPath(path)));
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockConfirm.mockReset().mockResolvedValue(true);
    settings = new PluginSettings();
    mockEditAndSave = vi.fn<PluginSettingsComponent['editAndSave']>(async (editor) => {
      await editor(settings);
    });
    mockShowNotice = vi.fn<PluginNoticeComponent['showNotice']>();
  });

  it('should find the notes and canvases with old names, sorted by path', async () => {
    setUp({
      'a.canvas': JSON.stringify({ nodes: [{ text: OLD_BLOCK, type: 'text' }] }),
      'A/z.md': OLD_BLOCK,
      'b.md': `${OLD_BLOCK}\n${OLD_BLOCK}`,
      'c.md': NEW_BLOCK,
      'd.txt': OLD_BLOCK
    });

    const files = await replacer.findFiles(false);

    expect(files.map(({ file, oldNameCount }) => [file.path, oldNameCount])).toEqual([['a.canvas', 1], ['A/z.md', 1], ['b.md', 2]]);
  });

  it('should skip a file it cannot read', async () => {
    setUp({ 'a.md': OLD_BLOCK, 'b.md': OLD_BLOCK });
    const cachedRead = app.vault.cachedRead.bind(app.vault);
    vi.spyOn(app.vault, 'cachedRead').mockImplementation(async (file) => {
      if (file.path === 'a.md') {
        throw new Error('Locked');
      }
      return await cachedRead(file);
    });

    const files = await replacer.findFiles(false);

    expect(files.map(({ file }) => file.path)).toEqual(['b.md']);
    expect(mockPrintError).toHaveBeenCalledOnce();
  });

  it('should show the files, replace the names and stop looking', async () => {
    const example = '````md\n```code-button\n````\n';
    setUp({ 'a.md': `${OLD_BLOCK}\n${example}`, 'b.md': OLD_BLOCK, 'c.md': 'code-button' });

    await replacer.replace();

    const message = ensureNonNullable(mockConfirm.mock.calls[0])[0].message as DocumentFragment;
    expect([...ensureNonNullable(message.querySelector('ul')).children].map((li) => li.textContent)).toEqual(['a.md (1; 1 in examples, left as is)', 'b.md (1)']);
    expect(message.textContent).toContain('in 2 files');
    expect(await read('a.md')).toBe(`${NEW_BLOCK}\n${example}`);
    expect(await read('b.md')).toBe(NEW_BLOCK);
    expect(await read('c.md')).toBe('code-button');
    expect(mockShowNotice).toHaveBeenCalledExactlyOnceWith('Replaced the old code block names in 2 files.');
    expect(settings.oldCodeBlockNamesNoticeState).toBe(OldCodeBlockNamesNoticeState.Done);
  });

  it('should change nothing when the user cancels', async () => {
    mockConfirm.mockResolvedValue(false);
    setUp({ 'a.md': OLD_BLOCK });

    await replacer.replace();

    expect(await read('a.md')).toBe(OLD_BLOCK);
    expect(mockShowNotice).not.toHaveBeenCalled();
    expect(settings.oldCodeBlockNamesNoticeState).toBe(OldCodeBlockNamesNoticeState.Pending);
  });

  it('should say that there is nothing to replace', async () => {
    setUp({ 'a.md': NEW_BLOCK });

    await replacer.replace();

    expect(mockConfirm).not.toHaveBeenCalled();
    expect(mockShowNotice).toHaveBeenCalledExactlyOnceWith('No old code block names found.');
    expect(settings.oldCodeBlockNamesNoticeState).toBe(OldCodeBlockNamesNoticeState.Done);
  });

  it('should keep the wish not to be told again', async () => {
    settings.oldCodeBlockNamesNoticeState = OldCodeBlockNamesNoticeState.Dismissed;
    setUp({ 'a.md': OLD_BLOCK });

    await replacer.replace();

    expect(settings.oldCodeBlockNamesNoticeState).toBe(OldCodeBlockNamesNoticeState.Dismissed);
    expect(mockEditAndSave).not.toHaveBeenCalled();
  });

  it('should name the files it could not change and look again at the next start', async () => {
    setUp({ 'a.md': OLD_BLOCK, 'b.md': OLD_BLOCK });
    const process = app.vault.process.bind(app.vault);
    vi.spyOn(app.vault, 'process').mockImplementation(async (file, $function, options) => {
      if (file.path === 'a.md') {
        throw new Error('Locked');
      }
      return await process(file, $function, options);
    });

    await replacer.replace();

    expect(await read('b.md')).toBe(NEW_BLOCK);
    expect(mockShowNotice).toHaveBeenCalledExactlyOnceWith(
      'Replaced the old code block names in 1 file. Could not change a.md. See console for details.',
      { shouldAutoHide: false }
    );
    expect(settings.oldCodeBlockNamesNoticeState).toBe(OldCodeBlockNamesNoticeState.Pending);
  });

  it('should not run twice at once', async () => {
    setUp({ 'a.md': OLD_BLOCK });

    await Promise.all([replacer.replace(), replacer.replace()]);

    expect(mockConfirm).toHaveBeenCalledOnce();
  });

  it('should not save a state that is already set', async () => {
    setUp({});

    await replacer.setNoticeState(OldCodeBlockNamesNoticeState.Pending);

    expect(mockEditAndSave).not.toHaveBeenCalled();
  });
});
