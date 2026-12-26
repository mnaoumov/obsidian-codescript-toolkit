import type { ConsoleDebugComponent } from '@mnaoumov/obsidian-lib/components/console-debug-component';
import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type { App } from 'obsidian';
import type { Promisable } from 'type-fest';

import { retryOnFileSystemTimeout } from '@mnaoumov/obsidian-lib/file-system-timeout';
import { selectItem } from '@mnaoumov/obsidian-lib/modals/select-item';
import { invokeAsyncSafely } from '@mnaoumov/typescript-lib/async';
import {
  noop,
  noopAsync
} from '@mnaoumov/typescript-lib/function';
import {
  basename,
  join
} from '@mnaoumov/typescript-lib/path';

import type { PluginSettingsComponent } from '../settings/plugin-settings-component.ts';
import type { InvocableScriptsFolderTrust } from './invocable-scripts-folder-trust.ts';

import { getCodeScriptToolkitNoteSettings } from './code-script-toolkit-note-settings.ts';
import { ScriptRegistryComponent } from './script-registry.ts';

export interface Script {
  readonly invoke: (app: App) => Promisable<void>;
}

const extensions = ['.js', '.cjs', '.mjs', '.ts', '.cts', '.mts'];

interface GetAllScriptPathsParams {
  readonly app: App;
  readonly folder: string;
  readonly pluginName: string;
  readonly scriptsFolder: string;
}

interface ScriptManagerConstructorParams {
  readonly app: App;
  readonly consoleDebugComponent: ConsoleDebugComponent;
  readonly invocableScriptsFolderTrust: InvocableScriptsFolderTrust;
  readonly pluginName: string;
  readonly pluginNoticeComponent: PluginNoticeComponent;
  readonly pluginSettingsComponent: PluginSettingsComponent;
  readonly scriptRegistry: ScriptRegistryComponent;
}

export class ScriptManager {
  private readonly app: App;
  private readonly consoleDebugComponent: ConsoleDebugComponent;
  private readonly invocableScriptsFolderTrust: InvocableScriptsFolderTrust;
  private readonly pluginName: string;
  private readonly pluginNoticeComponent: PluginNoticeComponent;
  private readonly pluginSettingsComponent: PluginSettingsComponent;
  /**
   * The registration queued behind the one running, if any. Every request that arrives while it waits joins it.
   */
  private queuedRegistration: null | Promise<void> = null;
  /**
   * Settles when the last started or queued registration ends.
   */
  private registrationTail: Promise<void> = noopAsync();
  private readonly scriptRegistry: ScriptRegistryComponent;

  public constructor(params: ScriptManagerConstructorParams) {
    this.app = params.app;
    this.consoleDebugComponent = params.consoleDebugComponent;
    this.invocableScriptsFolderTrust = params.invocableScriptsFolderTrust;
    this.pluginName = params.pluginName;
    this.pluginNoticeComponent = params.pluginNoticeComponent;
    this.pluginSettingsComponent = params.pluginSettingsComponent;
    this.scriptRegistry = params.scriptRegistry;
  }

  /**
   * Registers the invocable scripts, one registration at a time.
   *
   * A request made while a registration runs queues one more, which starts when the running one ends, so it sees the latest settings and files. Requests made while that one is still queued share it.
   * Two registrations running at once would unregister each other's commands and load the same scripts concurrently.
   *
   * @returns A promise that settles when a registration that started after this call ends.
   */
  public async registerInvocableScripts(): Promise<void> {
    if (this.queuedRegistration) {
      return this.queuedRegistration;
    }

    const registration = this.registrationTail.then(async () => {
      this.queuedRegistration = null;
      await this.registerInvocableScriptsImpl();
    });
    this.queuedRegistration = registration;
    this.registrationTail = registration.catch(noop);
    return registration;
  }

