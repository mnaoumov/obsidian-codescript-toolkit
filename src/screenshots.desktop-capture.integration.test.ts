/**
 * @file
 *
 * Produces the desktop screenshots the community-store listing needs,
 * driving a staged note in a real Obsidian and writing
 * `images/screenshots/screenshot-desktop-N.png`.
 *
 * FIVE shots: a runnable snippet sitting in a note, the result it produces when
 * clicked, the source that produced it, the vault's scripts showing up as
 * Obsidian commands, and a note importing a TypeScript module from the vault.
 *
 * The buttons are really clicked and the results panel is really filled — shots
 * 2 and 5 assert the output text before photographing it, so a button that
 * silently failed cannot be shipped as a working one.
 *
 * There is no settings shot: the settings modal cannot be opened from a capture
 * run at all (`app.setting.open()` returns without attaching anything to the
 * document). One of the sibling plugins' capture suites records the whole
 * finding, including the CDP-level verification behind it.
 *
 * Note the plugin id is `fix-require-modules`, not `codescript-toolkit`: the
 * repo and display name were renamed and the id was not.
 */

import type { WorkspaceSidedock } from 'obsidian';

import dedent from 'dedent';
import {
  mkdirSync,
  writeFileSync
} from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import {
  applyObsidianTheme,
  captureObsidianScreenshot,
  evalInObsidian,
  labelScreenshot,
  readPngDimensions
} from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

import { TRUSTED_INVOCABLE_SCRIPTS_FOLDER_KEY } from './vault-scripts/trusted-invocable-scripts-folder-key.ts';
import { TRUSTED_STARTUP_SCRIPTS_KEY } from './vault-scripts/trusted-startup-scripts-key.ts';

const WIDTH_IN_PIXELS = 1200;
const HEIGHT_IN_PIXELS = 800;

const PLUGIN_ID = 'fix-require-modules';

const SUBJECT_NOTE_PATH = 'Screenshots/Vault stats.md';

const MODULE_NOTE_PATH = 'Screenshots/Greeting.md';
const MODULE_PATH = 'Screenshots/greeting.ts';

const SCRIPTS_FOLDER = 'Scripts';
const STARTUP_SCRIPT_PATH = `${SCRIPTS_FOLDER}/Warm up.ts`;

/**
 * A fragment of the text the first button prints, used to assert the run
 * actually happened before the result is photographed.
 */
const EXPECTED_RESULT_FRAGMENT = 'markdown notes';

/**
 * A fragment of what the imported module returns, asserted before shot 5 claims
 * the import worked.
 */
const EXPECTED_MODULE_FRAGMENT = 'a TypeScript module';

const IMAGES_DIRECTORY = join(process.cwd(), 'images', 'screenshots');

afterAll(async () => {
  // Puts back the vault config the setup overrode with `useVaultConfig`.
  await evalInObsidian({
    async callback({ lib: { getVaultConfigOverride } }): Promise<void> {
      await getVaultConfigOverride()?.restore();
    },
    vaultPath: vaultPath()
  });
});

