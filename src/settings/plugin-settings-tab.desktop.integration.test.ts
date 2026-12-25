import { evalInObsidian } from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  describe,
  expect,
  it
} from 'vitest';

const PLUGIN_ID = 'fix-require-modules';
const PLUGIN_NAME = 'CodeScript Toolkit';
const POLL_INTERVAL_IN_MILLISECONDS = 50;
const POLL_TIMEOUT_IN_MILLISECONDS = 10_000;

describe('Plugin settings tab', () => {
  // The hotkeys tab is Obsidian's internal API, which a unit test can only mock, so a method Obsidian removed went unnoticed until the real button was clicked.
  it('should list only the commands of the plugin when the hotkeys are configured', async () => {
    const result = await evalInObsidian({
      async callback({ app, intervalInMilliseconds, lib: { waitUntil }, pluginId, pluginName, timeoutInMilliseconds }) {
        app.setting.open();

        try {
          const pluginTab = app.setting.openTabById(pluginId);

          await waitUntil({
            intervalInMilliseconds,
            predicate: (): boolean => findConfigureButton() !== null,
            timeoutInMilliseconds
          });
          findConfigureButton()?.click();

          const hotkeysTab = app.setting.activeTab;
          await waitUntil({
            intervalInMilliseconds,
            predicate: (): boolean => {
              const commandNames = getCommandNames();
              return commandNames.length > 0 && commandNames.every((commandName) => commandName.startsWith(`${pluginName}:`));
            },
            timeoutInMilliseconds
          });

          return { activeTabId: hotkeysTab?.id, commandNames: getCommandNames() };

          function findConfigureButton(): HTMLButtonElement | null {
            const buttonEls = [...pluginTab.containerEl.querySelectorAll<HTMLButtonElement>(':scope button')];
            return buttonEls.find((buttonEl) => buttonEl.textContent === 'Configure') ?? null;
          }

          function getCommandNames(): string[] {
            const nameEls = hotkeysTab?.containerEl.querySelectorAll(':scope .setting-item:has(.setting-command-hotkeys) .setting-item-name') ?? [];
            return [...nameEls].map((nameEl) => nameEl.textContent);
          }
        } finally {
          app.setting.close();
        }
      },
      input: {
        intervalInMilliseconds: POLL_INTERVAL_IN_MILLISECONDS,
        pluginId: PLUGIN_ID,
        pluginName: PLUGIN_NAME,
        timeoutInMilliseconds: POLL_TIMEOUT_IN_MILLISECONDS
      },
      vaultPath: getTemporaryVault().path
    });

    expect(result.activeTabId).toBe('hotkeys');
    expect(result.commandNames.length).toBeGreaterThan(0);
  });
});
