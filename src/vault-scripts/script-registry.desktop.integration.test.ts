import { evalInObsidian } from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

import { TRUSTED_INVOCABLE_SCRIPTS_FOLDER_KEY } from './trusted-invocable-scripts-folder-key.ts';

const MODULES_ROOT = '_int-test-invocables';
const INVOCABLES_FOLDER = 'scripts';
const PLUGIN_ID = 'fix-require-modules';
// Readiness and command execution use separate transport calls, each below the ~30s cap.
const EDITOR_READY_TIMEOUT_MS = 20_000;
const POLL_TIMEOUT_MS = 12_000;
const POLL_INTERVAL_MS = 100;

beforeAll(async () => {
  const vault = getTemporaryVault();

  vault.populate({
    [`.obsidian/plugins/${PLUGIN_ID}/data.json`]: JSON.stringify({
      defaultCodeButtonConfig: '',
      invocableScriptsFolder: INVOCABLES_FOLDER,
      mobileChangesCheckingIntervalInSeconds: 30,
      modulesRoot: MODULES_ROOT,
      shouldHandleProtocolUrls: false,
      shouldUseSyncFallback: false,
      startupScriptPath: ''
    }),
    [`${MODULES_ROOT}/${INVOCABLES_FOLDER}/async-cmd-invoke.cjs`]: 'exports.buildInvokeCommand = async (app) => { await Promise.resolve(); return { name: "Async built for " + app.vault.getName(), callback: () => { window.__obsidianIntegrationTesting.fixtures.asyncCommandInvoked = true; } }; };',
    [`${MODULES_ROOT}/${INVOCABLES_FOLDER}/check-callback.cjs`]: 'exports.buildInvokeCommand = () => ({ checkCallback: (checking) => { if (checking) { return true; } window.__obsidianIntegrationTesting.fixtures.checkCallbackInvoked = true; } });',
    [`${MODULES_ROOT}/${INVOCABLES_FOLDER}/cmd-invoke.cjs`]: 'exports.buildInvokeCommand = (app) => ({ callback: () => { window.__obsidianIntegrationTesting.fixtures.commandInvoked = true; window.__obsidianIntegrationTesting.fixtures.commandInvokedAppMatches = app === window.app; } });',
    [`${MODULES_ROOT}/${INVOCABLES_FOLDER}/deprecated-invoke-command.cjs`]: 'exports.invokeCommand = { callback: () => { window.__obsidianIntegrationTesting.fixtures.deprecatedInvokeCommandInvoked = true; } };',
    [`${MODULES_ROOT}/${INVOCABLES_FOLDER}/editor-callback.cjs`]: 'exports.buildInvokeCommand = () => ({ editorCallback: (editor) => { window.__obsidianIntegrationTesting.fixtures.editorCallbackInvoked = true; window.__obsidianIntegrationTesting.fixtures.editorExists = typeof editor.getValue === "function"; } });',
    [`${MODULES_ROOT}/${INVOCABLES_FOLDER}/editor-check-callback.cjs`]: 'exports.buildInvokeCommand = () => ({ editorCheckCallback: (checking, editor) => { if (checking) { return editor !== undefined; } window.__obsidianIntegrationTesting.fixtures.editorCheckCallbackInvoked = true; window.__obsidianIntegrationTesting.fixtures.editorCheckHasEditor = typeof editor.getValue === "function"; } });',
    [`${MODULES_ROOT}/${INVOCABLES_FOLDER}/hotkey-invoke.cjs`]: 'exports.buildInvokeCommand = () => ({ hotkeys: [{ modifiers: ["Ctrl", "Shift"], key: "F9" }], callback: () => { window.__obsidianIntegrationTesting.fixtures.hotkeyInvoked = true; } });',
    [`${MODULES_ROOT}/${INVOCABLES_FOLDER}/scratch.md`]: '# Scratch note for editor tests',
    [`${MODULES_ROOT}/${INVOCABLES_FOLDER}/simple-invoke.cjs`]: 'exports.invoke = () => { window.__obsidianIntegrationTesting.fixtures.invocableResult = "invoked"; };',
    [`${MODULES_ROOT}/${INVOCABLES_FOLDER}/ts-invoke.ts`]: 'export function invoke(): void { Reflect.get(window, "__obsidianIntegrationTesting").fixtures.tsInvoked = true; }'
  });

  await evalInObsidian({
    async callback({ app, pluginId, trustedFolder, trustKey }) {
      // Nothing in an untrusted folder is registered, so trust it on this device before the plugin loads.
      app.saveLocalStorage(trustKey, trustedFolder);

      // Reload plugin to pick up new data.json + scripts
      await app.plugins.disablePlugin(pluginId);
      await app.plugins.enablePlugin(pluginId);

      // Wait for async onload and script folder watcher to complete
      const WATCHER_SETTLE_DELAY_MS = 3000;
      await sleep(WATCHER_SETTLE_DELAY_MS);
    },
    input: {
      pluginId: PLUGIN_ID,
      trustedFolder: `${MODULES_ROOT}/${INVOCABLES_FOLDER}`,
      trustKey: TRUSTED_INVOCABLE_SCRIPTS_FOLDER_KEY
    },
    vaultPath: vault.path
  });
}, 30_000);