beforeAll(async () => {
  const vault = getTemporaryVault();

  // Trusts the scripts folder and the startup script BEFORE the staged
  // `data.json` reaches the vault. The running plugin picks that settings change
  // up on its own, and an untrusted folder then opens the trust prompt at once.
  // A prompt that opened there stays on top of every frame, even after the trust
  // is saved, which is what all five frames showed on 2026-12-08.
  await evalInObsidian({
    callback({ app, scriptsFolder, startupScriptPath, startupTrustKey, trustKey }): void {
      app.saveLocalStorage(trustKey, [scriptsFolder]);
      app.saveLocalStorage(startupTrustKey, [startupScriptPath]);
    },
    input: {
      scriptsFolder: SCRIPTS_FOLDER,
      startupScriptPath: STARTUP_SCRIPT_PATH,
      startupTrustKey: TRUSTED_STARTUP_SCRIPTS_KEY,
      trustKey: TRUSTED_INVOCABLE_SCRIPTS_FOLDER_KEY
    },
    vaultPath: vaultPath()
  });

  vault.populate({
    // Points the plugin at the staged scripts folder, so shots 4 and 5 have
    // something real to show. Written before the reload below, which is what
    // makes the plugin read it.
    [`.obsidian/plugins/${PLUGIN_ID}/data.json`]: JSON.stringify({
      invocableScriptsFolder: SCRIPTS_FOLDER,
      modulesRoot: '',
      startupScriptPath: STARTUP_SCRIPT_PATH
    }),
    [`${SCRIPTS_FOLDER}/Count words.ts`]: 'export function invoke(): void {\n  console.log(app.workspace.getActiveFile()?.basename);\n}\n',
    [`${SCRIPTS_FOLDER}/Insert date.ts`]: 'export function invoke(): void {\n  console.log(new Date().toISOString());\n}\n',
    // `buildInvokeCommand` is how a script asks for its own hotkey — the palette
    // then shows the chip, which is the point of shot 4.
    [`${SCRIPTS_FOLDER}/Rebuild reading queue.ts`]: 'export function buildInvokeCommand(): unknown {\n  return {\n    callback: (): void => {\n      console.log(\'Rebuilt.\');\n    },\n    hotkeys: [{ key: \'F9\', modifiers: [\'Ctrl\', \'Shift\'] }]\n  };\n}\n',
    [MODULE_NOTE_PATH]: buildModuleNote(),
    [MODULE_PATH]: buildModule(),
    'Projects/Alpha.md': '# Alpha\n',
    'Projects/Beta.md': '# Beta\n',
    'Reading list.md': '# Reading list\n',
    [STARTUP_SCRIPT_PATH]: 'export function invoke(): void {\n  console.log(\'Ready.\');\n}\n',
    [SUBJECT_NOTE_PATH]: buildSubjectNote()
  });
  await vault.syncToDevice();

  // Not a bare `app.changeTheme('obsidian')`: that only schedules the config
  // save, and a config reload landing first drops the theme, shooting every
  // frame light. This saves at once, and makes each shot refuse a frame that
  // has left the theme.
  await applyObsidianTheme({ theme: 'dark', vaultPath: vaultPath() });

  await evalInObsidian({
    async callback({ app, lib: { useVaultConfig, waitUntil }, subjectNotePath }) {
      const SETTLE_TIMEOUT_IN_MILLISECONDS = 20_000;
      const SETTLE_DELAY_IN_MILLISECONDS = 1000;

      await waitUntil({
        message: 'the staged note to appear in the vault',
        predicate: () => Boolean(app.vault.getFileByPath(subjectNotePath)),
        timeoutInMilliseconds: SETTLE_TIMEOUT_IN_MILLISECONDS
      });

      // The note is the subject; the file explorer and an empty right dock would
      // otherwise take a third of a 1200x800 frame.
      app.workspace.leftSplit.collapse();
      (app.workspace.rightSplit as WorkspaceSidedock).setSize(0);
      app.workspace.rightSplit.collapse();

      await useVaultConfig({ values: { showInlineTitle: false } });
      app.updateInlineTitleDisplay();

      await sleep(SETTLE_DELAY_IN_MILLISECONDS);
    },
    input: { subjectNotePath: SUBJECT_NOTE_PATH },
    vaultPath: vaultPath()
  });

  // A SEPARATE closure, because one `evalInObsidian` call is one CDP
  // `Runtime.evaluate`, which the transport caps at 30 seconds — and a plugin
  // reload that has to compile the staged scripts can eat most of that on its
  // own. Folded into the closure above, the whole setup times out.
  await evalInObsidian({
    async callback({ app, lib: { waitUntil }, pluginId }) {
      const SCRIPT_REGISTRATION_TIMEOUT_IN_MILLISECONDS = 20_000;

      // The plugin reads the settings and scans the scripts folder on load, so
      // the staged `data.json` only takes effect after a reload.
      await app.plugins.disablePlugin(pluginId);
      await app.plugins.enablePlugin(pluginId);

      await waitUntil({
        message: 'the staged scripts to register as commands',
        predicate: () => Object.keys(app.commands.commands).filter((id) => id.includes('invoke-script-file-')).length > 2,
        timeoutInMilliseconds: SCRIPT_REGISTRATION_TIMEOUT_IN_MILLISECONDS
      });
    },
    input: { pluginId: PLUGIN_ID },
    vaultPath: vaultPath()
  });
});

