import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { RequireHandlerConstructorParams } from './require-handler.ts';

import { RequireHandlerMobileComponent } from './mobile-require-handler.ts';
import { ResolvedType } from './require-handler.ts';

const { MockCapacitorAdapterClass, mockCapacitorFs } = vi.hoisted(() => {
  const fs = {
    exists: vi.fn(),
    read: vi.fn(),
    readBinary: vi.fn(),
    stat: vi.fn()
  };
  return {
    MockCapacitorAdapterClass: class MockCapacitorAdapterImpl {
      public fs = fs;
    },
    mockCapacitorFs: fs
  };
});

vi.mock('obsidian', async () => {
  const actual = await vi.importActual('obsidian');
  return {
    ...actual,
    CapacitorAdapter: MockCapacitorAdapterClass
  };
});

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

interface CanRequireSyncAccessor {
  readonly canRequireSync: boolean;
}

interface ExistsFileAsyncAccessor {
  readonly existsFileAsync: (path: string) => Promise<boolean>;
}

interface ExistsFolderAsyncAccessor {
  readonly existsFolderAsync: (path: string) => Promise<boolean>;
}

interface GetTimestampAsyncAccessor {
  readonly getTimestampAsync: (path: string) => Promise<number>;
}

interface ReadFileAsyncAccessor {
  readonly readFileAsync: (path: string) => Promise<string>;
}

interface ReadFileBinaryAsyncAccessor {
  readonly readFileBinaryAsync: (path: string) => Promise<ArrayBuffer>;
}

function asCanRequireSync($object: RequireHandlerMobileComponent): CanRequireSyncAccessor {
  return castTo<CanRequireSyncAccessor>($object);
}

function asExistsFileAsync($object: RequireHandlerMobileComponent): ExistsFileAsyncAccessor {
  // eslint-disable-next-line no-restricted-syntax -- mock requires double assertion to access protected method
  return $object as unknown as ExistsFileAsyncAccessor;
}

function asExistsFolderAsync($object: RequireHandlerMobileComponent): ExistsFolderAsyncAccessor {
  // eslint-disable-next-line no-restricted-syntax -- mock requires double assertion to access protected method
  return $object as unknown as ExistsFolderAsyncAccessor;
}

function asGetTimestampAsync($object: RequireHandlerMobileComponent): GetTimestampAsyncAccessor {
  // eslint-disable-next-line no-restricted-syntax -- mock requires double assertion to access protected method
  return $object as unknown as GetTimestampAsyncAccessor;
}

function asReadFileAsync($object: RequireHandlerMobileComponent): ReadFileAsyncAccessor {
  // eslint-disable-next-line no-restricted-syntax -- mock requires double assertion to access protected method
  return $object as unknown as ReadFileAsyncAccessor;
}

function asReadFileBinaryAsync($object: RequireHandlerMobileComponent): ReadFileBinaryAsyncAccessor {
  // eslint-disable-next-line no-restricted-syntax -- mock requires double assertion to access protected method
  return $object as unknown as ReadFileBinaryAsyncAccessor;
}

function createMockParams(adapter?: unknown): RequireHandlerConstructorParams {
  const partial: Partial<RequireHandlerConstructorParams> = {
    app: castTo<RequireHandlerConstructorParams['app']>({
      vault: {
        adapter: adapter ?? {}
      },
      workspace: {
        getActiveFile: vi.fn().mockReturnValue(null)
      }
    }),
    consoleDebugComponent: castTo<RequireHandlerConstructorParams['consoleDebugComponent']>({
      consoleDebug: vi.fn()
    }),
    pluginName: 'CodeScript Toolkit',
    pluginRequire: vi.fn(),
    pluginSettingsComponent: castTo<RequireHandlerConstructorParams['pluginSettingsComponent']>({
      settings: {
        modulesRoot: ''
      }
    }),
    // eslint-disable-next-line unicorn/name-replacements -- The `temp` in this plugin's temp-plugin API is documented public surface (demo-vault/07 Code buttons in depth/45 Code button context.md) that user scripts call by name, so it is vocabulary rather than an abbreviation.
    tempPluginRegistry: castTo<RequireHandlerConstructorParams['tempPluginRegistry']>({})
  };
  return partial as RequireHandlerConstructorParams;
}

