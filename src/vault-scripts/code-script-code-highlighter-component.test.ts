import type { MarkdownPostProcessorRegistrar } from '@mnaoumov/obsidian-lib/markdown-post-processor-registrar';
import type {
  Cm5EditorConfiguration,
  Cm5Mode,
  Cm5ModeFactory,
  CodeMirrorModule,
  Grammar,
  PrismModule
} from '@obsidian-typings/obsidian-public-latest';
import type { MarkdownPostProcessorContext } from 'obsidian';

import {
  registerAsyncErrorEventHandler,
  startAsyncErrorIgnoreContext
} from '@mnaoumov/typescript-lib/error';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { ensureNonNullable } from '@mnaoumov/typescript-lib/type-guards';
import { MarkdownPreviewRenderer } from 'obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import {
  CODE_SCRIPT_BLOCK_LANGUAGE,
  OLD_CODE_SCRIPT_BLOCK_LANGUAGE
} from '../code-block-names/code-block-languages.ts';
import { CodeScriptCodeHighlighterComponent } from './code-script-code-highlighter-component.ts';

interface Mocks {
  readonly getMode: ReturnType<typeof createGetModeMock>;
  readonly highlightElement: ReturnType<typeof vi.fn<PrismModule['highlightElement']>>;
  readonly modes: CodeMirrorModule['modes'];
  readonly postProcess: (this: void, element: HTMLElement) => Promise<void>;
  readonly prism: PrismModule;
  readonly registerMarkdownPostProcessor: MarkdownPostProcessorRegistrar['registerMarkdownPostProcessor'];
}

const { loadPrismMock } = vi.hoisted(() => ({
  loadPrismMock: vi.fn()
}));

vi.mock('@obsidian-typings/obsidian-public-latest/implementations', () => ({
  loadPrism: loadPrismMock
}));

const FENCE_CODE = 'const x = 1;';
const TYPESCRIPT_GRAMMAR: Grammar = { keyword: /\bconst\b/ };

describe('CodeScriptCodeHighlighterComponent', () => {
  let mocks: Mocks;
  let component: CodeScriptCodeHighlighterComponent;

  beforeEach(() => {
    Object.assign(MarkdownPreviewRenderer, { codeBlockPostProcessors: {} });
    mocks = createMocks();
    mocks.prism.languages['typescript'] = TYPESCRIPT_GRAMMAR;
    component = new CodeScriptCodeHighlighterComponent({ registerMarkdownPostProcessor: mocks.registerMarkdownPostProcessor });
  });

  describe('onloadAsync', () => {
    it('should register the editor mode for the new and the old name', async () => {
      await component.loadWithPromises();

      expect(Object.keys(mocks.modes)).toEqual([CODE_SCRIPT_BLOCK_LANGUAGE, OLD_CODE_SCRIPT_BLOCK_LANGUAGE]);
    });

    it('should leave the old name to another plugin that uses it', async () => {
      Object.assign(MarkdownPreviewRenderer, { codeBlockPostProcessors: { [OLD_CODE_SCRIPT_BLOCK_LANGUAGE]: vi.fn() } });

      await component.loadWithPromises();
      await mocks.postProcess(createSection(OLD_CODE_SCRIPT_BLOCK_LANGUAGE));

      expect(Object.keys(mocks.modes)).toEqual([CODE_SCRIPT_BLOCK_LANGUAGE]);
      expect(mocks.highlightElement).not.toHaveBeenCalled();
    });

    it('should highlight the fence as TypeScript in the editor', async () => {
      await component.loadWithPromises();

      const config = castTo<Cm5EditorConfiguration>({ indentUnit: 2 });
      mocks.modes[CODE_SCRIPT_BLOCK_LANGUAGE]?.(config);

      expect(mocks.getMode).toHaveBeenCalledWith(config, 'text/typescript');
    });

    it('should not load Prism', async () => {
      await component.loadWithPromises();

      expect(loadPrismMock).not.toHaveBeenCalled();
    });

    it('should remove the editor mode when unloaded', async () => {
      await component.loadWithPromises();

      component.unload();

      // eslint-disable-next-line unicorn/no-computed-property-existence-check -- The key is a constant module identifier, and the check is on a mock registry object.
      expect(CODE_SCRIPT_BLOCK_LANGUAGE in mocks.modes).toBe(false);
    });
  });

  describe('post-processor', () => {
    it('should not load Prism for an element without a script fence', async () => {
      await component.loadWithPromises();

      await mocks.postProcess(createSection('typescript'));

      expect(loadPrismMock).not.toHaveBeenCalled();
    });

    it.each([
      CODE_SCRIPT_BLOCK_LANGUAGE,
      OLD_CODE_SCRIPT_BLOCK_LANGUAGE
    ])('should alias the %s Prism language to typescript and highlight the fence', async (language) => {
      await component.loadWithPromises();
      const sectionEl = createSection(language);

      await mocks.postProcess(sectionEl);

      expect(mocks.prism.languages[language]).toBe(TYPESCRIPT_GRAMMAR);
      expect(mocks.highlightElement.mock.calls).toEqual([[sectionEl.querySelector(':scope code')]]);
    });

    it('should register the language once and highlight every fence rendered meanwhile', async () => {
      await component.loadWithPromises();

      await Promise.all([
        mocks.postProcess(createSection(CODE_SCRIPT_BLOCK_LANGUAGE)),
        mocks.postProcess(createSection(CODE_SCRIPT_BLOCK_LANGUAGE))
      ]);

      expect(mocks.highlightElement).toHaveBeenCalledTimes(2);
      component.unload();
      // eslint-disable-next-line unicorn/no-computed-property-existence-check -- The key is a constant module identifier, and the check is on a mock registry object.
      expect(CODE_SCRIPT_BLOCK_LANGUAGE in mocks.prism.languages).toBe(false);
    });

    it('should leave the fence to Obsidian once the language is registered', async () => {
      await component.loadWithPromises();
      await mocks.postProcess(createSection(CODE_SCRIPT_BLOCK_LANGUAGE));
      mocks.highlightElement.mockClear();

      await mocks.postProcess(createSection(CODE_SCRIPT_BLOCK_LANGUAGE));

      expect(mocks.highlightElement).not.toHaveBeenCalled();
    });

    it('should report a failed registration without rejecting the render', async () => {
      delete mocks.prism.languages['typescript'];
      const errorHandler = vi.fn();
      using _ignoreContext = startAsyncErrorIgnoreContext();
      using _registration = registerAsyncErrorEventHandler(errorHandler);
      await component.loadWithPromises();

      await expect(mocks.postProcess(createSection(CODE_SCRIPT_BLOCK_LANGUAGE))).resolves.toBeUndefined();

      expect(errorHandler).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        cause: new Error('Prism language "typescript" is not registered.')
      }));
    });

    it('should stay quiet when unloaded while Prism loads', async () => {
      const errorHandler = vi.fn();
      using _registration = registerAsyncErrorEventHandler(errorHandler);
      await component.loadWithPromises();

      const processing = mocks.postProcess(createSection(CODE_SCRIPT_BLOCK_LANGUAGE));
      component.unload();
      await processing;

      expect(errorHandler).not.toHaveBeenCalled();
      expect(mocks.highlightElement).not.toHaveBeenCalled();
    });
  });
});