describe('desktop store screenshots', () => {
  it('1 - runnable snippets sitting in a note', async () => {
    const buttonCount = await openNote('preview', SUBJECT_NOTE_PATH);
    expect(buttonCount).toBeGreaterThan(1);
    await shoot(1, 'Runnable JavaScript and TypeScript, right in the note');
  });

  it('2 - the result of clicking one', async () => {
    const output = await clickFirstButton(EXPECTED_RESULT_FRAGMENT);
    expect(output).toContain(EXPECTED_RESULT_FRAGMENT);
    await shoot(2, 'Click it and the result appears underneath');
  });

  it('3 - the source that produced it', async () => {
    await openNote('source', SUBJECT_NOTE_PATH);
    await shoot(3, 'Written as a fenced block, versioned with the note');
  });

  it('4 - scripts turned into commands', async () => {
    // Obsidian prefixes a plugin's commands with the plugin name, so the names
    // are matched as substrings rather than compared whole.
    const registeredNames = await openCommandPalette('Invoke script');
    const commandNames = registeredNames.join('\n');
    expect(commandNames).toContain('Invoke script: Insert date.ts');
    expect(commandNames).toContain('Invoke script: Rebuild reading queue.ts');
    await shoot(4, 'Every script in your folder becomes a command, hotkey too');
  });

  it('5 - a note importing a module from the vault', async () => {
    const output = await runModuleNote();
    expect(output).toContain(EXPECTED_MODULE_FRAGMENT);
    await shoot(5, 'A note can import a TypeScript module living in your vault');
  });
});

/**
 * Builds the TypeScript module the note in shot 5 imports.
 *
 * A plain `.ts` file sitting in the vault beside the note, with a typed
 * signature no plain-JavaScript runtime would accept.
 *
 * @returns The module's source.
 */
function buildModule(): string {
  return dedent`
    export function greet(name: string): string {
      return \`Hello from a TypeScript module, \${name}\`;
    }\n
  `;
}

/**
 * Builds the note that imports that module.
 *
 * It greets `Obsidian`, not `app.vault.getName()`: the capture runs in a
 * throwaway vault, and its generated name would be the most prominent word in
 * the frame.
 *
 * @returns The note's Markdown.
 */
function buildModuleNote(): string {
  return dedent`
    # Greeting

    Split the code out into a module and \`require\` it from the note:

    \`\`\`codescript-toolkit-button
    ---
    caption: Greet this vault
    ---
    const { greet } = require('./greeting.ts');
    greet('Obsidian');
    \`\`\`\n
  `;
}

/**
 * Builds the staged note.
 *
 * Two buttons, because one looks like a toy: the first reads the vault through
 * the Obsidian API, the second is TypeScript with a type annotation that plain
 * JavaScript would reject — which is the claim the plugin makes.
 *
 * @returns The note's Markdown.
 */
function buildSubjectNote(): string {
  return dedent`
    # Vault stats

    A script belongs beside the note that explains it:

    \`\`\`codescript-toolkit-button
    ---
    caption: Count the notes in this vault
    ---
    const count = app.vault.getMarkdownFiles().length;
    \`This vault has \${count} markdown notes\`;
    \`\`\`

    TypeScript works too, types and all:

    \`\`\`codescript-toolkit-button
    ---
    caption: Longest chapter title
    ---
    interface Chapter {
      title: string;
      words: number;
    }

    const chapters: Chapter[] = [
      { title: 'The long way round', words: 1840 },
      { title: 'Home', words: 620 }
    ];

    chapters.sort((left, right) => right.words - left.words)[0]?.title;
    \`\`\`\n
  `;
}

