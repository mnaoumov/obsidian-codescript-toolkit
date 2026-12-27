import type { CodeBlockMarkdownInformation } from '@mnaoumov/obsidian-lib/code-block-markdown-information';
import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type { MarkdownCodeBlockProcessorRegistrar } from '@mnaoumov/obsidian-lib/markdown-code-block-processor-registrar';
import type { ResourceLockComponent } from '@mnaoumov/obsidian-lib/resource-lock';
import type {
  App,
  Editor,
  MarkdownPostProcessorContext,
  TFile
} from 'obsidian';
import type { Promisable } from 'type-fest';

import { ComponentEx } from '@mnaoumov/obsidian-lib/components/component-ex';
import { getFile } from '@mnaoumov/obsidian-lib/file-system';
import { appendCodeBlock } from '@mnaoumov/obsidian-lib/html-element';
import {
  getCodeBlockMarkdownInfo,
  replaceCodeBlock
} from '@mnaoumov/obsidian-lib/markdown-code-block-processor';
import { getOsAndObsidianUnsafePathCharsRegExp } from '@mnaoumov/obsidian-lib/validation';
import { convertAsyncToSync } from '@mnaoumov/typescript-lib/async';
import { printError } from '@mnaoumov/typescript-lib/error';
import {
  normalizeOptionalProperties,
  removeUndefinedProperties
} from '@mnaoumov/typescript-lib/object-utils';
import {
  basename,
  dirname
} from '@mnaoumov/typescript-lib/path';
import { indent } from '@mnaoumov/typescript-lib/string';
import { ValueWrapper } from '@mnaoumov/typescript-lib/value-wrapper';
import { getDataAdapterEx } from '@obsidian-typings/obsidian-public-latest/implementations';
import {
  getFrontMatterInfo,
  MarkdownRenderer,
  MarkdownView,
  Menu,
  parseYaml,
  setIcon,
  stringifyYaml
} from 'obsidian';

import type { OldCodeBlockNamesReplacer } from '../code-block-names/old-code-block-names-replacer.ts';
import type { RequireHandlerFactoryComponent } from '../require-handlers/require-handler-factory.ts';
import type { PluginSettingsComponent } from '../settings/plugin-settings-component.ts';
import type { CodeButtonBlockConfig } from './code-button-block-config.ts';
import type { CodeButtonContext } from './code-button-context.ts';

import {
  CODE_BUTTON_BLOCK_LANGUAGE,
  isCodeBlockLanguageTaken,
  OLD_CODE_BUTTON_BLOCK_LANGUAGE
} from '../code-block-names/code-block-languages.ts';
import { OldCodeBlockNamesNoticeState } from '../code-block-names/old-code-block-names-notice-state.ts';
// eslint-disable-next-line unicorn/name-replacements -- The `temp` in this plugin's temp-plugin API is documented public surface (demo-vault/07 Code buttons in depth/45 Code button context.md) that user scripts call by name, so it is vocabulary rather than an abbreviation.
import { TempPluginRegistryComponent } from '../temp-plugins/temporary-plugin-registry.ts';
import { SourceVisibility } from './code-button-block-config.ts';
import { CodeButtonContextImplComponent } from './code-button-context-impl.ts';
import { ConsoleWrapper } from './console-wrapper.ts';
import { makeWrapperScript } from './make-wrapper-script.ts';

interface CodeButtonBlockComponentHandleClickParams {
  readonly buttonIndex: number;
  readonly code: string;
  readonly codeButtonContext: CodeButtonContext;
  readonly escapedCaption: string;
}

export const DEFAULT_CODE_BUTTON_BLOCK_CONFIG: CodeButtonBlockConfig = {
  caption: '(no caption)',
  css: '',
  cssClasses: '',
  isRaw: false,
  removeAfterExecution: {
    shouldKeepGap: false,
    when: 'never'
  },
  shouldAutoOutput: true,
  shouldAutoOutputUndefined: false,
  shouldAutoRun: false,
  shouldAutoScrollToConsoleMessages: true,
  shouldShowSystemMessages: true,
  shouldWrapConsole: true,
  sourceVisibility: SourceVisibility.Hidden
};

