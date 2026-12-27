/**
 * @file
 *
 * Produces the five mobile screenshots the community-store listing needs,
 * driving a staged vault in Obsidian Mobile on a real Android
 * emulator and writing `images/screenshots/screenshot-mobile-N.png`.
 *
 * The mobile counterpart of the desktop capture suite, showing the same five
 * beats. It is worth taking rather than reusing the desktop images because the
 * phone is where this plugin's story is least obvious: a reader who assumes
 * "scripting" means "desktop only" is answered by seeing a button run, and a
 * module load, on a phone screen.
 *
 * The module note therefore uses `requireAsync`, NOT `require`: the synchronous
 * form is a desktop capability, and shipping a mobile screenshot of a call that
 * a reader's phone would reject would be a lie told in pixels.
 *
 * There is no mobile equivalent of the desktop viewport override, so the capture
 * is always the device's own framebuffer. The fix is to make the DEVICE the
 * right size: this runs on a dedicated `obsidian_screenshots` AVD built at
 * exactly 900x1600, so the frame already IS the store's size — no crop, no
 * rescale, no letterbox, no post-processing at all.
 *
 * Note the plugin id is `fix-require-modules`, not `codescript-toolkit`: the
 * repo and display name were renamed and the id was not.
 */

import { sleep as sleepInNode } from '@mnaoumov/typescript-lib/async';
import dedent from 'dedent';
import {
  mkdirSync,
  writeFileSync
} from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import {
  captureDeviceScreenshot,
  captureObsidianScreenshot,
  evalInObsidian,
  labelScreenshot,
  paintOutStatusBar,
  raiseSoftKeyboard,
  readPngDimensions,
  resolveEmulatorDeviceId,
  withSoftKeyboardEnabled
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

/**
 * The plugin's private settings holder, read only by the registration-failure diagnostics.
 */
interface SettingsHoldingPlugin {
  readonly pluginSettingsComponent?: SettingsHoldingPluginSettingsComponent;
}

interface SettingsHoldingPluginSettings {
  readonly getInvocableScriptsFolder: () => string;
}

interface SettingsHoldingPluginSettingsComponent {
  readonly settings: SettingsHoldingPluginSettings;
}

const WIDTH_IN_PIXELS = 900;
const HEIGHT_IN_PIXELS = 1600;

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

/**
 * Base font size for the mobile shots.
 *
 * Below Obsidian's own 16px default: the screenshot AVD is a 450x800 dp screen,
 * on which a fenced code block at 16 wraps mid-statement and stops reading as
 * code at all.
 */
const MOBILE_FONT_SIZE_IN_PIXELS = 13;

const IMAGES_DIRECTORY = join(process.cwd(), 'images', 'screenshots');

/**
 * Diagnostics from the setup closure, surfaced by the first test so a failed
 * mobile layout is readable instead of silent.
 */
let setupDiagnostics: unknown;

/**
 * The AVD the frames are taken on, matched by name.
 *
 * Never the first device `adb devices` lists: a physical phone is routinely plugged into the same
 * machine, and the shared AVD the cross-platform suites drive is a different size.
 */
const AVD_NAME = 'obsidian_screenshots';

/**
 * The status bar's height on the `obsidian_screenshots` AVD, in framebuffer pixels: 24dp at density 320,
 * measured on this suite's own device frames. The harness refuses to paint a band whose bottom row is not one
 * flat color, so a stale number fails the capture rather than painting over the app.
 */
const STATUS_BAR_HEIGHT_IN_PIXELS = 48;

/**
 * Obsidian's command palette input, read off this suite's own palette helper rather than assumed: the
 * palette renders `.prompt input`, which is not the `.prompt-input` a suggester renders.
 */
const PALETTE_INPUT_SELECTOR = '.prompt input';

let deviceId = '';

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
  deviceId = await resolveEmulatorDeviceId({ avdName: AVD_NAME });

  const vault = getTemporaryVault();

  // Trusts the scripts folder and the startup script BEFORE the staged
  // `data.json` reaches the device, as the desktop suite does. Nothing in an
  // untrusted folder is registered, and the plugin opens its trust prompt as
  // soon as it sees the untrusted folder. Trusting it afterwards from inside
  // the setup closure (the plugin's own `trustInvocableScriptsFolder`, not
  // awaited, then closing every modal) left the scripts unregistered on every
  // run from 2026-12-09 on: `waitForScriptCommands` timed out and all six tests
  // were skipped.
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
    [`.obsidian/plugins/${PLUGIN_ID}/data.json`]: JSON.stringify({
      invocableScriptsFolder: SCRIPTS_FOLDER,
      modulesRoot: '',
      startupScriptPath: STARTUP_SCRIPT_PATH
    }),
    [`${SCRIPTS_FOLDER}/Count words.ts`]: 'export function invoke(): void {\n  console.log(app.workspace.getActiveFile()?.basename);\n}\n',
    [`${SCRIPTS_FOLDER}/Insert date.ts`]: 'export function invoke(): void {\n  console.log(new Date().toISOString());\n}\n',
    [`${SCRIPTS_FOLDER}/Rebuild reading queue.ts`]: 'export function invoke(): void {\n  console.log(\'Rebuilt.\');\n}\n',
    [MODULE_NOTE_PATH]: buildModuleNote(),
    [MODULE_PATH]: buildModule(),
    'Projects/Alpha.md': '# Alpha\n',
    'Projects/Beta.md': '# Beta\n',
    'Reading list.md': '# Reading list\n',
    [STARTUP_SCRIPT_PATH]: 'export function invoke(): void {\n  console.log(\'Ready.\');\n}\n',
    [SUBJECT_NOTE_PATH]: buildSubjectNote()
  });
  await vault.syncToDevice();

  setupDiagnostics = await evalInObsidian({
    async callback({ app, fontSizeInPixels, lib: { useVaultConfig, waitUntil }, subjectNotePath }) {
      // A closure runs inside ONE Appium `execute/sync` call, which WebDriver
      // caps around 30s. A longer wait in here dies as an opaque `script
      // timeout` rather than a readable failure, so keep every wait under it.
      const SETTLE_TIMEOUT_IN_MILLISECONDS = 20_000;
      const SETTLE_DELAY_IN_MILLISECONDS = 1500;

      app.changeTheme('obsidian');

      await waitUntil({
        message: 'the staged note to appear in the vault',
        predicate: () => Boolean(app.vault.getFileByPath(subjectNotePath)),
        timeoutInMilliseconds: SETTLE_TIMEOUT_IN_MILLISECONDS
      });

      // The phone font size, and no inline title: each note opens with its own
      // `# H1`, so the inline title doubles it.
      await useVaultConfig({ values: { baseFontSize: fontSizeInPixels, showInlineTitle: false } });
      app.updateFontSize();
      app.updateInlineTitleDisplay();

      await sleep(SETTLE_DELAY_IN_MILLISECONDS);

      return { isVaultReady: Boolean(app.vault.getFileByPath(subjectNotePath)) };
    },
    input: {
      fontSizeInPixels: MOBILE_FONT_SIZE_IN_PIXELS,
      subjectNotePath: SUBJECT_NOTE_PATH
    },
    vaultPath: vaultPath()
  });

  // The plugin reads its settings on load, and on the device it is already
  // loaded before the vault is synced: on 2026-12-19 the synced `data.json`
  // named the scripts folder while the running plugin still held the empty
  // default, so registration found no folder and registered nothing. Reloading
  // it, as the desktop suite does, puts the staged settings in force. Not
  // waiting for registration in here: see below.
  await evalInObsidian({
    async callback({ app, pluginId }): Promise<void> {
      await app.plugins.disablePlugin(pluginId);
      await app.plugins.enablePlugin(pluginId);
    },
    input: { pluginId: PLUGIN_ID },
    vaultPath: vaultPath()
  });

  // Polled from HERE rather than with an in-closure `waitUntil`: registering a
  // script requires it, which compiles it through babel, and the first one in a
  // fresh session also loads babel itself. On a phone that runs past the Appium
  // per-call cap, so the wait has to live outside any single call.
  await waitForScriptCommands();
});