describe('RequireHandlerMobileComponent', () => {
  let handler: RequireHandlerMobileComponent;

  function createHandler(adapter?: unknown): RequireHandlerMobileComponent {
    const params = createMockParams(adapter);
    return new RequireHandlerMobileComponent(params);
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('canRequireNonCached', () => {
    it('should return false', () => {
      handler = createHandler();
      expect(handler.canRequireNonCached()).toBe(false);
    });
  });

  describe('canRequireSync', () => {
    it('should return false', () => {
      handler = createHandler();
      expect(asCanRequireSync(handler).canRequireSync).toBe(false);
    });
  });

  describe('requireAsarPackedModule', () => {
    it('should throw an error indicating ASAR modules are unavailable on mobile', () => {
      handler = createHandler();
      expect(() => handler.requireAsarPackedModule('electron-module')).toThrow(
        'Could not require module: electron-module. ASAR packed modules are not available on mobile.'
      );
    });
  });

  describe('requireElectronModule', () => {
    it('should throw an error indicating Electron modules are unavailable on mobile', () => {
      handler = createHandler();
      expect(() => handler.requireElectronModule('electron')).toThrow(
        'Could not require module: electron. Electron modules are not available on mobile.'
      );
    });
  });

  describe('requireNodeBinaryAsync', () => {
    it('should throw an error indicating node binary modules are unavailable on mobile', async () => {
      handler = createHandler();
      await expect(handler.requireNodeBinaryAsync({ options: {}, path: 'native.node' })).rejects.toThrow(
        'Cannot require module: native.node. Node binary modules are not available on mobile.'
      );
    });
  });

  describe('requireNodeBuiltInModule', () => {
    it('should return null for crypto module', () => {
      handler = createHandler();
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

      const result = handler.requireNodeBuiltInModule('crypto');

      expect(result).toBeNull();
      expect(warnSpy).toHaveBeenCalledWith(
        'Crypto module is not available on mobile. Consider using window.scrypt instead.'
      );
      warnSpy.mockRestore();
    });

    it('should throw for non-crypto node built-in modules', () => {
      handler = createHandler();
      expect(() => handler.requireNodeBuiltInModule('fs')).toThrow(
        'Could not require module: fs. Node built-in modules are not available on mobile.'
      );
    });

    it('should throw for path module', () => {
      handler = createHandler();
      expect(() => handler.requireNodeBuiltInModule('path')).toThrow(
        'Could not require module: path. Node built-in modules are not available on mobile.'
      );
    });
  });

  describe('requireNonCached', () => {
    it('should throw an error indicating synchronous require is unavailable on mobile', () => {
      handler = createHandler();
      expect(() => handler.requireNonCached({ id: 'some-module', options: {}, type: ResolvedType.Module })).toThrow(
        'Cannot require synchronously on mobile: \'some-module\'.'
      );
    });
  });

  describe('capacitorAdapter', () => {
    it('should return the adapter when it is a CapacitorAdapter', async () => {
      const adapter = new MockCapacitorAdapterClass();
      handler = createHandler(adapter);
      // Access via a method that uses the capacitorAdapter getter
      mockCapacitorFs.exists.mockResolvedValue(true);
      mockCapacitorFs.stat.mockResolvedValue({ type: 'file' });
      // existsFileAsync calls capacitorAdapter internally
      const accessor = asExistsFileAsync(handler);
      await expect(accessor.existsFileAsync('test.js')).resolves.toBe(true);
    });

    it('should throw when adapter is not a CapacitorAdapter', async () => {
      handler = createHandler({});
      const accessor = asExistsFileAsync(handler);
      await expect(accessor.existsFileAsync('test.js')).rejects.toThrow(
        'Vault adapter is not a CapacitorAdapter.'
      );
    });
  });

  describe('existsFileAsync', () => {
    it('should return true when file exists and is a file', async () => {
      const adapter = new MockCapacitorAdapterClass();
      handler = createHandler(adapter);
      mockCapacitorFs.exists.mockResolvedValue(true);
      mockCapacitorFs.stat.mockResolvedValue({ type: 'file' });

      const accessor = asExistsFileAsync(handler);
      const isResult = await accessor.existsFileAsync('test.js');
      expect(isResult).toBe(true);
    });

    it('should return false when file exists but is a directory', async () => {
      const adapter = new MockCapacitorAdapterClass();
      handler = createHandler(adapter);
      mockCapacitorFs.exists.mockResolvedValue(true);
      mockCapacitorFs.stat.mockResolvedValue({ type: 'directory' });

      const accessor = asExistsFileAsync(handler);
      const isResult = await accessor.existsFileAsync('test');
      expect(isResult).toBe(false);
    });

    it('should return false when file does not exist', async () => {
      const adapter = new MockCapacitorAdapterClass();
      handler = createHandler(adapter);
      mockCapacitorFs.exists.mockResolvedValue(false);

      const accessor = asExistsFileAsync(handler);
      const isResult = await accessor.existsFileAsync('nonexistent.js');
      expect(isResult).toBe(false);
    });

    it('should strip query string from path', async () => {
      const adapter = new MockCapacitorAdapterClass();
      handler = createHandler(adapter);
      mockCapacitorFs.exists.mockResolvedValue(true);
      mockCapacitorFs.stat.mockResolvedValue({ type: 'file' });

      const accessor = asExistsFileAsync(handler);
      await accessor.existsFileAsync('test.js?v=1');
      expect(mockCapacitorFs.exists).toHaveBeenCalledWith('test.js');
    });
  });

  describe('existsFolderAsync', () => {
    it('should return true when path exists and is a directory', async () => {
      const adapter = new MockCapacitorAdapterClass();
      handler = createHandler(adapter);
      mockCapacitorFs.exists.mockResolvedValue(true);
      mockCapacitorFs.stat.mockResolvedValue({ type: 'directory' });

      const accessor = asExistsFolderAsync(handler);
      const isResult = await accessor.existsFolderAsync('test-dir');
      expect(isResult).toBe(true);
    });

    it('should return false when path exists but is a file', async () => {
      const adapter = new MockCapacitorAdapterClass();
      handler = createHandler(adapter);
      mockCapacitorFs.exists.mockResolvedValue(true);
      mockCapacitorFs.stat.mockResolvedValue({ type: 'file' });

      const accessor = asExistsFolderAsync(handler);
      const isResult = await accessor.existsFolderAsync('test.js');
      expect(isResult).toBe(false);
    });

    it('should return false when path does not exist', async () => {
      const adapter = new MockCapacitorAdapterClass();
      handler = createHandler(adapter);
      mockCapacitorFs.exists.mockResolvedValue(false);

      const accessor = asExistsFolderAsync(handler);
      const isResult = await accessor.existsFolderAsync('nonexistent');
      expect(isResult).toBe(false);
    });
  });

  describe('getTimestampAsync', () => {
    it('should return mtime from stat', async () => {
      const adapter = new MockCapacitorAdapterClass();
      handler = createHandler(adapter);
      const EXPECTED_MTIME = 1_234_567_890;
      mockCapacitorFs.stat.mockResolvedValue({ mtime: EXPECTED_MTIME });

      const accessor = asGetTimestampAsync(handler);
      const result = await accessor.getTimestampAsync('test.js');
      expect(result).toBe(EXPECTED_MTIME);
    });

    it('should return 0 when mtime is undefined', async () => {
      const adapter = new MockCapacitorAdapterClass();
      handler = createHandler(adapter);
      mockCapacitorFs.stat.mockResolvedValue({});

      const accessor = asGetTimestampAsync(handler);
      const result = await accessor.getTimestampAsync('test.js');
      expect(result).toBe(0);
    });
  });

  describe('readFileAsync', () => {
    it('should return file content', async () => {
      const adapter = new MockCapacitorAdapterClass();
      handler = createHandler(adapter);
      mockCapacitorFs.read.mockResolvedValue('file content');

      const accessor = asReadFileAsync(handler);
      const result = await accessor.readFileAsync('test.js');
      expect(result).toBe('file content');
    });

    it('should strip query string from path', async () => {
      const adapter = new MockCapacitorAdapterClass();
      handler = createHandler(adapter);
      mockCapacitorFs.read.mockResolvedValue('content');

      const accessor = asReadFileAsync(handler);
      await accessor.readFileAsync('test.js?v=1');
      expect(mockCapacitorFs.read).toHaveBeenCalledWith('test.js');
    });
  });

  describe('readFileBinaryAsync', () => {
    it('should return ArrayBuffer content', async () => {
      const adapter = new MockCapacitorAdapterClass();
      handler = createHandler(adapter);
      const buffer = new ArrayBuffer(8);
      mockCapacitorFs.readBinary.mockResolvedValue(buffer);

      const accessor = asReadFileBinaryAsync(handler);
      const result = await accessor.readFileBinaryAsync('test.wasm');
      expect(result).toBe(buffer);
    });

    it('should strip query string from path', async () => {
      const adapter = new MockCapacitorAdapterClass();
      handler = createHandler(adapter);
      mockCapacitorFs.readBinary.mockResolvedValue(new ArrayBuffer(0));

      const accessor = asReadFileBinaryAsync(handler);
      await accessor.readFileBinaryAsync('test.wasm?v=2');
      expect(mockCapacitorFs.readBinary).toHaveBeenCalledWith('test.wasm');
    });
  });
});
