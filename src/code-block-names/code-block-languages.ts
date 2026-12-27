import { MarkdownPreviewRenderer } from 'obsidian';

export const CODE_BUTTON_BLOCK_LANGUAGE = 'codescript-toolkit-button';
export const CODE_SCRIPT_BLOCK_LANGUAGE = 'codescript-toolkit-script';

/**
 * The name `codescript-toolkit-button` had before it was prefixed with the plugin name. It works until the next major
 * version.
 */
export const OLD_CODE_BUTTON_BLOCK_LANGUAGE = 'code-button';

/**
 * The name `codescript-toolkit-script` had before it was prefixed with the plugin name. It works until the next major
 * version.
 */
export const OLD_CODE_SCRIPT_BLOCK_LANGUAGE = 'code-script';

/**
 * The code block names to replace, each with its replacement.
 */
export const OLD_TO_NEW_CODE_BLOCK_LANGUAGES: ReadonlyMap<string, string> = new Map([
  [OLD_CODE_BUTTON_BLOCK_LANGUAGE, CODE_BUTTON_BLOCK_LANGUAGE],
  [OLD_CODE_SCRIPT_BLOCK_LANGUAGE, CODE_SCRIPT_BLOCK_LANGUAGE]
]);

/**
 * Checks whether a code block processor is already registered for the language. Obsidian allows one per language, and
 * registering a second one throws.
 *
 * @param language - The code block language.
 * @returns Whether the language is taken.
 */
export function isCodeBlockLanguageTaken(language: string): boolean {
  return Object.hasOwn(MarkdownPreviewRenderer.codeBlockPostProcessors, language);
}