const BOOLEAN_ARGUMENT_SUFFIXES: readonly (readonly [string, boolean])[] = [
  ['', true],
  [':true', true],
  [':false', false]
];

let lastButtonIndex = 0;

interface CodeButtonBlockComponentConstructorParams {
  readonly app: App;
  readonly markdownCodeBlockProcessorRegistrar: MarkdownCodeBlockProcessorRegistrar;
  readonly oldCodeBlockNamesReplacer: OldCodeBlockNamesReplacer;
  readonly pluginNoticeComponent: PluginNoticeComponent;
  readonly pluginSettingsComponent: PluginSettingsComponent;
  readonly RequireHandlerFactoryComponent: RequireHandlerFactoryComponent;
  readonly resourceLockComponent: null | ResourceLockComponent;
  // eslint-disable-next-line unicorn/name-replacements -- The `temp` in this plugin's temp-plugin API is documented public surface (demo-vault/07 Code buttons in depth/45 Code button context.md) that user scripts call by name, so it is vocabulary rather than an abbreviation.
  readonly tempPluginRegistry: TempPluginRegistryComponent;
}

interface CodeButtonBlockComponentProcessCodeButtonBlockParams {
  readonly context: MarkdownPostProcessorContext;
  readonly el: HTMLElement;
  readonly isOldName?: boolean;
  readonly source: string;
}

interface CodeButtonBlockComponentRenderSourcePanelParams {
  readonly code: string;
  readonly el: HTMLElement;
  readonly sourceFile: TFile;
  readonly sourceVisibility: SourceVisibility;
}

interface CodeButtonBlockComponentShowButtonMenuParams {
  readonly code: string;
  readonly event: MouseEvent;
  readonly markdownInfo: CodeBlockMarkdownInformation | null;
}

export class CodeButtonBlockComponent extends ComponentEx {
  private readonly app: App;
  private readonly markdownCodeBlockProcessorRegistrar: MarkdownCodeBlockProcessorRegistrar;
  private readonly oldCodeBlockNamesReplacer: OldCodeBlockNamesReplacer;
  private readonly pluginNoticeComponent: PluginNoticeComponent;
  private readonly pluginSettingsComponent: PluginSettingsComponent;
  private readonly RequireHandlerFactoryComponent: RequireHandlerFactoryComponent;
  private readonly resourceLockComponent: null | ResourceLockComponent;
  // eslint-disable-next-line unicorn/name-replacements -- The `temp` in this plugin's temp-plugin API is documented public surface (demo-vault/07 Code buttons in depth/45 Code button context.md) that user scripts call by name, so it is vocabulary rather than an abbreviation.
  private readonly tempPluginRegistry: TempPluginRegistryComponent;

  public constructor(params: CodeButtonBlockComponentConstructorParams) {
    super();
    this.app = params.app;
    this.resourceLockComponent = params.resourceLockComponent;
    this.markdownCodeBlockProcessorRegistrar = params.markdownCodeBlockProcessorRegistrar;
    this.oldCodeBlockNamesReplacer = params.oldCodeBlockNamesReplacer;
    this.pluginNoticeComponent = params.pluginNoticeComponent;
    this.pluginSettingsComponent = params.pluginSettingsComponent;
    this.RequireHandlerFactoryComponent = params.RequireHandlerFactoryComponent;
    // eslint-disable-next-line unicorn/name-replacements -- The `temp` in this plugin's temp-plugin API is documented public surface (demo-vault/07 Code buttons in depth/45 Code button context.md) that user scripts call by name, so it is vocabulary rather than an abbreviation.
    this.tempPluginRegistry = params.tempPluginRegistry;
  }

  public override onload(): void {
    this.registerProcessor(CODE_BUTTON_BLOCK_LANGUAGE);

    // The old name has no plugin prefix, so another plugin may already use it. Registering it again would throw.
    if (!isCodeBlockLanguageTaken(OLD_CODE_BUTTON_BLOCK_LANGUAGE)) {
      this.registerProcessor(OLD_CODE_BUTTON_BLOCK_LANGUAGE);
    }
  }