/**
 * Clicks the first code button and waits for its results panel to fill.
 *
 * @returns The text the run produced.
 */
async function clickFirstButton(expectedResultFragment: string): Promise<string> {
  return await evalInObsidian({
    async callback({ expectedFragment, lib: { waitUntil } }) {
      const RUN_TIMEOUT_IN_MILLISECONDS = 20_000;
      const SETTLE_DELAY_IN_MILLISECONDS = 1500;

      // Obsidian keeps the note's PREVIOUS render in the document, detached: half
      // the buttons and results panels on the page are leftovers that occupy no
      // space. Clicking one of those fills a panel nobody can see, which is what
      // this shot did until it started filtering by on-screen size — the panel in
      // the frame stayed empty while the assertion happily read the hidden one.
      function isOnScreen(element: Element): boolean {
        return element.getBoundingClientRect().width > 0;
      }

      const button = [...document.querySelectorAll('.fix-require-modules-run-button')].find((element) => isOnScreen(element));
      if (!(button instanceof HTMLElement)) {
        throw new TypeError('No visible code button rendered in the note.');
      }

      function readVisiblePanels(): string[] {
        return [...document.querySelectorAll('.fix-require-modules.console-log-container')]
          .filter((panel) => isOnScreen(panel))
          .map((panel) => panel.textContent);
      }

      button.click();

      await waitUntil({
        message: 'the visible results panel to show what the script returned',
        predicate: () => readVisiblePanels().some((text) => text.includes(expectedFragment)),
        timeoutInMilliseconds: RUN_TIMEOUT_IN_MILLISECONDS
      });

      await sleep(SETTLE_DELAY_IN_MILLISECONDS);

      return readVisiblePanels().join(' ');
    },
    input: { expectedFragment: expectedResultFragment },
    vaultPath: vaultPath()
  });
}

/**
 * Opens the command palette and filters it to the invocable-script commands.
 *
 * @param query - What to type into the palette.
 * @returns The names of the commands the staged scripts registered.
 */
async function openCommandPalette(query: string): Promise<string[]> {
  return await evalInObsidian({
    async callback({ app, lib: { waitUntil }, query: text }) {
      const PALETTE_TIMEOUT_IN_MILLISECONDS = 15_000;
      const SETTLE_DELAY_IN_MILLISECONDS = 1200;
      const RESIZE_SETTLE_DELAY_IN_MILLISECONDS = 2000;

      await sleep(RESIZE_SETTLE_DELAY_IN_MILLISECONDS);

      app.commands.executeCommandById('command-palette:open');

      await waitUntil({
        message: 'the command palette to open',
        predicate: () => Boolean(document.querySelector('.prompt input')),
        timeoutInMilliseconds: PALETTE_TIMEOUT_IN_MILLISECONDS
      });

      const input = document.querySelector('.prompt input');
      if (!(input instanceof HTMLInputElement)) {
        throw new TypeError('The command palette has no input.');
      }

      input.value = text;
      // The palette filters from its own input handler, so setting the value
      // alone would leave every command in the vault on screen.
      input.dispatchEvent(new Event('input'));

      await sleep(SETTLE_DELAY_IN_MILLISECONDS);

      return Object.values(app.commands.commands)
        .filter((command) => command.id.includes('invoke-script-file-'))
        .map((command) => command.name);
    },
    input: { query },
    vaultPath: vaultPath()
  });
}

/**
 * Opens the staged note in the given mode.
 *
 * @param mode - `preview` to render the buttons, `source` to show the blocks.
 * @returns How many code buttons rendered.
 */
