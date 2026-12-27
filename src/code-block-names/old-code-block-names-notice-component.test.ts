import type {
  PluginNoticeComponent,
  PluginNoticeComponentShowNoticeOptions
} from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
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
import type { OldCodeBlockNamesReplacer } from './old-code-block-names-replacer.ts';

import { PluginSettings } from '../settings/plugin-settings.ts';
import { OldCodeBlockNamesNoticeComponent } from './old-code-block-names-notice-component.ts';
import { OldCodeBlockNamesNoticeState } from './old-code-block-names-notice-state.ts';

type FoundFiles = Awaited<ReturnType<OldCodeBlockNamesReplacer['findFiles']>>;

describe('OldCodeBlockNamesNoticeComponent', () => {
  let app: AppOriginal;
  let component: OldCodeBlockNamesNoticeComponent;
  let settings: PluginSettings;
  let mockFindFiles: Mock<OldCodeBlockNamesReplacer['findFiles']>;
  let mockReplace: Mock<OldCodeBlockNamesReplacer['replace']>;
  let mockSetNoticeState: Mock<OldCodeBlockNamesReplacer['setNoticeState']>;
  let mockShowNotice: Mock<PluginNoticeComponent['showNotice']>;

  beforeEach(() => {
    app = App.createConfigured__().asOriginalType__();
    settings = new PluginSettings();
    mockFindFiles = vi.fn<OldCodeBlockNamesReplacer['findFiles']>().mockResolvedValue(createFoundFiles(1));
    mockReplace = vi.fn<OldCodeBlockNamesReplacer['replace']>().mockResolvedValue();
    mockSetNoticeState = vi.fn<OldCodeBlockNamesReplacer['setNoticeState']>().mockResolvedValue();
    mockShowNotice = vi.fn<PluginNoticeComponent['showNotice']>();
    component = new OldCodeBlockNamesNoticeComponent({
      app,
      oldCodeBlockNamesReplacer: strictProxy<OldCodeBlockNamesReplacer>({
        findFiles: mockFindFiles,
        replace: mockReplace,
        setNoticeState: mockSetNoticeState
      }),
      pluginNoticeComponent: strictProxy<PluginNoticeComponent>({ showNotice: mockShowNotice }),
      pluginSettingsComponent: strictProxy<PluginSettingsComponent>({ settings })
    });
  });

  async function start(): Promise<void> {
    component.load();
    await castTo<LayoutReadyHost>(component).onLayoutReady();
  }

  it.each([
    [1, '1 file in this vault still uses them.'],
    [2, '2 files in this vault still use them.']
  ])('should offer the replacement when %i file(s) have old names', async (count, expectedText) => {
    mockFindFiles.mockResolvedValue(createFoundFiles(count));

    await start();

    const [message, options] = ensureNonNullable(mockShowNotice.mock.calls[0]);
    expect((message as DocumentFragment).textContent).toContain(expectedText);
    expect(options?.shouldHideOnClick).toBe(false);
    expect(getButtonTexts(options)).toEqual(['Replace...', 'Later', 'Don\'t ask again']);
  });

  it('should replace the names from the notice', async () => {
    await start();
    await clickButton('Replace...');

    expect(mockReplace).toHaveBeenCalledOnce();
  });

  it('should change nothing on Later, so the next start asks again', async () => {
    await start();
    await clickButton('Later');

    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockSetNoticeState).not.toHaveBeenCalled();
  });

  it('should remember not to ask again', async () => {
    await start();
    await clickButton('Don\'t ask again');

    expect(mockSetNoticeState).toHaveBeenCalledExactlyOnceWith(OldCodeBlockNamesNoticeState.Dismissed);
  });

  it('should say nothing and stop looking when there are no old names', async () => {
    mockFindFiles.mockResolvedValue([]);

    await start();

    expect(mockShowNotice).not.toHaveBeenCalled();
    expect(mockSetNoticeState).toHaveBeenCalledExactlyOnceWith(OldCodeBlockNamesNoticeState.Done);
  });

  it.each([
    OldCodeBlockNamesNoticeState.Dismissed,
    OldCodeBlockNamesNoticeState.Done
  ])('should not read the vault when the state is %s', async (state) => {
    settings.oldCodeBlockNamesNoticeState = state;

    await start();

    expect(mockFindFiles).not.toHaveBeenCalled();
  });

  it('should stay quiet when unloaded while it looks', async () => {
    mockFindFiles.mockImplementation(() => {
      component.unload();
      return Promise.resolve(createFoundFiles(1));
    });

    await start();

    expect(mockShowNotice).not.toHaveBeenCalled();
  });

  async function clickButton(text: string): Promise<void> {
    const options = mockShowNotice.mock.calls[0]?.[1];
    await options?.buttons?.find((button) => button.text === text)?.onClick();
  }
});

interface LayoutReadyHost {
  readonly onLayoutReady: () => Promise<void>;
}

function createFoundFiles(count: number): FoundFiles {
  return Array.from({ length: count }, () => castTo<FoundFiles[number]>({}));
}

function getButtonTexts(options: PluginNoticeComponentShowNoticeOptions | undefined): unknown[] {
  return (options?.buttons ?? []).map((button) => button.text);
}
