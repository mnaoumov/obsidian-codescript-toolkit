import type { App } from 'obsidian';

import { MonkeyAroundComponent } from '@mnaoumov/obsidian-lib/components/monkey-around-component';
import { noop } from '@mnaoumov/typescript-lib/function';
import {
  castTo,
  getPrototypeOf,
  normalizeOptionalProperties
} from '@mnaoumov/typescript-lib/object-utils';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  Events,
  FileSystemAdapter
} from 'obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { RequireOptions } from '../types.ts';
import type {
  HandBuiltModule,
  RequireFunction,
  RequireHandlerComponentBaseRequireNodeBinaryAsyncParams,
  RequireHandlerConstructorParams
} from './require-handler.ts';

import {
  CacheInvalidationMode,
  ModuleType
} from '../types.ts';
import { RequireHandlerDesktopComponent } from './desktop-require-handler.ts';
import {
  MODULE_NAME_SEPARATOR,
  PATH_SUFFIXES,
  RequireHandlerComponentBase,
  ResolvedType
} from './require-handler.ts';

vi.mock('@obsidian-typings/obsidian-public-latest/implementations', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@obsidian-typings/obsidian-public-latest/implementations')>()),
  getDataAdapterEx: vi.fn().mockReturnValue({ basePath: '/vault' }),
  loadPrism: vi.fn()
}));

vi.mock('debuggable-eval', () => ({
  debuggableEval: vi.fn()
}));

vi.mock('../special-modules/library-modules.ts', () => ({
  registerLibraryModules: vi.fn()
}));

vi.mock('../special-modules/special-module-names.ts', () => ({
  SPECIAL_MODULE_NAMES: {
    asarPackedModuleNames: [],
    deprecatedObsidianBuiltInModuleNames: [],
    electronModuleNames: [],
    nodeBuiltInModuleNames: [],
    obsidianBuiltInModuleNames: []
  }
}));

vi.mock('../special-modules/code-script-toolkit-module-impl.ts', () => ({
  CodeScriptToolkitModuleImpl: vi.fn()
}));

const EMPTY = '';
const MOCK_CONFIG_DIR = `${EMPTY}.obsidian`;
const MOCK_MTIME_MS = 1_234_567_890;

interface CurrentModulesTimestampChainAccessor {
  readonly currentModulesTimestampChain: Set<string>;
}

interface DependencyWalkAccessor {
  readonly beginDependencyWalk: () => void;
  readonly endDependencyWalk: () => void;
}

interface FileSystemAdapterAccessor {
  readonly fileSystemAdapter: FileSystemAdapter;
}

interface FileSystemAdapterFsAccessor {
  readonly fileSystemAdapter: MockFileSystemAdapterFs;
}

interface FileSystemAdapterFsPromisesAccessor {
  readonly fileSystemAdapter: MockFileSystemAdapterFsPromises;
}

interface FindExistingFilePathAccessor {
  readonly findExistingFilePath: (path: string) => null | string;
}

interface FsAccessor {
  readonly fs: MockFs;
}

interface FsPromisesAccessor {
  readonly fsPromises: MockFsPromises;
}

interface GetCachedModuleAccessor {
  readonly getCachedModule: (id: string) => unknown;
}

interface GetDependenciesTimestampAccessor {
  readonly getDependenciesTimestampChangedAndReloadIfNeeded: (path: string, options?: Partial<RequireOptions>) => number;
}

interface GetParentPathFromCallStackAccessor {
  readonly getParentPathFromCallStack: (callerLineIndex: number) => null | string;
}

interface GetRootFolderAccessor {
  readonly getRootFolder: (cwd: string) => null | string;
}

interface GetRootFoldersAccessor {
  readonly getRootFolders: (folder: string) => string[];
}

interface GetTimestampAccessor {
  readonly getTimestamp: (path: string) => number;
}

interface GetUrlDependencyErrorMessageAccessor {
  readonly getUrlDependencyErrorMessage: (params: GetUrlDependencyErrorMessageParams) => string;
}

interface GetUrlDependencyErrorMessageParams {
  readonly cacheInvalidationMode?: CacheInvalidationMode;
  readonly path: string;
  readonly resolvedId: string;
}

interface InitModuleAndAddToCacheAccessor {
  readonly initModuleAndAddToCache: (id: string, moduleInitializer: () => unknown) => unknown;
}

interface MockFileSystemAdapterFs {
  readonly fs: MockFs;
}

interface MockFileSystemAdapterFsPromises {
  readonly fsPromises: MockFsPromises;
}

interface MockFs {
  readonly existsSync: ReturnType<typeof vi.fn>;
  readonly readFileSync: ReturnType<typeof vi.fn>;
  readonly statSync: ReturnType<typeof vi.fn>;
}

interface MockFsPromises {
  readonly mkdir: ReturnType<typeof vi.fn>;
  readonly readFile: ReturnType<typeof vi.fn>;
  readonly rm: ReturnType<typeof vi.fn>;
  readonly stat: ReturnType<typeof vi.fn>;
  readonly writeFile: ReturnType<typeof vi.fn>;
}

interface MockModuleDependenciesAccessor {
  readonly moduleDependencies: Map<string, Set<string>>;
}

interface MockVaultAbsolutePathAccessor {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- Tests replace or clear the cached vault path to exercise path resolution.
  _vaultAbsolutePath: string;
}

interface MockVaultAbsolutePathUndefinedAccessor {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- Tests replace or clear the cached vault path to exercise path resolution.
  _vaultAbsolutePath: undefined;
}

interface ModulePrototypeRequireAccessor {
  readonly modulePrototypeRequire: (id: string, $module: NodeJS.Module) => unknown;
}

interface ModuleRequirePrototype {
  readonly require: (id: string) => unknown;
}

interface ModulesRootSetting {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- Tests change the module root to exercise path resolution and cache invalidation.
  modulesRoot: string;
}

interface ModuleWithExports {
  readonly exports: unknown;
}

interface OriginalModulePrototypeRequireAccessor {
  readonly originalModulePrototypeRequire: unknown;
}

interface OriginalModulePrototypeRequireWrappedAccessor {
  readonly originalModulePrototypeRequireWrapped: (id: string, options: Partial<RequireOptions>) => unknown;
}

interface PluginSettingsModulesRootAccessor {
  readonly pluginSettingsComponent: PluginSettingsWithModulesRoot;
}

interface PluginSettingsSyncFallbackAccessor {
  readonly pluginSettingsComponent: PluginSettingsWithSyncFallback;
}

interface PluginSettingsWithModulesRoot {
  readonly settings: ModulesRootSetting;
}

interface PluginSettingsWithSyncFallback {
  readonly settings: SyncFallbackSetting;
}

interface ReadFileAccessor {
  readonly readFile: (path: string) => string;
}

interface ReadPackageJsonAccessor {
  readonly readPackageJson: (path: string) => unknown;
}

interface RequireJsonAccessor {
  readonly requireJson: (path: string) => unknown;
}

interface RequireJsTsAccessor {
  readonly requireJsTs: (path: string) => unknown;
}

interface RequireMdAccessor {
  readonly requireMd: (path: string) => unknown;
}

interface RequireModuleAccessor {
  readonly requireModule: (params: RequireModuleParams) => unknown;
}

interface RequireModuleParams {
  readonly moduleName: string;
  readonly options: Partial<RequireOptions>;
  readonly parentFolder: string;
}

interface RequirePathAccessor {
  readonly requirePath: (path: string, options: Partial<RequireOptions>) => unknown;
}

interface RequirePathImplAccessor {
  readonly requirePathImpl: (path: string, options?: Partial<RequireOptions>) => unknown;
}

interface RequireSpecialModuleAccessor {
  readonly requireSpecialModule: (id: string, options: Partial<RequireOptions>) => unknown;
}

interface RequireStringAccessor {
  readonly requireString: (params: RequireStringParams) => unknown;
}

interface RequireStringImplAccessor {
  readonly requireStringImpl: (options: unknown) => RequireStringImplResult;
}

interface RequireStringImplResult {
  readonly exportsFunction: () => unknown;
  readonly promisable: unknown;
}

interface RequireStringParams {
  readonly code: string;
  readonly path: string;
}

interface RequireWasmAccessor {
  readonly requireWasm: (path: string) => unknown;
}

interface ResolveAccessor {
  readonly resolve: (params: ResolveParams) => ResolveResult;
}

interface ResolveParams {
  readonly id: string;
  readonly parentPath: string | undefined;
}

interface ResolveResult {
  readonly resolvedId: string;
  readonly resolvedType: ResolvedType;
}

interface SyncFallbackSetting {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- Tests toggle the synchronous fallback setting between require scenarios.
  shouldUseSyncFallback: boolean;
}

interface TrackModuleRequesterAccessor {
  readonly trackModuleRequester: (params: TrackModuleRequesterParams) => () => void;
}

interface TrackModuleRequesterParams {
  readonly path: string;
  readonly requesterPath: string | undefined;
}

interface WriteFileBinaryAsyncAccessor {
  readonly writeFileBinaryAsync: (path: string, arrayBuffer: ArrayBuffer) => Promise<void>;
}

let mockFs: MockFs;
let mockFsPromises: MockFsPromises;
let mockOriginalModulePrototypeRequire: ReturnType<typeof vi.fn>;

class TestableRequireHandlerDesktopComponent extends RequireHandlerDesktopComponent {
  public exposeCanRequireNonCached(type: ResolvedType): boolean {
    return this.canRequireNonCached(type);
  }

  public exposeHandleCodeWithTopLevelAwait(path: string): void {
    this.handleCodeWithTopLevelAwait(path);
  }

  public exposeRequireAsarPackedModule(id: string, options: Partial<RequireOptions>): unknown {
    return this.requireAsarPackedModule(id, options);
  }

  public exposeRequireElectronModule(id: string, options: Partial<RequireOptions>): unknown {
    return this.requireElectronModule(id, options);
  }

  public async exposeRequireNodeBinaryAsync(path: string, options: Partial<RequireOptions>, arrayBuffer?: ArrayBuffer): Promise<unknown> {
    return this.requireNodeBinaryAsync(normalizeOptionalProperties<RequireHandlerComponentBaseRequireNodeBinaryAsyncParams>({ arrayBuffer, options, path }));
  }

  public exposeRequireNodeBuiltInModule(id: string, options: Partial<RequireOptions>): unknown {
    return this.requireNodeBuiltInModule(id, options);
  }

  public exposeRequireNonCached(id: string, type: ResolvedType, options: Partial<RequireOptions>): unknown {
    return this.requireNonCached({ id, options, type });
  }

  public exposeResolvePath(id: string): string {
    return this.resolve({ id, parentPath: undefined }).resolvedId;
  }

  public getModulesCache(): NodeJS.Dict<NodeJS.Module> {
    return this.modulesCache;
  }

  public getModuleTimestamps(): Map<string, number> {
    return this.moduleTimestamps;
  }

  public setMockFs(fs: MockFs): void {
    type NodeFsModule = typeof import('node:fs');
    this['_fs'] = castTo<NodeFsModule>(fs);
  }

