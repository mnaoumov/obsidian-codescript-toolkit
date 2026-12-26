import type { NoteSettingsTypeGuards } from '@mnaoumov/obsidian-lib/note-settings';
import type { App } from 'obsidian';

import { isMarkdownFile } from '@mnaoumov/obsidian-lib/file-system';
import { retryOnFileSystemTimeout } from '@mnaoumov/obsidian-lib/file-system-timeout';
import { parseFrontmatter } from '@mnaoumov/obsidian-lib/frontmatter';
import {
  extractNoteSettings,
  getNoteSettingsSafe
} from '@mnaoumov/obsidian-lib/note-settings';
import {
  isBoolean,
  isString
} from '@mnaoumov/typescript-lib/type-guards';

/**
 * The settings a note can set under its `codeScriptToolkit` frontmatter key.
 */
interface CodeScriptToolkitNoteSettings {
  readonly defaultCodeScriptName: string;
  readonly invocableCodeScriptName: string;
  readonly isInvocable: boolean;
}

const DEFAULT_NOTE_SETTINGS: CodeScriptToolkitNoteSettings = {
  defaultCodeScriptName: '',
  invocableCodeScriptName: '',
  isInvocable: false
};

const NOTE_SETTINGS_TYPE_GUARDS: NoteSettingsTypeGuards<CodeScriptToolkitNoteSettings> = {
  defaultCodeScriptName: isString,
  invocableCodeScriptName: isString,
  isInvocable: isBoolean
};

export async function getCodeScriptToolkitNoteSettings(app: App, path: string, pluginName: string): Promise<CodeScriptToolkitNoteSettings> {
  if (!isMarkdownFile(path)) {
    return DEFAULT_NOTE_SETTINGS;
  }

  const markdownFile = app.vault.getFileByPath(path);
  if (markdownFile) {
    const noteSettings = await getNoteSettingsSafe({
      app,
      pathOrFile: markdownFile,
      pluginName,
      typeGuards: NOTE_SETTINGS_TYPE_GUARDS
    });
    return { ...DEFAULT_NOTE_SETTINGS, ...noteSettings };
  }

  const content = await retryOnFileSystemTimeout({
    operationFunction: () => app.vault.adapter.read(path),
    operationName: `Read ${path}`
  });
  return getCodeScriptToolkitNoteSettingsFromContent(content, pluginName);
}

export function getCodeScriptToolkitNoteSettingsFromContent(content: string, pluginName: string): CodeScriptToolkitNoteSettings {
  const noteSettings = extractNoteSettings({
    frontmatter: parseFrontmatter(content),
    pluginName,
    typeGuards: NOTE_SETTINGS_TYPE_GUARDS
  });
  return { ...DEFAULT_NOTE_SETTINGS, ...noteSettings };
}
