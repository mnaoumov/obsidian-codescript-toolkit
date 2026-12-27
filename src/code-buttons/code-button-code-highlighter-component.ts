import { SyntaxHighlightingComponent } from '@mnaoumov/obsidian-lib/components/syntax-highlighting-component';

import {
  CODE_BUTTON_BLOCK_LANGUAGE,
  isCodeBlockLanguageTaken,
  OLD_CODE_BUTTON_BLOCK_LANGUAGE
} from '../code-block-names/code-block-languages.ts';

export class CodeButtonCodeHighlighterComponent extends SyntaxHighlightingComponent {
  public override async onloadAsync(): Promise<void> {
    await super.onloadAsync();
    // No `prismGrammar`: unlike `codescript-toolkit-script`, this fence is replaced by a button in reading view, so Prism never sees it there.
    // The `sourceVisibility` panel does show the code in reading view, but as its own ` ```ts ` fence rendered through
    // `MarkdownRenderer`, which Prism highlights with its built-in `typescript` grammar — still nothing to register here.
    await this.registerCodeBlockLanguage({
      editorMode: 'text/typescript',
      language: CODE_BUTTON_BLOCK_LANGUAGE
    });

    // Another plugin that already uses the old name highlights it as it wants.
    if (!isCodeBlockLanguageTaken(OLD_CODE_BUTTON_BLOCK_LANGUAGE)) {
      await this.registerCodeBlockLanguage({
        editorMode: 'text/typescript',
        language: OLD_CODE_BUTTON_BLOCK_LANGUAGE
      });
    }
  }
}
