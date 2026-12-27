import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { OldCodeBlockNamesReplacer } from '../code-block-names/old-code-block-names-replacer.ts';

import { ReplaceOldCodeBlockNamesCommandHandler } from './replace-old-code-block-names-command-handler.ts';

describe('ReplaceOldCodeBlockNamesCommandHandler', () => {
  it('should replace the names when executed', async () => {
    const replace = vi.fn<OldCodeBlockNamesReplacer['replace']>().mockResolvedValue();

    await new ReplaceOldCodeBlockNamesCommandHandler(strictProxy<OldCodeBlockNamesReplacer>({ replace })).execute();

    expect(replace).toHaveBeenCalledOnce();
  });
});
