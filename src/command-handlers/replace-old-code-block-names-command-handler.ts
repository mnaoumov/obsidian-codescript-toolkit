import { GlobalCommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/global-command-handler';

import type { OldCodeBlockNamesReplacer } from '../code-block-names/old-code-block-names-replacer.ts';

export class ReplaceOldCodeBlockNamesCommandHandler extends GlobalCommandHandler {
  public constructor(private readonly oldCodeBlockNamesReplacer: OldCodeBlockNamesReplacer) {
    super({
      icon: 'replace-all',
      id: 'replace-old-code-block-names',
      name: 'Replace old code block names'
    });
  }

  public override async execute(): Promise<void> {
    await this.oldCodeBlockNamesReplacer.replace();
  }
}
