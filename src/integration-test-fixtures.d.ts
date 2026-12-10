/**
 * @file
 *
 * Types the keys the desktop integration tests, and the vault scripts they run, keep in the harness fixture record
 * (`window.__obsidianIntegrationTesting.fixtures`). The harness empties the record after every test.
 */

export {};

/* eslint-disable typescript-dev-toolkit/readonly-interface-members -- The tests and the vault scripts they run write these keys: the record is mutable by design. */
declare module 'obsidian-integration-testing' {
  interface IntegrationTestingFixtures {
    asyncCommandInvoked?: boolean;
    autoRunResult?: string;
    checkCallbackInvoked?: boolean;
    commandInvoked?: boolean;
    commandInvokedAppMatches?: boolean;
    deprecatedInvokeCommandInvoked?: boolean;
    dirtyEditorRenderCount?: number;
    editorCallbackInvoked?: boolean;
    editorCheckCallbackInvoked?: boolean;
    editorCheckHasEditor?: boolean;
    editorExists?: boolean;
    hotkeyInvoked?: boolean;
    importResult?: string;
    invocableResult?: string;
    issue56Result?: string;
    pluginReloadResult?: string;
    protocolCodeResult?: string;
    protocolInvoked?: string;
    protocolStaleInvoked?: string;
    rawResult?: string;
    removeAfterSuccess?: boolean;
    scratchInvoked?: string;
    startupApp?: string;
    startupCleaned?: boolean;
    startupInvoked?: boolean;
    startupShouldExecuteOnLoadApp?: string;
    temporaryPluginLoaded?: boolean;
  }
}
/* eslint-enable typescript-dev-toolkit/readonly-interface-members -- The mutable fixture keys end here. */
