import type { PluginSettingsComponentBase } from '@mnaoumov/obsidian-lib/components/plugin-settings-component';
import type { AsyncEventRef } from '@mnaoumov/typescript-lib/async-events';
import type {
  Plugin,
  SettingDefinition,
  SettingGroup
} from 'obsidian';

import { SettingEx } from '@mnaoumov/obsidian-lib/setting-ex';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import { App } from 'obsidian-test-mocks/obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { InvocableScriptsFolderTrust } from '../vault-scripts/invocable-scripts-folder-trust.ts';
import type { StartupScriptTrust } from '../vault-scripts/startup-script-trust.ts';

import { PluginSettingsTab } from './plugin-settings-tab.ts';
import { PluginSettings } from './plugin-settings.ts';

const mockTrust = {
  getFolder: vi.fn().mockReturnValue('scripts'),
  getTrustedFolders: vi.fn().mockReturnValue([]),
  isTrusted: vi.fn().mockReturnValue(false),
  promptForTrust: vi.fn().mockResolvedValue(false),
  removeTrustedFolder: vi.fn(),
  untrust: vi.fn()
};
const mockRegisterInvocableScripts = vi.fn().mockResolvedValue(undefined);
const mockStartupScriptTrust = {
  getPath: vi.fn().mockReturnValue('startup.ts'),
  getTrustedPaths: vi.fn().mockReturnValue([]),
  isTrusted: vi.fn().mockReturnValue(false),
  promptForTrust: vi.fn().mockResolvedValue(false),
  removeTrustedPath: vi.fn(),
  untrust: vi.fn()
};
const mockReloadStartupScript = vi.fn().mockResolvedValue(undefined);
const mockStopStartupScript = vi.fn().mockResolvedValue(undefined);
const TRUST_BUTTON_INDEX = 0;
const STARTUP_TRUST_BUTTON_INDEX = 1;

interface AppSetting {
  readonly openTabById: ReturnType<typeof vi.fn>;
}

interface AppWithSetting {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- Tests replace the settings controller to exercise tab navigation.
  setting: AppSetting;
}

interface BindCall {
  readonly options: MockBindOptions | undefined;
  readonly propertyName: string;
}

type BindFunction = (params: MockBindParams) => unknown;

interface BindTarget {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- Tests replace the binding function to observe settings changes.
  bind: BindFunction;
}

interface MockBindOptions {
  readonly onChanged: () => void;
}

interface MockBindParams {
  readonly onChanged?: () => void;
  readonly propertyName: string;
  readonly valueComponent: unknown;
}

interface MockPathSuggestInstance {
  readonly getRootPath: () => string;
  readonly refresh: ReturnType<typeof vi.fn>;
}

interface MockPathSuggestParams {
  readonly getRootPath: () => string;
}

interface MockTextInstance {
  readonly inputEl: HTMLInputElement;
  readonly onChanged: ReturnType<typeof vi.fn>;
  readonly setPlaceholder: ReturnType<typeof vi.fn>;
}

const mockSettingExSetName = vi.fn();
const mockSettingExSetDesc = vi.fn();
const mockSettingExAddText = vi.fn();
const mockSettingExAddButton = vi.fn();
const mockSettingExAddNumber = vi.fn();
const mockSettingExAddToggle = vi.fn();
const mockSettingExAddCodeHighlighter = vi.fn();

const mockButtonClickHandlers: (() => void)[] = [];
const mockTextInstances: MockTextInstance[] = [];

