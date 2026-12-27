import type { MarkdownPostProcessorRegistrar } from '@mnaoumov/obsidian-lib/markdown-post-processor-registrar';

import { SyntaxHighlightingComponent } from '@mnaoumov/obsidian-lib/components/syntax-highlighting-component';
import { addErrorHandler } from '@mnaoumov/typescript-lib/async';
import { loadPrism } from '@obsidian-typings/obsidian-public-latest/implementations';

import {
  CODE_SCRIPT_BLOCK_LANGUAGE,
  isCodeBlockLanguageTaken,
  OLD_CODE_SCRIPT_BLOCK_LANGUAGE
} from '../code-block-names/code-block-languages.ts';

/**
 * Highlights the `codescript-toolkit-script` fence, and the old `code-script` one, as TypeScript, in the editor and in
 * reading view.
 *
 * The first Prism load of a session costs well over 100 ms, and the plugin's `onload` waits for this component. So only
 * the editor half, which loads nothing, is registered while loading. The reading-view half is registered when the first
 * such fence is rendered.
 */
export class CodeScriptCodeHighlighterComponent extends SyntaxHighlightingComponent {
  private isPrismLanguageRegistered = false;
  private languages: string[] = [];
  private prismLanguageRegistration?: Promise<void>;

  public constructor(private readonly markdownPostProcessorRegistrar: MarkdownPostProcessorRegistrar) {
    super();
  }

  public override async onloadAsync(): Promise<void> {
    await super.onloadAsync();
    this.languages = [CODE_SCRIPT_BLOCK_LANGUAGE];
    // Another plugin that already uses the old name highlights it as it wants.
    if (!isCodeBlockLanguageTaken(OLD_CODE_SCRIPT_BLOCK_LANGUAGE)) {
      this.languages.push(OLD_CODE_SCRIPT_BLOCK_LANGUAGE);
    }

    for (const language of this.languages) {
      await this.registerCodeBlockLanguage({
        editorMode: 'text/typescript',
        language
      });
    }
    this.markdownPostProcessorRegistrar.registerMarkdownPostProcessor({
      postProcessor: (element) => this.processElement(element)
    });
  }

  private async highlight(codeEls: HTMLElement[]): Promise<void> {
    this.prismLanguageRegistration ??= this.registerCodeScriptPrismLanguages();
    await this.prismLanguageRegistration;

    // Obsidian may have highlighted these fences before the languages were registered, which left them plain.
    const prism = await loadPrism();
    for (const codeEl of codeEls) {
      prism.highlightElement(codeEl);
    }
  }

  private async processElement(element: HTMLElement): Promise<void> {
    // Once the languages are registered, Obsidian highlights the fence itself.
    if (this.isPrismLanguageRegistered) {
      return;
    }

    const codeEls = [...element.querySelectorAll<HTMLElement>(this.languages.map((language) => `:scope code.language-${language}`).join(', '))];
    if (codeEls.length === 0) {
      return;
    }

    // A post-processor whose promise rejects keeps the whole view's render open, so a failure is reported here instead.
    await addErrorHandler(() => this.highlight(codeEls));
  }

  private async registerCodeScriptPrismLanguages(): Promise<void> {
    for (const language of this.languages) {
      await this.registerPrismLanguage({
        grammar: 'typescript',
        language
      });
    }
    this.isPrismLanguageRegistered = true;
  }
}
