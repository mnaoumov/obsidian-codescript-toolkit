import { join } from '@mnaoumov/typescript-lib/path';

import { OldCodeBlockNamesNoticeState } from '../code-block-names/old-code-block-names-notice-state.ts';

export class PluginSettings {
  public defaultCodeButtonConfig = '';
  public invocableScriptsFolder = '';
  // eslint-disable-next-line no-magic-numbers -- Magic numbers are OK in settings.
  public mobileChangesCheckingIntervalInSeconds = 30;
  public modulesRoot = '';
  public oldCodeBlockNamesNoticeState = OldCodeBlockNamesNoticeState.Pending;
  public scratchScriptPath = 'Scratch script.md';
  public shouldHandleProtocolUrls = false;
  // eslint-disable-next-line unicorn/name-replacements -- The `temp` in this plugin's temp-plugin API is documented public surface (demo-vault/07 Code buttons in depth/45 Code button context.md) that user scripts call by name, so it is vocabulary rather than an abbreviation.
  public shouldShowTempPluginLoadUnloadNotices = true;
  public shouldUseSyncFallback = false;
  public startupScriptPath = '';

  public getInvocableScriptsFolder(): string {
    return this.getPathRelativeToModulesRoot(this.invocableScriptsFolder);
  }

  public getScratchScriptPath(): string {
    return this.getPathRelativeToModulesRoot(this.scratchScriptPath);
  }

  public getStartupScriptPath(): string {
    return this.getPathRelativeToModulesRoot(this.startupScriptPath);
  }

  private getPathRelativeToModulesRoot(path: string): string {
    if (!path) {
      return '';
    }

    return this.modulesRoot ? join(this.modulesRoot, path) : path;
  }
}
