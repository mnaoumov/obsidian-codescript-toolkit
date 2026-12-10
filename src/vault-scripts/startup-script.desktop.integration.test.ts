import dedent from 'dedent';
import { evalInObsidian } from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

import { TRUSTED_STARTUP_SCRIPTS_KEY } from './trusted-startup-scripts-key.ts';

const MODULES_ROOT = '_int-test-startup';
const STARTUP_SCRIPT = 'startup.js';
const PLUGIN_ID = 'fix-require-modules';

beforeAll(async () => {
  const vault = getTemporaryVault();

  vault.populate({
    [`.obsidian/plugins/${PLUGIN_ID}/data.json`]: JSON.stringify({
      defaultCodeButtonConfig: '',
      invocableScriptsFolder: '',
      mobileChangesCheckingIntervalInSeconds: 30,
      modulesRoot: MODULES_ROOT,
      shouldHandleProtocolUrls: false,
      shouldUseSyncFallback: false,
      startupScriptPath: STARTUP_SCRIPT
    }),
    [`${MODULES_ROOT}/${STARTUP_SCRIPT}`]: dedent`
      exports.shouldExecuteOnLoad = (app) => { window.__obsidianIntegrationTesting.fixtures.startupShouldExecuteOnLoadApp = typeof app; return true; };
      exports.invoke = (app) => { window.__obsidianIntegrationTesting.fixtures.startupInvoked = true; window.__obsidianIntegrationTesting.fixtures.startupApp = typeof app; };
      exports.cleanup = () => { window.__obsidianIntegrationTesting.fixtures.startupCleaned = true; };
    `
  });

  await evalInObsidian({
    async callback({ app, pluginId, trustedPath, trustKey }) {
      // An untrusted startup script is neither loaded nor run, so trust it on this device before the plugin loads.
      app.saveLocalStorage(trustKey, [trustedPath]);

      await app.plugins.disablePlugin(pluginId);
      await app.plugins.enablePlugin(pluginId);

      const STARTUP_DELAY_MS = 3000;
      await sleep(STARTUP_DELAY_MS);
    },
    input: {
      pluginId: PLUGIN_ID,
      trustedPath: `${MODULES_ROOT}/${STARTUP_SCRIPT}`,
      trustKey: TRUSTED_STARTUP_SCRIPTS_KEY
    },
    vaultPath: vault.path
  });
}, 30_000);

function vaultPath(): string {
  return getTemporaryVault().path;
}

describe('StartupScript integration', () => {
  // The startup script ran in beforeAll, and the harness empties the fixture record after every test, so one test reads everything that load wrote.
  it('should read shouldExecuteOnLoad and run startup script invoke on plugin load', async () => {
    const result = await evalInObsidian({
      callback({ fixtures }) {
        return {
          appType: fixtures.startupApp,
          invoked: fixtures.startupInvoked,
          shouldExecuteOnLoadAppType: fixtures.startupShouldExecuteOnLoadApp
        };
      },
      vaultPath: vaultPath()
    });

    expect(result.shouldExecuteOnLoadAppType).toBe('object');
    expect(result.invoked).toBe(true);
    expect(result.appType).toBe('object');
  });

  it('should run cleanup on reload', async () => {
    const result = await evalInObsidian({
      async callback({ app, fixtures, pluginId }) {
        app.commands.executeCommandById(`${pluginId}:reload-startup-script`);

        const RELOAD_DELAY_MS = 2000;
        await sleep(RELOAD_DELAY_MS);

        return {
          cleaned: fixtures.startupCleaned,
          reInvoked: fixtures.startupInvoked
        };
      },
      input: { pluginId: PLUGIN_ID },
      vaultPath: vaultPath()
    });

    expect(result.cleaned).toBe(true);
    expect(result.reInvoked).toBe(true);
  });
});