  public async selectAndInvokeScript(): Promise<void> {
    const invocableScriptsFolder = this.pluginSettingsComponent.settings.getInvocableScriptsFolder();
    let scriptPaths: string[];

    if (!invocableScriptsFolder) {
      scriptPaths = ['Error: No Invocable scripts folder specified in the settings'];
    } else if (await this.app.vault.adapter.exists(invocableScriptsFolder)) {
      scriptPaths = await getAllScriptPaths({ app: this.app, folder: '', pluginName: this.pluginName, scriptsFolder: invocableScriptsFolder });
    } else {
      scriptPaths = [`Error: Invocable scripts folder not found: ${invocableScriptsFolder}`];
    }

    const scriptPath = await selectItem({
      app: this.app,
      items: scriptPaths,
      itemTextFunction: (script) => script,
      placeholder: 'Choose a script to invoke'
    });

    if (scriptPath === null) {
      this.consoleDebugComponent.consoleDebug('No script selected');
      return;
    }

    if (scriptPath.startsWith('Error:')) {
      return;
    }

    // The listing above runs no code, but invoking does. Asking here, rather than refusing, is what lets a user who
    // declined the automatic prompt still run a script by choosing it.
    if (!this.invocableScriptsFolderTrust.isTrusted()) {
      if (!await this.invocableScriptsFolderTrust.promptForTrust()) {
        return;
      }

      await this.registerInvocableScripts();
    }

    await this.scriptRegistry.invokeScriptPath(scriptPath);
  }

  private async registerInvocableScriptsImpl(): Promise<void> {
    this.scriptRegistry.unregisterInvocableCommands();

    const invocableScriptsFolder = this.pluginSettingsComponent.settings.getInvocableScriptsFolder();

    if (!invocableScriptsFolder) {
      return;
    }

    const isFolderPresent = await retryOnFileSystemTimeout({
      operationFunction: () => this.app.vault.adapter.exists(invocableScriptsFolder),
      operationName: `Look for ${invocableScriptsFolder}`
    });
    if (!isFolderPresent) {
      const message = `Invocable scripts folder not found: ${invocableScriptsFolder}`;
      this.pluginNoticeComponent.showNotice(message);
      console.error(message);
      return;
    }

    // Registering a script evaluates it, so an untrusted folder is not even listed: a file synced into it must not run
    // before the user has agreed to run that folder's code on this device.
    if (!this.invocableScriptsFolderTrust.isTrusted()) {
      this.consoleDebugComponent.consoleDebug(`Invocable scripts folder is not trusted on this device: ${invocableScriptsFolder}`);
      if (this.invocableScriptsFolderTrust.shouldPromptAutomatically()) {
        // Not awaited: this runs while the plugin loads, which must not wait for the user to answer. The registration it
        // requests queues behind this one.
        invokeAsyncSafely(async () => {
          if (await this.invocableScriptsFolderTrust.promptForTrust()) {
            await this.registerInvocableScripts();
          }
        });
      }
      return;
    }

    const scriptPaths = await getAllScriptPaths({ app: this.app, folder: '', pluginName: this.pluginName, scriptsFolder: invocableScriptsFolder });

    for (const scriptPath of scriptPaths) {
      await this.scriptRegistry.registerScript(scriptPath);
    }
  }
}

async function getAllScriptPaths(params: GetAllScriptPathsParams): Promise<string[]> {
  const { app, folder, pluginName, scriptsFolder } = params;
  const adapter = app.vault.adapter;
  const files: string[] = [];
  const folderPath = join(scriptsFolder, folder);
  const listedFiles = await retryOnFileSystemTimeout({
    operationFunction: () => adapter.list(folderPath),
    operationName: `List ${folderPath}`
  });
  for (const fileName of getSortedBaseNames(listedFiles.files)) {
    const path = join(scriptsFolder, folder, fileName);
    const lowerCasedFileName = fileName.toLowerCase();
    if (await isInvocableMarkdownFile(app, path, pluginName) || extensions.some((extension) => lowerCasedFileName.endsWith(extension))) {
      files.push(join(folder, fileName));
    }
  }
  for (const folderName of getSortedBaseNames(listedFiles.folders)) {
    const subFiles = await getAllScriptPaths({ app, folder: join(folder, folderName), pluginName, scriptsFolder });
    files.push(...subFiles);
  }

  return files;
}

function getSortedBaseNames(fullNames: string[]): string[] {
  return fullNames.map((file) => basename(file)).sort((a, b) => a.localeCompare(b));
}

async function isInvocableMarkdownFile(app: App, path: string, pluginName: string): Promise<boolean> {
  const noteSettings = await getCodeScriptToolkitNoteSettings(app, path, pluginName);
  return noteSettings.isInvocable;
}
