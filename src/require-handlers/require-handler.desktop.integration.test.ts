import type { TFile } from 'obsidian';

import dedent from 'dedent';
import { evalInObsidian } from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

const SCRIPTS_DIR = '_int-test-scripts';
// Longer than the 2 s the async require used to wait for an in-flight load before handing back empty exports.
const SLOW_MODULE_DELAY_MILLISECONDS = 2500;

// What Windows and Linux each say about a `.node` file that is not a binary.
const NATIVE_LOADING_ERROR_REG_EXP = /file too short|invalid ELF header|not a valid Win32 application/;

function createMinimalAsar(fileName: string, content: string): Uint8Array {
  const fileBytes = new TextEncoder().encode(content);
  const headerJson = JSON.stringify({
    files: {
      [fileName]: {
        offset: '0',
        size: fileBytes.length
      }
    }
  });
  const headerJsonBytes = new TextEncoder().encode(headerJson);
  const PICKLE_ALIGNMENT = 4;
  const paddedJsonLength = Math.ceil(headerJsonBytes.length / PICKLE_ALIGNMENT) * PICKLE_ALIGNMENT;

  const UINT32_SIZE = 4;
  // Header pickle: [payloadLen(4)] [strLen(4)] [paddedJson]
  const headerPicklePayloadSize = UINT32_SIZE + paddedJsonLength;
  const headerPickleSize = UINT32_SIZE + headerPicklePayloadSize;
  // Size pickle: [payloadLen(4)] [headerPickleSize(4)]
  const SIZE_PICKLE_SIZE = 8;

  const total = SIZE_PICKLE_SIZE + headerPickleSize + fileBytes.length;
  const buffer = new ArrayBuffer(total);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  let offset = 0;

  // Size pickle
  view.setUint32(offset, UINT32_SIZE, true);
  offset += UINT32_SIZE;
  view.setUint32(offset, headerPickleSize, true);
  offset += UINT32_SIZE;

  // Header pickle
  view.setUint32(offset, headerPicklePayloadSize, true);
  offset += UINT32_SIZE;
  view.setUint32(offset, headerJsonBytes.length, true);
  offset += UINT32_SIZE;
  bytes.set(headerJsonBytes, offset);
  offset += paddedJsonLength;

  // File data
  bytes.set(fileBytes, offset);

  return new Uint8Array(buffer);
}

function createMinimalWasm(): Uint8Array {
  return new Uint8Array([
    // Magic + version
    0x00,
    0x61,
    0x73,
    0x6D,
    0x01,
    0x00,
    0x00,
    0x00,
    // Type section (id=1, 7 bytes): 1 func type (i32, i32) -> i32
    0x01,
    0x07,
    0x01,
    0x60,
    0x02,
    0x7F,
    0x7F,
    0x01,
    0x7F,
    // Function section (id=3, 2 bytes): 1 function, type index 0
    0x03,
    0x02,
    0x01,
    0x00,
    // Export section (id=7, 7 bytes): 1 export "add", kind=func, index=0
    0x07,
    0x07,
    0x01,
    0x03,
    0x61,
    0x64,
    0x64,
    0x00,
    0x00,
    // Code section (id=10, 9 bytes): 1 body (7 bytes), 0 locals, local.get 0, local.get 1, i32.add, end
    0x0A,
    0x09,
    0x01,
    0x07,
    0x00,
    0x20,
    0x00,
    0x20,
    0x01,
    0x6A,
    0x0B
  ]);
}

