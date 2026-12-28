import type { TFile } from 'obsidian';

import { sleep } from '@mnaoumov/typescript-lib/async';
import { noop } from '@mnaoumov/typescript-lib/function';
import dedent from 'dedent';
import { evalInObsidian } from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

const SCRIPTS_DIR = '_int-test-emulate-mobile';

const PLUGIN_ID = 'fix-require-modules';

// emulateMobile reloads the app. Wait for the reload to settle before re-attaching — an
// evalInObsidian that attaches mid-reload can poison the shared CDP connection.
const RELOAD_SETTLE_IN_MILLISECONDS = 30_000;
const RELOAD_HOOK_TIMEOUT_IN_MILLISECONDS = 120_000;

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

async function emulateMobileAndWaitForRequireAsync(targetVaultPath: string, shouldEmulateMobile: boolean): Promise<void> {
  // emulateMobile reloads the app, so the eval never returns — fire and forget.
  evalInObsidian({
    callback({ app, shouldEmulate }) {
      app.emulateMobile(shouldEmulate);
    },
    input: { shouldEmulate: shouldEmulateMobile },
    vaultPath: targetVaultPath
  }) // Expected: app reload kills the eval response.
    .catch(noop);

  // Wait for the reload to settle, then re-enable the plugin. The reload restores the
  // persisted enabled state, which a prior test file leaves "disabled" (disablePlugin
  // persists; the following enablePlugin is in-memory only), so the plugin comes back up
  // disabled and window.requireAsync is never re-registered until we re-enable it here.
  await sleep({ milliseconds: RELOAD_SETTLE_IN_MILLISECONDS });
  await evalInObsidian({
    async callback({ app, pluginId }) {
      if (!app.plugins.enabledPlugins.has(pluginId)) {
        await app.plugins.enablePlugin(pluginId);
      }
    },
    input: { pluginId: PLUGIN_ID },
    vaultPath: targetVaultPath
  });
}

beforeAll(async () => {
  const vault = getTemporaryVault();

  vault.populate({
    [`${SCRIPTS_DIR}/module.cjs`]: 'exports.value = "emulate-mobile-ok";',
    [`${SCRIPTS_DIR}/module.json`]: JSON.stringify({ mobile: true }),
    [`${SCRIPTS_DIR}/module.md`]: dedent`
      \`\`\`codescript-toolkit-script
      export const mdValue = "mobile-md";
      \`\`\`
    `,
    [`${SCRIPTS_DIR}/module.mjs`]: 'export const value = "esm-mobile";',
    [`${SCRIPTS_DIR}/module.mts`]: 'export const value: string = "mts-emulate";',
    [`${SCRIPTS_DIR}/module.wasm`]: createMinimalWasm(),
    [`${SCRIPTS_DIR}/nested/child.cjs`]: 'exports.child = true;',
    [`${SCRIPTS_DIR}/relative-parent.cjs`]: 'const child = require(\'./nested/child.cjs\'); exports.childValue = child.child;'
  });

  await emulateMobileAndWaitForRequireAsync(vault.path, true);
}, RELOAD_HOOK_TIMEOUT_IN_MILLISECONDS);

afterAll(async () => {
  await emulateMobileAndWaitForRequireAsync(getTemporaryVault().path, false);
}, RELOAD_HOOK_TIMEOUT_IN_MILLISECONDS);

function vaultPath(): string {
  return getTemporaryVault().path;
}

