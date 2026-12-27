import type {
  Cm5EditorConfiguration,
  Cm5Mode,
  Cm5ModeFactory,
  CodeMirrorModule,
  PrismModule
} from '@obsidian-typings/obsidian-public-latest';

import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { MarkdownPreviewRenderer } from 'obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import {
  CODE_BUTTON_BLOCK_LANGUAGE,
  OLD_CODE_BUTTON_BLOCK_LANGUAGE
} from '../code-block-names/code-block-languages.ts';
import { CodeButtonCodeHighlighterComponent } from './code-button-code-highlighter-component.ts';

interface Mocks {
  readonly getMode: ReturnType<typeof createGetModeMock>;
  readonly modes: CodeMirrorModule['modes'];
  readonly prism: PrismModule;
}

const { loadPrismMock } = vi.hoisted(() => ({
  loadPrismMock: vi.fn()
}));

vi.mock('@obsidian-typings/obsidian-public-latest/implementations', () => ({
  loadPrism: loadPrismMock
}));

describe('CodeButtonCodeHighlighterComponent', () => {
  let mocks: Mocks;
  let component: CodeButtonCodeHighlighterComponent;

  beforeEach(() => {
    Object.assign(MarkdownPreviewRenderer, { codeBlockPostProcessors: {} });
    mocks = createMocks();
    component = new CodeButtonCodeHighlighterComponent();
  });

  describe('onloadAsync', () => {
    it('should register the editor mode for the new and the old name', async () => {
      await component.loadWithPromises();

      expect(Object.keys(mocks.modes)).toEqual([CODE_BUTTON_BLOCK_LANGUAGE, OLD_CODE_BUTTON_BLOCK_LANGUAGE]);
    });

    it('should leave the old name to another plugin that uses it', async () => {
      Object.assign(MarkdownPreviewRenderer, { codeBlockPostProcessors: { [OLD_CODE_BUTTON_BLOCK_LANGUAGE]: vi.fn() } });

      await component.loadWithPromises();

      expect(Object.keys(mocks.modes)).toEqual([CODE_BUTTON_BLOCK_LANGUAGE]);
    });

    it('should highlight the fence as TypeScript in the editor', async () => {
      await component.loadWithPromises();

      const config = castTo<Cm5EditorConfiguration>({ indentUnit: 2 });
      mocks.modes[CODE_BUTTON_BLOCK_LANGUAGE]?.(config);

      expect(mocks.getMode).toHaveBeenCalledWith(config, 'text/typescript');
    });

    it('should not register a Prism language, as the fence is replaced by a button in reading view', async () => {
      await component.loadWithPromises();

      expect(loadPrismMock).not.toHaveBeenCalled();
      expect(Object.hasOwn(mocks.prism.languages, CODE_BUTTON_BLOCK_LANGUAGE)).toBe(false);
    });

    it('should remove the editor mode when unloaded', async () => {
      await component.loadWithPromises();

      component.unload();

      // eslint-disable-next-line unicorn/no-computed-property-existence-check -- The key is a constant module identifier, and the check is on a mock registry object.
      expect(CODE_BUTTON_BLOCK_LANGUAGE in mocks.modes).toBe(false);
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

  const prism = castTo<PrismModule>({ languages: {} });
  loadPrismMock.mockReset();
  loadPrismMock.mockResolvedValue(prism);

  return { getMode, modes, prism };
}