function createGetModeMock(): ReturnType<typeof vi.fn<(config: Cm5EditorConfiguration, modeSpec: string) => Cm5Mode<unknown>>> {
  return vi.fn<(config: Cm5EditorConfiguration, modeSpec: string) => Cm5Mode<unknown>>(() => castTo<Cm5Mode<unknown>>({}));
}

/**
 * Builds the two Obsidian runtime globals the base `SyntaxHighlightingComponent` talks to.
 *
 * Neither is modeled by `obsidian-test-mocks` — its `loadPrism` resolves to an empty object and there is no
 * `window.CodeMirror` at all — so supplementing them here is the sanctioned test double, mirroring the base
 * component's own suite in `@mnaoumov/obsidian-lib`. `strictProxy` is deliberately NOT used: reading a
 * not-yet-registered language or mode as `undefined` is exactly the behavior under test.
 *
 * @returns The mocked registries.
 */
function createMocks(): Mocks {
  const modes: CodeMirrorModule['modes'] = {};
  const getMode = createGetModeMock();

  window.CodeMirror = castTo<CodeMirrorModule>({
    defineMode: (name: string, modeFactory: Cm5ModeFactory<unknown>): void => {
      modes[name] = modeFactory;
    },
    getMode,
    modes
  });

  const highlightElement = vi.fn<PrismModule['highlightElement']>();
  const prism = castTo<PrismModule>({ highlightElement, languages: {} });
  loadPrismMock.mockReset();
  loadPrismMock.mockResolvedValue(prism);

  const registerMarkdownPostProcessor = vi.fn<MarkdownPostProcessorRegistrar['registerMarkdownPostProcessor']>();

  return {
    getMode,
    highlightElement,
    modes,
    async postProcess(element): Promise<void> {
      const [params] = ensureNonNullable(registerMarkdownPostProcessor.mock.calls[0]);
      await params.postProcessor(element, castTo<MarkdownPostProcessorContext>({}));
    },
    prism,
    registerMarkdownPostProcessor
  };
}

function createSection(language: string): HTMLElement {
  const sectionEl = createDiv();
  sectionEl.createEl('pre').createEl('code', { cls: `language-${language}`, text: FENCE_CODE });
  return sectionEl;
}
