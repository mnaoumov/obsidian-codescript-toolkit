import type { PopulateFilesParams } from 'obsidian-integration-testing';

import { createSetup } from 'obsidian-integration-testing/vitest-global-setup-plugin';

import { readDemoVaultTree } from './helpers/read-demo-vault-tree.ts';

const DATA_JSON_INDENT = 2;

// Mirrors the demo-vault-helper's CST configuration (src/obsidian/demo-vault-helper.ts in that
// plugin). Written before Obsidian opens so CST loads with the right modulesRoot — otherwise every
// root-relative `/foo.js` require in the notes resolves to the vault root and fails.
// Keep in sync with that helper: these are two copies of one contract, and only this one is
// exercised here, so a change made only there would go unnoticed until a real demo vault is opened.
const CODE_SCRIPT_TOOLKIT_DATA_JSON_PATH = '.obsidian/plugins/fix-require-modules/data.json';
const CODE_SCRIPT_TOOLKIT_SETTINGS = {
  // Every demo vault opts into the source panel globally, so no note carries a per-block
  // `sourceVisibility` — which is the whole point of the setting (23 vaults, zero note edits).
  defaultCodeButtonConfig: '---\nsourceVisibility: collapsed\n---',
  invocableScriptsFolder: 'Invocables',
  modulesRoot: '_assets/CodeScriptToolkit',
  // The notes still use the old block names, so a real start would show the notice about them over every note.
  oldCodeBlockNamesNoticeState: 'Dismissed',
  shouldHandleProtocolUrls: true,
  startupScriptPath: 'startup.ts'
};

function populate(): PopulateFilesParams {
  const tree = readDemoVaultTree();
  tree[CODE_SCRIPT_TOOLKIT_DATA_JSON_PATH] = `${JSON.stringify(CODE_SCRIPT_TOOLKIT_SETTINGS, null, DATA_JSON_INDENT)}\n`;
  return tree;
}

// Pre-populates the whole `demo-vault/` tree (plus CST config) before Obsidian opens, so its startup
// scan indexes every note and CST is configured on first load. Used by `integration-tests:demo-vault`.
const { setup, teardown } = createSetup({ populate });

export {
  setup,
  teardown
};