  private async handleClick(params: CodeButtonBlockComponentHandleClickParams): Promise<void> {
    params.codeButtonContext.container.empty();
    const wrappedConsole = new ConsoleWrapper({
      resultEl: params.codeButtonContext.container,
      shouldAutoScrollToConsoleMessages: params.codeButtonContext.config.shouldAutoScrollToConsoleMessages
    });
    if (params.codeButtonContext.config.shouldShowSystemMessages) {
      wrappedConsole.writeSystemMessage('⏳ Executing...');
    }

    const adapter = getDataAdapterEx(this.app);

    let isSuccess = false;
    try {
      type CodeButtonBlockScriptWrapper = (context: CodeButtonContext) => Promisable<void>;
      const script = makeWrapperScript({
        shouldAutoOutput: params.codeButtonContext.config.shouldAutoOutput,
        shouldAutoOutputUndefined: params.codeButtonContext.config.shouldAutoOutputUndefined,
        source: params.code,
        sourceFileName: `${basename(params.codeButtonContext.sourceFile.path)}.code-button.${String(params.buttonIndex)}.${params.escapedCaption}.ts`,
        sourceFolder: dirname(params.codeButtonContext.sourceFile.path)
      });
      const codeButtonBlockScriptWrapper = await this.RequireHandlerFactoryComponent.requireStringAsync({
        code: script,
        path: `${adapter.getFullPath(params.codeButtonContext.sourceFile.path).replaceAll('\\', '/')}.code-button.${String(params.buttonIndex)}.${params.escapedCaption}.ts`
      }) as CodeButtonBlockScriptWrapper;
      await codeButtonBlockScriptWrapper(params.codeButtonContext);
      if (params.codeButtonContext.config.shouldShowSystemMessages) {
        wrappedConsole.writeSystemMessage('✅ Executed successfully');
      }
      isSuccess = true;
    } catch (error) {
      printError(error);
      wrappedConsole.appendToResultEl([error], 'error');
      if (params.codeButtonContext.config.shouldShowSystemMessages) {
        wrappedConsole.writeSystemMessage('❌ Executed with error!');
      }
    } finally {
      let shouldRemoveButton = false;
      switch (params.codeButtonContext.config.removeAfterExecution.when) {
        case 'always': {
          shouldRemoveButton = true;
          break;
        }
        case 'never': {
          break;
        }
        case 'onError': {
          shouldRemoveButton = !isSuccess;
          break;
        }
        case 'onSuccess': {
          shouldRemoveButton = isSuccess;
          break;
        }
        default: {
          console.error(`Unknown remove after execution mode: ${params.codeButtonContext.config.removeAfterExecution.when as string}`);
          break;
        }
      }
      if (shouldRemoveButton) {
        if (params.codeButtonContext.markdownInfo) {
          try {
            await params.codeButtonContext.removeCodeButtonBlock(params.codeButtonContext.config.removeAfterExecution.shouldKeepGap);
          } catch (error) {
            printError(error);
            wrappedConsole.appendToResultEl([error], 'error');
          }
        } else {
          wrappedConsole.writeSystemMessage('❌ Cannot remove the code button block after execution, because it cannot be uniquely identified!');
        }
      }
    }
  }