  public setMockFsPromises(fsPromises: MockFsPromises): void {
    type NodeFsPromisesModule = typeof import('node:fs/promises');
    this['_fsPromises'] = castTo<NodeFsPromisesModule>(fsPromises);
  }

  public setOriginalModulePrototypeRequire($function: ReturnType<typeof vi.fn>): void {
    this['originalModulePrototypeRequire'] = castTo<RequireFunction>($function);
  }

  public unsetFs(): void {
    this['_fs'] = null;
  }

  public unsetFsPromises(): void {
    this['_fsPromises'] = null;
  }
}

function createHandler(): TestableRequireHandlerDesktopComponent {
  const params = createMockConstructorParams();
  const handler = new TestableRequireHandlerDesktopComponent(params);

  mockFs = {
    existsSync: vi.fn().mockReturnValue(false),
    readFileSync: vi.fn().mockReturnValue(''),
    statSync: vi.fn().mockReturnValue({ isDirectory: (): boolean => false, isFile: (): boolean => false, mtimeMs: MOCK_MTIME_MS })
  };

  mockFsPromises = {
    mkdir: vi.fn().mockResolvedValue(undefined),
    readFile: vi.fn().mockResolvedValue(Buffer.from('file content')),
    rm: vi.fn().mockResolvedValue(undefined),
    stat: vi.fn().mockResolvedValue({ mtimeMs: MOCK_MTIME_MS }),
    writeFile: vi.fn().mockResolvedValue(undefined)
  };

  mockOriginalModulePrototypeRequire = vi.fn();

  handler.setMockFs(mockFs);
  handler.setMockFsPromises(mockFsPromises);
  handler.setOriginalModulePrototypeRequire(mockOriginalModulePrototypeRequire);

  return handler;
}

function createMockConstructorParams(): RequireHandlerConstructorParams {
  const params: Partial<RequireHandlerConstructorParams> = {
    app: castTo<App>({
      vault: {
        adapter: Object.create(FileSystemAdapter.prototype) as App['vault']['adapter'],
        // eslint-disable-next-line unicorn/name-replacements -- Named by a dependency's API - Obsidian's MetadataCache/Vault and Babel's InputOptions.
        configDir: MOCK_CONFIG_DIR
      },
      workspace: {
        getActiveFile: vi.fn().mockReturnValue(null),
        // The real `AllWindowsEventComponent` (added by the base `onloadAsync`) eager-loads a
        // `CallbackLayoutReadyComponent` whose `onload` calls `onLayoutReady`.
        // Never invoke the callback, so the deferred window-iteration path is not reached during load.
        // It also subscribes to `window-close` straight away, before the layout is ready.
        on: vi.fn((name: string, callback: (...data: unknown[]) => unknown) => new Events().on(name, callback)),
        onLayoutReady: vi.fn()
      }
    }),
    consoleDebugComponent: castTo<RequireHandlerConstructorParams['consoleDebugComponent']>({
      consoleDebug: vi.fn()
    }),
    pluginName: 'CodeScript Toolkit',
    pluginRequire: vi.fn(),
    pluginSettingsComponent: castTo<RequireHandlerConstructorParams['pluginSettingsComponent']>({
      settings: {
        modulesRoot: '',
        shouldUseSyncFallback: false
      }
    }),
    // eslint-disable-next-line unicorn/name-replacements -- The `temp` in this plugin's temp-plugin API is documented public surface (demo-vault/07 Code buttons in depth/45 Code button context.md) that user scripts call by name, so it is vocabulary rather than an abbreviation.
    tempPluginRegistry: castTo<RequireHandlerConstructorParams['tempPluginRegistry']>({})
  };
  return params as RequireHandlerConstructorParams;
}

/**
 * Installs a `window.module` whose prototype carries a real `require` function. This lets the real
 * `ModuleRequirePatchComponent.onload` (driven by `RequireHandlerDesktopComponent.onloadAsync`)
 * monkey-patch `getPrototypeOf(window.module).require` for real, instead of polluting
 * `Object.prototype`. The original `require` is returned so tests can assert against it.
 */
function setWindowModuleWithRequirePrototype(): ReturnType<typeof vi.fn> {
  const originalRequireFunction = vi.fn();
  const modulePrototype: ModuleRequirePrototype = { require: originalRequireFunction };
  const module_: ModuleWithExports = Object.assign(Object.create(modulePrototype), { exports: {} });

  Object.defineProperty(window, 'module', {
    configurable: true,
    value: module_,
    writable: true
  });

  return originalRequireFunction;
}