beforeAll(() => {
  const vault = getTemporaryVault();

  vault.populate({
    [`${SCRIPTS_DIR}/archive.asar`]: createMinimalAsar('index.js', 'exports.fromAsar = true;'),
    [`${SCRIPTS_DIR}/cycle-async-a.mjs`]: 'await requireAsync(\'./cycle-async-b.mjs\'); export const a = true;',
    [`${SCRIPTS_DIR}/cycle-async-b.mjs`]: 'await requireAsync(\'./cycle-async-a.mjs\'); export const b = true;',
    [`${SCRIPTS_DIR}/cycle-sync-a.cjs`]: 'require(\'./cycle-sync-b.cjs\'); exports.a = true;',
    [`${SCRIPTS_DIR}/cycle-sync-b.cjs`]: 'require(\'./cycle-sync-a.cjs\'); exports.b = true;',
    [`${SCRIPTS_DIR}/dynamic-target.mjs`]: 'export const dynValue = "dynamic-ok";',
    [`${SCRIPTS_DIR}/import-meta.mjs`]: 'export const url = import.meta.url; export const resolvedPath = import.meta.resolve("./module.cjs");',
    [`${SCRIPTS_DIR}/module.cjs`]: 'exports.value = 42;',
    [`${SCRIPTS_DIR}/module.cts`]: 'exports.value = \'cts-\' + (1 + 2).toString();',
    // eslint-disable-next-line unicorn/name-replacements -- An arbitrary fixture name in a test, not a member of the plugin's own surface.
    [`${SCRIPTS_DIR}/module.json`]: JSON.stringify({ key: 'val', num: 7 }),
    [`${SCRIPTS_DIR}/module.md`]: dedent`
      \`\`\`codescript-toolkit-script
      export const mdValue = "from-markdown";
      \`\`\`
    `,
    [`${SCRIPTS_DIR}/module.mjs`]: 'export const value = \'esm-ok\';',
    [`${SCRIPTS_DIR}/module.mts`]: 'export const value: string = \'mts-ok\';',
    [`${SCRIPTS_DIR}/module.wasm`]: createMinimalWasm(),
    [`${SCRIPTS_DIR}/native-package/lib/child.cjs`]: 'exports.value = "native-package-ok";',
    [`${SCRIPTS_DIR}/native-package/lib/entry.cjs`]: 'exports.value = require("./child.cjs").value;',
    [`${SCRIPTS_DIR}/native-package/package.json`]: JSON.stringify({ main: 'lib/entry.cjs', name: 'native-package' }),
    [`${SCRIPTS_DIR}/nested/child.cjs`]: 'exports.child = true;',
    [`${SCRIPTS_DIR}/npm-test/node_modules/fake-pkg/index.js`]: 'exports.name = "fake-pkg";',
    [`${SCRIPTS_DIR}/npm-test/node_modules/fake-pkg/package.json`]: JSON.stringify({ main: 'index.js', name: 'fake-pkg', version: '1.0.0' }),
    [`${SCRIPTS_DIR}/npm-test/package.json`]: JSON.stringify({ dependencies: { 'fake-pkg': '1.0.0' }, name: 'npm-test' }),
    [`${SCRIPTS_DIR}/pkg-cjs/package.json`]: JSON.stringify({ name: 'pkg-cjs', type: 'commonjs' }),
    [`${SCRIPTS_DIR}/pkg-cjs/probe.js`]: 'exports.isStrict = (function () { return this === undefined; })();',
    [`${SCRIPTS_DIR}/pkg-esm/package.json`]: JSON.stringify({ name: 'pkg-esm', type: 'module' }),
    [`${SCRIPTS_DIR}/pkg-esm/probe.js`]: 'export const value = \'esm-js-ok\';',
    [`${SCRIPTS_DIR}/relative-parent.cjs`]: 'const child = require(\'./nested/child.cjs\'); exports.childValue = child.child;',
    [`${SCRIPTS_DIR}/sample.node`]: new Uint8Array([0x00, 0x01, 0x02, 0x03]),
    [`${SCRIPTS_DIR}/slow.mjs`]: `await new Promise((resolve) => setTimeout(resolve, ${String(SLOW_MODULE_DELAY_MILLISECONDS)})); export const invoke = 'full';`,
    [`${SCRIPTS_DIR}/strict-probe.cjs`]: 'exports.isStrict = (function () { return this === undefined; })();',
    [`${SCRIPTS_DIR}/top-level-await.mjs`]: 'const x = await Promise.resolve(99); export { x };'
  });
});

function vaultPath(): string {
  return getTemporaryVault().path;
}