async function openNote(mode: string, notePath: string): Promise<number> {
  return await evalInObsidian({
    async callback({ app, lib: { pressKey, waitUntil }, mode: viewMode, subjectNotePath }) {
      /*
       * Under the transport's ~30s per-closure cap, not at it.
       * Two waits and three settles share this one budget, so at 20_000 apiece the closure declared 45s.
       * The eval is killed at the cap first and reported as a bare transport timeout.
       * That names the harness rather than the wait that overran.
       * A note rendering lands in well under a second, so the smaller ceiling costs nothing.
       */
      const RENDER_TIMEOUT_IN_MILLISECONDS = 10_000;
      const SETTLE_DELAY_IN_MILLISECONDS = 1500;
      const RESIZE_SETTLE_DELAY_IN_MILLISECONDS = 2000;

      // Let the previous shot's capture settle: the device-metrics override it
      // sets and clears disturbs anything driven too soon afterwards.
      await sleep(RESIZE_SETTLE_DELAY_IN_MILLISECONDS);

      // A previous shot may have left the command palette on top of the note.
      if (document.querySelector('.prompt')) {
        await pressKey({ key: 'Escape' });
        await sleep(SETTLE_DELAY_IN_MILLISECONDS);
      }

      // Only the on-screen copies count — Obsidian leaves the note's previous
      // render in the document, detached and zero-sized.
      function countVisibleButtons(): number {
        return [...document.querySelectorAll('.fix-require-modules-run-button')]
          .filter((element) => element.getBoundingClientRect().width > 0).length;
      }

      const file = app.vault.getFileByPath(subjectNotePath);
      if (!file) {
        throw new Error(`Note is missing from the vault: ${subjectNotePath}`);
      }

      const leaf = app.workspace.getLeaf(false);
      await leaf.openFile(file);
      await leaf.setViewState({
        state: { file: subjectNotePath, mode: viewMode, source: viewMode === 'source' },
        type: 'markdown'
      });

      if (viewMode === 'preview') {
        await waitUntil({
          message: 'the code buttons to render',
          predicate: () => countVisibleButtons() > 0,
          timeoutInMilliseconds: RENDER_TIMEOUT_IN_MILLISECONDS
        });
      } else {
        await waitUntil({
          message: 'the editor to render',
          predicate: () => Boolean(document.querySelector('.cm-content')),
          timeoutInMilliseconds: RENDER_TIMEOUT_IN_MILLISECONDS
        });
      }

      await sleep(SETTLE_DELAY_IN_MILLISECONDS);

      return countVisibleButtons();
    },
    input: { mode, subjectNotePath: notePath },
    vaultPath: vaultPath()
  });
}

/**
 * Opens the note that imports a vault module and runs its button.
 *
 * @returns The text the run produced.
 */
async function runModuleNote(): Promise<string> {
  const buttonCount = await openNote('preview', MODULE_NOTE_PATH);
  if (buttonCount !== 1) {
    throw new Error(`Expected one code button in the module note, found ${String(buttonCount)}.`);
  }

  return await clickFirstButton(EXPECTED_MODULE_FRAGMENT);
}

/**
 * Captures the window, captions it, and writes it as
 * `images/screenshots/screenshot-desktop-<index>.png`.
 *
 * @param index - The 1-based listing position.
 * @param caption - The caption drawn across the bottom of the frame.
 */
async function shoot(index: number, caption: string): Promise<void> {
  const bytes = await captureObsidianScreenshot({
    heightInPixels: HEIGHT_IN_PIXELS,
    vaultPath: vaultPath(),
    widthInPixels: WIDTH_IN_PIXELS
  });

  const labeled = await labelScreenshot(bytes, { text: caption });

  expect(readPngDimensions(labeled)).toStrictEqual({
    heightInPixels: HEIGHT_IN_PIXELS,
    widthInPixels: WIDTH_IN_PIXELS
  });

  mkdirSync(IMAGES_DIRECTORY, { recursive: true });
  writeFileSync(join(IMAGES_DIRECTORY, `screenshot-desktop-${String(index)}.png`), labeled);
}

function vaultPath(): string {
  return getTemporaryVault().path;
}
