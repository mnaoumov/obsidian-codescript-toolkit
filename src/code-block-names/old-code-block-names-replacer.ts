import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type { ResourceLockComponent } from '@mnaoumov/obsidian-lib/resource-lock';
import type {
  App,
  TFile
} from 'obsidian';

import {
  asCodeBlock,
  createFragmentWithCodeBlocks
} from '@mnaoumov/obsidian-lib/html-element';
import { loop } from '@mnaoumov/obsidian-lib/loop';
import { confirm } from '@mnaoumov/obsidian-lib/modals/confirm';
import { process } from '@mnaoumov/obsidian-lib/vault';
import { printError } from '@mnaoumov/typescript-lib/error';

import type { PluginSettingsComponent } from '../settings/plugin-settings-component.ts';
import type { ReplaceOldCodeBlockNamesResult } from './old-code-block-names.ts';

import {
  CODE_BUTTON_BLOCK_LANGUAGE,
  CODE_SCRIPT_BLOCK_LANGUAGE,
  OLD_CODE_BUTTON_BLOCK_LANGUAGE,
  OLD_CODE_SCRIPT_BLOCK_LANGUAGE
} from './code-block-languages.ts';
import { OldCodeBlockNamesNoticeState } from './old-code-block-names-notice-state.ts';
import {
  replaceOldCodeBlockNames,
  replaceOldCodeBlockNamesInCanvas
} from './old-code-block-names.ts';

const CANVAS_EXTENSION = 'canvas';
const MARKDOWN_EXTENSION = 'md';

interface OldCodeBlockNamesFile {
  readonly exampleCount: number;
  readonly file: TFile;
  readonly oldNameCount: number;
}

interface OldCodeBlockNamesReplacerConstructorParams {
  readonly app: App;
  readonly pluginNoticeComponent: PluginNoticeComponent;
  readonly pluginSettingsComponent: PluginSettingsComponent;
  readonly resourceLockComponent: null | ResourceLockComponent;
}

/**
 * Replaces the old names `code-button` and `code-script` in the notes and the canvas text cards of the vault.
 */
export class OldCodeBlockNamesReplacer {
  private readonly app: App;
  private isReplacing = false;
  private readonly pluginNoticeComponent: PluginNoticeComponent;
  private readonly pluginSettingsComponent: PluginSettingsComponent;
  private readonly resourceLockComponent: null | ResourceLockComponent;

  public constructor(params: OldCodeBlockNamesReplacerConstructorParams) {
    this.app = params.app;
    this.pluginNoticeComponent = params.pluginNoticeComponent;
    this.pluginSettingsComponent = params.pluginSettingsComponent;
    this.resourceLockComponent = params.resourceLockComponent;
  }

  /**
   * Finds the notes and the canvases that have blocks with an old name.
   *
   * @param shouldShowProgress - Whether to show a progress notice when it takes long.
   * @returns The files, sorted by path.
   */
  public async findFiles(shouldShowProgress: boolean): Promise<OldCodeBlockNamesFile[]> {
    const oldNamesFiles: OldCodeBlockNamesFile[] = [];

    await loop({
      buildNoticeMessage: ({ item, iterationString }) => `Looking for old code block names ${iterationString} - ${item.path}`,
      items: this.app.vault.getFiles().filter((file) => file.extension === MARKDOWN_EXTENSION || file.extension === CANVAS_EXTENSION),
      pluginNoticeComponent: shouldShowProgress ? this.pluginNoticeComponent : null,
      processItem: async (file) => {
        let content: string;
        try {
          content = await this.app.vault.cachedRead(file);
        } catch (error) {
          // One unreadable file must not hide the old names in the others.
          printError(new Error(`Could not read ${file.path}`, { cause: error }));
          return;
        }

        const { exampleCount, replacedCount } = replaceInFileContent(file, content);
        if (replacedCount > 0) {
          oldNamesFiles.push({ exampleCount, file, oldNameCount: replacedCount });
        }
      },
      progressBarTitle: 'Looking for old code block names...'
    });

    return oldNamesFiles.sort((a, b) => a.file.path.localeCompare(b.file.path));
  }

  /**
   * Shows the notes that have blocks with an old name and, once the user agrees, replaces the names.
   */
  public async replace(): Promise<void> {
    if (this.isReplacing) {
      return;
    }

    this.isReplacing = true;
    try {
      await this.replaceImpl();
    } finally {
      this.isReplacing = false;
    }
  }

