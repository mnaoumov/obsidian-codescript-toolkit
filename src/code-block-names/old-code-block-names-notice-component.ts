import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type { App } from 'obsidian';

import { LayoutReadyComponent } from '@mnaoumov/obsidian-lib/components/layout-ready-component';
import {
  asCodeBlock,
  createFragmentWithCodeBlocks
} from '@mnaoumov/obsidian-lib/html-element';

import type { PluginSettingsComponent } from '../settings/plugin-settings-component.ts';
import type { OldCodeBlockNamesReplacer } from './old-code-block-names-replacer.ts';

import {
  OLD_CODE_BUTTON_BLOCK_LANGUAGE,
  OLD_CODE_SCRIPT_BLOCK_LANGUAGE
} from './code-block-languages.ts';
import { OldCodeBlockNamesNoticeState } from './old-code-block-names-notice-state.ts';
import { formatFileCount } from './old-code-block-names-replacer.ts';

interface OldCodeBlockNamesNoticeComponentConstructorParams {
  readonly app: App;
  readonly oldCodeBlockNamesReplacer: OldCodeBlockNamesReplacer;
  readonly pluginNoticeComponent: PluginNoticeComponent;
  readonly pluginSettingsComponent: PluginSettingsComponent;
}

/**
 * Looks for old code block names once the layout is ready, and offers to replace them.
 *
 * It looks at each start until none is left or the user asks not to be told again.
 */
export class OldCodeBlockNamesNoticeComponent extends LayoutReadyComponent {
  private readonly oldCodeBlockNamesReplacer: OldCodeBlockNamesReplacer;
  private readonly pluginNoticeComponent: PluginNoticeComponent;
  private readonly pluginSettingsComponent: PluginSettingsComponent;

  public constructor(params: OldCodeBlockNamesNoticeComponentConstructorParams) {
    super(params.app);
    this.oldCodeBlockNamesReplacer = params.oldCodeBlockNamesReplacer;
    this.pluginNoticeComponent = params.pluginNoticeComponent;
    this.pluginSettingsComponent = params.pluginSettingsComponent;
  }

  protected override async onLayoutReady(): Promise<void> {
    if (this.pluginSettingsComponent.settings.oldCodeBlockNamesNoticeState !== OldCodeBlockNamesNoticeState.Pending) {
      return;
    }

    const oldNamesFiles = await this.oldCodeBlockNamesReplacer.findFiles(false);
    if (!this._loaded) {
      return;
    }

    if (oldNamesFiles.length === 0) {
      await this.oldCodeBlockNamesReplacer.setNoticeState(OldCodeBlockNamesNoticeState.Done);
      return;
    }

    this.pluginNoticeComponent.showNotice(
      createFragmentWithCodeBlocks(
        `The code blocks ${asCodeBlock(OLD_CODE_BUTTON_BLOCK_LANGUAGE)} and ${asCodeBlock(OLD_CODE_SCRIPT_BLOCK_LANGUAGE)} have new names. The old names still work, but the next major version drops them. ${formatFileCount(oldNamesFiles.length)} in this vault still ${oldNamesFiles.length === 1 ? 'uses' : 'use'} them.`
      ),
      {
        buttons: [
          {
            isCta: true,
            onClick: (): Promise<void> => this.oldCodeBlockNamesReplacer.replace(),
            text: 'Replace...'
          },
          {
            onClick: (): void => {
              // The next start asks again.
            },
            text: 'Later'
          },
          {
            onClick: (): Promise<void> => this.oldCodeBlockNamesReplacer.setNoticeState(OldCodeBlockNamesNoticeState.Dismissed),
            text: 'Don\'t ask again'
          }
        ],
        shouldHideOnClick: false
      }
    );
  }
}