  private async processCodeButtonBlock(params: CodeButtonBlockComponentProcessCodeButtonBlockParams): Promise<void> {
    const sourceFile = getFile({ app: this.app, pathOrFile: params.context.sourcePath });
    // eslint-disable-next-line unicorn/no-top-level-assignment-in-function -- The counter is module-level on purpose: every rendered button needs a vault-unique index.
    lastButtonIndex++;
    const resultEl = params.el.createDiv({ cls: 'fix-require-modules console-log-container' });

    const markdownInfo = await getCodeBlockMarkdownInfo({
      app: this.app,
      context: params.context,
      el: params.el,
      source: params.source
    });

    const frontMatterInfo = getFrontMatterInfo(params.source);
    const code = params.source.slice(frontMatterInfo.contentStart);

    if (markdownInfo && markdownInfo.$arguments.length > 0) {
      // Written while the note is rendering and before any config is known, so it must not
      // auto-scroll — that would drag the note away from the top just to show an error banner.
      new ConsoleWrapper({ resultEl, shouldAutoScrollToConsoleMessages: false }).writeSystemMessage(createFragment((f) => {
        f.appendText('❌ Error!\nYour code block uses legacy button config.');
        addLinkToDocs(f);
        f.createEl('button', {
          text: 'Update config'
        }, (button) => {
          button.addEventListener(
            'click',
            convertAsyncToSync(async () => {
              const config: Partial<CodeButtonBlockConfig> = removeUndefinedProperties(normalizeOptionalProperties<Partial<CodeButtonBlockConfig>>({
                caption: markdownInfo.$arguments[0],
                isRaw: getBooleanArgument(markdownInfo.$arguments, 'raw') ?? undefined,
                shouldAutoOutput: getBooleanArgument(markdownInfo.$arguments, 'autoOutput') ?? undefined,
                shouldAutoRun: getBooleanArgument(markdownInfo.$arguments, 'autorun') ?? undefined,
                shouldShowSystemMessages: getBooleanArgument(markdownInfo.$arguments, 'systemMessages') ?? undefined,
                shouldWrapConsole: getBooleanArgument(markdownInfo.$arguments, 'console') ?? undefined
              }));
              const newCodeBlock = `\`\`\`${CODE_BUTTON_BLOCK_LANGUAGE}
  ---
  ${stringifyYaml(config)}---
  ${code}
  \`\`\``;
              await replaceCodeBlock({
                app: this.app,
                codeBlockProvider: newCodeBlock,
                context: updateSourcePath(params.context, sourceFile),
                el: params.el,
                resourceLockComponent: this.resourceLockComponent,
                shouldPreserveLinePrefix: true,
                source: params.source
              });
            })
          );
        });
      }));
      return;
    }

    let config: Partial<CodeButtonBlockConfig>;

    try {
      config = parseYaml(frontMatterInfo.frontmatter) as (Partial<CodeButtonBlockConfig> | undefined) ?? {};
    } catch (error) {
      console.error(error);
      // Same as above: the config that would have answered this is the one that failed to parse.
      new ConsoleWrapper({ resultEl, shouldAutoScrollToConsoleMessages: false }).writeSystemMessage(createFragment((f) => {
        f.appendText('❌ Error!\nYour code block config is not a valid YAML.');
        addLinkToDocs(f);
        f.appendText('See the YAML parsing error in the console.');
      }));
      return;
    }

    config = { ...this.pluginSettingsComponent.parseDefaultCodeButtonConfig(), ...config };

    if (config.isRaw) {
      config.shouldAutoOutput = false;
      config.shouldAutoRun = true;
      config.shouldShowSystemMessages = false;
      config.shouldWrapConsole = false;
    }

    const fullConfig = { ...DEFAULT_CODE_BUTTON_BLOCK_CONFIG, ...config, removeAfterExecution: { ...DEFAULT_CODE_BUTTON_BLOCK_CONFIG.removeAfterExecution, ...config.removeAfterExecution } };

    const thisWrapper = ValueWrapper.of(this);

    // Rendered before the button so the button's `prepend` puts it above the toggle and the panel.
    // Never for `isRaw` blocks: their code button context container IS `params.el`, and every run
    // empties it, so a panel added here would vanish on the first click.
    if (!fullConfig.isRaw && fullConfig.sourceVisibility !== SourceVisibility.Hidden) {
      await this.renderSourcePanel({
        code,
        el: params.el,
        sourceFile,
        sourceVisibility: fullConfig.sourceVisibility
      });
    }

    // Declared out here so both `shouldAutoRun` below and every later click hand the same element to
    // the code button context. Stays `null` for `isRaw` blocks, which render no button at all.
    let buttonEl: HTMLButtonElement | null = null;

    if (!fullConfig.isRaw) {
      buttonEl = params.el.createEl('button', {
        cls: 'mod-cta fix-require-modules-run-button',
        async onclick(): Promise<void> {
          await thisWrapper.value.handleClick(createHandleClickParams());
        },
        prepend: true,
        text: fullConfig.caption
      });

      if (fullConfig.css) {
        buttonEl.style.cssText = fullConfig.css;
      }

      buttonEl.addClasses(splitCssClasses(fullConfig.cssClasses));

      buttonEl.addEventListener('contextmenu', ($event: MouseEvent) => {
        thisWrapper.value.showButtonMenu({ code, event: $event, markdownInfo });
      });
    }

    // Never for `isRaw` blocks: whatever they render is the whole block.
    if (params.isOldName && !fullConfig.isRaw && this.pluginSettingsComponent.settings.oldCodeBlockNamesNoticeState !== OldCodeBlockNamesNoticeState.Dismissed) {
      this.renderOldNameHint(params.el);
    }

    if (fullConfig.shouldAutoRun) {
      await thisWrapper.value.handleClick(createHandleClickParams());
    }

    function createHandleClickParams(): CodeButtonBlockComponentHandleClickParams {
      return {
        buttonIndex: lastButtonIndex,
        code,
        codeButtonContext: new CodeButtonContextImplComponent({
          app: thisWrapper.value.app,
          buttonEl,
          config: fullConfig,
          markdownInfo,
          markdownPostProcessorContext: updateSourcePath(params.context, sourceFile),
          parentEl: params.el,
          resourceLockComponent: thisWrapper.value.resourceLockComponent,
          resultEl,
          source: params.source,
          // eslint-disable-next-line unicorn/name-replacements -- The `temp` in this plugin's temp-plugin API is documented public surface (demo-vault/07 Code buttons in depth/45 Code button context.md) that user scripts call by name, so it is vocabulary rather than an abbreviation.
          tempPluginRegistry: thisWrapper.value.tempPluginRegistry
        }),
        escapedCaption: escapeForFileName(fullConfig.caption)
      };
    }
  }

