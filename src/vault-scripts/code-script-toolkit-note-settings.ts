import type { App } from 'obsidian';

import { isMarkdownFile } from '@mnaoumov/obsidian-lib/file-system';
import { retryOnFileSystemTimeout } from '@mnaoumov/obsidian-lib/file-system-timeout';
import { parseFrontmatter } from '@mnaoumov/obsidian-lib/frontmatter';
import { getFrontmatterSafe } from '@mnaoumov/obsidian-lib/metadata-cache';

interface CodeScriptToolkitNoteSettingsFrontmatter {
  readonly codeScriptToolkit?: CodeScriptToolkitNoteSettings;
}

class CodeScriptToolkitNoteSettings {
  public defaultCodeScriptName = '';
  public invocableCodeScriptName = '';
  public isInvocable = false;
}

export async function getCodeScriptToolkitNoteSettings(app: App, path: string): Promise<CodeScriptToolkitNoteSettings> {
  if (!isMarkdownFile(path)) {
    return new CodeScriptToolkitNoteSettings();
  }

  const markdownFile = app.vault.getFileByPath(path);
  if (markdownFile) {
    const frontmatter = await getFrontmatterSafe<CodeScriptToolkitNoteSettingsFrontmatter>(app, markdownFile);
    return frontmatter.codeScriptToolkit ?? new CodeScriptToolkitNoteSettings();
  }

  const content = await retryOnFileSystemTimeout({
    operationFunction: () => app.vault.adapter.read(path),
    operationName: `Read ${path}`
  });
  return getCodeScriptToolkitNoteSettingsFromContent(content);
}

export function getCodeScriptToolkitNoteSettingsFromContent(content: string): CodeScriptToolkitNoteSettings {
  const frontmatter = parseFrontmatter<CodeScriptToolkitNoteSettingsFrontmatter>(content);
  return frontmatter.codeScriptToolkit ?? new CodeScriptToolkitNoteSettings();
}