describe('mobile store screenshots', () => {
  it('stages the fixtures the shots are framed on', () => {
    // Surfaced as an assertion because vitest swallows console output from an
    // integration worker, and a silently-wrong layout produces five bad images
    // without a single failure.
    expect(setupDiagnostics).toMatchObject({ isVaultReady: true });
  });

  it('1 - runnable snippets sitting in a note', async () => {
    const buttonCount = await openNote('preview', SUBJECT_NOTE_PATH);
    expect(buttonCount).toBeGreaterThan(1);
    await shoot(1, 'Runnable JavaScript and TypeScript, on your phone');
  });

  it('2 - the result of tapping one', async () => {
    const output = await tapFirstButton(EXPECTED_RESULT_FRAGMENT);
    expect(output).toContain(EXPECTED_RESULT_FRAGMENT);
    await shoot(2, 'Tap it and the result appears underneath');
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
    await shootWithSoftKeyboard(4, 'Every script in your folder becomes a command');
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
 * `requireAsync` rather than `require`, because that is the form that works on a
 * phone — see the file comment.
 *
 * @returns The note's Markdown.
 */
function buildModuleNote(): string {
  return dedent`
    # Greeting

    Split the code out into a module and load it from the note:

    \`\`\`codescript-toolkit-button
    ---
    caption: Greet this vault
    ---
    const { greet } = await requireAsync('./greeting.ts');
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
 * Opens a staged note in the given mode.
 *
 * @param mode - `preview` to render the buttons, `source` to show the blocks.
 * @param notePath - Vault-relative path of the note.
 * @returns How many code buttons are on screen.
 */
async function openNote(mode: string, notePath: string): Promise<number> {
  return await evalInObsidian({
    async callback({ app, lib: { pressKey, waitUntil }, mode: viewMode, notePath: path }) {
      /*
       * Under the transport's ~30s per-closure cap, not at it.
       * Two waits and two settles share this one budget, so at 20_000 apiece the closure declared 43s.
       * The eval is killed at the cap first and reported as a bare transport timeout.
       * That names the harness rather than the wait that overran.
       * A note rendering lands in well under a second, so the smaller ceiling costs nothing.
       */
      const RENDER_TIMEOUT_IN_MILLISECONDS = 10_000;
      const SETTLE_DELAY_IN_MILLISECONDS = 1500;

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

      const file = app.vault.getFileByPath(path);
      if (!file) {
        throw new Error(`Note is missing from the vault: ${path}`);
      }

      const leaf = app.workspace.getLeaf(false);
      await leaf.openFile(file);
      await leaf.setViewState({
        state: { file: path, mode: viewMode, source: viewMode === 'source' },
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
    input: { mode, notePath },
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

  return await tapFirstButton(EXPECTED_MODULE_FRAGMENT);
}

/**
 * Captures the device screen, captions it, and writes it as
 * `images/screenshots/screenshot-mobile-<index>.png`.
 *
 * @param index - The 1-based listing position.
 * @param caption - The caption drawn across the bottom of the frame.
 */
async function shoot(index: number, caption: string): Promise<void> {
  const captured = await captureObsidianScreenshot({ vaultPath: vaultPath() });

  await writeFrame(index, caption, captured);
}

/**
 * Raises the soft keyboard, captures the DEVICE, and writes the frame.
 *
 * For a shot whose subject is a focused field. `captureObsidianScreenshot` cannot show a keyboard: it
 * drives Appium in the WebView context, so it photographs the page, and the IME is a system window that
 * is not part of the page — which left such a frame as a field over a large empty band, with the caption
 * band landing on the field and clipping the typed text.
 *
 * Two things are needed and both belong to the harness rather than here: the AVD is built with a hardware
 * keyboard attached, so Android suppresses the on-screen one until `withSoftKeyboardEnabled` lifts that
 * and puts the setting back exactly — including putting back a setting that had never been written, which
 * takes a delete rather than a write; and a WebView will not ask for an IME on programmatic focus alone,
 * so `raiseSoftKeyboard` lands a real touch on the field and then proves geometrically that it lifted,
 * because nothing in the page reports the keyboard.
 *
 * A device capture carries the status bar, whose clock, battery and radio icons change on every run, so the
 * band is painted out with `paintOutStatusBar` before the frame is captioned, which keeps the frame
 * byte-reproducible. A shot with no focused field keeps
 * {@link shoot} and stays reproducible — a real phone shows no keyboard there either, so raising one
 * would make that frame less true rather than more.
 *
 * @param index - The 1-based listing position.
 * @param caption - The caption drawn across the bottom of the frame.
 */
async function shootWithSoftKeyboard(index: number, caption: string): Promise<void> {
  const captured = await withSoftKeyboardEnabled({
    async callback() {
      await raiseSoftKeyboard({
        deviceId,
        inputSelector: PALETTE_INPUT_SELECTOR,
        vaultPath: vaultPath()
      });

      return await captureDeviceScreenshot({ deviceId });
    },
    deviceId
  });

  await writeFrame(index, caption, await paintOutStatusBar(captured, { heightInPixels: STATUS_BAR_HEIGHT_IN_PIXELS }));
}

/**
 * Taps the first on-screen code button and waits for its results panel to fill.
 *
 * @param expectedResultFragment - Text the run must produce.
 * @returns The text the run produced.
 */
async function tapFirstButton(expectedResultFragment: string): Promise<string> {
  return await evalInObsidian({
    async callback({ expectedFragment, lib: { clickElement, waitUntil } }) {
      const RUN_TIMEOUT_IN_MILLISECONDS = 20_000;
      const SETTLE_DELAY_IN_MILLISECONDS = 1500;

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

      await clickElement({ element: button });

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

function vaultPath(): string {
  return getTemporaryVault().path;
}

/**
 * Waits, from the Node side, for the staged scripts to register as commands.
 *
 * @throws When they have not registered within the deadline.
 */
async function waitForScriptCommands(): Promise<void> {
  const ATTEMPTS = 30;
  const INTERVAL_IN_MILLISECONDS = 4000;

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const count = await evalInObsidian({
      callback({ app }) {
        return Object.keys(app.commands.commands).filter((id) => id.includes('invoke-script-file-')).length;
      },
      vaultPath: vaultPath()
    });

    if (count > 2) {
      return;
    }

    await sleepInNode({ milliseconds: INTERVAL_IN_MILLISECONDS });
  }

  // Says what the plugin saw, so a repeat of the 2026-12-09 failure is
  // readable instead of a bare timeout.
  const diagnostics = await evalInObsidian({
    async callback({ app, pluginId, scriptsFolder, startupTrustKey, trustKey }) {
      // The plugin's in-memory setting, not the file: on 2026-12-19 `data.json` on the device named the folder while
      // the running plugin still held the empty default.
      const plugin = app.plugins.getPlugin(pluginId) as null | SettingsHoldingPlugin;
      return {
        isPluginEnabled: app.plugins.enabledPlugins.has(pluginId),
        openModals: [...document.querySelectorAll('.modal-container .modal-title')].map((title) => title.textContent),
        scriptsFolderListing: await app.vault.adapter.list(scriptsFolder).catch(String),
        settingsFolder: plugin?.pluginSettingsComponent?.settings.getInvocableScriptsFolder(),
        trustedFolders: app.loadLocalStorage(trustKey),
        trustedStartupScripts: app.loadLocalStorage(startupTrustKey)
      };
    },
    input: {
      pluginId: PLUGIN_ID,
      scriptsFolder: SCRIPTS_FOLDER,
      startupTrustKey: TRUSTED_STARTUP_SCRIPTS_KEY,
      trustKey: TRUSTED_INVOCABLE_SCRIPTS_FOLDER_KEY
    },
    vaultPath: vaultPath()
  });

  throw new Error(`The staged scripts never registered as commands. ${JSON.stringify(diagnostics)}`);
}

/**
 * Asserts the frame is the store size, captions it, and writes it out.
 *
 * @param index - The 1-based listing position.
 * @param caption - The caption drawn across the bottom of the frame.
 * @param captured - The raw PNG, from either capture route.
 */
async function writeFrame(index: number, caption: string, captured: Uint8Array): Promise<void> {
  // The AVD is 900x1600, so the device frame IS the store's size. Asserting it
  // here is what keeps that true: run this against any other AVD and it fails
  // loudly instead of quietly shipping an off-spec image.
  expect(readPngDimensions(captured)).toStrictEqual({
    heightInPixels: HEIGHT_IN_PIXELS,
    widthInPixels: WIDTH_IN_PIXELS
  });

  // Captioned AFTER capture, so the frame stays an untouched device screenshot
  // and rewording a label needs no re-shoot.
  const labeled = await labelScreenshot(captured, { text: caption });

  mkdirSync(IMAGES_DIRECTORY, { recursive: true });
  writeFileSync(join(IMAGES_DIRECTORY, `screenshot-mobile-${String(index)}.png`), labeled);
}