const mockSettingExInstance = {
  addButton: (...$arguments: unknown[]): unknown => {
    mockSettingExAddButton(...$arguments);
    const callback = $arguments[0] as (button: Record<string, unknown>) => void;
    const button = {
      onClick: vi.fn().mockImplementation(function handleClick(this: Record<string, unknown>, handler: () => void) {
        mockButtonClickHandlers.push(handler);
        return this;
      }),
      setButtonText: vi.fn().mockReturnThis(),
      setDestructive: vi.fn().mockReturnThis(),
      setTooltip: vi.fn().mockReturnThis()
    };
    callback(button);
    return mockSettingExInstance;
  },
  addCodeHighlighter: (...$arguments: unknown[]): unknown => {
    mockSettingExAddCodeHighlighter(...$arguments);
    const callback = $arguments[0] as (highlighter: Record<string, unknown>) => void;
    callback({
      inputEl: { addClass: vi.fn() },
      onChange: vi.fn().mockReturnThis(),
      setLanguage: vi.fn(),
      setValue: vi.fn()
    });
    return mockSettingExInstance;
  },
  addNumber: (...$arguments: unknown[]): unknown => {
    mockSettingExAddNumber(...$arguments);
    const callback = $arguments[0] as (text: Record<string, unknown>) => void;
    callback({
      onChange: vi.fn().mockReturnThis(),
      setMax: vi.fn(),
      setMin: vi.fn().mockReturnValue({ setMax: vi.fn() }),
      setValue: vi.fn()
    });
    return mockSettingExInstance;
  },
  addText: (...$arguments: unknown[]): unknown => {
    mockSettingExAddText(...$arguments);
    const callback = $arguments[0] as (text: Record<string, unknown>) => void;
    const textObject = {
      inputEl: createEl('input'),
      onChange: vi.fn().mockReturnThis(),
      onChanged: vi.fn(),
      setPlaceholder: vi.fn().mockReturnThis(),
      setValue: vi.fn()
    };
    mockTextInstances.push(textObject);
    callback(textObject);
    return mockSettingExInstance;
  },
  addToggle: (...$arguments: unknown[]): unknown => {
    mockSettingExAddToggle(...$arguments);
    const callback = $arguments[0] as (toggle: unknown) => void;
    callback({ onChange: vi.fn().mockReturnThis(), setValue: vi.fn() });
    return mockSettingExInstance;
  },
  setDesc: (...$arguments: unknown[]): unknown => {
    mockSettingExSetDesc(...$arguments);
    return mockSettingExInstance;
  },
  setName: (...$arguments: unknown[]): unknown => {
    mockSettingExSetName(...$arguments);
    return mockSettingExInstance;
  }
};

vi.mock('obsidian', async (importOriginal) => ({
  ...(await importOriginal<typeof import('obsidian')>()),
  Events: class {
    private readonly handlers = new Map<string, (() => void)[]>();

    public on($event: string, handler: () => void): void {
      const existing = this.handlers.get($event) ?? [];
      existing.push(handler);
      this.handlers.set($event, existing);
    }

    public trigger($event: string): void {
      const handlers = this.handlers.get($event) ?? [];
      for (const handler of handlers) {
        handler();
      }
    }
  },
  stringifyYaml: ($object: unknown): unknown => JSON.stringify($object)
}));

vi.mock('@mnaoumov/typescript-lib/async', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mnaoumov/typescript-lib/async')>()),
  convertAsyncToSync: vi.fn(($function: unknown) => $function)
}));

vi.mock('@mnaoumov/typescript-lib/html-element', () => ({
  appendCodeBlock: vi.fn()
}));

vi.mock('@mnaoumov/obsidian-lib/setting-ex', () => ({
  // The declarative rows are handed a plain `Setting` that the library re-prototypes into a `SettingEx`;
  // The mock instance already is one, so adoption is the identity.
  adoptSettingEx: (setting: unknown): unknown => setting,
  // eslint-disable-next-line prefer-arrow-callback -- must be a constructor function for `new`
  SettingEx: vi.fn().mockImplementation(function mockSettingExConstructor() {
    return mockSettingExInstance;
  })
}));

vi.mock('../code-buttons/code-button-block.ts', () => ({
  DEFAULT_CODE_BUTTON_BLOCK_CONFIG: {
    caption: '(no caption)',
    isRaw: false,
    removeAfterExecution: { shouldKeepGap: false, when: 'never' },
    shouldAutoOutput: true,
    shouldAutoRun: false,
    shouldShowSystemMessages: true,
    shouldWrapConsole: true
  }
}));