  private registerProcessor(language: string): void {
    this.markdownCodeBlockProcessorRegistrar.registerMarkdownCodeBlockProcessor({
      handler: async (source: string, el: HTMLElement, context: MarkdownPostProcessorContext): Promise<void> => {
        await this.processCodeButtonBlock({
          context,
          el,
          isOldName: language === OLD_CODE_BUTTON_BLOCK_LANGUAGE,
          source
        });
      },
      language,
      // Unregisters the processor when this component unloads, not only when the plugin does, so reloading the component never throws `already registered`.
      lifetimeOwner: this
    });
  }

  private renderOldNameHint(el: HTMLElement): void {
    const hintEl = el.createDiv({ cls: 'fix-require-modules old-code-block-name-hint' });
    appendCodeBlock(hintEl, OLD_CODE_BUTTON_BLOCK_LANGUAGE);
    hintEl.appendText(' is now called ');
    appendCodeBlock(hintEl, CODE_BUTTON_BLOCK_LANGUAGE);
    hintEl.appendText('. ');
    hintEl.createEl('a', { href: '#', text: 'Replace the old names in this vault' }, (link) => {
      link.addEventListener(
        'click',
        convertAsyncToSync(async ($event: MouseEvent) => {
          $event.preventDefault();
          await this.oldCodeBlockNamesReplacer.replace();
        })
      );
    });
  }

  private async renderSourcePanel(params: CodeButtonBlockComponentRenderSourcePanelParams): Promise<void> {
    const sourceEl = params.el.createDiv({ cls: 'fix-require-modules code-button-source-container', prepend: true });
    sourceEl.classList.toggle('is-collapsed', params.sourceVisibility === SourceVisibility.Collapsed);
    await MarkdownRenderer.render(this.app, `\`\`\`ts\n${params.code.trim()}\n\`\`\``, sourceEl, params.sourceFile.path, this);

    const toggleEl = params.el.createDiv({ cls: 'fix-require-modules code-button-source-toggle clickable-icon', prepend: true });
    setIcon(toggleEl, 'code-xml');
    toggleEl.setAttribute('aria-label', 'Toggle source code');
    toggleEl.addEventListener('click', () => {
      sourceEl.classList.toggle('is-collapsed');
    });
  }