describe('RequireHandler emulate-mobile integration', () => {
  type RequireAsyncFunction = (id: string | TFile, options?: Record<string, unknown>) => Promise<unknown>;
  describe('features available on mobile', () => {
    it('should requireAsync a CJS module in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/module.cjs`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 'emulate-mobile-ok');
    });

    it('should requireAsync a JSON module in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/module.json`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toEqual({ mobile: true });
    });

    it('should requireAsync a TypeScript module in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/module.mts`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 'mts-emulate');
    });

    it('should requireAsync the obsidian module in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const module_ = (await requireAsync('obsidian')) as Record<string, unknown>;
          return { hasPlugin: typeof module_['Plugin'] === 'function' };
        },
        vaultPath: vaultPath()
      });

      expect(result.hasPlugin).toBe(true);
    });

    it('should requireAsync an ESM module in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/module.mjs`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 'esm-mobile');
    });

    it('should requireAsync a Markdown module in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`//${directory}/module.md`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('mdValue', 'mobile-md');
    });

    it('should requireAsync obsidian/app in emulate-mobile mode', async () => {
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

    it('should requireAsync obsidian/specialModuleNames in emulate-mobile mode', async () => {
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

    it('should reject requireAsync of obsidian-dev-utils with the retirement error in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          try {
            await requireAsync('obsidian-dev-utils/obsidian/modals/alert');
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

    it('should resolve relative paths via requireAsync in emulate-mobile mode', async () => {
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

    it('should requireAsync a module via file:/// URL in emulate-mobile mode', async () => {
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

      expect(result).toHaveProperty('value', 'emulate-mobile-ok');
    });

    it('should requireAsync a module via resource URL in emulate-mobile mode', async () => {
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

      expect(result).toHaveProperty('value', 'emulate-mobile-ok');
    });

    it('should requireAsync a module from an HTTP URL in emulate-mobile mode', async () => {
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

    it('should requireAsync @codemirror/state in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const module_ = (await requireAsync('@codemirror/state')) as Record<string, unknown>;
          return { hasEditorState: typeof module_['EditorState'] === 'function' };
        },
        vaultPath: vaultPath()
      });

      expect(result.hasEditorState).toBe(true);
    });

    it('should requireAsync a WASM module in emulate-mobile mode', async () => {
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
  });

  describe('TFile instances', () => {
    it('should requireAsync a module via TFile instance in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        async callback({ app, directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const file = app.vault.getFileByPath(`${directory}/module.cjs`);
          return file ? ((await requireAsync(file)) as Record<string, unknown>) : { error: 'File not found', value: null };
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 'emulate-mobile-ok');
    });

    it('should forward options when requireAsync is called with TFile in emulate-mobile mode', async () => {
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
  });

  describe('wikilinks and markdown links', () => {
    it('should requireAsync a module via wikilink in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`[[${directory}/module.cjs]]`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 'emulate-mobile-ok');
    });

    it('should requireAsync a module via markdown link in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        async callback({ directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          return (await requireAsync(`[Module](${directory}/module.cjs)`)) as Record<string, unknown>;
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result).toHaveProperty('value', 'emulate-mobile-ok');
    });
  });

  describe('features unavailable on mobile', () => {
    it('should throw when using synchronous require() in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        callback({ directory }) {
          const requireFunction = Reflect.get(window, 'require') as (id: string) => unknown;
          try {
            // Use a path not cached by prior requireAsync tests
            requireFunction(`//${directory}/uncached-sync-test.cjs`);
            return { error: '', threw: false };
          } catch (error: unknown) {
            return { error: (error as Error).message, threw: true };
          }
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result.threw).toBe(true);
      expect(result.error).toContain('Cannot require synchronously on mobile');
    });

    it('should throw when requiring electron module in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          try {
            await requireAsync('electron');
            return { error: '', threw: false };
          } catch (error: unknown) {
            return { error: (error as Error).message, threw: true };
          }
        },
        vaultPath: vaultPath()
      });

      expect(result.threw).toBe(true);
      expect(result.error).toContain('Electron modules are not available on mobile');
    });

    it('should throw when requiring @electron/remote in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          try {
            await requireAsync('@electron/remote');
            return { error: '', threw: false };
          } catch (error: unknown) {
            return { error: (error as Error).message, threw: true };
          }
        },
        vaultPath: vaultPath()
      });

      expect(result.threw).toBe(true);
      expect(result.error).toContain('ASAR packed modules are not available on mobile');
    });

    it('should throw when requiring Node built-in module in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          try {
            await requireAsync('node:fs');
            return { error: '', threw: false };
          } catch (error: unknown) {
            return { error: (error as Error).message, threw: true };
          }
        },
        vaultPath: vaultPath()
      });

      expect(result.threw).toBe(true);
      expect(result.error).toContain('Node built-in modules are not available on mobile');
    });

    it('should throw when requiring a node binary in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        async callback({ app, directory }) {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const samplePath = `${directory}/sample.node`;
          const SAMPLE_BYTE_VALUES = [0x00, 0x01, 0x02, 0x03];
          const sampleContent = new Uint8Array(SAMPLE_BYTE_VALUES);
          await app.vault.adapter.writeBinary(samplePath, sampleContent.buffer);

          try {
            await requireAsync(`//${samplePath}`);
            return { error: '', threw: false };
          } catch (error: unknown) {
            return { error: (error as Error).message, threw: true };
          }
        },
        input: { directory: SCRIPTS_DIR },
        vaultPath: vaultPath()
      });

      expect(result.threw).toBe(true);
      expect(result.error).toContain('Node binary modules are not available on mobile');
    });

    it('should return null for crypto module in emulate-mobile mode', async () => {
      const result = await evalInObsidian({
        async callback() {
          const requireAsync = Reflect.get(window, 'requireAsync') as RequireAsyncFunction;
          const module_ = await requireAsync('node:crypto');
          return { isNull: module_ === null };
        },
        vaultPath: vaultPath()
      });

      expect(result.isNull).toBe(true);
    });
  });
});