const mockPathSuggestInstances: MockPathSuggestInstance[] = [];
vi.mock('./path-suggest.ts', () => ({
  PathSuggest: class MockPathSuggest {
    public refresh = vi.fn();

    public constructor(params: MockPathSuggestParams) {
      mockPathSuggestInstances.push({ getRootPath: params.getRootPath, refresh: this.refresh });
    }
  }
}));

interface CreateTabParams {
  readonly editAndSave?: ReturnType<typeof vi.fn>;
  readonly modulesRoot?: string;
  readonly openTabById?: ReturnType<typeof vi.fn>;
}

/**
 * Flattens the declared items into the rows they contain, unwrapping the groups.
 *
 * @param tab - The settings tab.
 * @returns The declared rows.
 */
function collectRows(tab: PluginSettingsTab): SettingDefinition[] {
  const rows: SettingDefinition[] = [];
  for (const item of tab.getSettingDefinitions()) {
    if ('items' in item) {
      rows.push(...castTo<SettingDefinition[]>(item.items ?? []));
    } else {
      rows.push(castTo<SettingDefinition>(item));
    }
  }

  return rows;
}

/**
 * Reads the names of the declared rows.
 *
 * @param tab - The settings tab.
 * @returns The names.
 */
function getSettingNames(tab: PluginSettingsTab): string[] {
  return collectRows(tab).map((row) => 'name' in row ? row.name : '');
}

/**
 * Invokes every declared row's `render` callback the way Obsidian does when the tab is opened, so the
 * bindings are still exercised now that the rows are declarative.
 *
 * @param tab - The settings tab.
 */
function renderRows(tab: PluginSettingsTab): void {
  for (const row of collectRows(tab)) {
    if ('render' in row) {
      row.render(new SettingEx(tab.containerEl), castTo<SettingGroup>(null));
    }
  }
}

