import type { App as AppOriginal } from 'obsidian';

import { App } from 'obsidian-test-mocks/obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import {
  getCodeScriptToolkitNoteSettings,
  getCodeScriptToolkitNoteSettingsFromContent
} from './code-script-toolkit-note-settings.ts';

const PLUGIN_NAME = 'CodeScript Toolkit';

const DEFAULT_SETTINGS = {
  defaultCodeScriptName: '',
  invocableCodeScriptName: '',
  isInvocable: false
};

describe('getCodeScriptToolkitNoteSettings', () => {
  let app: AppOriginal;

  beforeEach(() => {
    app = App.createConfigured__().asOriginalType__();
  });

  it('should return default settings when path is not a markdown file', async () => {
    await app.vault.create('test.txt', '---\ncodeScriptToolkit:\n  isInvocable: true\n---\n');

    expect(await getCodeScriptToolkitNoteSettings(app, 'test.txt', PLUGIN_NAME)).toEqual(DEFAULT_SETTINGS);
  });

  it('should return the settings of a note in the vault, with defaults for the ones it does not set', async () => {
    await app.vault.create('test.md', '---\ncodeScriptToolkit:\n  isInvocable: true\n---\n');

    expect(await getCodeScriptToolkitNoteSettings(app, 'test.md', PLUGIN_NAME)).toEqual({ ...DEFAULT_SETTINGS, isInvocable: true });
  });

  it('should return default settings when a note in the vault sets none', async () => {
    await app.vault.create('test.md', '---\ntitle: test\n---\n');

    expect(await getCodeScriptToolkitNoteSettings(app, 'test.md', PLUGIN_NAME)).toEqual(DEFAULT_SETTINGS);
  });

  it('should read the text of a note the vault does not index', async () => {
    vi.spyOn(app.vault, 'getFileByPath').mockReturnValue(null);
    vi.spyOn(app.vault.adapter, 'read').mockResolvedValue('---\ncodeScriptToolkit:\n  isInvocable: true\n---\n');

    expect(await getCodeScriptToolkitNoteSettings(app, '.scripts/test.md', PLUGIN_NAME)).toEqual({ ...DEFAULT_SETTINGS, isInvocable: true });
  });
});

describe('getCodeScriptToolkitNoteSettingsFromContent', () => {
  it('should return every setting the note sets', () => {
    const content = '---\ncodeScriptToolkit:\n  defaultCodeScriptName: a\n  invocableCodeScriptName: b\n  isInvocable: true\n---\n';

    expect(getCodeScriptToolkitNoteSettingsFromContent(content, PLUGIN_NAME)).toEqual({
      defaultCodeScriptName: 'a',
      invocableCodeScriptName: 'b',
      isInvocable: true
    });
  });

  it('should return default settings when the note sets none', () => {
    expect(getCodeScriptToolkitNoteSettingsFromContent('---\ntitle: test\n---\n', PLUGIN_NAME)).toEqual(DEFAULT_SETTINGS);
    expect(getCodeScriptToolkitNoteSettingsFromContent('No properties', PLUGIN_NAME)).toEqual(DEFAULT_SETTINGS);
  });

  it('should ignore a setting of the wrong type and keep the others', () => {
    const content = '---\ncodeScriptToolkit:\n  defaultCodeScriptName: 42\n  invocableCodeScriptName: b\n  isInvocable: "false"\n---\n';

    expect(getCodeScriptToolkitNoteSettingsFromContent(content, PLUGIN_NAME)).toEqual({ ...DEFAULT_SETTINGS, invocableCodeScriptName: 'b' });
  });

  it.each(['true', '[isInvocable]', ''])('should ignore a value that is not a mapping: %j', (value) => {
    expect(getCodeScriptToolkitNoteSettingsFromContent(`---\ncodeScriptToolkit: ${value}\n---\n`, PLUGIN_NAME)).toEqual(DEFAULT_SETTINGS);
  });
});