async function openScratchEditor(): Promise<void> {
  await evalInObsidian({
    async callback({ app, intervalMs, lib: { waitUntil }, obsidianModule, scratchPath, timeoutMs }) {
      const file = app.vault.getFileByPath(scratchPath);
      if (!file) {
        throw new Error(`Scratch note not found: ${scratchPath}`);
      }

      const leaf = app.workspace.getLeaf(false);
      await leaf.openFile(file, { state: { mode: 'source' } });
      await app.workspace.revealLeaf(leaf);
      await waitUntil({
        intervalInMilliseconds: intervalMs,
        message: 'The scratch note must be active with an editor before invoking an editor command',
        predicate: (): boolean => {
          const view = app.workspace.getActiveViewOfType(obsidianModule.MarkdownView);
          return view?.file?.path === scratchPath && app.workspace.activeEditor?.editor === view.editor;
        },
        timeoutInMilliseconds: timeoutMs
      });
    },
    input: {
      intervalMs: POLL_INTERVAL_MS,
      scratchPath: `${MODULES_ROOT}/${INVOCABLES_FOLDER}/scratch.md`,
      timeoutMs: EDITOR_READY_TIMEOUT_MS
    },
    vaultPath: vaultPath()
  });
}

function vaultPath(): string {
  return getTemporaryVault().path;
}