describe('RequireHandler integration', () => {
  type RequireFunction = (id: string | TFile, options?: Record<string, unknown>) => unknown;
  type RequireAsyncFunction = (id: string | TFile, options?: Record<string, unknown>) => Promise<unknown>;
  describe('module formats', () => {
    it('should require a CJS module', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/module.cjs`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 42);
    });

    it('should require an ESM module', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/module.mjs`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 'esm-ok');
    });

    it('should require an ESM module that reads import.meta', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/import-meta.mjs`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('url', expect.stringMatching(/^file:\/\/.*\/import-meta\.mjs$/));
      expect(result).toHaveProperty('resolvedPath', expect.stringMatching(/[\\/]module\.cjs$/));
    });

    it('should require a TypeScript CTS module', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/module.cts`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 'cts-3');
    });

    it('should require a TypeScript MTS module', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/module.mts`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 'mts-ok');
    });

    it('should require a JSON module', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/module.json`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      // eslint-disable-next-line unicorn/name-replacements -- An arbitrary fixture name in a test, not a member of the plugin's own surface.
      expect(result).toEqual({ key: 'val', num: 7 });
    });

    it('should require a Markdown module with code-script block', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/module.md`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('mdValue', 'from-markdown');
    });
  });

  describe('path resolution', () => {
    it('should resolve relative paths with parentPath option', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync('./nested/child.cjs', {
            parentPath: `${directory}/relative-parent.cjs`
          })) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('child', true);
    });

    it('should resolve transitive require chains', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/relative-parent.cjs`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('childValue', true);
    });
  });

  describe('built-in modules', () => {
    it('should require the obsidian module', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const module_ = (await requireAsync('obsidian')) as Record<string, unknown>;
          return {
            hasNotice: typeof module_['Notice'] === 'function',
            hasPlugin: typeof module_['Plugin'] === 'function'
          };
        },
        vaultPath: vaultPath()
      });

      expect(result.hasNotice).toBe(true);
      expect(result.hasPlugin).toBe(true);
    });

    it('should require @codemirror/state module', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const module_ = (await requireAsync('@codemirror/state')) as Record<string, unknown>;
          return {
            hasEditorState: typeof module_['EditorState'] === 'function'
          };
        },
        vaultPath: vaultPath()
      });

      expect(result.hasEditorState).toBe(true);
    });
  });

  describe('async features', () => {
    it('should support top-level await in requireAsync', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/top-level-await.mjs`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('x', 99);
    });

    it('should support dynamic import', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const module_ = (await requireAsync(`//${directory}/dynamic-target.mjs`)) as Record<string, unknown>;
          return { dynValue: module_['dynValue'] };
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result.dynValue).toBe('dynamic-ok');
    });

    it('should support requireAsyncWrapper', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          type RequireAsyncWrapperFunction = ($function: (require: (id: string, options?: Record<string, unknown>) => unknown) => unknown) => Promise<unknown>;
          const requireAsyncWrapper = Reflect.get(window, 'requireAsyncWrapper') as RequireAsyncWrapperFunction;
          return (await requireAsyncWrapper((require) => {
            const modulePath = `//${directory}/module.cjs`;
            // eslint-disable-next-line import-x/no-dynamic-require -- vault-root-relative path resolved at runtime
            const module_ = require(modulePath) as Record<string, unknown>;
            return module_['value'];
          })) as number;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toBe(42);
    });
  });

  describe('native absolute paths', () => {
    it.each(['global', 'module', 'async'] as const)('should load a native absolute package path through %s require', async (mode) => {
      const result = await evalInObsidian({
        async callback({ directory, mode: requireMode, vaultDirectory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          const nodeProcess = requireFunction('node:process') as typeof import('node:process');
          const previousDirectory = nodeProcess.cwd();
          try {
            // A leading slash is native on POSIX and drive-relative on Windows.
            // Use the vault's drive so this exercises the same fallback on both.
            nodeProcess.chdir(vaultDirectory);
            const absolutePath = `${vaultDirectory.replaceAll('\\', '/').replace(/^[A-Za-z]:/u, '')}/${directory}/native-package`;
            if (requireMode === 'module') {
              const nodeModule = Reflect.get(window, 'module');
              return nodeModule.require(absolutePath) as Record<string, unknown>;
            }
            if (requireMode === 'async') {
              const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
              return await requireAsync(absolutePath) as Record<string, unknown>;
            }
            return requireFunction(absolutePath) as Record<string, unknown>;
          } finally {
            nodeProcess.chdir(previousDirectory);
          }
        },
        input: { directory: SCRIPTS_DIR, mode, vaultDirectory: vaultPath() },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 'native-package-ok');
    });
  });

  describe('synchronous require', () => {
    it('should require a CJS module synchronously via global require()', async () => {
      const result = await evalInObsidian({
        callback({ directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          return (requireFunction(`//${directory}/module.cjs`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 42);
    });

    it('should require a JSON module synchronously via global require()', async () => {
      const result = await evalInObsidian({
        callback({ directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          return (requireFunction(`//${directory}/module.json`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      // eslint-disable-next-line unicorn/name-replacements -- An arbitrary fixture name in a test, not a member of the plugin's own surface.
      expect(result).toEqual({ key: 'val', num: 7 });
    });

    it('should require an ESM module synchronously via global require()', async () => {
      const result = await evalInObsidian({
        callback({ directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          return (requireFunction(`//${directory}/module.mjs`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 'esm-ok');
    });

    it('should require a TypeScript CTS module synchronously via global require()', async () => {
      const result = await evalInObsidian({
        callback({ directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          return (requireFunction(`//${directory}/module.cts`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 'cts-3');
    });

    it('should require a TypeScript MTS module synchronously via global require()', async () => {
      const result = await evalInObsidian({
        callback({ directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          return (requireFunction(`//${directory}/module.mts`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 'mts-ok');
    });

    it('should require a Markdown module synchronously via global require()', async () => {
      const result = await evalInObsidian({
        callback({ directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          return (requireFunction(`//${directory}/module.md`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('mdValue', 'from-markdown');
    });

    it('should require the obsidian module synchronously via global require()', async () => {
      const result = await evalInObsidian({
        callback() {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          const module_ = requireFunction('obsidian') as Record<string, unknown>;
          return {
            hasNotice: typeof module_['Notice'] === 'function',
            hasPlugin: typeof module_['Plugin'] === 'function'
          };
        },
        vaultPath: vaultPath()
      });

      expect(result.hasNotice).toBe(true);
      expect(result.hasPlugin).toBe(true);
    });

    it('should require @codemirror/state synchronously via global require()', async () => {
      const result = await evalInObsidian({
        callback() {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          const module_ = requireFunction('@codemirror/state') as Record<string, unknown>;
          return { hasEditorState: typeof module_['EditorState'] === 'function' };
        },
        vaultPath: vaultPath()
      });

      expect(result.hasEditorState).toBe(true);
    });

    it('should require obsidian/app synchronously via global require()', async () => {
      const result = await evalInObsidian({
        callback() {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          const appModule = requireFunction('obsidian/app') as Record<string, unknown>;
          return {
            hasVault: typeof appModule['vault'] === 'object',
            hasWorkspace: typeof appModule['workspace'] === 'object'
          };
        },
        vaultPath: vaultPath()
      });

      expect(result.hasVault).toBe(true);
      expect(result.hasWorkspace).toBe(true);
    });

    it('should require obsidian/specialModuleNames synchronously via global require()', async () => {
      const result = await evalInObsidian({
        callback() {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          const module_ = requireFunction('obsidian/specialModuleNames') as Record<string, unknown>;
          return {
            hasNodeBuiltIn: Array.isArray(module_['nodeBuiltInModuleNames']),
            hasObsidianBuiltIn: Array.isArray(module_['obsidianBuiltInModuleNames'])
          };
        },
        vaultPath: vaultPath()
      });

      expect(result.hasNodeBuiltIn).toBe(true);
      expect(result.hasObsidianBuiltIn).toBe(true);
    });

    it('should throw the retirement error for obsidian-dev-utils via global require()', async () => {
      const result = await evalInObsidian({
        callback() {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          try {
            requireFunction('obsidian-dev-utils/obsidian/modals/alert');
            return { message: '' };
          } catch (error) {
            return { message: (error as Error).message };
          }
        },
        vaultPath: vaultPath()
      });

      expect(result.message).toContain('obsidian-dev-utils is retired');
      expect(result.message).toContain('Use @mnaoumov/obsidian-lib/modals/alert instead.');
    });

    it('should require Node built-in module synchronously via global require()', async () => {
      const result = await evalInObsidian({
        callback() {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          const pathModule = requireFunction('node:path') as Record<string, unknown>;
          return {
            hasJoin: typeof pathModule['join'] === 'function',
            hasResolve: typeof pathModule['resolve'] === 'function'
          };
        },
        vaultPath: vaultPath()
      });

      expect(result.hasJoin).toBe(true);
      expect(result.hasResolve).toBe(true);
    });

    it('should require electron synchronously via global require()', async () => {
      const result = await evalInObsidian({
        callback() {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          const module_ = requireFunction('electron') as Record<string, unknown>;
          return { hasIpcRenderer: typeof module_['ipcRenderer'] === 'object' };
        },
        vaultPath: vaultPath()
      });

      expect(result.hasIpcRenderer).toBe(true);
    });

    it('should require @electron/remote synchronously via global require()', async () => {
      const result = await evalInObsidian({
        callback() {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          const module_ = requireFunction('@electron/remote') as Record<string, unknown>;
          return {
            hasApp: typeof module_['app'] === 'object',
            isObject: typeof module_ === 'object'
          };
        },
        vaultPath: vaultPath()
      });

      expect(result.isObject).toBe(true);
      expect(result.hasApp).toBe(true);
    });

    it('should resolve relative path synchronously via global require()', async () => {
      const result = await evalInObsidian({
        callback({ directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          return (requireFunction(`//${directory}/relative-parent.cjs`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('childValue', true);
    });

    it('should require NPM module synchronously via global require()', async () => {
      const result = await evalInObsidian({
        callback({ directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          return (requireFunction('fake-pkg', {
            parentPath: `${directory}/npm-test/index.js`
          })) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('name', 'fake-pkg');
    });
  });

  describe('NPM modules', () => {
    it('should require an NPM module from vault node_modules', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync('fake-pkg', {
            parentPath: `${directory}/npm-test/index.js`
          })) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('name', 'fake-pkg');
    });
  });

  describe('smart caching', () => {
    it('should re-read module with cacheInvalidationMode always', async () => {
      const result = await evalInObsidian({
        async callback({ app, directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const cachePath = `${directory}/cache-test.cjs`;

          // Write initial module
          await app.vault.adapter.write(cachePath, 'exports.version = 1;');

          // First require — should get version 1
          const module1 = (await requireAsync(`//${cachePath}`, { cacheInvalidationMode: 'always' })) as Record<string, unknown>;
          const v1 = module1['version'];

          // Overwrite with version 2
          await app.vault.adapter.write(cachePath, 'exports.version = 2;');

          // Second require with always — should get version 2
          const module2 = (await requireAsync(`//${cachePath}`, { cacheInvalidationMode: 'always' })) as Record<string, unknown>;
          const v2 = module2['version'];

          return { v1, v2 };
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result.v1).toBe(1);
      expect(result.v2).toBe(2);
    });
  });

  describe('special modules', () => {
    it('should require obsidian/app module', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const appModule = (await requireAsync('obsidian/app')) as Record<string, unknown>;
          return {
            hasVault: typeof appModule['vault'] === 'object',
            hasWorkspace: typeof appModule['workspace'] === 'object'
          };
        },
        vaultPath: vaultPath()
      });

      expect(result.hasVault).toBe(true);
      expect(result.hasWorkspace).toBe(true);
    });

    it('should reject requireAsync of obsidian-dev-utils with the retirement error', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          try {
            await requireAsync('obsidian-dev-utils');
            return { message: '' };
          } catch (error) {
            return { message: (error as Error).message };
          }
        },
        vaultPath: vaultPath()
      });

      expect(result.message).toContain('obsidian-dev-utils is retired');
      expect(result.message).toContain('Use @mnaoumov/obsidian-lib and @mnaoumov/typescript-lib instead.');
    });

    it('should reject an import of obsidian-dev-utils in a vault script with the retirement error', async () => {
      const result = await evalInObsidian({
        async callback({ app, directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const scriptPath = `${directory}/retired-import.ts`;
          await app.vault.adapter.write(scriptPath, 'import { sleep } from \'obsidian-dev-utils/async\';\nexport const value = sleep;\n');
          try {
            await requireAsync(`//${scriptPath}`);
            return { message: '' };
          } catch (error) {
            // The script loader wraps whatever its module threw in `Failed to load module`, so the retirement error is the cause.
            return { message: ((error as Error).cause as Error | undefined)?.message ?? '' };
          }
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result.message).toContain('obsidian-dev-utils is retired');
      expect(result.message).toContain('Use @mnaoumov/typescript-lib/async instead.');
    });

    it('should require the @mnaoumov/obsidian-lib and @mnaoumov/typescript-lib modules', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const communityPlugins = await requireAsync('@mnaoumov/obsidian-lib/community-plugins') as Record<string, unknown>;
          const async = await requireAsync('@mnaoumov/typescript-lib/async') as Record<string, unknown>;
          const alertModule = await requireAsync('@mnaoumov/obsidian-lib/modals/alert') as Record<string, unknown>;
          return {
            alertType: typeof alertModule['alert'],
            configureCommunityPluginType: typeof communityPlugins['configureCommunityPlugin'],
            sleepType: typeof async['sleep']
          };
        },
        vaultPath: vaultPath()
      });

      expect(result).toEqual({
        alertType: 'function',
        configureCommunityPluginType: 'function',
        sleepType: 'function'
      });
    });

    it('should require obsidian/specialModuleNames module', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const module_ = (await requireAsync('obsidian/specialModuleNames')) as Record<string, unknown>;
          return {
            hasNodeBuiltIn: Array.isArray(module_['nodeBuiltInModuleNames']),
            hasObsidianBuiltIn: Array.isArray(module_['obsidianBuiltInModuleNames'])
          };
        },
        vaultPath: vaultPath()
      });

      expect(result.hasNodeBuiltIn).toBe(true);
      expect(result.hasObsidianBuiltIn).toBe(true);
    });

    it('should require Node built-in module via node: prefix', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const pathModule = (await requireAsync('node:path')) as Record<string, unknown>;
          return {
            hasJoin: typeof pathModule['join'] === 'function',
            hasResolve: typeof pathModule['resolve'] === 'function'
          };
        },
        vaultPath: vaultPath()
      });

      expect(result.hasJoin).toBe(true);
      expect(result.hasResolve).toBe(true);
    });
  });

  describe('desktop modules', () => {
    it('should require the electron module', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const module_ = (await requireAsync('electron')) as Record<string, unknown>;
          return {
            hasIpcRenderer: typeof module_['ipcRenderer'] === 'object'
          };
        },
        vaultPath: vaultPath()
      });

      expect(result.hasIpcRenderer).toBe(true);
    });

    it('should require @electron/remote module', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const module_ = (await requireAsync('@electron/remote')) as Record<string, unknown>;
          return {
            hasApp: typeof module_['app'] === 'object',
            isObject: typeof module_ === 'object'
          };
        },
        vaultPath: vaultPath()
      });

      expect(result.isObject).toBe(true);
      expect(result.hasApp).toBe(true);
    });
  });

  describe('module type override', () => {
    it('should load a .txt file as JavaScript with moduleType override', async () => {
      const result = await evalInObsidian({
        async callback({ app, directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const txtPath = `${directory}/script-as-txt.txt`;
          await app.vault.adapter.write(txtPath, 'exports.fromTxt = "loaded";');
          return (await requireAsync(`//${txtPath}`, { moduleType: 'jsTs' })) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('fromTxt', 'loaded');
    });

    it('should load a file as JSON with moduleType override', async () => {
      const result = await evalInObsidian({
        async callback({ app, directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const datPath = `${directory}/data-file.dat`;
          await app.vault.adapter.write(datPath, JSON.stringify({ loaded: true }));
          return (await requireAsync(`//${datPath}`, { moduleType: 'json' })) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toEqual({ loaded: true });
    });
  });

  describe('source maps', () => {
    it('should include source file path in error stack trace via source maps', async () => {
      const result = await evalInObsidian({
        async callback({ app, directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const tsPath = `${directory}/sourcemap-error.ts`;
          await app.vault.adapter.write(tsPath, 'export function throwErr(): never { throw new Error("source-map-test"); }');

          const module_ = (await requireAsync(`//${tsPath}`, { cacheInvalidationMode: 'always' })) as Record<string, unknown>;
          const throwError = module_['throwErr'] as () => never;

          try {
            throwError();
            return { error: 'Did not throw', hasSourcePath: false };
          } catch (error: unknown) {
            const stack = (error as Error).stack ?? '';
            // Source map should map the error back to the original .ts file path
            const hasSourcePath = stack.includes(tsPath) || stack.includes('sourcemap-error');
            return { hasSourcePath, stack: stack.slice(0, 500) };
          }
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result.hasSourcePath).toBe(true);
    });
  });

  describe('clear cache', () => {
    it('should clear cache so re-require gets fresh module', async () => {
      const result = await evalInObsidian({
        async callback({ app, directory, pluginId }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const cachePath = `${directory}/clear-cache-test.cjs`;

          // Write and require version 1
          await app.vault.adapter.write(cachePath, 'exports.version = 1;');
          const module1 = (await requireAsync(`//${cachePath}`)) as Record<string, unknown>;
          const v1 = module1['version'];

          // Overwrite with version 2
          await app.vault.adapter.write(cachePath, 'exports.version = 2;');

          // With cacheInvalidationMode: never, should still get version 1
          const module2 = (await requireAsync(`//${cachePath}`, { cacheInvalidationMode: 'never' })) as Record<string, unknown>;
          const v2Cached = module2['version'];

          // Clear cache via command
          app.commands.executeCommandById(`${pluginId}:clear-cache`);

          // Now re-require should get version 2
          const module3 = (await requireAsync(`//${cachePath}`)) as Record<string, unknown>;
          const v3Fresh = module3['version'];

          return { v1, v2Cached, v3Fresh };
        },
        input: { directory: SCRIPTS_DIR, pluginId: 'fix-require-modules' },
        vaultPath: vaultPath()
      });

      expect(result.v1).toBe(1);
      expect(result.v2Cached).toBe(1);
      expect(result.v3Fresh).toBe(2);
    });
  });

  describe('file URLs', () => {
    it('should requireAsync a module via file:/// URL', async () => {
      const result = await evalInObsidian({
        async callback({ app, directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const basePath = Reflect.get(app.vault.adapter, 'basePath') as string;
          const filePath = `${basePath}/${directory}/module.cjs`.replaceAll('\\', '/');
          return (await requireAsync(`file:///${filePath}`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 42);
    });

    it('should require a module synchronously via file:/// URL', async () => {
      const result = await evalInObsidian({
        callback({ app, directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          const basePath = Reflect.get(app.vault.adapter, 'basePath') as string;
          const filePath = `${basePath}/${directory}/module.cjs`.replaceAll('\\', '/');
          return (requireFunction(`file:///${filePath}`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 42);
    });
  });

  describe('resource URLs', () => {
    it('should requireAsync a module via resource URL', async () => {
      const result = await evalInObsidian({
        async callback({ app, directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const obsidianModule = (await requireAsync('obsidian')) as Record<string, unknown>;
          const Platform = obsidianModule['Platform'] as Record<string, unknown>;
          const resourcePathPrefix = Platform['resourcePathPrefix'] as string;
          const basePath = Reflect.get(app.vault.adapter, 'basePath') as string;
          const filePath = `${basePath}/${directory}/module.cjs`.replaceAll('\\', '/');
          return (await requireAsync(`${resourcePathPrefix}${filePath}`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 42);
    });

    it('should require a module synchronously via resource URL', async () => {
      const result = await evalInObsidian({
        callback({ app, directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          const obsidianModule = requireFunction('obsidian') as Record<string, unknown>;
          const Platform = obsidianModule['Platform'] as Record<string, unknown>;
          const resourcePathPrefix = Platform['resourcePathPrefix'] as string;
          const basePath = Reflect.get(app.vault.adapter, 'basePath') as string;
          const filePath = `${basePath}/${directory}/module.cjs`.replaceAll('\\', '/');
          return (requireFunction(`${resourcePathPrefix}${filePath}`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 42);
    });
  });

  describe('HTTP URLs', () => {
    it('should requireAsync a module from an HTTP URL', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const module_ = (await requireAsync(
            'https://cdn.jsdelivr.net/npm/is-number@7.0.0/index.js',
            { moduleType: 'jsTs' }
          )) as Record<string, unknown>;
          const isNumber = module_['default'] as (value: unknown) => boolean;
          return { result: isNumber(5) };
        },
        vaultPath: vaultPath()
      });

      expect(result.result).toBe(true);
    });
  });

  describe('WASM modules', () => {
    it('should requireAsync a WASM module and return its exports', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const module_ = (await requireAsync(`//${directory}/module.wasm`)) as Record<string, unknown>;
          const add = module_['add'] as (a: number, b: number) => number;
          return { result: add(3, 4) };
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result.result).toBe(7);
    });

    it('should throw when requiring WASM synchronously', async () => {
      const result = await evalInObsidian({
        callback({ directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          try {
            requireFunction(`//${directory}/module.wasm`);
            return { threw: false };
          } catch {
            return { threw: true };
          }
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result.threw).toBe(true);
    });
  });

  describe('ASAR archives', () => {
    it('should require a module from inside an ASAR archive', async () => {
      const result = await evalInObsidian({
        callback({ directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          return (requireFunction(`//${directory}/archive.asar/index.js`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('fromAsar', true);
    });

    it('should requireAsync a module from inside an ASAR archive', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/archive.asar/index.js`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('fromAsar', true);
    });
  });

  describe('TFile instances', () => {
    it('should requireAsync a module via TFile instance', async () => {
      const result = await evalInObsidian({
        async callback({ app, directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const file = app.vault.getFileByPath(`${directory}/module.cjs`);
          return file ? ((await requireAsync(file)) as Record<string, unknown>) : { error: 'File not found', value: null };
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 42);
    });

    it('should require a module synchronously via TFile instance', async () => {
      const result = await evalInObsidian({
        callback({ app, directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          const file = app.vault.getFileByPath(`${directory}/module.cjs`);
          return file ? ((requireFunction(file)) as Record<string, unknown>) : { error: 'File not found', value: null };
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 42);
    });

    it('should forward options when requireAsync is called with TFile', async () => {
      const result = await evalInObsidian({
        async callback({ app, directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const cachePath = `${directory}/tfile-cache-test.cjs`;

          await app.vault.adapter.write(cachePath, 'exports.version = 1;');
          const file1 = app.vault.getFileByPath(cachePath);
          if (!file1) {
            return { error: 'File not found', v1: null, v2: null };
          }

          const module1 = (await requireAsync(file1, { cacheInvalidationMode: 'always' })) as Record<string, unknown>;
          const v1 = module1['version'];

          await app.vault.adapter.write(cachePath, 'exports.version = 2;');
          const file2 = app.vault.getFileByPath(cachePath);
          if (!file2) {
            return { error: 'File not found after rewrite', v1, v2: null };
          }

          const module2 = (await requireAsync(file2, { cacheInvalidationMode: 'always' })) as Record<string, unknown>;
          const v2 = module2['version'];

          return { v1, v2 };
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result.v1).toBe(1);
      expect(result.v2).toBe(2);
    });

    it('should forward options when require is called synchronously with TFile', async () => {
      const result = await evalInObsidian({
        async callback({ app, directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          const cachePath = `${directory}/tfile-sync-cache-test.cjs`;

          await app.vault.adapter.write(cachePath, 'exports.version = 1;');
          const file1 = app.vault.getFileByPath(cachePath);
          if (!file1) {
            return { error: 'File not found', v1: null, v2: null };
          }

          const module1 = requireFunction(file1, { cacheInvalidationMode: 'always' }) as Record<string, unknown>;
          const v1 = module1['version'];

          await app.vault.adapter.write(cachePath, 'exports.version = 2;');
          const file2 = app.vault.getFileByPath(cachePath);
          if (!file2) {
            return { error: 'File not found after rewrite', v1, v2: null };
          }

          const module2 = requireFunction(file2, { cacheInvalidationMode: 'always' }) as Record<string, unknown>;
          const v2 = module2['version'];

          return { v1, v2 };
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result.v1).toBe(1);
      expect(result.v2).toBe(2);
    });
  });

  describe('wikilinks and markdown links', () => {
    it('should requireAsync a module via wikilink', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`[[${directory}/module.cjs]]`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 42);
    });

    it('should requireAsync a module via markdown link', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`[Module](${directory}/module.cjs)`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 42);
    });

    it('should require a module synchronously via wikilink', async () => {
      const result = await evalInObsidian({
        callback({ directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          return (requireFunction(`[[${directory}/module.cjs]]`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 42);
    });

    it('should require a module synchronously via markdown link', async () => {
      const result = await evalInObsidian({
        callback({ directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          return (requireFunction(`[Module](${directory}/module.cjs)`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 42);
    });

    it('should requireAsync a module via wikilink with alias', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`[[${directory}/module.cjs|My Module]]`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 42);
    });
  });

  describe('node binaries', () => {
    it('should attempt to load a .node binary via requireAsync', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          try {
            await requireAsync(`//${directory}/sample.node`);
            return { errorMessage: '' };
          } catch (error: unknown) {
            return { errorMessage: (error as Error).message };
          }
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      // The error should be a native loading error (invalid binary), not "unsupported module type"
      expect(result.errorMessage).not.toContain('unsupported');
      expect(result.errorMessage).toMatch(NATIVE_LOADING_ERROR_REG_EXP);
    });

    it('should require a .node binary synchronously via native require', async () => {
      const result = await evalInObsidian({
        callback({ directory }) {
          const requireFunction = Reflect.get(window, 'require') as RequireFunction;
          try {
            requireFunction(`//${directory}/sample.node`);
            return { errorMessage: '' };
          } catch (error: unknown) {
            return { errorMessage: (error as Error).message };
          }
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      // The error should be a native loading error (invalid binary), not "unsupported module type"
      expect(result.errorMessage).not.toContain('unsupported');
      expect(result.errorMessage).toMatch(NATIVE_LOADING_ERROR_REG_EXP);
    });
  });

  describe('transpilation opt-out', () => {
    // A plain function's `this` is `undefined` under Babel's injected "use strict" directive but the
    // global object when the module runs raw. It is a runtime signal for which path actually executed.
    it('should run a .cjs module raw (no Babel) by default', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/strict-probe.cjs`, { cacheInvalidationMode: 'always' })) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('isStrict', false);
    });

    it('should transpile a .cjs module through Babel when shouldTranspile is true', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/strict-probe.cjs`, { cacheInvalidationMode: 'always', shouldTranspile: true })) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('isStrict', true);
    });

    it('should run a .js module raw when its nearest package.json is CommonJS', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/pkg-cjs/probe.js`, { cacheInvalidationMode: 'always' })) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('isStrict', false);
    });

    it('should transpile a .js module when its nearest package.json is an ESM module', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/pkg-esm/probe.js`, { cacheInvalidationMode: 'always' })) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 'esm-js-ok');
    });
  });

  describe('concurrent and circular requires', () => {
    it('should give two concurrent requires of a slow module its full exports', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const warnings: string[] = [];
          const originalWarn = console.warn;
          console.warn = (...arguments_: unknown[]): void => {
            warnings.push(arguments_.map(String).join(' '));
          };
          try {
            const [first, second] = await Promise.all([requireAsync(`//${directory}/slow.mjs`), requireAsync(`//${directory}/slow.mjs`)]);
            return {
              first: (first as Record<string, unknown>)['invoke'],
              second: (second as Record<string, unknown>)['invoke'],
              warnings
            };
          } finally {
            Reflect.set(console, 'warn', originalWarn);
          }
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toEqual({ first: 'full', second: 'full', warnings: [] });
    });

    it('should warn about an asynchronous cycle with its whole chain', async () => {
      const result = await evalInObsidian({
        async callback({ app, directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const basePath = (Reflect.get(app.vault.adapter, 'basePath') as string).replaceAll('\\', '/');
          const warnings: string[] = [];
          const originalWarn = console.warn;
          console.warn = (...arguments_: unknown[]): void => {
            warnings.push(arguments_.map(String).join(' ').replaceAll(basePath, '<vault>'));
          };
          try {
            const $module = await requireAsync(`//${directory}/cycle-async-a.mjs`) as Record<string, unknown>;
            return { a: $module['a'], warnings };
          } finally {
            Reflect.set(console, 'warn', originalWarn);
          }
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toEqual({
        a: true,
        warnings: [
          `Circular dependency detected: <vault>/${SCRIPTS_DIR}/cycle-async-a.mjs -> <vault>/${SCRIPTS_DIR}/cycle-async-b.mjs -> <vault>/${SCRIPTS_DIR}/cycle-async-a.mjs. The partially initialized exports of <vault>/${SCRIPTS_DIR}/cycle-async-a.mjs are returned.`
        ]
      });
    });

    it('should warn about a synchronous cycle with its whole chain', async () => {
      const result = await evalInObsidian({
        callback({ app, directory }) {
          const syncRequire = Reflect.get(window, 'require') as RequireFunction;
          const basePath = (Reflect.get(app.vault.adapter, 'basePath') as string).replaceAll('\\', '/');
          const warnings: string[] = [];
          const originalWarn = console.warn;
          console.warn = (...arguments_: unknown[]): void => {
            warnings.push(arguments_.map(String).join(' ').replaceAll(basePath, '<vault>'));
          };
          try {
            const $module = syncRequire(`//${directory}/cycle-sync-a.cjs`) as Record<string, unknown>;
            return { a: $module['a'], warnings };
          } finally {
            Reflect.set(console, 'warn', originalWarn);
          }
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toEqual({
        a: true,
        warnings: [
          `Circular dependency detected: <vault>/${SCRIPTS_DIR}/cycle-sync-a.cjs -> <vault>/${SCRIPTS_DIR}/cycle-sync-b.cjs -> <vault>/${SCRIPTS_DIR}/cycle-sync-a.cjs. The partially initialized exports of <vault>/${SCRIPTS_DIR}/cycle-sync-a.cjs are returned.`
        ]
      });
    });
  });
});