  private async revealInNote(markdownInfo: CodeBlockMarkdownInformation): Promise<void> {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view) {
      this.pluginNoticeComponent.showNotice('Cannot reveal the code button block: there is no active note.');
      return;
    }

    const state = view.getState();
    state.mode = 'source';
    await view.setState(state, { history: false });
    view.editor.setCursor({ ch: 0, line: markdownInfo.sectionInfo.lineStart });
  }

  private showButtonMenu(params: CodeButtonBlockComponentShowButtonMenuParams): void {
    const menu = new Menu();
    const code = params.code.trim();

    menu.addItem((item) => {
      item.setIcon('copy')
        .setTitle('Copy source')
        .onClick(convertAsyncToSync(async () => {
          await activeWindow.navigator.clipboard.writeText(code);
          this.pluginNoticeComponent.showNotice('Code button source copied to the clipboard.');
        }));
    });

    const markdownInfo = params.markdownInfo;
    if (markdownInfo) {
      menu.addItem((item) => {
        item.setIcon('text-cursor-input')
          .setTitle('Reveal in note')
          .onClick(convertAsyncToSync(async () => {
            await this.revealInNote(markdownInfo);
          }));
      });
    }

    menu.showAtMouseEvent(params.event);
  }
}

export function insertSampleCodeButton(editor: Editor): void {
  const config = stringifyYaml(DEFAULT_CODE_BUTTON_BLOCK_CONFIG);
  let newCodeBlock = `\`\`\`${CODE_BUTTON_BLOCK_LANGUAGE}
---
${config}---
// Code
\`\`\``;
  const cursor = editor.getCursor('from');
  const line = editor.getLine(cursor.line);
  const PREFIX_LINE_REG_EXP = /^ {0,3}(?:> {1,3})*/g;
  /* v8 ignore start -- regex always matches zero-length string at position 0 so match() never returns null. */
  const linePrefix = line.match(PREFIX_LINE_REG_EXP)?.[0] ?? '';
  /* v8 ignore stop */
  newCodeBlock = indent({ prefix: linePrefix, text: newCodeBlock });
  newCodeBlock = newCodeBlock.slice(0, cursor.ch) === line.slice(0, cursor.ch)
    ? newCodeBlock.slice(cursor.ch)
    : `\n${newCodeBlock}`;
  editor.replaceSelection(newCodeBlock);
}

function addLinkToDocs(f: DocumentFragment): void {
  f.appendText(' See ');
  f.createEl('a', { href: 'https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/main/demo-vault/01%20Code%20buttons.md', text: 'docs' });
  f.appendText(' for more details.');
  f.createEl('br');
}

function escapeForFileName($string: string): string {
  return $string.replace(getOsAndObsidianUnsafePathCharsRegExp(), '_');
}

function getBooleanArgument(codeBlockArguments: string[], argumentName: string): boolean | null {
  // Checked in order, so a `true` spelling wins over a `:false` one given alongside it.
  for (const [suffix, value] of BOOLEAN_ARGUMENT_SUFFIXES) {
    if (codeBlockArguments.includes(`${argumentName}${suffix}`)) {
      return value;
    }
  }
  return null;
}

function splitCssClasses(cssClasses: string | string[]): string[] {
  const entries = typeof cssClasses === 'string' ? [cssClasses] : cssClasses;
  return entries.flatMap((entry) => entry.split(/\s+/)).filter((cssClass) => cssClass !== '');
}

function updateSourcePath(context: MarkdownPostProcessorContext, sourceFile: TFile): MarkdownPostProcessorContext {
  return {
    ...context,
    sourcePath: sourceFile.path
  };
}
