import type { MarkdownPostProcessorRegistrar } from '@mnaoumov/obsidian-lib/markdown-post-processor-registrar';

import { SyntaxHighlightingComponent } from '@mnaoumov/obsidian-lib/components/syntax-highlighting-component';
import { addErrorHandler } from '@mnaoumov/typescript-lib/async';
import { loadPrism } from '@obsidian-typings/obsidian-public-latest/implementations';

export const CODE_SCRIPT_BLOCK_LANGUAGE = 'code-script';

/**
 * Highlights the `code-script` fence as TypeScript, in the editor and in reading view.
 *
 * The first Prism load of a session costs well over 100 ms, and the plugin's `onload` waits for this component. So only
 * the editor half, which loads nothing, is registered while loading. The reading-view half is registered when the first
 * `code-script` fence is rendered.
 */
export class CodeScriptCodeHighlighterComponent extends SyntaxHighlightingComponent {
  private isPrismLanguageRegistered = false;
  private prismLanguageRegistration?: Promise<void>;

  public constructor(private readonly markdownPostProcessorRegistrar: MarkdownPostProcessorRegistrar) {
    super();
  }

  public override async onloadAsync(): Promise<void> {
    await super.onloadAsync();
    await this.registerCodeBlockLanguage({
      editorMode: 'text/typescript',
      language: CODE_SCRIPT_BLOCK_LANGUAGE
    });
    this.markdownPostProcessorRegistrar.registerMarkdownPostProcessor({
      postProcessor: (element) => this.processElement(element)
    });
  }

  private async highlight(codeEls: HTMLElement[]): Promise<void> {
    this.prismLanguageRegistration ??= this.registerCodeScriptPrismLanguage();
    await this.prismLanguageRegistration;

    // Obsidian may have highlighted these fences before the language was registered, which left them plain.
    const prism = await loadPrism();
    for (const codeEl of codeEls) {
      prism.highlightElement(codeEl);
    }
  }

  private async processElement(element: HTMLElement): Promise<void> {
    // Once the language is registered, Obsidian highlights the fence itself.
    if (this.isPrismLanguageRegistered) {
      return;
    }

    const codeEls = [...element.querySelectorAll<HTMLElement>(`:scope code.language-${CODE_SCRIPT_BLOCK_LANGUAGE}`)];
    if (codeEls.length === 0) {
      return;
    }

    // A post-processor whose promise rejects keeps the whole view's render open, so a failure is reported here instead.
    await addErrorHandler(() => this.highlight(codeEls));
  }

  private async registerCodeScriptPrismLanguage(): Promise<void> {
    await this.registerPrismLanguage({
      grammar: 'typescript',
      language: CODE_SCRIPT_BLOCK_LANGUAGE
    });
    this.isPrismLanguageRegistered = true;
  }
}
