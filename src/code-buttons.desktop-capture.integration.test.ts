/**
 * @file
 *
 * Records the README's hero film: a note with two code buttons, the first clicked and its result appearing under it,
 * then the second, a TypeScript one, clicked the same way.
 *
 * It writes PNG frames and a manifest into `demo-films/code-buttons/` through `startFilm()`, and
 * `npm run capture:films` then encodes them into `images/films/` with `encode-demo-films`. The frames are ignored by
 * git; the GIF, the MP4 and the poster are committed.
 *
 * **The film ends on the frame it began with**, so the GIF does not jump when it repeats: the last step re-renders the
 * note, which drops both results panels, and shoots again. `encode-demo-films --loop=fail` refuses the film otherwise.
 * The note is re-rendered in place rather than reopened, because a reopened note lights the tab's back arrow.
 *
 * Excluded from `npm run test:integration` by its file name, and routed by file to the `capture-films:desktop` project
 * in `scripts/vitest-config.ts`.
 */

import type {
  MarkdownView,
  WorkspaceSidedock
} from 'obsidian';

import { startFilm } from '@mnaoumov/obsidian-dev-toolkit/demo-films/film-recorder';
import dedent from 'dedent';
import { join } from 'node:path';
import process from 'node:process';
import {
  applyObsidianTheme,
  captureObsidianScreenshot,
  evalInObsidian,
  pollInObsidian,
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

/**
 * The README film shape: 1200x720 CSS pixels, shown at width 600.
 */
const WIDTH_IN_PIXELS = 1200;
const HEIGHT_IN_PIXELS = 720;

const FILMS_DIRECTORY = join(process.cwd(), 'demo-films');
const FILM_NAME = 'code-buttons';

const NOTE_PATH = 'Vault stats.md';

const BUTTON_SELECTOR = '.fix-require-modules-run-button';
const PANEL_SELECTOR = '.fix-require-modules.console-log-container';

/**
 * A render settle: a poll can say the state behind a frame has arrived, never that its pixels have.
 */
const SETTLE_DELAY_IN_MILLISECONDS = 900;

const WAIT_TIMEOUT_IN_MILLISECONDS = 60_000;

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

  vault.populate({
    [NOTE_PATH]: buildNote(),
    'Projects/Alpha.md': '# Alpha\n',
    'Projects/Beta.md': '# Beta\n',
    'Reading list.md': '# Reading list\n'
  });
  await vault.syncToDevice();

  await applyObsidianTheme({ theme: 'dark', vaultPath: vaultPath() });

  await pollInObsidian({
    input: { notePath: NOTE_PATH },
    poll({ app, notePath }): boolean {
      return app.vault.getFileByPath(notePath) !== null;
    },
    async start({ app, lib: { useVaultConfig } }): Promise<void> {
      // The note is the subject, so both sidebars give the frame to it.
      app.workspace.leftSplit.collapse();
      (app.workspace.rightSplit as WorkspaceSidedock).setSize(0);
      app.workspace.rightSplit.collapse();
      // The note's own heading names it; the inline title would only repeat it.
      await useVaultConfig({ values: { showInlineTitle: false } });
      app.updateInlineTitleDisplay();
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the staged note never became readable',
    until: (isPresent: boolean): boolean => isPresent,
    vaultPath: vaultPath()
  });

  await pollInObsidian({
    input: { buttonSelector: BUTTON_SELECTOR, notePath: NOTE_PATH },
    poll({ buttonSelector }): number {
      return [...document.querySelectorAll(buttonSelector)].filter((el) => el.getBoundingClientRect().width > 0).length;
    },
    async start({ app, notePath }): Promise<void> {
      const note = app.vault.getFileByPath(notePath);
      if (!note) {
        throw new Error('The staged note is missing.');
      }

      // A fresh tab, and every other tab closed, so the tab bar has no history to show.
      const leaf = app.workspace.getLeaf('tab');
      await leaf.openFile(note, { active: true, state: { mode: 'preview' } });
      for (const other of app.workspace.getLeavesOfType('empty')) {
        other.detach();
      }
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the code buttons never rendered',
    until: (count: number): boolean => count === 2,
    vaultPath: vaultPath()
  });
  await settle();
});

describe('desktop demo film', () => {
  it('code-buttons - click a button in a note and see its result', async () => {
    const film = await startFilm({ filmsFolder: FILMS_DIRECTORY, name: FILM_NAME, theme: 'dark' });

    await film.shot(await shoot(), { caption: 'A code button lives in your note', hold: 1.5 });

    await clickButton(0, 'markdown notes');
    await film.shot(await shoot(), { caption: 'Click it, and its result appears under it', hold: 1.8 });

    await clickButton(1, 'The long way round');
    await film.shot(await shoot(), { caption: 'TypeScript runs too, types and all', hold: 1.8 });

    await resetNote();
    await film.shot(await shoot(), { caption: 'A code button lives in your note', hold: 0.5 });

    const manifest = await film.finish();
    expect(manifest.frames).toHaveLength(4);
  });
});

/**
 * Builds the staged note: two buttons, because one looks like a toy. The first reads the vault through the Obsidian
 * API, the second is TypeScript with an interface plain JavaScript would reject.
 *
 * @returns The note's Markdown.
 */
function buildNote(): string {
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
 * Clicks the on-screen code button at the given index, and waits until the results panel under it shows the expected
 * text.
 *
 * @param index - Which on-screen button, from the top.
 * @param expectedFragment - Text the button's result must contain.
 */
async function clickButton(index: number, expectedFragment: string): Promise<void> {
  await pollInObsidian({
    input: { buttonIndex: index, buttonSelector: BUTTON_SELECTOR, panelSelector: PANEL_SELECTOR },
    poll({ buttonIndex, panelSelector }): string {
      // Obsidian keeps a note's previous render in the document, detached and zero-sized, so only on-screen copies
      // count.
      const panels = [...document.querySelectorAll(panelSelector)].filter((el) => el.getBoundingClientRect().width > 0);
      return panels[buttonIndex]?.textContent ?? '';
    },
    start({ buttonIndex, buttonSelector }): void {
      const buttons = [...document.querySelectorAll(buttonSelector)].filter((el) => el.getBoundingClientRect().width > 0);
      const button = buttons[buttonIndex];
      if (!(button instanceof HTMLElement)) {
        throw new TypeError(`No on-screen code button at index ${String(buttonIndex)}.`);
      }

      button.click();
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: `the results panel never showed ${expectedFragment}`,
    until: (text: string): boolean => text.includes(expectedFragment),
    vaultPath: vaultPath()
  });
  await settle();
}

/**
 * Re-renders the note in place, which drops both results panels, and waits until the two buttons are back with
 * nothing under them.
 */
async function resetNote(): Promise<void> {
  await pollInObsidian({
    input: { buttonSelector: BUTTON_SELECTOR, panelSelector: PANEL_SELECTOR },
    poll({ buttonSelector, panelSelector }): string {
      const buttons = [...document.querySelectorAll(buttonSelector)].filter((el) => el.getBoundingClientRect().width > 0);
      const panels = [...document.querySelectorAll(panelSelector)].filter((el) => el.getBoundingClientRect().width > 0);
      return `${String(buttons.length)}:${panels.map((panel) => panel.textContent).join('')}`;
    },
    start({ app }): void {
      const view = app.workspace.getActiveFileView();
      if (!view || !('previewMode' in view)) {
        throw new Error('The staged note is not open in a markdown view.');
      }

      (view as MarkdownView).previewMode.rerender(true);
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the re-rendered note never showed its two buttons without results',
    until: (state: string): boolean => state === '2:',
    vaultPath: vaultPath()
  });
  await settle();
}

async function settle(): Promise<void> {
  await evalInObsidian({
    async callback({ settleDelayInMilliseconds }): Promise<void> {
      await sleep(settleDelayInMilliseconds);
    },
    input: { settleDelayInMilliseconds: SETTLE_DELAY_IN_MILLISECONDS },
    vaultPath: vaultPath()
  });
}

async function shoot(): Promise<Uint8Array> {
  const bytes = await captureObsidianScreenshot({
    heightInPixels: HEIGHT_IN_PIXELS,
    vaultPath: vaultPath(),
    widthInPixels: WIDTH_IN_PIXELS
  });

  expect(readPngDimensions(bytes)).toStrictEqual({
    heightInPixels: HEIGHT_IN_PIXELS,
    widthInPixels: WIDTH_IN_PIXELS
  });

  return bytes;
}

function vaultPath(): string {
  return getTemporaryVault().path;
}