  /**
   * Remembers whether to look for old names at the next start.
   *
   * @param state - The new state.
   */
  public async setNoticeState(state: OldCodeBlockNamesNoticeState): Promise<void> {
    if (this.pluginSettingsComponent.settings.oldCodeBlockNamesNoticeState === state) {
      return;
    }

    await this.pluginSettingsComponent.editAndSave((settings) => {
      settings.oldCodeBlockNamesNoticeState = state;
    });
  }

  private async markDone(): Promise<void> {
    if (this.pluginSettingsComponent.settings.oldCodeBlockNamesNoticeState === OldCodeBlockNamesNoticeState.Pending) {
      await this.setNoticeState(OldCodeBlockNamesNoticeState.Done);
    }
  }

  private async replaceImpl(): Promise<void> {
    const oldNamesFiles = await this.findFiles(true);
    if (oldNamesFiles.length === 0) {
      this.pluginNoticeComponent.showNotice('No old code block names found.');
      await this.markDone();
      return;
    }

    const isConfirmed = await confirm({
      app: this.app,
      message: createConfirmMessage(oldNamesFiles),
      okButtonText: 'Replace',
      title: 'Replace old code block names'
    });
    if (!isConfirmed) {
      return;
    }

    const failedPaths: string[] = [];
    let changedFileCount = 0;

    await loop({
      buildNoticeMessage: ({ item, iterationString }) => `Replacing old code block names ${iterationString} - ${item.file.path}`,
      items: oldNamesFiles,
      pluginNoticeComponent: this.pluginNoticeComponent,
      processItem: async ({ file }) => {
        try {
          await process({
            app: this.app,
            newContentProvider: ({ content }) => replaceInFileContent(file, content).content,
            pathOrFile: file,
            pluginNoticeComponent: this.pluginNoticeComponent,
            resourceLockComponent: this.resourceLockComponent
          });
          changedFileCount++;
        } catch (error) {
          printError(new Error(`Could not replace the old code block names in ${file.path}`, { cause: error }));
          failedPaths.push(file.path);
        }
      },
      progressBarTitle: 'Replacing old code block names...'
    });

    if (failedPaths.length > 0) {
      this.pluginNoticeComponent.showNotice(
        `Replaced the old code block names in ${formatFileCount(changedFileCount)}. Could not change ${failedPaths.join(', ')}. See console for details.`,
        { shouldAutoHide: false }
      );
      return;
    }

    this.pluginNoticeComponent.showNotice(`Replaced the old code block names in ${formatFileCount(changedFileCount)}.`);
    await this.markDone();
  }
}

/**
 * Formats a number of files for a message.
 *
 * @param count - The number of files.
 * @returns The text.
 */
export function formatFileCount(count: number): string {
  return count === 1 ? '1 file' : `${String(count)} files`;
}

function createConfirmMessage(oldNamesFiles: OldCodeBlockNamesFile[]): DocumentFragment {
  return createFragment((f) => {
    f.createDiv().append(createFragmentWithCodeBlocks(
      `${asCodeBlock(OLD_CODE_BUTTON_BLOCK_LANGUAGE)} becomes ${asCodeBlock(CODE_BUTTON_BLOCK_LANGUAGE)} and ${asCodeBlock(OLD_CODE_SCRIPT_BLOCK_LANGUAGE)} becomes ${asCodeBlock(CODE_SCRIPT_BLOCK_LANGUAGE)} in ${formatFileCount(oldNamesFiles.length)}. Nothing else in them changes.`
    ));
    f.createEl('br');
    f.createDiv({ text: 'If this vault syncs to other devices, update the plugin there first. An older version does not know the new names.' });

    f.createEl('ul', { cls: 'fix-require-modules old-code-block-names-file-list' }, (ul) => {
      for (const { exampleCount, file, oldNameCount } of oldNamesFiles) {
        const examples = exampleCount > 0 ? `; ${String(exampleCount)} in examples, left as is` : '';
        ul.createEl('li', { text: `${file.path} (${String(oldNameCount)}${examples})` });
      }
    });
  });
}

function replaceInFileContent(file: TFile, content: string): ReplaceOldCodeBlockNamesResult {
  return file.extension === CANVAS_EXTENSION ? replaceOldCodeBlockNamesInCanvas(content) : replaceOldCodeBlockNames(content);
}