describe('RequireHandlerDesktopComponent', () => {
  let handler: TestableRequireHandlerDesktopComponent;

  beforeEach(() => {
    handler = createHandler();
  });

  describe('canRequireNonCached', () => {
    it('should return false for URL type', () => {
      expect(handler.exposeCanRequireNonCached(ResolvedType.Url)).toBe(false);
    });

    it('should return true for Path type', () => {
      expect(handler.exposeCanRequireNonCached(ResolvedType.Path)).toBe(true);
    });

    it('should return true for Module type', () => {
      expect(handler.exposeCanRequireNonCached(ResolvedType.Module)).toBe(true);
    });

    it('should return true for SpecialModule type', () => {
      expect(handler.exposeCanRequireNonCached(ResolvedType.SpecialModule)).toBe(true);
    });
  });

  describe('handleCodeWithTopLevelAwait', () => {
    it('should throw an error with the module path', () => {
      expect(() => {
        handler.exposeHandleCodeWithTopLevelAwait('/path/to/module.ts');
      }).toThrow(
        'Cannot load module: /path/to/module.ts.'
      );
    });

    it('should include top-level await message in the error', () => {
      expect(() => {
        handler.exposeHandleCodeWithTopLevelAwait('/path/to/module.ts');
      }).toThrow(
        'Top-level await is not supported in sync require.'
      );
    });

    it('should include suggestion to use async function', () => {
      expect(() => {
        handler.exposeHandleCodeWithTopLevelAwait('/path/to/module.ts');
      }).toThrow(
        'Consider putting them inside an async function.'
      );
    });
  });

  describe('requireAsarPackedModule', () => {
    it('should delegate to originalModulePrototypeRequire', () => {
      const EXPECTED_MODULE = { name: 'asar-module' };
      mockOriginalModulePrototypeRequire.mockReturnValue(EXPECTED_MODULE);

      const result = handler.exposeRequireAsarPackedModule('some-asar-module', {});

      expect(result).toBe(EXPECTED_MODULE);
    });

    it('should pass the id to the original require', () => {
      handler.exposeRequireAsarPackedModule('my-asar-module', {});

      expect(mockOriginalModulePrototypeRequire).toHaveBeenCalledWith('my-asar-module', {});
    });

    it('should use parentModule from options when available', () => {
      // eslint-disable-next-line no-restricted-syntax -- mock requires double assertion
      const mockParentModule = { path: '/parent' } as unknown as NodeJS.Module;
      handler.exposeRequireAsarPackedModule('asar-mod', { parentModule: mockParentModule });

      expect(mockOriginalModulePrototypeRequire).toHaveBeenCalledOnce();
      const callContext = mockOriginalModulePrototypeRequire.mock.contexts[0] as unknown;
      expect(callContext).toBe(mockParentModule);
    });
  });

  describe('requireElectronModule', () => {
    it('should delegate to originalModulePrototypeRequire', () => {
      const EXPECTED_MODULE = { name: 'electron' };
      mockOriginalModulePrototypeRequire.mockReturnValue(EXPECTED_MODULE);

      const result = handler.exposeRequireElectronModule('electron', {});

      expect(result).toBe(EXPECTED_MODULE);
    });

    it('should pass the id to the original require', () => {
      handler.exposeRequireElectronModule('electron', {});

      expect(mockOriginalModulePrototypeRequire).toHaveBeenCalledWith('electron', {});
    });
  });

  describe('requireNodeBuiltInModule', () => {
    it('should delegate to originalModulePrototypeRequire', () => {
      const MOCK_FS = { readFile: vi.fn() };
      mockOriginalModulePrototypeRequire.mockReturnValue(MOCK_FS);

      const result = handler.exposeRequireNodeBuiltInModule('node:fs', {});

      expect(result).toBe(MOCK_FS);
    });

    it('should call originalModulePrototypeRequire with the module id', () => {
      handler.exposeRequireNodeBuiltInModule('node:path', {});

      expect(mockOriginalModulePrototypeRequire).toHaveBeenCalledWith('node:path', {});
    });

    it('should return undefined when originalModulePrototypeRequire is not set', () => {
      // eslint-disable-next-line no-restricted-syntax -- testing undefined case
      handler.setOriginalModulePrototypeRequire(undefined as unknown as ReturnType<typeof vi.fn>);

      handler['originalModulePrototypeRequire'] = castTo<RequireFunction>(undefined);

      const result = handler.exposeRequireNodeBuiltInModule('node:fs', {});

      expect(result).toBeUndefined();
    });
  });

  describe('requireNonCached', () => {
    it('should throw for URL type with async advice', () => {
      expect(() => handler.exposeRequireNonCached('https://example.com/module.js', ResolvedType.Url, {})).toThrow(
        'Cannot require synchronously from URL.'
      );
    });

    it('should throw for unknown type', () => {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- Deliberately invalid value, to exercise the unknown-value branch.
      expect(() => handler.exposeRequireNonCached('some-id', 'unknownType' as ResolvedType, {})).toThrow(
        'Unknown type: \'unknownType\'.'
      );
    });

    it('should call requireSpecialModule for SpecialModule type', () => {
      const requireSpecialModuleSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as RequireSpecialModuleAccessor,
        'requireSpecialModule'
      )
        .mockReturnValue({ special: true });

      const result = handler.exposeRequireNonCached('obsidian/app', ResolvedType.SpecialModule, {});

      expect(result).toEqual({ special: true });
      requireSpecialModuleSpy.mockRestore();
    });
  });

  describe('existsFileAsync', () => {
    it('should resolve with true when file exists', async () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true });

      const isResult = await handler.existsFileAsync('/path/to/file.ts');

      expect(isResult).toBe(true);
    });

    it('should resolve with false when file does not exist', async () => {
      mockFs.existsSync.mockReturnValue(false);

      const isResult = await handler.existsFileAsync('/path/to/missing.ts');

      expect(isResult).toBe(false);
    });

    it('should resolve with false when path is a directory', async () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => false });

      const isResult = await handler.existsFileAsync('/path/to/dir');

      expect(isResult).toBe(false);
    });

    it('should strip query before checking', async () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true });

      await handler.existsFileAsync('/path/to/file.ts?query=1');

      expect(mockFs.existsSync).toHaveBeenCalledWith('/path/to/file.ts');
    });
  });

  describe('existsFolderAsync', () => {
    it('should resolve with true when folder exists', async () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.statSync.mockReturnValue({ isDirectory: (): boolean => true });

      const isResult = await handler.existsFolderAsync('/path/to/dir');

      expect(isResult).toBe(true);
    });

    it('should resolve with false when folder does not exist', async () => {
      mockFs.existsSync.mockReturnValue(false);

      const isResult = await handler.existsFolderAsync('/path/to/missing');

      expect(isResult).toBe(false);
    });

    it('should resolve with false when path is a file', async () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.statSync.mockReturnValue({ isDirectory: (): boolean => false });

      const isResult = await handler.existsFolderAsync('/path/to/file.ts');

      expect(isResult).toBe(false);
    });

    it('should strip query before checking', async () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.statSync.mockReturnValue({ isDirectory: (): boolean => true });

      await handler.existsFolderAsync('/path/to/dir?query=1');

      expect(mockFs.existsSync).toHaveBeenCalledWith('/path/to/dir');
    });
  });

  describe('getTimestampAsync', () => {
    it('should return mtimeMs from file stat', async () => {
      const result = await handler.getTimestampAsync('/path/to/file.ts');

      expect(result).toBe(MOCK_MTIME_MS);
    });

    it('should strip query before stat', async () => {
      await handler.getTimestampAsync('/path/to/file.ts?query=1');

      expect(mockFsPromises.stat).toHaveBeenCalledWith('/path/to/file.ts');
    });
  });

  describe('readFileAsync', () => {
    it('should return file content as string', async () => {
      mockFsPromises.readFile.mockResolvedValue('module.exports = {};');

      const result = await handler.readFileAsync('/path/to/file.ts');

      expect(result).toBe('module.exports = {};');
    });

    it('should strip query before reading', async () => {
      await handler.readFileAsync('/path/to/file.ts?query=1');

      expect(mockFsPromises.readFile).toHaveBeenCalledWith('/path/to/file.ts', 'utf-8');
    });
  });

  describe('readFileBinaryAsync', () => {
    it('should return an ArrayBuffer-like object', async () => {
      const BYTE_VALUES = [1, 2, 3, 4];
      const mockBuffer = Buffer.from(BYTE_VALUES);
      mockFsPromises.readFile.mockResolvedValue(mockBuffer);

      const result = await handler.readFileBinaryAsync('/path/to/file.node');
      const view = new Uint8Array(result);

      expect(view.byteLength).toBe(BYTE_VALUES.length);
    });

    it('should strip query before reading', async () => {
      const mockBuffer = Buffer.from([]);
      mockFsPromises.readFile.mockResolvedValue(mockBuffer);

      await handler.readFileBinaryAsync('/path/to/file.node?query=1');

      expect(mockFsPromises.readFile).toHaveBeenCalledWith('/path/to/file.node');
    });

    it('should correctly slice the buffer to ArrayBuffer', async () => {
      const BYTE_VALUES = [10, 20, 30];
      const mockBuffer = Buffer.from(BYTE_VALUES);
      mockFsPromises.readFile.mockResolvedValue(mockBuffer);

      const result = await handler.readFileBinaryAsync('/path/to/file.node');
      const view = new Uint8Array(result);

      expect(view[0]).toBe(BYTE_VALUES[0]);
      expect(view[1]).toBe(BYTE_VALUES[1]);
      expect(view[2]).toBe(BYTE_VALUES[2]);
    });
  });

  describe('requireAsync', () => {
    it('should call super.requireAsync and return its result on success', async () => {
      const EXPECTED_MODULE = { loaded: true };
      const superRequireAsync = vi.spyOn(RequireHandlerComponentBase.prototype, 'requireAsync')
        .mockResolvedValue(EXPECTED_MODULE);

      const result = await handler.requireAsync('some-module');

      expect(result).toBe(EXPECTED_MODULE);
      superRequireAsync.mockRestore();
    });

    it('should rethrow error when shouldUseSyncFallback is false', async () => {
      const superRequireAsync = vi.spyOn(RequireHandlerComponentBase.prototype, 'requireAsync')
        .mockRejectedValue(new Error('async failed'));

      await expect(handler.requireAsync('failing-module')).rejects.toThrow('async failed');
      superRequireAsync.mockRestore();
    });

    it('should fall back to sync requireEx when shouldUseSyncFallback is true and async fails', async () => {
      const SYNC_MODULE = { syncLoaded: true };
      const superRequireAsync = vi.spyOn(RequireHandlerComponentBase.prototype, 'requireAsync')
        .mockRejectedValue(new Error('async failed'));

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as PluginSettingsSyncFallbackAccessor).pluginSettingsComponent.settings
        .shouldUseSyncFallback = true;

      const requireExMock = vi.fn().mockReturnValue(SYNC_MODULE);
      Object.defineProperty(handler, 'requireEx', {
        configurable: true,
        get: () => requireExMock
      });

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

      const result = await handler.requireAsync('fallback-module');

      expect(result).toBe(SYNC_MODULE);
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('requireAsync(\'fallback-module\') failed with error:'), expect.anything());
      expect(warnSpy).toHaveBeenCalledWith('Trying a synchronous fallback.');

      warnSpy.mockRestore();
      superRequireAsync.mockRestore();
    });

    it('should clear currentModulesTimestampChain before sync fallback', async () => {
      const superRequireAsync = vi.spyOn(RequireHandlerComponentBase.prototype, 'requireAsync')
        .mockRejectedValue(new Error('async failed'));

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as PluginSettingsSyncFallbackAccessor).pluginSettingsComponent.settings
        .shouldUseSyncFallback = true;

      const requireExMock = vi.fn().mockReturnValue({});
      Object.defineProperty(handler, 'requireEx', {
        configurable: true,
        get: () => requireExMock
      });
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as CurrentModulesTimestampChainAccessor).currentModulesTimestampChain.add('some-chain');

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

      await handler.requireAsync('fallback-module');

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      expect((handler as unknown as CurrentModulesTimestampChainAccessor).currentModulesTimestampChain.size).toBe(0);

      warnSpy.mockRestore();
      superRequireAsync.mockRestore();
    });
  });

  describe('onload', () => {
    it('should call super.onload', async () => {
      const superOnload = vi.spyOn(RequireHandlerComponentBase.prototype, 'onload')
        .mockResolvedValue(undefined);

      setWindowModuleWithRequirePrototype();

      await handler.loadWithPromises();

      expect(superOnload).toHaveBeenCalledOnce();
      superOnload.mockRestore();
    });

    it('should call registerPatch with module prototype', async () => {
      const superOnloadAsync = vi.spyOn(RequireHandlerComponentBase.prototype, 'onloadAsync')
        .mockResolvedValue(undefined);
      const registerPatchSpy = vi.spyOn(MonkeyAroundComponent.prototype, 'registerPatch');

      setWindowModuleWithRequirePrototype();
      const modulePrototype = getPrototypeOf(window.module);

      await handler.loadWithPromises();

      expect(registerPatchSpy).toHaveBeenCalledOnce();
      expect(registerPatchSpy.mock.calls[0]?.[0]).toBe(modulePrototype);
      registerPatchSpy.mockRestore();
      superOnloadAsync.mockRestore();
    });
  });

  describe('requireNodeBinaryAsync', () => {
    it('should load native exports instead of returning the circular-dependency placeholder', () => {
      const nativeExports = { nativeBinary: true };
      Object.defineProperty(handler, 'requireEx', { get: () => vi.fn() });
      mockFs.existsSync.mockReturnValue(true);
      mockFs.statSync.mockReturnValue({
        isFile: (): boolean => true,
        mtimeMs: MOCK_MTIME_MS
      });
      // On POSIX, Node and the toolkit use the same absolute cache key.
      mockOriginalModulePrototypeRequire.mockImplementation((id: string): unknown => handler.getModulesCache()[id]?.exports ?? nativeExports);

      const result = handler.exposeRequireNonCached('/path/to/native.node', ResolvedType.Path, {});

      expect(result).toBe(nativeExports);
    });

    it('should preserve an already loaded native addon when delegating to Node', async () => {
      const path = '/path/to/native.node';
      const nativeExports = { nativeBinary: true };
      handler.getModulesCache()[path] = strictProxy<NodeJS.Module>({ exports: nativeExports, loaded: true });
      const cachedExports: unknown = handler.getModulesCache()[path]?.exports;
      mockOriginalModulePrototypeRequire.mockImplementation((id: string): unknown => handler.getModulesCache()[id]?.exports);

      const result = await handler.exposeRequireNodeBinaryAsync(path, {});

      expect(result).toBe(cachedExports);
    });

    it('should allow retrying a native addon after its first load fails', () => {
      const path = '/path/to/native.node';
      const nativeExports = { nativeBinary: true };
      Object.defineProperty(handler, 'requireEx', { get: () => vi.fn() });
      mockFs.existsSync.mockReturnValue(true);
      mockFs.statSync.mockReturnValue({
        isFile: (): boolean => true,
        mtimeMs: MOCK_MTIME_MS
      });
      mockOriginalModulePrototypeRequire.mockImplementationOnce(() => {
        throw new Error('native load failed');
      }).mockImplementation((id: string): unknown => handler.getModulesCache()[id]?.exports ?? nativeExports);

      expect(() => handler.exposeRequireNonCached(path, ResolvedType.Path, {})).toThrow('native load failed');
      expect(handler.getModulesCache()[path]).toBeUndefined();
      expect(handler.exposeRequireNonCached(path, ResolvedType.Path, {})).toBe(nativeExports);
    });

    it('should call requireNodeBinary with the path when no arrayBuffer is provided', async () => {
      const EXPECTED_MODULE = { nativeBinary: true };
      mockOriginalModulePrototypeRequire.mockReturnValue(EXPECTED_MODULE);

      const result = await handler.exposeRequireNodeBinaryAsync('/path/to/native.node', {});

      expect(result).toBe(EXPECTED_MODULE);
      expect(mockOriginalModulePrototypeRequire).toHaveBeenCalledWith('/path/to/native.node', {});
    });

    it('should write to temp file and clean up when arrayBuffer is provided', async () => {
      const EXPECTED_MODULE = { nativeBinary: true };
      mockOriginalModulePrototypeRequire.mockReturnValue(EXPECTED_MODULE);

      mockFs.existsSync.mockReturnValue(true);
      mockFs.statSync.mockReturnValue({ isDirectory: (): boolean => true });

      const BYTE_VALUES = [1, 2, 3];
      const arrayBuffer = new Uint8Array(BYTE_VALUES).buffer;

      const result = await handler.exposeRequireNodeBinaryAsync('/path/to/native.node', {}, arrayBuffer);

      expect(result).toBe(EXPECTED_MODULE);
      expect(mockFsPromises.writeFile).toHaveBeenCalledOnce();
      expect(mockFsPromises.rm).toHaveBeenCalledOnce();
    });

    it('should create temp directory if it does not exist', async () => {
      mockOriginalModulePrototypeRequire.mockReturnValue({});

      mockFs.existsSync.mockReturnValue(false);

      const BYTE_VALUES = [1, 2, 3];
      const arrayBuffer = new Uint8Array(BYTE_VALUES).buffer;

      await handler.exposeRequireNodeBinaryAsync('/path/to/native.node', {}, arrayBuffer);

      expect(mockFsPromises.mkdir).toHaveBeenCalledOnce();
    });

    it('should clean up temp file even if requireNodeBinary throws', async () => {
      mockOriginalModulePrototypeRequire.mockImplementation(() => {
        throw new Error('native load failed');
      });

      mockFs.existsSync.mockReturnValue(true);
      mockFs.statSync.mockReturnValue({ isDirectory: (): boolean => true });

      const BYTE_VALUES = [1, 2, 3];
      const arrayBuffer = new Uint8Array(BYTE_VALUES).buffer;

      await expect(handler.exposeRequireNodeBinaryAsync('/path/to/native.node', {}, arrayBuffer))
        .rejects.toThrow('native load failed');
      expect(mockFsPromises.rm).toHaveBeenCalledOnce();
    });
  });

  describe('requireNonCached - Module type', () => {
    it('should split id by MODULE_NAME_SEPARATOR and call requireModule', () => {
      const requireModuleSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as RequireModuleAccessor,
        'requireModule'
      ).mockReturnValue({ moduleResult: true });

      const id = `/parent/folder${MODULE_NAME_SEPARATOR}my-module`;
      const result = handler.exposeRequireNonCached(id, ResolvedType.Module, {
        cacheInvalidationMode: CacheInvalidationMode.WhenPossible,
        moduleType: ModuleType.JsTs
      });

      expect(result).toEqual({ moduleResult: true });
      expect(requireModuleSpy).toHaveBeenCalledWith({
        moduleName: 'my-module',
        options: {
          cacheInvalidationMode: CacheInvalidationMode.WhenPossible,
          moduleType: ModuleType.JsTs
        },
        parentFolder: '/parent/folder'
      });
      requireModuleSpy.mockRestore();
    });
  });

  describe('requireNonCached - Path type', () => {
    it('should call requirePath with the id', () => {
      const requirePathSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as RequirePathAccessor,
        'requirePath'
      ).mockReturnValue({ pathResult: true });

      const result = handler.exposeRequireNonCached('/path/to/file.ts', ResolvedType.Path, {
        cacheInvalidationMode: CacheInvalidationMode.Always,
        moduleType: ModuleType.JsTs
      });

      expect(result).toEqual({ pathResult: true });
      expect(requirePathSpy).toHaveBeenCalledWith(
        '/path/to/file.ts',
        {
          cacheInvalidationMode: CacheInvalidationMode.Always,
          moduleType: ModuleType.JsTs
        }
      );
      requirePathSpy.mockRestore();
    });
  });

  describe('fileSystemAdapter getter', () => {
    it('should throw when adapter is not a FileSystemAdapter', () => {
      const params = createMockConstructorParams();
      // eslint-disable-next-line no-restricted-syntax -- mock requires double assertion
      params.app.vault.adapter = {} as unknown as FileSystemAdapter;
      const badHandler = new TestableRequireHandlerDesktopComponent(params);

      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        const adapter = (badHandler as unknown as FileSystemAdapterAccessor).fileSystemAdapter;
        return adapter;
      }).toThrow('Vault adapter is not a FileSystemAdapter.');
    });

    it('should return the adapter when it is a FileSystemAdapter', () => {
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const adapter = (handler as unknown as FileSystemAdapterAccessor).fileSystemAdapter;

      expect(adapter).toBeInstanceOf(FileSystemAdapter);
    });
  });

  describe('fs deferred getter', () => {
    it('should return cached _fs on subsequent calls', () => {
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const fs1 = (handler as unknown as FsAccessor).fs;
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const fs2 = (handler as unknown as FsAccessor).fs;

      expect(fs1).toBe(fs2);
    });

    it('should try originalModulePrototypeRequireWrapped first when _fs is not set', () => {
      handler.unsetFs();
      const MOCK_NODE_FS = { existsSync: vi.fn(), readFileSync: vi.fn(), statSync: vi.fn() };
      mockOriginalModulePrototypeRequire.mockReturnValue(MOCK_NODE_FS);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const fs = (handler as unknown as FsAccessor).fs;

      expect(fs).toBe(MOCK_NODE_FS);
    });

    it('should fall back to fileSystemAdapter.fs when originalModulePrototypeRequireWrapped returns null', () => {
      handler.unsetFs();
      mockOriginalModulePrototypeRequire.mockReturnValue(null);

      const mockAdapterFs = { existsSync: vi.fn(), readFileSync: vi.fn(), statSync: vi.fn() };
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const adapter = (handler as unknown as FileSystemAdapterFsAccessor).fileSystemAdapter;
      Object.defineProperty(adapter, 'fs', { configurable: true, value: mockAdapterFs });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const fs = (handler as unknown as FsAccessor).fs;

      expect(fs).toBe(mockAdapterFs);
    });
  });

  describe('fsPromises deferred getter', () => {
    it('should return cached _fsPromises on subsequent calls', () => {
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const fsp1 = (handler as unknown as FsPromisesAccessor).fsPromises;
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const fsp2 = (handler as unknown as FsPromisesAccessor).fsPromises;

      expect(fsp1).toBe(fsp2);
    });

    it('should try originalModulePrototypeRequireWrapped first when _fsPromises is not set', () => {
      handler.unsetFsPromises();
      const MOCK_NODE_FSP = { readFile: vi.fn(), stat: vi.fn() };
      mockOriginalModulePrototypeRequire.mockReturnValue(MOCK_NODE_FSP);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const fsp = (handler as unknown as FsPromisesAccessor).fsPromises;

      expect(fsp).toBe(MOCK_NODE_FSP);
    });

    it('should fall back to fileSystemAdapter.fsPromises when originalModulePrototypeRequireWrapped returns null', () => {
      handler.unsetFsPromises();
      mockOriginalModulePrototypeRequire.mockReturnValue(null);

      const mockAdapterFsPromises = { readFile: vi.fn(), stat: vi.fn() };
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const adapter = (handler as unknown as FileSystemAdapterFsPromisesAccessor).fileSystemAdapter;
      Object.defineProperty(adapter, 'fsPromises', { configurable: true, value: mockAdapterFsPromises });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const fsp = (handler as unknown as FsPromisesAccessor).fsPromises;

      expect(fsp).toBe(mockAdapterFsPromises);
    });
  });

  describe('onload registerPatch internals', () => {
    it('should set originalModulePrototypeRequire when patch factory is called', async () => {
      const superOnloadAsync = vi.spyOn(RequireHandlerComponentBase.prototype, 'onloadAsync')
        .mockResolvedValue(undefined);

      const originalRequireFunction = setWindowModuleWithRequirePrototype();

      // The real `ModuleRequirePatchComponent.onload` runs the monkey-around factory immediately.
      // The original `require` from the module prototype is therefore captured on the handler.
      await handler.loadWithPromises();

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      expect((handler as unknown as OriginalModulePrototypeRequireAccessor).originalModulePrototypeRequire).toBe(originalRequireFunction);
      superOnloadAsync.mockRestore();
    });

    it('should return a patched function that calls modulePrototypeRequire', async () => {
      const superOnloadAsync = vi.spyOn(RequireHandlerComponentBase.prototype, 'onloadAsync')
        .mockResolvedValue(undefined);

      setWindowModuleWithRequirePrototype();

      await handler.loadWithPromises();

      const modulePrototypeRequireSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as ModulePrototypeRequireAccessor,
        'modulePrototypeRequire'
      ).mockReturnValue({ patched: true });

      // After load, the module prototype's `require` is the really-patched function.
      const patchedPrototype = castTo<ModuleRequirePrototype>(getPrototypeOf(window.module));
      // eslint-disable-next-line no-restricted-syntax -- mock requires double assertion
      const mockModule = { exports: {} } as unknown as NodeJS.Module;
      const result = patchedPrototype.require.call(mockModule, 'some-id');

      expect(result).toEqual({ patched: true });
      expect(modulePrototypeRequireSpy).toHaveBeenCalledWith('some-id', mockModule);

      modulePrototypeRequireSpy.mockRestore();
      superOnloadAsync.mockRestore();
    });
  });

  describe('findExistingFilePath', () => {
    it('should return the first matching path with a valid suffix', () => {
      mockFs.existsSync.mockImplementation((p: string) => p === '/path/to/file.ts');
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as FindExistingFilePathAccessor).findExistingFilePath('/path/to/file');

      expect(result).toBe('/path/to/file.ts');
    });

    it('should return null when no suffix matches', () => {
      mockFs.existsSync.mockReturnValue(false);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as FindExistingFilePathAccessor).findExistingFilePath('/path/to/missing');

      expect(result).toBeNull();
    });

    it('should return the exact path when it exists with empty suffix', () => {
      mockFs.existsSync.mockImplementation((p: string) => p === '/path/to/file.js');
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as FindExistingFilePathAccessor).findExistingFilePath('/path/to/file.js');

      expect(result).toBe('/path/to/file.js');
    });

    it('should try all PATH_SUFFIXES', () => {
      mockFs.existsSync.mockReturnValue(false);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as FindExistingFilePathAccessor).findExistingFilePath('/path/to/file');

      expect(mockFs.existsSync.mock.calls.length).toBe(PATH_SUFFIXES.length);
    });
  });

  describe('getRootFolder', () => {
    it('should return the folder containing package.json', () => {
      mockFs.existsSync.mockImplementation((p: string) => p === '/project/package.json');
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as GetRootFolderAccessor).getRootFolder('/project/src/lib');

      expect(result).toBe('/project');
    });

    it('should return null when no package.json is found', () => {
      mockFs.existsSync.mockReturnValue(false);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as GetRootFolderAccessor).getRootFolder('/project/src/lib');

      expect(result).toBeNull();
    });

    it('should return the current folder if it has package.json', () => {
      mockFs.existsSync.mockImplementation((p: string) => p === '/project/src/package.json');
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as GetRootFolderAccessor).getRootFolder('/project/src');

      expect(result).toBe('/project/src');
    });
  });

  describe('getRootFolders', () => {
    it('should return root folders from both folder and modulesRoot', () => {
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as PluginSettingsModulesRootAccessor).pluginSettingsComponent.settings.modulesRoot = 'scripts';
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as MockVaultAbsolutePathAccessor)._vaultAbsolutePath = '/vault';

      mockFs.existsSync.mockImplementation((p: string) => {
        return p === '/project/package.json' || p === '/vault/scripts/package.json';
      });
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as GetRootFoldersAccessor).getRootFolders('/project');

      expect(result).toContain('/project');
      expect(result).toContain('/vault/scripts');
    });

    it('should skip null modulesRoot', () => {
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as PluginSettingsModulesRootAccessor).pluginSettingsComponent.settings.modulesRoot = '';

      mockFs.existsSync.mockImplementation((p: string) => p === '/project/package.json');
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as GetRootFoldersAccessor).getRootFolders('/project');

      expect(result).toEqual(['/project']);
    });

    it('should return empty array when no root folders found', () => {
      mockFs.existsSync.mockReturnValue(false);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as GetRootFoldersAccessor).getRootFolders('/nowhere');

      expect(result).toEqual([]);
    });
  });

  describe('requirePath', () => {
    it('should throw when file is not found', () => {
      mockFs.existsSync.mockReturnValue(false);

      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as RequirePathAccessor).requirePath('/nonexistent/file', {});
      }).toThrow('File not found: \'/nonexistent/file\'.');
    });

    it('should return cached module exports after loading', () => {
      mockFs.existsSync.mockImplementation((p: string) => p === '/path/to/file.js');
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true, mtimeMs: MOCK_MTIME_MS });

      const getDependenciesTimestampSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as GetDependenciesTimestampAccessor,
        'getDependenciesTimestampChangedAndReloadIfNeeded'
      ).mockReturnValue(MOCK_MTIME_MS);

      const EXPECTED_EXPORTS = { loaded: true };
      handler.getModulesCache()['/path/to/file.js'] = {
        children: [],
        exports: EXPECTED_EXPORTS,
        filename: '/path/to/file.js',
        id: '/path/to/file.js',
        isPreloading: false,
        loaded: true,
        parent: null,
        path: '',
        paths: [],
        // eslint-disable-next-line no-restricted-syntax -- mock requires double assertion
        require: vi.fn() as unknown as NodeJS.Require
      } satisfies HandBuiltModule;

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as RequirePathAccessor).requirePath('/path/to/file.js', {});

      expect(result).toBe(EXPECTED_EXPORTS);
      getDependenciesTimestampSpy.mockRestore();
    });

    it('should report a cycle that comes back under another id and return the partial exports without reloading', () => {
      mockFs.existsSync.mockImplementation((p: string) => p === '/path/to/a.js');
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true, mtimeMs: MOCK_MTIME_MS });
      const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(noop);
      const getDependenciesTimestampSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as GetDependenciesTimestampAccessor,
        'getDependenciesTimestampChangedAndReloadIfNeeded'
      );

      const PARTIAL_EXPORTS = { partial: true };
      handler.getModulesCache()['/path/to/a.js'] = {
        children: [],
        exports: PARTIAL_EXPORTS,
        filename: '/path/to/a.js',
        id: '/path/to/a.js',
        isPreloading: false,
        loaded: false,
        parent: null,
        path: '',
        paths: [],
        // eslint-disable-next-line no-restricted-syntax -- mock requires double assertion
        require: vi.fn() as unknown as NodeJS.Require
      } satisfies HandBuiltModule;
      // eslint-disable-next-line no-restricted-syntax -- accessing protected member in test
      const trackAccessor = handler as unknown as TrackModuleRequesterAccessor;
      trackAccessor.trackModuleRequester({ path: '/path/to/b.js', requesterPath: '/path/to/a.js' });
      trackAccessor.trackModuleRequester({ path: '/path/to/a', requesterPath: '/path/to/b.js' });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as RequirePathAccessor).requirePath('/path/to/a', { parentPath: '/path/to/a' });

      expect(result).toBe(PARTIAL_EXPORTS);
      expect(consoleWarnSpy).toHaveBeenCalledExactlyOnceWith(
        'Circular dependency detected: /path/to/a.js -> /path/to/b.js -> /path/to/a.js. The partially initialized exports of /path/to/a.js are returned.'
      );
      expect(getDependenciesTimestampSpy).not.toHaveBeenCalled();
      getDependenciesTimestampSpy.mockRestore();
      consoleWarnSpy.mockRestore();
    });

    it('should clear currentModulesTimestampChain after root require', () => {
      mockFs.existsSync.mockImplementation((p: string) => p === '/path/to/file.js');
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true, mtimeMs: MOCK_MTIME_MS });

      const getDependenciesTimestampSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as GetDependenciesTimestampAccessor,
        'getDependenciesTimestampChangedAndReloadIfNeeded'
      ).mockReturnValue(MOCK_MTIME_MS);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const chain = (handler as unknown as CurrentModulesTimestampChainAccessor).currentModulesTimestampChain;
      expect(chain.size).toBe(0);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as RequirePathAccessor).requirePath('/path/to/file.js', {});

      expect(chain.size).toBe(0);
      getDependenciesTimestampSpy.mockRestore();
    });

    it('should clear currentModulesTimestampChain even if getDependenciesTimestampChangedAndReloadIfNeeded throws', () => {
      mockFs.existsSync.mockImplementation((p: string) => p === '/path/to/file.js');
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true, mtimeMs: MOCK_MTIME_MS });

      const getDependenciesTimestampSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as GetDependenciesTimestampAccessor,
        'getDependenciesTimestampChangedAndReloadIfNeeded'
      ).mockImplementation(() => {
        throw new Error('dep error');
      });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const chain = (handler as unknown as CurrentModulesTimestampChainAccessor).currentModulesTimestampChain;

      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as RequirePathAccessor).requirePath('/path/to/file.js', {});
      }).toThrow('dep error');

      expect(chain.size).toBe(0);
      getDependenciesTimestampSpy.mockRestore();
    });
  });

  describe('requirePathImpl', () => {
    it('should call requireJson for Json module type', () => {
      const requireJsonSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as RequireJsonAccessor,
        'requireJson'
      ).mockReturnValue({ key: 'value' });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as RequirePathImplAccessor)
        .requirePathImpl('/path/to/file.json', { moduleType: ModuleType.Json });

      expect(result).toEqual({ key: 'value' });
      requireJsonSpy.mockRestore();
    });

    it('should call requireJsTs for JsTs module type', () => {
      const requireJsTsSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as RequireJsTsAccessor,
        'requireJsTs'
      ).mockReturnValue({ js: true });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as RequirePathImplAccessor)
        .requirePathImpl('/path/to/file.ts', { moduleType: ModuleType.JsTs });

      expect(result).toEqual({ js: true });
      requireJsTsSpy.mockRestore();
    });

    it('should call requireMd for Markdown module type', () => {
      const requireMdSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as RequireMdAccessor,
        'requireMd'
      ).mockReturnValue({ md: true });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as RequirePathImplAccessor)
        .requirePathImpl('/path/to/file.md', { moduleType: ModuleType.Markdown });

      expect(result).toEqual({ md: true });
      requireMdSpy.mockRestore();
    });

    it('should call requireNodeBinary for Node module type', () => {
      const EXPECTED_MODULE = { native: true };
      mockOriginalModulePrototypeRequire.mockReturnValue(EXPECTED_MODULE);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as RequirePathImplAccessor)
        .requirePathImpl('/path/to/file.node', { moduleType: ModuleType.Node });

      expect(result).toBe(EXPECTED_MODULE);
    });

    it('should call requireWasm for Wasm module type', () => {
      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as RequirePathImplAccessor)
          .requirePathImpl('/path/to/file.wasm', { moduleType: ModuleType.Wasm });
      }).toThrow('Cannot require WASM synchronously.');
    });

    it('should throw for unknown module type', () => {
      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as RequirePathImplAccessor)
          // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- Deliberately invalid value, to exercise the unknown-value branch.
          .requirePathImpl('/path/to/file.xyz', { moduleType: 'unknown' as ModuleType });
      }).toThrow('Unknown module type: \'unknown\'.');
    });

    it('should infer module type from path when not provided', () => {
      const requireJsonSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as RequireJsonAccessor,
        'requireJson'
      ).mockReturnValue({ inferred: true });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as RequirePathImplAccessor)
        .requirePathImpl('/path/to/data.json', {});

      expect(result).toEqual({ inferred: true });
      requireJsonSpy.mockRestore();
    });
  });

  describe('requireJson', () => {
    it('should parse and return JSON content', () => {
      const JSON_CONTENT = '{"name":"test","version":"1.0.0"}';
      mockFs.readFileSync.mockReturnValue(JSON_CONTENT);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as RequireJsonAccessor).requireJson('/path/to/package.json');

      expect(result).toEqual({ name: 'test', version: '1.0.0' });
    });

    it('should strip query before reading', () => {
      mockFs.readFileSync.mockReturnValue('{}');

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as RequireJsonAccessor).requireJson('/path/to/file.json?v=1');

      expect(mockFs.readFileSync).toHaveBeenCalledWith('/path/to/file.json', 'utf-8');
    });
  });

  describe('requireWasm', () => {
    it('should throw with sync require error', () => {
      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as RequireWasmAccessor).requireWasm('/path/to/file.wasm');
      }).toThrow('Cannot require WASM synchronously.');
    });

    it('should include requireAsync advice in the error', () => {
      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as RequireWasmAccessor).requireWasm('/path/to/file.wasm');
      }).toThrow('require(\'/path/to/file.wasm\')');
    });
  });

  describe('readFile', () => {
    it('should read file content as utf8', () => {
      mockFs.readFileSync.mockReturnValue('file content here');

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as ReadFileAccessor).readFile('/path/to/file.txt');

      expect(result).toBe('file content here');
    });

    it('should strip query before reading', () => {
      mockFs.readFileSync.mockReturnValue('content');

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as ReadFileAccessor).readFile('/path/to/file.txt?q=1');

      expect(mockFs.readFileSync).toHaveBeenCalledWith('/path/to/file.txt', 'utf-8');
    });
  });

  describe('readPackageJson', () => {
    it('should parse and return package.json content', () => {
      const PKG_JSON = '{"name":"my-pkg","version":"2.0.0"}';
      mockFs.readFileSync.mockReturnValue(PKG_JSON);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as ReadPackageJsonAccessor).readPackageJson('/path/to/package.json');

      expect(result).toEqual({ name: 'my-pkg', version: '2.0.0' });
    });

    it('should strip query before reading', () => {
      mockFs.readFileSync.mockReturnValue('{}');

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as ReadPackageJsonAccessor).readPackageJson('/path/to/package.json?v=2');

      expect(mockFs.readFileSync).toHaveBeenCalledWith('/path/to/package.json', 'utf-8');
    });
  });

  describe('writeFileBinaryAsync', () => {
    it('should write ArrayBuffer as Buffer to file', async () => {
      const BYTE_VALUES = [5, 10, 15];
      const arrayBuffer = new Uint8Array(BYTE_VALUES).buffer;

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      await (handler as unknown as WriteFileBinaryAsyncAccessor)
        .writeFileBinaryAsync('/path/to/output.bin', arrayBuffer);

      expect(mockFsPromises.writeFile).toHaveBeenCalledOnce();
      const writtenBuffer = mockFsPromises.writeFile.mock.calls[0]?.[1] as Buffer;
      expect(writtenBuffer[0]).toBe(BYTE_VALUES[0]);
      expect(writtenBuffer[1]).toBe(BYTE_VALUES[1]);
      expect(writtenBuffer[2]).toBe(BYTE_VALUES[2]);
    });

    it('should strip query before writing', async () => {
      const arrayBuffer = new Uint8Array([1]).buffer;

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      await (handler as unknown as WriteFileBinaryAsyncAccessor)
        .writeFileBinaryAsync('/path/to/output.bin?q=1', arrayBuffer);

      expect(mockFsPromises.writeFile).toHaveBeenCalledWith('/path/to/output.bin', expect.anything());
    });
  });

  describe('originalModulePrototypeRequireWrapped', () => {
    it('should call originalModulePrototypeRequire with window.module when no parentModule in options', () => {
      const EXPECTED = { wrapped: true };
      mockOriginalModulePrototypeRequire.mockReturnValue(EXPECTED);

      Object.defineProperty(window, 'module', {
        configurable: true,
        value: { exports: {} },
        writable: true
      });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as OriginalModulePrototypeRequireWrappedAccessor)
        .originalModulePrototypeRequireWrapped('some-module', {});

      expect(result).toBe(EXPECTED);
    });

    it('should use parentModule from options as call context', () => {
      // eslint-disable-next-line no-restricted-syntax -- mock requires double assertion
      const mockParentModule = { path: '/parent' } as unknown as NodeJS.Module;
      mockOriginalModulePrototypeRequire.mockReturnValue({});

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as OriginalModulePrototypeRequireWrappedAccessor)
        .originalModulePrototypeRequireWrapped('some-module', { parentModule: mockParentModule });

      const callContext = mockOriginalModulePrototypeRequire.mock.contexts[0] as unknown;
      expect(callContext).toBe(mockParentModule);
    });

    it('should return undefined when originalModulePrototypeRequire is not set', () => {
      handler['originalModulePrototypeRequire'] = castTo<RequireFunction>(undefined);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as OriginalModulePrototypeRequireWrappedAccessor)
        .originalModulePrototypeRequireWrapped('some-module', {});

      expect(result).toBeUndefined();
    });
  });

  describe('getUrlDependencyErrorMessage', () => {
    it('should include path and resolvedId in the message', () => {
      const result =
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as GetUrlDependencyErrorMessageAccessor)
          .getUrlDependencyErrorMessage({ cacheInvalidationMode: CacheInvalidationMode.Always, path: '/my/module.ts', resolvedId: 'https://example.com/dep.js' });

      expect(result).toContain('/my/module.ts');
      expect(result).toContain('https://example.com/dep.js');
    });

    it('should include the cacheInvalidationMode in the message', () => {
      const result =
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as GetUrlDependencyErrorMessageAccessor)
          .getUrlDependencyErrorMessage({ cacheInvalidationMode: CacheInvalidationMode.Always, path: '/my/module.ts', resolvedId: 'https://example.com/dep.js' });

      expect(result).toContain(`cacheInvalidationMode=${CacheInvalidationMode.Always}`);
    });

    it('should default to WhenPossible when cacheInvalidationMode is not provided', () => {
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as GetUrlDependencyErrorMessageAccessor)
        .getUrlDependencyErrorMessage({ path: '/my/module.ts', resolvedId: 'https://example.com/dep.js' });

      expect(result).toContain(`cacheInvalidationMode=${CacheInvalidationMode.WhenPossible}`);
    });

    it('should suggest using CacheInvalidationMode.Never', () => {
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as GetUrlDependencyErrorMessageAccessor)
        .getUrlDependencyErrorMessage({ path: '/my/module.ts', resolvedId: 'https://example.com/dep.js' });

      expect(result).toContain(`cacheInvalidationMode=${CacheInvalidationMode.Never}`);
    });
  });

  describe('POSIX absolute paths', () => {
    const PACKAGE_PATH = `/Users/test/vault/${MOCK_CONFIG_DIR}/plugins/terminal/node_modules/node-pty`;
    const PACKAGE_ENTRY = `${PACKAGE_PATH}/lib/index.js`;

    beforeEach(() => {
      Object.defineProperty(handler, 'vaultAbsolutePath', { get: () => '/Users/test/vault' });
    });

    it('should resolve an existing absolute package directory through its native entry point', () => {
      mockFs.existsSync.mockImplementation((path: string) => path === PACKAGE_PATH);
      mockFs.statSync.mockReturnValue({ isDirectory: () => true, isFile: () => false });
      const resolveMock = vi.fn().mockReturnValue(PACKAGE_ENTRY);
      mockOriginalModulePrototypeRequire.mockReturnValue({ createRequire: () => ({ resolve: resolveMock }) });

      expect(handler.exposeResolvePath(PACKAGE_PATH)).toBe(PACKAGE_ENTRY);
      expect(resolveMock).toHaveBeenCalledWith(PACKAGE_PATH);
    });

    it('should preserve an existing modules-root target when an absolute file also exists', () => {
      const rootedPath = `/Users/test/vault${PACKAGE_ENTRY}`;
      mockFs.existsSync.mockImplementation((path: string) => [PACKAGE_ENTRY, rootedPath].includes(path));
      mockFs.statSync.mockReturnValue({ isDirectory: () => false, isFile: () => true });

      expect(handler.exposeResolvePath(PACKAGE_ENTRY)).toBe(rootedPath);
      expect(mockOriginalModulePrototypeRequire).not.toHaveBeenCalled();
    });

    it('should preserve the modules-root path when neither target exists', () => {
      expect(handler.exposeResolvePath('/missing.js')).toBe('/Users/test/vault/missing.js');
      expect(mockOriginalModulePrototypeRequire).not.toHaveBeenCalled();
    });

    it('should retain query options on a native absolute file', () => {
      mockFs.existsSync.mockImplementation((path: string) => path === PACKAGE_ENTRY);
      mockFs.statSync.mockReturnValue({ isDirectory: () => false, isFile: () => true });
      mockOriginalModulePrototypeRequire.mockReturnValue({ createRequire: () => ({ resolve: vi.fn().mockReturnValue(PACKAGE_ENTRY) }) });

      expect(handler.exposeResolvePath(`${PACKAGE_ENTRY}?cacheInvalidationMode=never`)).toBe(`${PACKAGE_ENTRY}?cacheInvalidationMode=never`);
    });

    it('should keep explicit vault-root and system-root prefixes unambiguous', () => {
      expect(handler.exposeResolvePath('//scripts/test.js')).toBe('/Users/test/vault/scripts/test.js');
      expect(handler.exposeResolvePath('~/scripts/test.js')).toBe('/scripts/test.js');
      expect(mockOriginalModulePrototypeRequire).not.toHaveBeenCalled();
    });
  });

  describe('modulePrototypeRequire', () => {
    it('should call requireEx with the id and options', () => {
      const requireExMock = vi.fn().mockReturnValue({ required: true });
      Object.defineProperty(handler, 'requireEx', {
        configurable: true,
        get: () => requireExMock
      });

      const getParentPathSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as GetParentPathFromCallStackAccessor,
        'getParentPathFromCallStack'
      ).mockReturnValue(null);

      // eslint-disable-next-line no-restricted-syntax -- mock requires double assertion
      const mockModule = { exports: {} } as unknown as NodeJS.Module;
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as ModulePrototypeRequireAccessor)
        .modulePrototypeRequire('test-module', mockModule);

      expect(result).toEqual({ required: true });
      getParentPathSpy.mockRestore();
    });

    it('should pass parentPath from call stack when available', () => {
      const requireExMock = vi.fn().mockReturnValue({});
      Object.defineProperty(handler, 'requireEx', {
        configurable: true,
        get: () => requireExMock
      });

      const getParentPathSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as GetParentPathFromCallStackAccessor,
        'getParentPathFromCallStack'
      ).mockReturnValue('/path/to/caller.js');

      // eslint-disable-next-line no-restricted-syntax -- mock requires double assertion
      const mockModule = { exports: {} } as unknown as NodeJS.Module;
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as ModulePrototypeRequireAccessor)
        .modulePrototypeRequire('test-module', mockModule);

      expect(requireExMock).toHaveBeenCalledWith(
        'test-module',
        expect.objectContaining({
          parentModule: mockModule,
          parentPath: '/path/to/caller.js'
        })
      );
      getParentPathSpy.mockRestore();
    });

    it('should use caller line index 6 for getParentPathFromCallStack', () => {
      const requireExMock = vi.fn().mockReturnValue({});
      Object.defineProperty(handler, 'requireEx', {
        configurable: true,
        get: () => requireExMock
      });

      const EXPECTED_CALLER_LINE_INDEX = 6;
      const getParentPathSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as GetParentPathFromCallStackAccessor,
        'getParentPathFromCallStack'
      ).mockReturnValue(null);

      // eslint-disable-next-line no-restricted-syntax -- mock requires double assertion
      const mockModule = { exports: {} } as unknown as NodeJS.Module;
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as ModulePrototypeRequireAccessor)
        .modulePrototypeRequire('test-module', mockModule);

      expect(getParentPathSpy).toHaveBeenCalledWith(EXPECTED_CALLER_LINE_INDEX);
      getParentPathSpy.mockRestore();
    });
  });

  describe('requireModule', () => {
    it('should throw when module cannot be resolved', () => {
      mockFs.existsSync.mockReturnValue(false);

      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as RequireModuleAccessor)
          .requireModule({ moduleName: 'nonexistent-module', options: {}, parentFolder: '/project' });
      }).toThrow('Could not resolve module: \'nonexistent-module\'.');
    });

    it('should throw for invalid scoped module name without separator', () => {
      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as RequireModuleAccessor)
          .requireModule({ moduleName: '@scope', options: {}, parentFolder: '/project' });
      }).toThrow('Invalid scoped module name: \'@scope\'.');
    });

    it('should skip root folders where package folder does not exist', () => {
      mockFs.existsSync.mockImplementation((p: string) => p === '/project/package.json');
      mockFs.statSync.mockImplementation((p: string) => ({
        isDirectory: (): boolean => false,
        isFile: (): boolean => p === '/project/package.json',
        mtimeMs: MOCK_MTIME_MS
      }));

      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as RequireModuleAccessor)
          .requireModule({ moduleName: 'missing-module', options: {}, parentFolder: '/project' });
      }).toThrow('Could not resolve module: \'missing-module\'.');
    });

    it('should skip package folders without package.json', () => {
      const DIRECTORY_PATHS = new Set(['/project', '/project/node_modules/my-module']);
      mockFs.existsSync.mockImplementation((p: string) => {
        return p === '/project/package.json' || DIRECTORY_PATHS.has(p);
      });
      mockFs.statSync.mockImplementation((p: string) => ({
        isDirectory: (): boolean => DIRECTORY_PATHS.has(p),
        isFile: (): boolean => p === '/project/package.json',
        mtimeMs: MOCK_MTIME_MS
      }));

      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as RequireModuleAccessor)
          .requireModule({ moduleName: 'my-module', options: {}, parentFolder: '/project' });
      }).toThrow('Could not resolve module: \'my-module\'.');
    });

    it('should skip relative module paths where no existing file is found', () => {
      const EXISTING_PATHS = new Set([
        '/project/node_modules/my-module',
        '/project/node_modules/my-module/package.json',
        '/project/package.json'
      ]);
      const DIRECTORY_PATHS = new Set(['/project', '/project/node_modules/my-module']);

      mockFs.existsSync.mockImplementation((p: string) => EXISTING_PATHS.has(p) || DIRECTORY_PATHS.has(p));
      mockFs.statSync.mockImplementation((p: string) => ({
        isDirectory: (): boolean => DIRECTORY_PATHS.has(p),
        isFile: (): boolean => EXISTING_PATHS.has(p) && !DIRECTORY_PATHS.has(p),
        mtimeMs: MOCK_MTIME_MS
      }));
      mockFs.readFileSync.mockReturnValue('{"main":"dist/index.js"}');

      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as RequireModuleAccessor)
          .requireModule({ moduleName: 'my-module', options: {}, parentFolder: '/project' });
      }).toThrow('Could not resolve module: \'my-module\'.');
    });

    it('should handle private module prefix by using rootFolder as packageFolder', () => {
      const EXISTING_PATHS = new Set([
        '/project/package.json',
        '/project/src/internal.ts'
      ]);
      const DIRECTORY_PATHS = new Set(['/project']);

      mockFs.existsSync.mockImplementation((p: string) => EXISTING_PATHS.has(p) || DIRECTORY_PATHS.has(p));
      mockFs.statSync.mockImplementation((p: string) => ({
        isDirectory: (): boolean => DIRECTORY_PATHS.has(p),
        isFile: (): boolean => EXISTING_PATHS.has(p) && !DIRECTORY_PATHS.has(p),
        mtimeMs: MOCK_MTIME_MS
      }));
      mockFs.readFileSync.mockReturnValue('{"imports":{"#internal":"./src/internal.ts"}}');

      const requirePathSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as RequirePathAccessor,
        'requirePath'
      ).mockReturnValue({ private: true });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as RequireModuleAccessor)
        .requireModule({ moduleName: '#internal', options: {}, parentFolder: '/project' });

      expect(result).toEqual({ private: true });
      requirePathSpy.mockRestore();
    });

    it('should handle scoped modules with sub-paths', () => {
      const EXISTING_PATHS = new Set([
        '/project/node_modules/@scope/my-pkg',
        '/project/node_modules/@scope/my-pkg/dist/sub.js',
        '/project/node_modules/@scope/my-pkg/package.json',
        '/project/package.json'
      ]);
      const DIRECTORY_PATHS = new Set(['/project', '/project/node_modules/@scope/my-pkg']);

      mockFs.existsSync.mockImplementation((p: string) => EXISTING_PATHS.has(p) || DIRECTORY_PATHS.has(p));
      mockFs.statSync.mockImplementation((p: string) => ({
        isDirectory: (): boolean => DIRECTORY_PATHS.has(p),
        isFile: (): boolean => EXISTING_PATHS.has(p) && !DIRECTORY_PATHS.has(p),
        mtimeMs: MOCK_MTIME_MS
      }));
      mockFs.readFileSync.mockReturnValue('{"exports":{".":"./dist/index.js","./sub":"./dist/sub.js"}}');

      const requirePathSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as RequirePathAccessor,
        'requirePath'
      ).mockReturnValue({ scoped: true });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as RequireModuleAccessor)
        .requireModule({ moduleName: '@scope/my-pkg/sub', options: {}, parentFolder: '/project' });

      expect(result).toEqual({ scoped: true });
      requirePathSpy.mockRestore();
    });

    it('should resolve module from node_modules with package.json', () => {
      const EXISTING_PATHS = new Set([
        '/project/node_modules/my-module',
        '/project/node_modules/my-module/dist/index.js',
        '/project/node_modules/my-module/package.json',
        '/project/package.json'
      ]);
      const DIRECTORY_PATHS = new Set([
        '/project',
        '/project/node_modules/my-module'
      ]);

      mockFs.existsSync.mockImplementation((p: string) => EXISTING_PATHS.has(p) || DIRECTORY_PATHS.has(p));
      mockFs.statSync.mockImplementation((p: string) => ({
        isDirectory: (): boolean => DIRECTORY_PATHS.has(p),
        isFile: (): boolean => EXISTING_PATHS.has(p) && !DIRECTORY_PATHS.has(p),
        mtimeMs: MOCK_MTIME_MS
      }));
      mockFs.readFileSync.mockReturnValue('{"main":"dist/index.js"}');

      const requirePathSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as RequirePathAccessor,
        'requirePath'
      ).mockReturnValue({ resolved: true });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as RequireModuleAccessor)
        .requireModule({ moduleName: 'my-module', options: {}, parentFolder: '/project' });

      expect(result).toEqual({ resolved: true });
      requirePathSpy.mockRestore();
    });
  });

  describe('getDependenciesTimestampChangedAndReloadIfNeeded', () => {
    it('should return cached timestamp when path is already in the chain', () => {
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const chain = (handler as unknown as CurrentModulesTimestampChainAccessor).currentModulesTimestampChain;
      chain.add('/path/to/file.js');
      handler.getModuleTimestamps().set('/path/to/file.js', MOCK_MTIME_MS);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as GetDependenciesTimestampAccessor)
        .getDependenciesTimestampChangedAndReloadIfNeeded('/path/to/file.js');

      expect(result).toBe(MOCK_MTIME_MS);
    });

    it('should return 0 when path is in chain but has no cached timestamp', () => {
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const chain = (handler as unknown as CurrentModulesTimestampChainAccessor).currentModulesTimestampChain;
      chain.add('/path/to/file.js');

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as GetDependenciesTimestampAccessor)
        .getDependenciesTimestampChangedAndReloadIfNeeded('/path/to/file.js');

      expect(result).toBe(0);
    });

    it('should add path to currentModulesTimestampChain', () => {
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true, mtimeMs: MOCK_MTIME_MS });

      const initSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as InitModuleAndAddToCacheAccessor,
        'initModuleAndAddToCache'
      ).mockReturnValue({});

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as GetDependenciesTimestampAccessor)
        .getDependenciesTimestampChangedAndReloadIfNeeded('/path/to/file.js');

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const chain = (handler as unknown as CurrentModulesTimestampChainAccessor).currentModulesTimestampChain;
      expect(chain.has('/path/to/file.js')).toBe(true);
      initSpy.mockRestore();
    });

    it('should call initModuleAndAddToCache when timestamp is greater than cached', () => {
      const NEW_MTIME_MS = MOCK_MTIME_MS + 1000;
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true, mtimeMs: NEW_MTIME_MS });
      handler.getModuleTimestamps().set('/path/to/file.js', MOCK_MTIME_MS);

      const initSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as InitModuleAndAddToCacheAccessor,
        'initModuleAndAddToCache'
      ).mockReturnValue({});

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as GetDependenciesTimestampAccessor)
        .getDependenciesTimestampChangedAndReloadIfNeeded('/path/to/file.js');

      expect(initSpy).toHaveBeenCalledOnce();
      initSpy.mockRestore();
    });

    it('should call initModuleAndAddToCache when no cached module exists', () => {
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true, mtimeMs: MOCK_MTIME_MS });

      const getCachedModuleSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as GetCachedModuleAccessor,
        'getCachedModule'
      ).mockReturnValue(null);

      const initSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as InitModuleAndAddToCacheAccessor,
        'initModuleAndAddToCache'
      ).mockReturnValue({});

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as GetDependenciesTimestampAccessor)
        .getDependenciesTimestampChangedAndReloadIfNeeded('/path/to/file.js');

      expect(initSpy).toHaveBeenCalledOnce();
      getCachedModuleSpy.mockRestore();
      initSpy.mockRestore();
    });
  });

  describe('getDependenciesTimestampChangedAndReloadIfNeeded - dependency resolution', () => {
    function setupDependencyTest(testHandler: TestableRequireHandlerDesktopComponent): void {
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true, mtimeMs: MOCK_MTIME_MS });

      vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        testHandler as unknown as InitModuleAndAddToCacheAccessor,
        'initModuleAndAddToCache'
      ).mockReturnValue({});
    }

    it('should resolve Module dependencies through root folder package.json', () => {
      setupDependencyTest(handler);

      const dependencies = new Set(['some-module']);
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as MockModuleDependenciesAccessor).moduleDependencies.set('/path/to/file.js', dependencies);

      const resolveSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as ResolveAccessor,
        'resolve'
      ).mockReturnValue({ resolvedId: 'some-module', resolvedType: ResolvedType.Module });

      const getRootFoldersSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as GetRootFoldersAccessor,
        'getRootFolders'
      ).mockReturnValue(['/project']);

      mockFs.existsSync.mockReturnValue(true);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as GetDependenciesTimestampAccessor)
        .getDependenciesTimestampChangedAndReloadIfNeeded('/path/to/file.js', { cacheInvalidationMode: CacheInvalidationMode.WhenPossible });

      expect(resolveSpy).toHaveBeenCalledWith({ id: 'some-module', parentPath: '/path/to/file.js' });
      resolveSpy.mockRestore();
      getRootFoldersSpy.mockRestore();
    });

    it('should skip root folders without package.json for Module dependencies', () => {
      setupDependencyTest(handler);

      const dependencies = new Set(['some-module']);
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as MockModuleDependenciesAccessor).moduleDependencies.set('/path/to/file.js', dependencies);

      vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as ResolveAccessor,
        'resolve'
      ).mockReturnValue({ resolvedId: 'some-module', resolvedType: ResolvedType.Module });

      vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as GetRootFoldersAccessor,
        'getRootFolders'
      ).mockReturnValue(['/project']);

      mockFs.existsSync.mockReturnValue(false);

      const result =
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as GetDependenciesTimestampAccessor)
          .getDependenciesTimestampChangedAndReloadIfNeeded('/path/to/file.js');

      expect(result).toBe(MOCK_MTIME_MS);
    });

    it('should resolve Path dependencies through findExistingFilePath', () => {
      setupDependencyTest(handler);

      const dependencies = new Set(['./helper']);
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as MockModuleDependenciesAccessor).moduleDependencies.set('/path/to/file.js', dependencies);

      vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as ResolveAccessor,
        'resolve'
      ).mockReturnValue({ resolvedId: '/path/to/helper', resolvedType: ResolvedType.Path });

      const findExistingSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as FindExistingFilePathAccessor,
        'findExistingFilePath'
      ).mockReturnValue('/path/to/helper.ts');

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as GetDependenciesTimestampAccessor)
        .getDependenciesTimestampChangedAndReloadIfNeeded('/path/to/file.js');

      expect(findExistingSpy).toHaveBeenCalledWith('/path/to/helper');
      findExistingSpy.mockRestore();
    });

    it('should skip Path dependencies when file not found', () => {
      setupDependencyTest(handler);

      const dependencies = new Set(['./missing']);
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as MockModuleDependenciesAccessor).moduleDependencies.set('/path/to/file.js', dependencies);

      vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as ResolveAccessor,
        'resolve'
      ).mockReturnValue({ resolvedId: '/path/to/missing', resolvedType: ResolvedType.Path });

      vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as FindExistingFilePathAccessor,
        'findExistingFilePath'
      ).mockReturnValue(null);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as GetDependenciesTimestampAccessor)
        .getDependenciesTimestampChangedAndReloadIfNeeded('/path/to/file.js');

      expect(result).toBe(MOCK_MTIME_MS);
    });

    it('should do nothing for SpecialModule dependencies', () => {
      setupDependencyTest(handler);

      const dependencies = new Set(['obsidian']);
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as MockModuleDependenciesAccessor).moduleDependencies.set('/path/to/file.js', dependencies);

      vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as ResolveAccessor,
        'resolve'
      ).mockReturnValue({ resolvedId: 'obsidian', resolvedType: ResolvedType.SpecialModule });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as GetDependenciesTimestampAccessor)
        .getDependenciesTimestampChangedAndReloadIfNeeded('/path/to/file.js');

      expect(result).toBe(MOCK_MTIME_MS);
    });

    it('should throw for Url dependencies with CacheInvalidationMode.Always', () => {
      setupDependencyTest(handler);

      const dependencies = new Set(['https://example.com/dep.js']);
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as MockModuleDependenciesAccessor).moduleDependencies.set('/path/to/file.js', dependencies);

      vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as ResolveAccessor,
        'resolve'
      ).mockReturnValue({ resolvedId: 'https://example.com/dep.js', resolvedType: ResolvedType.Url });

      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as GetDependenciesTimestampAccessor)
          .getDependenciesTimestampChangedAndReloadIfNeeded('/path/to/file.js', { cacheInvalidationMode: CacheInvalidationMode.Always });
      }).toThrow('URL dependencies validation is not supported');
    });

    it('should silently skip Url dependencies with CacheInvalidationMode.Never', () => {
      setupDependencyTest(handler);

      const dependencies = new Set(['https://example.com/dep.js']);
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as MockModuleDependenciesAccessor).moduleDependencies.set('/path/to/file.js', dependencies);

      vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as ResolveAccessor,
        'resolve'
      ).mockReturnValue({ resolvedId: 'https://example.com/dep.js', resolvedType: ResolvedType.Url });

      const result =
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as GetDependenciesTimestampAccessor)
          .getDependenciesTimestampChangedAndReloadIfNeeded('/path/to/file.js', { cacheInvalidationMode: CacheInvalidationMode.Never });

      expect(result).toBe(MOCK_MTIME_MS);
    });

    it('should warn for Url dependencies with CacheInvalidationMode.WhenPossible', () => {
      setupDependencyTest(handler);

      const dependencies = new Set(['https://example.com/dep.js']);
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as MockModuleDependenciesAccessor).moduleDependencies.set('/path/to/file.js', dependencies);

      vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as ResolveAccessor,
        'resolve'
      ).mockReturnValue({ resolvedId: 'https://example.com/dep.js', resolvedType: ResolvedType.Url });

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as GetDependenciesTimestampAccessor)
        .getDependenciesTimestampChangedAndReloadIfNeeded('/path/to/file.js', { cacheInvalidationMode: CacheInvalidationMode.WhenPossible });

      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('URL dependencies validation is not supported'));
      warnSpy.mockRestore();
    });

    it('should throw for Url dependencies with unknown cacheInvalidationMode', () => {
      setupDependencyTest(handler);

      const dependencies = new Set(['https://example.com/dep.js']);
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as MockModuleDependenciesAccessor).moduleDependencies.set('/path/to/file.js', dependencies);

      vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as ResolveAccessor,
        'resolve'
      ).mockReturnValue({ resolvedId: 'https://example.com/dep.js', resolvedType: ResolvedType.Url });

      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as GetDependenciesTimestampAccessor)
          // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- Deliberately invalid value, to exercise the unknown-value branch.
          .getDependenciesTimestampChangedAndReloadIfNeeded('/path/to/file.js', { cacheInvalidationMode: 'invalid' as CacheInvalidationMode });
      }).toThrow('Unknown cacheInvalidationMode: \'invalid\'.');
    });

    it('should throw for unknown resolved type', () => {
      setupDependencyTest(handler);

      const dependencies = new Set(['unknown-dep']);
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as MockModuleDependenciesAccessor).moduleDependencies.set('/path/to/file.js', dependencies);

      vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as ResolveAccessor,
        'resolve'
        // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- Deliberately invalid value, to exercise the unknown-value branch.
      ).mockReturnValue({ resolvedId: 'unknown-dep', resolvedType: 'bizarre' as ResolvedType });

      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as GetDependenciesTimestampAccessor)
          .getDependenciesTimestampChangedAndReloadIfNeeded('/path/to/file.js');
      }).toThrow('Unknown type: \'bizarre\'.');
    });
  });

  describe('requireJsTs', () => {
    it('should read file and call requireString', () => {
      mockFs.readFileSync.mockReturnValue('module.exports = { hello: true };');

      const requireStringSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as RequireStringAccessor,
        'requireString'
      ).mockReturnValue({ hello: true });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as RequireJsTsAccessor).requireJsTs('/path/to/file.ts');

      expect(result).toEqual({ hello: true });
      expect(requireStringSpy).toHaveBeenCalledWith({ code: 'module.exports = { hello: true };', path: '/path/to/file.ts' });
      requireStringSpy.mockRestore();
    });

    it('should strip query before reading', () => {
      mockFs.readFileSync.mockReturnValue('');

      const requireStringSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as RequireStringAccessor,
        'requireString'
      ).mockReturnValue({});

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as RequireJsTsAccessor).requireJsTs('/path/to/file.ts?q=1');

      expect(mockFs.readFileSync).toHaveBeenCalledWith('/path/to/file.ts', 'utf-8');
      requireStringSpy.mockRestore();
    });
  });

  describe('requireMd', () => {
    it('should call extractCodeScript and requireString', () => {
      mockFs.readFileSync.mockReturnValue('# Hello\n```codescript-toolkit-script\nconsole.log("hi");\n```');

      const requireStringSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as RequireStringAccessor,
        'requireString'
      ).mockReturnValue({ md: true });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as RequireMdAccessor).requireMd('/path/to/file.md');

      expect(result).toEqual({ md: true });
      expect(requireStringSpy).toHaveBeenCalledWith({
        code: 'console.log("hi");',
        path: '/path/to/file.md.code-script.(default).ts'
      });
      requireStringSpy.mockRestore();
    });
  });

  describe('requireString', () => {
    it('should wrap errors with the module path', () => {
      const requireStringImplSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as RequireStringImplAccessor,
        'requireStringImpl'
      ).mockImplementation(() => {
        throw new Error('transform failed');
      });

      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as RequireStringAccessor)
          .requireString({ code: 'bad code', path: '/path/to/file.ts' });
      }).toThrow('Failed to load module: /path/to/file.ts');

      requireStringImplSpy.mockRestore();
    });

    it('should call requireStringImpl with correct options', () => {
      const requireStringImplSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as RequireStringImplAccessor,
        'requireStringImpl'
      ).mockReturnValue({ exportsFunction: () => ({ result: true }), promisable: undefined });

      const initModuleSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as InitModuleAndAddToCacheAccessor,
        'initModuleAndAddToCache'
      ).mockImplementation((_id: string, init: () => unknown) => init());

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as RequireStringAccessor)
        .requireString({ code: 'const x = 1;', path: '/path/to/file.ts' });

      expect(requireStringImplSpy).toHaveBeenCalledWith({
        code: 'const x = 1;',
        evalPrefix: 'requireString',
        path: '/path/to/file.ts',
        shouldWrapInAsyncFunction: false,
        urlSuffix: ''
      });

      requireStringImplSpy.mockRestore();
      initModuleSpy.mockRestore();
    });
  });

  describe('getTimestamp (private sync)', () => {
    it('should return mtimeMs from statSync', () => {
      const CUSTOM_MTIME = 9_999_999;
      mockFs.statSync.mockReturnValue({ mtimeMs: CUSTOM_MTIME });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const result = (handler as unknown as GetTimestampAccessor).getTimestamp('/path/to/file.ts');

      expect(result).toBe(CUSTOM_MTIME);
    });

    it('should strip query before calling statSync', () => {
      mockFs.statSync.mockReturnValue({ mtimeMs: MOCK_MTIME_MS });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as GetTimestampAccessor).getTimestamp('/path/to/file.ts?v=1');

      expect(mockFs.statSync).toHaveBeenCalledWith('/path/to/file.ts');
    });
  });

  describe('getDependenciesTimestampChangedAndReloadIfNeeded reload', () => {
    it('should call requirePathImpl when module needs loading', () => {
      const MODULE_PATH = '/path/to/new-mod.js';

      mockFs.existsSync.mockImplementation((p: string) => p === MODULE_PATH);
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true, mtimeMs: MOCK_MTIME_MS });

      // Set requireEx so addToModuleCache can access it
      const mockRequireEx = vi.fn();
      Object.defineProperty(handler, '_requireEx', {
        configurable: true,
        value: mockRequireEx,
        writable: true
      });

      const requirePathImplSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as RequirePathImplAccessor,
        'requirePathImpl'
      ).mockReturnValue({ loaded: true });

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const getDependenciesTimestamp = (handler as unknown as GetDependenciesTimestampAccessor).getDependenciesTimestampChangedAndReloadIfNeeded;

      getDependenciesTimestamp.call(handler, MODULE_PATH);

      expect(requirePathImplSpy).toHaveBeenCalledWith(MODULE_PATH, undefined);
      requirePathImplSpy.mockRestore();
    });
  });

  describe('getDependenciesTimestampChangedAndReloadIfNeeded skip reload', () => {
    it('should not reload when timestamp is unchanged and module is cached', () => {
      const MODULE_PATH = '/path/to/cached.js';
      const CACHED_TIMESTAMP = 1000;

      mockFs.existsSync.mockImplementation((p: string) => p === MODULE_PATH);
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true, mtimeMs: CACHED_TIMESTAMP });

      // Pre-populate the cache and timestamps
      handler.getModulesCache()[MODULE_PATH] = {
        children: [],
        exports: { cached: true },
        filename: MODULE_PATH,
        id: MODULE_PATH,
        isPreloading: false,
        loaded: true,
        parent: null,
        path: '',
        paths: [],
        // eslint-disable-next-line no-restricted-syntax -- mock requires double assertion
        require: vi.fn() as unknown as NodeJS.Require
      } satisfies HandBuiltModule;
      handler.getModuleTimestamps().set(MODULE_PATH, CACHED_TIMESTAMP);

      const initModuleSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as InitModuleAndAddToCacheAccessor,
        'initModuleAndAddToCache'
      );

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const getDependenciesTimestamp = (handler as unknown as GetDependenciesTimestampAccessor).getDependenciesTimestampChangedAndReloadIfNeeded;

      const result = getDependenciesTimestamp.call(handler, MODULE_PATH);

      expect(result).toBe(CACHED_TIMESTAMP);
      expect(initModuleSpy).not.toHaveBeenCalled();
      initModuleSpy.mockRestore();
    });
  });

  describe('getRootFolders with undefined vaultAbsolutePath', () => {
    it('should throw when vaultAbsolutePath is not set', () => {
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as PluginSettingsModulesRootAccessor).pluginSettingsComponent.settings.modulesRoot = 'scripts';
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as MockVaultAbsolutePathUndefinedAccessor)._vaultAbsolutePath = undefined;

      expect(() => {
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        (handler as unknown as GetRootFoldersAccessor).getRootFolders('/project');
      }).toThrow();
    });
  });

  describe('requirePath nested require', () => {
    it('should not clear currentModulesTimestampChain while another dependency walk is still running', () => {
      mockFs.existsSync.mockImplementation((p: string) => p === '/path/to/nested.js');
      mockFs.statSync.mockReturnValue({ isFile: (): boolean => true, mtimeMs: MOCK_MTIME_MS });

      const getDependenciesTimestampSpy = vi.spyOn(
        // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
        handler as unknown as GetDependenciesTimestampAccessor,
        'getDependenciesTimestampChangedAndReloadIfNeeded'
      ).mockReturnValue(MOCK_MTIME_MS);

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const walkAccessor = handler as unknown as DependencyWalkAccessor;
      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      const chain = (handler as unknown as CurrentModulesTimestampChainAccessor).currentModulesTimestampChain;
      walkAccessor.beginDependencyWalk();
      chain.add('some-parent-module');

      // eslint-disable-next-line no-restricted-syntax -- accessing private member in test
      (handler as unknown as RequirePathAccessor).requirePath('/path/to/nested.js', {});

      expect(chain.has('some-parent-module')).toBe(true);

      walkAccessor.endDependencyWalk();
      expect(chain.size).toBe(0);
      getDependenciesTimestampSpy.mockRestore();
    });
  });
});
