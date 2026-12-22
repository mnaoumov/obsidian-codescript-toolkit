import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type { App } from 'obsidian';
import type { Promisable } from 'type-fest';

import { registerAsyncEvent } from '@mnaoumov/obsidian-lib/components/async-events-component';
import { ComponentEx } from '@mnaoumov/obsidian-lib/components/component-ex';
import { isFileSystemTimeoutError } from '@mnaoumov/obsidian-lib/file-system-timeout';
import { invokeAsyncSafely } from '@mnaoumov/typescript-lib/async';

import type { PluginSettingsComponent } from '../settings/plugin-settings-component.ts';
import type { ScriptManager } from '../vault-scripts/script.ts';

/**
 * How long after the vault was too busy to read the scripts folder, the folder is read again.
 */
export const TIMED_OUT_REGISTRATION_DELAY_IN_MILLISECONDS = 60_000;

export interface ScriptFolderWatcherComponentBaseConstructorParams {
  readonly app: App;
  readonly pluginNoticeComponent: PluginNoticeComponent;
  readonly pluginSettingsComponent: PluginSettingsComponent;
  readonly scriptManager: ScriptManager;
}

export abstract class ScriptFolderWatcherComponentBase extends ComponentEx {
  protected readonly app: App;
  protected readonly pluginNoticeComponent: PluginNoticeComponent;
  protected readonly pluginSettingsComponent: PluginSettingsComponent;
  private retryTimeoutId: null | number = null;
  private readonly scriptManager: ScriptManager;
  private wasRegisteredInPlugin = false;

  public constructor(params: ScriptFolderWatcherComponentBaseConstructorParams) {
    super();
    this.app = params.app;
    this.pluginNoticeComponent = params.pluginNoticeComponent;
    this.pluginSettingsComponent = params.pluginSettingsComponent;
    this.scriptManager = params.scriptManager;
  }

  public override async onloadAsync(): Promise<void> {
    this.register(this.cancelRetry.bind(this));
    registerAsyncEvent(this, this.pluginSettingsComponent.on('loadSettings', this.applyNewSettings.bind(this)));
    registerAsyncEvent(this, this.pluginSettingsComponent.on('saveSettings', this.applyNewSettings.bind(this)));
    await this.applyNewSettings();
  }

  protected abstract startWatcher(onChange: () => Promise<void>): Promisable<boolean>;

  protected abstract stopWatcher(): void;

  private async applyNewSettings(): Promise<void> {
    this.cancelRetry();
    // A vault too busy to read the folder must neither fail the plugin's load nor leave the scripts unregistered.
    await this.runOrRetryLater(async () => {
      await this.register2(() => this.runOrRetryLater(() => this.scriptManager.registerInvocableScripts()));
    });
  }

  private cancelRetry(): void {
    if (this.retryTimeoutId === null) {
      return;
    }
    window.clearTimeout(this.retryTimeoutId);
    this.retryTimeoutId = null;
  }

  private async register2(onChange: () => Promise<void>): Promise<void> {
    if (!this.wasRegisteredInPlugin) {
      this.register(this.stopWatcher.bind(this));
      this.wasRegisteredInPlugin = true;
    }

    this.stopWatcher();
    if (await this.startWatcher(onChange)) {
      await onChange();
    }

    this.register(this.stopWatcher.bind(this));
  }

  private async runOrRetryLater(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (error) {
      if (!isFileSystemTimeoutError(error)) {
        throw error;
      }
      if (this.isUnloaded()) {
        return;
      }
      this.retryTimeoutId ??= window.setTimeout(() => {
        this.retryTimeoutId = null;
        invokeAsyncSafely(() => this.applyNewSettings());
      }, TIMED_OUT_REGISTRATION_DELAY_IN_MILLISECONDS);
    }
  }
}
