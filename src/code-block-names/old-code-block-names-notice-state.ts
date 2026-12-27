/**
 * Whether the plugin still looks for old code block names when Obsidian starts.
 */
export enum OldCodeBlockNamesNoticeState {
  /**
   * The user asked not to be told again. The hint under each block with an old name is hidden too.
   */
  Dismissed = 'Dismissed',

  /**
   * No old name was left in the vault at the last look.
   */
  Done = 'Done',

  /**
   * The vault was not looked through yet, or it still has old names.
   */
  Pending = 'Pending'
}