describe('PluginSettingsTab', () => {
  let tab: PluginSettingsTab;
  let bindCalls: BindCall[];

  beforeEach(() => {
    vi.clearAllMocks();
    mockButtonClickHandlers.length = 0;
    mockTextInstances.length = 0;
    mockPathSuggestInstances.length = 0;
    bindCalls = [];

    tab = createTab();
  });

  describe('constructor', () => {
    it('should create an instance', () => {
      expect(tab).toBeDefined();
    });
  });

  describe('display', () => {
    it('should create settings for all configuration options', () => {
      const EXPECTED_SETTING_COUNT = 10;
      expect(collectRows(tab).length).toBeGreaterThanOrEqual(EXPECTED_SETTING_COUNT);
    });

    it('should group the rows under the expected headings', () => {
      const headings = tab.getSettingDefinitions().map((item) => 'heading' in item ? item.heading : '');

      expect(headings).toStrictEqual(['Paths', 'Trusted folders', 'Trusted startup scripts', 'Desktop', 'Mobile', 'Code button blocks', 'Other']);
    });

    it('should create Script modules root setting', () => {
      renderRows(tab);

      expect(getSettingNames(tab)).toContain('Script modules root');
    });

    it('should create Invocable scripts folder setting', () => {
      renderRows(tab);

      expect(getSettingNames(tab)).toContain('Invocable scripts folder');
    });

    it('should create Startup script path setting', () => {
      renderRows(tab);

      expect(getSettingNames(tab)).toContain('Startup script path');
    });

    it('should create Hotkeys setting', () => {
      renderRows(tab);

      expect(getSettingNames(tab)).toContain('Hotkeys');
    });

    it('should create Mobile changes checking interval setting', () => {
      renderRows(tab);

      expect(getSettingNames(tab)).toContain('Mobile: Changes checking interval');
    });

    it('should create Desktop synchronous fallback setting', () => {
      renderRows(tab);

      expect(getSettingNames(tab)).toContain('Desktop: Synchronous fallback');
    });

    it('should create Handle protocol URLs setting', () => {
      renderRows(tab);

      expect(getSettingNames(tab)).toContain('Handle protocol URLs');
    });

    it('should create Should show temp plugin load/unload notices setting', () => {
      renderRows(tab);

      expect(getSettingNames(tab)).toContain('Should show temp plugin load/unload notices');
    });

    it('should create Default code button config setting', () => {
      renderRows(tab);

      expect(getSettingNames(tab)).toContain('Default code button config');
    });

    it('should bind text inputs to settings', () => {
      renderRows(tab);

      expect(bindCalls.length).toBeGreaterThan(0);
    });

    it('should bind modulesRoot with onChanged callback that triggers modulesRootChanged', () => {
      renderRows(tab);

      const modulesRootBindCall = findBindCall('modulesRoot');
      expect(modulesRootBindCall).not.toBeNull();

      const options = modulesRootBindCall?.options;
      expect(options?.onChanged).toBeDefined();

      // Invoking the onChanged callback triggers the modulesRootChanged event without throwing.
      options?.onChanged();
      expect(mockTextInstances[0]).toBeDefined();
    });

    it('should bind invocableScriptsFolder setting', () => {
      renderRows(tab);

      expect(findBindCall('invocableScriptsFolder')).not.toBeNull();
    });

    it('should bind startupScriptPath setting', () => {
      renderRows(tab);

      expect(findBindCall('startupScriptPath')).not.toBeNull();
    });

    it('should bind scratchScriptPath setting', () => {
      renderRows(tab);

      expect(findBindCall('scratchScriptPath')).not.toBeNull();
    });

    it('should refresh the scratchScriptPath row when modulesRootChanged fires', () => {
      renderRows(tab);

      // The fourth text and the fourth PathSuggest belong to scratchScriptPath.
      const INDEX_SCRATCH = 3;
      findBindCall('modulesRoot')?.options?.onChanged();

      expect(mockTextInstances[INDEX_SCRATCH]?.onChanged).toHaveBeenCalled();
      expect(mockPathSuggestInstances[INDEX_SCRATCH]?.refresh).toHaveBeenCalled();
    });

    it('should return modulesRoot from scratchScriptPath PathSuggest getRootPath', () => {
      const tabWithMock = createTab({ modulesRoot: 'scratch/root' });

      mockPathSuggestInstances.length = 0;

      renderRows(tabWithMock);

      const PATH_SUGGEST_INDEX_SCRATCH = 3;
      expect(mockPathSuggestInstances[PATH_SUGGEST_INDEX_SCRATCH]?.getRootPath()).toBe('scratch/root');
    });

    it('should bind mobileChangesCheckingIntervalInSeconds setting', () => {
      renderRows(tab);

      expect(findBindCall('mobileChangesCheckingIntervalInSeconds')).not.toBeNull();
    });

    it('should bind shouldUseSyncFallback setting', () => {
      renderRows(tab);

      expect(findBindCall('shouldUseSyncFallback')).not.toBeNull();
    });

    it('should bind shouldHandleProtocolUrls setting', () => {
      renderRows(tab);

      expect(findBindCall('shouldHandleProtocolUrls')).not.toBeNull();
    });

    it('should bind shouldShowTempPluginLoadUnloadNotices setting', () => {
      renderRows(tab);

      expect(findBindCall('shouldShowTempPluginLoadUnloadNotices')).not.toBeNull();
    });

    it('should bind defaultCodeButtonConfig setting', () => {
      renderRows(tab);

      expect(findBindCall('defaultCodeButtonConfig')).not.toBeNull();
    });

    it('should configure hotkeys button that opens hotkeys tab', () => {
      renderRows(tab);

      const buttonCalls = mockSettingExAddButton.mock.calls;
      expect(buttonCalls.length).toBeGreaterThan(0);
    });

    it('should create reset to defaults button with onClick handler', () => {
      const mockEditAndSave = vi.fn().mockResolvedValue(undefined);
      const tabWithMock = createTab({ editAndSave: mockEditAndSave });

      renderRows(tabWithMock);

      expect(mockSettingExAddButton).toHaveBeenCalled();
    });

    it('should invoke modulesRootChanged event which calls onChanged and refresh on dependent settings', () => {
      renderRows(tab);

      const modulesRootBindCall = findBindCall('modulesRoot');
      const options = modulesRootBindCall?.options;

      // The first 3 addText calls are modulesRoot, invocableScriptsFolder, startupScriptPath.
      // The invocable and startup text objects register modulesRootChanged handlers.
      const TEXT_INDEX_INVOCABLE = 1;
      const TEXT_INDEX_STARTUP = 2;
      const invocableText = mockTextInstances[TEXT_INDEX_INVOCABLE];
      const startupText = mockTextInstances[TEXT_INDEX_STARTUP];

      options?.onChanged();

      expect(invocableText?.onChanged).toHaveBeenCalled();
      expect(startupText?.onChanged).toHaveBeenCalled();
    });

    it('should call refresh on PathSuggest instances when modulesRootChanged fires', () => {
      renderRows(tab);

      const modulesRootBindCall = findBindCall('modulesRoot');
      const options = modulesRootBindCall?.options;

      // PathSuggest instances are created for: modulesRoot (index 0), invocable (index 1), startup (index 2).
      const PATH_SUGGEST_INDEX_INVOCABLE = 1;
      const PATH_SUGGEST_INDEX_STARTUP = 2;

      options?.onChanged();

      expect(mockPathSuggestInstances[PATH_SUGGEST_INDEX_INVOCABLE]?.refresh).toHaveBeenCalled();
      expect(mockPathSuggestInstances[PATH_SUGGEST_INDEX_STARTUP]?.refresh).toHaveBeenCalled();
    });

    it('should invoke hotkeys button onClick handler that opens hotkeys tab', () => {
      const mockSetValue = vi.fn();
      const mockUpdateHotkeyVisibility = vi.fn();
      const mockOpenTabById = vi.fn().mockReturnValue({
        searchComponent: { setValue: mockSetValue },
        updateHotkeyVisibility: mockUpdateHotkeyVisibility
      });

      const tabWithMock = createTab({ openTabById: mockOpenTabById });

      mockButtonClickHandlers.length = 0;

      renderRows(tabWithMock);

      // Fourth button click handler is for Hotkeys "Configure" (after the two trust buttons in Paths and "Reset" in Code button blocks).
      const HOTKEYS_BUTTON_INDEX = 3;
      const hotkeysClickHandler = mockButtonClickHandlers[HOTKEYS_BUTTON_INDEX];
      expect(hotkeysClickHandler).toBeDefined();

      hotkeysClickHandler?.();

      expect(mockOpenTabById).toHaveBeenCalledWith('hotkeys');
      expect(mockSetValue).toHaveBeenCalledWith('CodeScript Toolkit:');
      expect(mockUpdateHotkeyVisibility).toHaveBeenCalled();
    });

    it('should invoke reset button onClick handler that calls editAndSave and display', () => {
      const mockEditAndSave = vi.fn().mockImplementation(($function: (settings: Record<string, unknown>) => void) => {
        const settings: Record<string, unknown> = {};
        $function(settings);
        expect(settings['defaultCodeButtonConfig']).toBeDefined();
      });

      const tabWithMock = createTab({ editAndSave: mockEditAndSave });

      mockButtonClickHandlers.length = 0;

      renderRows(tabWithMock);

      // Third button click handler is for "Reset to plugin default code button config" (in Code button blocks group), after the two trust buttons in Paths.
      const RESET_BUTTON_INDEX = 2;
      const resetClickHandler = mockButtonClickHandlers[RESET_BUTTON_INDEX];
      expect(resetClickHandler).toBeDefined();

      resetClickHandler?.();

      expect(mockEditAndSave).toHaveBeenCalled();
    });

    it('should return empty string from modulesRoot PathSuggest getRootPath', () => {
      renderRows(tab);

      // First PathSuggest instance is for modulesRoot (getRootPath returns '').
      const PATH_SUGGEST_INDEX_MODULES_ROOT = 0;
      const rootPath = mockPathSuggestInstances[PATH_SUGGEST_INDEX_MODULES_ROOT]?.getRootPath();
      expect(rootPath).toBe('');
    });

    it('should return modulesRoot from startupScriptPath PathSuggest getRootPath', () => {
      const tabWithMock = createTab({ modulesRoot: 'startup/root' });

      mockPathSuggestInstances.length = 0;

      renderRows(tabWithMock);

      // Third PathSuggest instance is for startupScriptPath.
      const PATH_SUGGEST_INDEX_STARTUP = 2;
      const rootPath = mockPathSuggestInstances[PATH_SUGGEST_INDEX_STARTUP]?.getRootPath();
      expect(rootPath).toBe('startup/root');
    });

    it('should return modulesRoot from invocableScriptsFolder PathSuggest getRootPath', () => {
      const tabWithMock = createTab({ modulesRoot: 'custom/root' });

      mockPathSuggestInstances.length = 0;

      renderRows(tabWithMock);

      // Second PathSuggest instance is for invocableScriptsFolder.
      const PATH_SUGGEST_INDEX_INVOCABLE = 1;
      const rootPath = mockPathSuggestInstances[PATH_SUGGEST_INDEX_INVOCABLE]?.getRootPath();
      expect(rootPath).toBe('custom/root');
    });
  });

  describe('trust invocable scripts folder', () => {
    beforeEach(() => {
      mockTrust.isTrusted.mockReset().mockReturnValue(false);
      mockTrust.promptForTrust.mockReset().mockResolvedValue(false);
      mockTrust.untrust.mockReset();
      mockTrust.removeTrustedFolder.mockReset();
      mockTrust.getTrustedFolders.mockReset().mockReturnValue([]);
      mockRegisterInvocableScripts.mockClear();
    });

    it('should create the trust setting', () => {
      expect(getSettingNames(tab)).toContain('Trust invocable scripts folder');
    });

    it('should do nothing more when the user declines the prompt', async () => {
      renderRows(tab);

      await (mockButtonClickHandlers[TRUST_BUTTON_INDEX] as () => Promise<void>)();

      expect(mockTrust.promptForTrust).toHaveBeenCalledOnce();
      expect(mockRegisterInvocableScripts).not.toHaveBeenCalled();
      expect(tab.refresh).not.toHaveBeenCalled();
    });

    it('should register the scripts once the user trusts the folder', async () => {
      mockTrust.promptForTrust.mockResolvedValue(true);
      renderRows(tab);

      await (mockButtonClickHandlers[TRUST_BUTTON_INDEX] as () => Promise<void>)();

      expect(mockRegisterInvocableScripts).toHaveBeenCalledOnce();
      expect(tab.refresh).toHaveBeenCalled();
    });

    it('should untrust a trusted folder and re-register without prompting', async () => {
      mockTrust.isTrusted.mockReturnValue(true);
      renderRows(tab);

      await (mockButtonClickHandlers[TRUST_BUTTON_INDEX] as () => Promise<void>)();

      expect(mockTrust.untrust).toHaveBeenCalledOnce();
      expect(mockTrust.promptForTrust).not.toHaveBeenCalled();
      expect(mockRegisterInvocableScripts).toHaveBeenCalledOnce();
    });

    it('should say so when no folder is trusted', () => {
      expect(getSettingNames(tab)).toContain('No folders are trusted on this device');
    });

    it('should list every trusted folder, marking the one covering the current folder', () => {
      mockTrust.getTrustedFolders.mockReturnValue(['other', 'scripts']);

      const rows = collectRows(tab);
      const names = getSettingNames(tab);

      expect(names).toContain('other');
      expect(names).toContain('scripts');
      expect(names).not.toContain('No folders are trusted on this device');

      const descriptions = rows.map((row) => 'desc' in row ? row.desc : '');
      expect(descriptions[names.indexOf('scripts')]).toMatch(/^Trusts the current invocable scripts folder/u);
      expect(descriptions[names.indexOf('other')]).toBe('Not the current invocable scripts folder.');
    });

    it('should remove a trusted folder and re-register', async () => {
      mockTrust.getTrustedFolders.mockReturnValue(['scripts']);
      renderRows(tab);

      // The two trust buttons in Paths come first, then the one Remove button of the trusted folders list.
      const REMOVE_BUTTON_INDEX = 2;
      await (mockButtonClickHandlers[REMOVE_BUTTON_INDEX] as () => Promise<void>)();

      expect(mockTrust.removeTrustedFolder).toHaveBeenCalledWith('scripts');
      expect(mockRegisterInvocableScripts).toHaveBeenCalledOnce();
      expect(tab.refresh).toHaveBeenCalled();
    });
  });

  describe('trust startup script', () => {
    beforeEach(() => {
      mockStartupScriptTrust.getPath.mockReset().mockReturnValue('startup.ts');
      mockStartupScriptTrust.isTrusted.mockReset().mockReturnValue(false);
      mockStartupScriptTrust.promptForTrust.mockReset().mockResolvedValue(false);
      mockStartupScriptTrust.untrust.mockReset();
      mockStartupScriptTrust.removeTrustedPath.mockReset();
      mockStartupScriptTrust.getTrustedPaths.mockReset().mockReturnValue([]);
      mockTrust.getTrustedFolders.mockReset().mockReturnValue([]);
      mockReloadStartupScript.mockClear();
      mockStopStartupScript.mockClear();
    });

    it('should create the trust setting', () => {
      expect(getSettingNames(tab)).toContain('Trust startup script');
    });

    it('should do nothing more when the user declines the prompt', async () => {
      renderRows(tab);

      await (mockButtonClickHandlers[STARTUP_TRUST_BUTTON_INDEX] as () => Promise<void>)();

      expect(mockStartupScriptTrust.promptForTrust).toHaveBeenCalledOnce();
      expect(mockReloadStartupScript).not.toHaveBeenCalled();
      expect(tab.refresh).not.toHaveBeenCalled();
    });

    it('should run the script once the user trusts it', async () => {
      mockStartupScriptTrust.promptForTrust.mockResolvedValue(true);
      renderRows(tab);

      await (mockButtonClickHandlers[STARTUP_TRUST_BUTTON_INDEX] as () => Promise<void>)();

      expect(mockReloadStartupScript).toHaveBeenCalledOnce();
      expect(tab.refresh).toHaveBeenCalled();
    });

    it('should untrust a trusted script and stop it without prompting', async () => {
      mockStartupScriptTrust.isTrusted.mockReturnValue(true);
      renderRows(tab);

      await (mockButtonClickHandlers[STARTUP_TRUST_BUTTON_INDEX] as () => Promise<void>)();

      expect(mockStartupScriptTrust.untrust).toHaveBeenCalledOnce();
      expect(mockStartupScriptTrust.promptForTrust).not.toHaveBeenCalled();
      expect(mockStopStartupScript).toHaveBeenCalledOnce();
      expect(tab.refresh).toHaveBeenCalled();
    });

    it('should say so when no startup script is trusted', () => {
      expect(getSettingNames(tab)).toContain('No startup scripts are trusted on this device');
    });

    it('should list every trusted script, marking the current one', () => {
      mockStartupScriptTrust.getTrustedPaths.mockReturnValue(['other.ts', 'startup.ts']);

      const rows = collectRows(tab);
      const names = getSettingNames(tab);

      expect(names).not.toContain('No startup scripts are trusted on this device');

      const descriptions = rows.map((row) => 'desc' in row ? row.desc : '');
      expect(descriptions[names.indexOf('startup.ts')]).toMatch(/^The current startup script/u);
      expect(descriptions[names.indexOf('other.ts')]).toBe('Not the current startup script.');
    });

    it('should remove the current trusted script and stop it', async () => {
      mockStartupScriptTrust.getTrustedPaths.mockReturnValue(['startup.ts']);
      renderRows(tab);

      // The two trust buttons in Paths come first, then the one Remove button of the trusted scripts list.
      const REMOVE_BUTTON_INDEX = 2;
      await (mockButtonClickHandlers[REMOVE_BUTTON_INDEX] as () => Promise<void>)();

      expect(mockStartupScriptTrust.removeTrustedPath).toHaveBeenCalledWith('startup.ts');
      expect(mockStopStartupScript).toHaveBeenCalledOnce();
      expect(tab.refresh).toHaveBeenCalled();
    });

    it('should remove another trusted script without stopping the current one', async () => {
      mockStartupScriptTrust.getTrustedPaths.mockReturnValue(['other.ts']);
      renderRows(tab);

      const REMOVE_BUTTON_INDEX = 2;
      await (mockButtonClickHandlers[REMOVE_BUTTON_INDEX] as () => Promise<void>)();

      expect(mockStartupScriptTrust.removeTrustedPath).toHaveBeenCalledWith('other.ts');
      expect(mockStopStartupScript).not.toHaveBeenCalled();
    });
  });

  function createTab(params: CreateTabParams = {}): PluginSettingsTab {
    const openTabById = params.openTabById ?? vi.fn().mockReturnValue({
      searchComponent: { setValue: vi.fn() },
      updateHotkeyVisibility: vi.fn()
    });

    const app = App.createConfigured__().asOriginalType__();
    castTo<AppWithSetting>(app).setting = { openTabById };

    const plugin = strictProxy<Plugin>({
      app,
      manifest: { id: 'test-plugin' }
    });

    const settings = new PluginSettings();
    settings.modulesRoot = params.modulesRoot ?? '';

    const createdTab = new PluginSettingsTab({
      invocableScriptsFolderTrust: castTo<InvocableScriptsFolderTrust>(mockTrust),
      plugin,
      pluginName: 'CodeScript Toolkit',
      pluginSettingsComponent: createSettingsComponent(settings, params.editAndSave),
      registerInvocableScripts: mockRegisterInvocableScripts,
      reloadStartupScript: mockReloadStartupScript,
      startupScriptTrust: castTo<StartupScriptTrust>(mockStartupScriptTrust),
      stopStartupScript: mockStopStartupScript
    });

    // The reset button asks Obsidian to re-render the tab; there is no rendered tab in a unit test.
    createdTab.refresh = vi.fn();

    // Record bind invocations while delegating to the real base-class `bind`.
    const originalBind = castTo<BindFunction>(createdTab.bind.bind(createdTab));
    castTo<BindTarget>(createdTab).bind = vi.fn((bindParams: MockBindParams) => {
      const options = bindParams.onChanged ? { onChanged: bindParams.onChanged } : undefined;
      bindCalls.push({ options, propertyName: bindParams.propertyName });
      return originalBind(bindParams);
    });

    return createdTab;
  }

  function createSettingsComponent(
    settings: PluginSettings,
    editAndSave?: ReturnType<typeof vi.fn>
  ): PluginSettingsComponentBase<PluginSettings> {
    const validationMessages: Record<string, string> = {};
    for (const key of Object.keys(settings)) {
      validationMessages[key] = '';
    }

    const source = strictProxy<PluginSettingsComponentBase<PluginSettings>>({
      defaultSettings: new PluginSettings(),
      editAndSave: castTo<PluginSettingsComponentBase<PluginSettings>['editAndSave']>(editAndSave ?? vi.fn()),
      offref: vi.fn(),
      on: castTo<PluginSettingsComponentBase<PluginSettings>['on']>(vi.fn((name: string, callback: unknown, thisArgument?: unknown): AsyncEventRef => ({
        asyncEventSource: source,
        callback: castTo<AsyncEventRef['callback']>(callback),
        name,
        thisArgument
      }))),
      setProperty: vi.fn(() => Promise.resolve('')),
      settings,
      settingsState: {
        effectiveValues: settings,
        inputValues: settings,
        validationMessages
      }
    });
    return source;
  }

  function findBindCall(propertyName: string): BindCall | null {
    return bindCalls.find((call) => call.propertyName === propertyName) ?? null;
  }
});