describe('ScriptRegistry integration', () => {
  it('should register invocable script as Obsidian command', async () => {
    const result = await evalInObsidian({
      callback({ app, pluginId }) {
        const invokeCommands = Object.keys(app.commands.commands)
          .filter((id) => id.startsWith(`${pluginId}:invoke-script-file-`));
        return { invokeCommands };
      },
      input: { pluginId: PLUGIN_ID },
      vaultPath: vaultPath()
    });

    expect(result.invokeCommands.length).toBeGreaterThan(0);
  });

  it('should execute invocable CJS script via command', async () => {
    const result = await evalInObsidian({
      async callback({ app, fixtures, pluginId }) {
        const commandId = Object.keys(app.commands.commands)
          .find((id) => id.startsWith(`${pluginId}:invoke-script-file-`) && id.includes('simple-invoke'));

        if (!commandId) {
          return { error: 'Command not found', executed: false };
        }

        app.commands.executeCommandById(commandId);
        const COMMAND_EXECUTION_DELAY_MS = 500;
        await sleep(COMMAND_EXECUTION_DELAY_MS);
        const invocableResult = fixtures.invocableResult;
        return { executed: true, result: invocableResult };
      },
      input: { pluginId: PLUGIN_ID },
      vaultPath: vaultPath()
    });

    expect(result.executed).toBe(true);
    expect(result.result).toBe('invoked');
  });

  it('should register TypeScript invocable script', async () => {
    const result = await evalInObsidian({
      callback({ app, pluginId }) {
        const tsCommand = Object.keys(app.commands.commands)
          .find((id) => id.startsWith(`${pluginId}:invoke-script-file-`) && id.includes('ts-invoke'));
        return { found: tsCommand !== undefined };
      },
      input: { pluginId: PLUGIN_ID },
      vaultPath: vaultPath()
    });

    expect(result.found).toBe(true);
  });

  it('should register and execute buildInvokeCommand pattern, passing the app to the builder', async () => {
    const result = await evalInObsidian({
      async callback({ app, fixtures, pluginId }) {
        const commandId = Object.keys(app.commands.commands)
          .find((id) => id.startsWith(`${pluginId}:invoke-script-file-`) && id.includes('cmd-invoke') && !id.includes('async-cmd-invoke'));

        if (!commandId) {
          return { appMatches: false, error: 'Command not found', executed: false };
        }

        app.commands.executeCommandById(commandId);
        const COMMAND_EXECUTION_DELAY_MS = 500;
        await sleep(COMMAND_EXECUTION_DELAY_MS);

        const isCommandInvoked = fixtures.commandInvoked === true;
        const isAppMatches = fixtures.commandInvokedAppMatches === true;
        return { appMatches: isAppMatches, executed: isCommandInvoked };
      },
      input: { pluginId: PLUGIN_ID },
      vaultPath: vaultPath()
    });

    expect(result.executed).toBe(true);
    expect(result.appMatches).toBe(true);
  });

  it('should await an async buildInvokeCommand and use the command it builds', async () => {
    const result = await evalInObsidian({
      async callback({ app, fixtures, pluginId }) {
        const commandId = Object.keys(app.commands.commands)
          .find((id) => id.startsWith(`${pluginId}:invoke-script-file-`) && id.includes('async-cmd-invoke'));

        if (!commandId) {
          return { error: 'Command not found', executed: false, name: '' };
        }

        const name = app.commands.commands[commandId]?.name ?? '';

        app.commands.executeCommandById(commandId);
        const COMMAND_EXECUTION_DELAY_MS = 500;
        await sleep(COMMAND_EXECUTION_DELAY_MS);

        const isExecuted = fixtures.asyncCommandInvoked === true;
        return { executed: isExecuted, name };
      },
      input: { pluginId: PLUGIN_ID },
      vaultPath: vaultPath()
    });

    expect(result.executed).toBe(true);
    expect(result.name).toContain('Async built for ');
  });

  it('should register a failing command for a script exporting the deprecated invokeCommand', async () => {
    const result = await evalInObsidian({
      async callback({ app, fixtures, pluginId }) {
        const commandId = Object.keys(app.commands.commands)
          .find((id) => id.startsWith(`${pluginId}:invoke-script-file-`) && id.includes('deprecated-invoke-command'));

        if (!commandId) {
          return { executed: false, found: false };
        }

        app.commands.executeCommandById(commandId);
        const COMMAND_EXECUTION_DELAY_MS = 500;
        await sleep(COMMAND_EXECUTION_DELAY_MS);

        const isExecuted = fixtures.deprecatedInvokeCommandInvoked === true;
        return { executed: isExecuted, found: true };
      },
      input: { pluginId: PLUGIN_ID },
      vaultPath: vaultPath()
    });

    // The command is still registered, but it only reports the deprecation instead of running the callback.
    expect(result.found).toBe(true);
    expect(result.executed).toBe(false);
  });

  it('should execute checkCallback invocable script', async () => {
    const result = await evalInObsidian({
      async callback({ app, fixtures, pluginId }) {
        const commandId = Object.keys(app.commands.commands)
          .find((id) => id.startsWith(`${pluginId}:invoke-script-file-`) && id.includes('check-callback'));

        if (!commandId) {
          return { error: 'Command not found', executed: false };
        }

        app.commands.executeCommandById(commandId);
        const COMMAND_EXECUTION_DELAY_MS = 500;
        await sleep(COMMAND_EXECUTION_DELAY_MS);

        const checkCallbackInvoked = fixtures.checkCallbackInvoked === true;
        return { executed: checkCallbackInvoked };
      },
      input: { pluginId: PLUGIN_ID },
      vaultPath: vaultPath()
    });

    expect(result.executed).toBe(true);
  });

  it('should execute editorCallback invocable script with editor context', async () => {
    await openScratchEditor();

    const result = await evalInObsidian({
      async callback({ app, fixtures, intervalMs, lib: { waitUntil }, pluginId, timeoutMs }) {
        const commandId = Object.keys(app.commands.commands)
          .find((id) => id.startsWith(`${pluginId}:invoke-script-file-`) && id.includes('editor-callback'));

        if (!commandId) {
          return { editorExists: false, error: 'Command not found', executed: false };
        }

        app.commands.executeCommandById(commandId);

        await waitUntil({
          intervalInMilliseconds: intervalMs,
          message: 'The editor command must execute its callback',
          predicate: (): boolean => fixtures.editorCallbackInvoked === true,
          timeoutInMilliseconds: timeoutMs
        });

        const isExecuted = fixtures.editorCallbackInvoked === true;
        const isEditorExists = fixtures.editorExists === true;
        return { editorExists: isEditorExists, executed: isExecuted };
      },
      input: { intervalMs: POLL_INTERVAL_MS, pluginId: PLUGIN_ID, timeoutMs: POLL_TIMEOUT_MS },
      vaultPath: vaultPath()
    });

    expect(result.executed).toBe(true);
    expect(result.editorExists).toBe(true);
  });

  it('should execute editorCheckCallback invocable script with condition check and editor', async () => {
    await openScratchEditor();

    const result = await evalInObsidian({
      async callback({ app, fixtures, intervalMs, lib: { waitUntil }, pluginId, timeoutMs }) {
        const commandId = Object.keys(app.commands.commands)
          .find((id) => id.startsWith(`${pluginId}:invoke-script-file-`) && id.includes('editor-check-callback'));

        if (!commandId) {
          return { editorHasEditor: false, error: 'Command not found', executed: false };
        }

        app.commands.executeCommandById(commandId);

        await waitUntil({
          intervalInMilliseconds: intervalMs,
          message: 'The editor command must execute its callback',
          predicate: (): boolean => fixtures.editorCheckCallbackInvoked === true,
          timeoutInMilliseconds: timeoutMs
        });

        const isExecuted = fixtures.editorCheckCallbackInvoked === true;
        const isEditorHasEditor = fixtures.editorCheckHasEditor === true;
        return { editorHasEditor: isEditorHasEditor, executed: isExecuted };
      },
      input: { intervalMs: POLL_INTERVAL_MS, pluginId: PLUGIN_ID, timeoutMs: POLL_TIMEOUT_MS },
      vaultPath: vaultPath()
    });

    expect(result.executed).toBe(true);
    expect(result.editorHasEditor).toBe(true);
  });

  it('should register command with hotkey and execute it', async () => {
    const result = await evalInObsidian({
      async callback({ app, fixtures, pluginId }) {
        const commandId = Object.keys(app.commands.commands)
          .find((id) => id.startsWith(`${pluginId}:invoke-script-file-`) && id.includes('hotkey-invoke'));

        if (!commandId) {
          return { error: 'Command not found', executed: false, hasHotkey: false };
        }

        const command = app.commands.commands[commandId];
        const hasHotkey = Array.isArray(command?.hotkeys) && command.hotkeys.length > 0;

        app.commands.executeCommandById(commandId);
        const COMMAND_EXECUTION_DELAY_MS = 500;
        await sleep(COMMAND_EXECUTION_DELAY_MS);

        const isExecuted = fixtures.hotkeyInvoked === true;
        return { executed: isExecuted, hasHotkey };
      },
      input: { pluginId: PLUGIN_ID },
      vaultPath: vaultPath()
    });

    expect(result.hasHotkey).toBe(true);
    expect(result.executed).toBe(true);
  });
});
