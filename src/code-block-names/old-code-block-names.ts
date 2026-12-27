import type { RemarkNode } from '@mnaoumov/obsidian-markdown-parser-metadata/remark';
import type { Code } from 'mdast';

import { parseRemark } from '@mnaoumov/obsidian-markdown-parser-metadata/remark';
import { ensureNonNullable } from '@mnaoumov/typescript-lib/type-guards';
import { remark } from 'remark';
import remarkParse from 'remark-parse';
import { visit } from 'unist-util-visit';

import { OLD_TO_NEW_CODE_BLOCK_LANGUAGES } from './code-block-languages.ts';

/**
 * The result of {@link replaceOldCodeBlockNames} and {@link replaceOldCodeBlockNamesInCanvas}.
 */
export interface ReplaceOldCodeBlockNamesResult {
  /**
   * The content with the names replaced. Everything but the names is unchanged.
   */
  readonly content: string;

  /**
   * How many blocks with an old name are shown as an example inside another code block. They are text, not blocks, so
   * they are left alone.
   */
  readonly exampleCount: number;

  /**
   * How many names were replaced.
   */
  readonly replacedCount: number;
}

interface CanvasContent {
  readonly nodes?: CanvasNode[];
}

interface CanvasNode {
  readonly text?: unknown;
  readonly type?: unknown;
}

interface FenceStartOffsets {
  readonly exampleCount: number;
  readonly offsets: Set<number>;
}

const OLD_NAMES_PATTERN = [...OLD_TO_NEW_CODE_BLOCK_LANGUAGES.keys()].join('|');
const OLD_NAME_REG_EXP = new RegExp(OLD_NAMES_PATTERN);
const FENCE_REG_EXP = new RegExp(`(?<Fence>(?:\`{3,}|~{3,})[ \\t]*)(?<Name>${OLD_NAMES_PATTERN})(?=\\s|$)`, 'y');
const EXAMPLE_REG_EXP = new RegExp(`^[ \\t>]*(?:[-*+] +|\\d+[.)] +)?(?:\`{3,}|~{3,})[ \\t]*(?:${OLD_NAMES_PATTERN})(?=\\s|$)`, 'gm');
const JSON_STRING_REG_EXP = /"(?:[^"\\]|\\.)*"/g;

/**
 * Replaces the old code block names in a note.
 *
 * @param markdown - The content of the note.
 * @returns The {@link ReplaceOldCodeBlockNamesResult}.
 */
export function replaceOldCodeBlockNames(markdown: string): ReplaceOldCodeBlockNamesResult {
  // Parsing is slow next to reading, and most notes have no such block.
  if (!OLD_NAME_REG_EXP.test(markdown)) {
    return { content: markdown, exampleCount: 0, replacedCount: 0 };
  }

  const { exampleCount, offsets } = findFenceStartOffsets(markdown);
  let content = '';
  let lastOffset = 0;
  let replacedCount = 0;

  for (const offset of [...offsets].sort((a, b) => a - b)) {
    FENCE_REG_EXP.lastIndex = offset;
    const match = FENCE_REG_EXP.exec(markdown);
    const name = match?.groups?.['Name'];
    if (!match || name === undefined) {
      continue;
    }

    const nameOffset = offset + match[0].length - name.length;
    content += markdown.slice(lastOffset, nameOffset) + ensureNonNullable(OLD_TO_NEW_CODE_BLOCK_LANGUAGES.get(name));
    lastOffset = nameOffset + name.length;
    replacedCount++;
  }

  return { content: content + markdown.slice(lastOffset), exampleCount, replacedCount };
}

/**
 * Replaces the old code block names in the text cards of a canvas.
 *
 * @param canvasJson - The content of the canvas file.
 * @returns The {@link ReplaceOldCodeBlockNamesResult}. A file that is not a valid canvas is left alone.
 */
export function replaceOldCodeBlockNamesInCanvas(canvasJson: string): ReplaceOldCodeBlockNamesResult {
  let exampleCount = 0;
  let replacedCount = 0;
  const newTexts = new Map<string, string>();

  if (OLD_NAME_REG_EXP.test(canvasJson)) {
    for (const text of getCanvasCardTexts(canvasJson)) {
      const result = replaceOldCodeBlockNames(text);
      exampleCount += result.exampleCount;
      replacedCount += result.replacedCount;
      if (result.replacedCount > 0) {
        newTexts.set(text, result.content);
      }
    }
  }

  if (newTexts.size === 0) {
    return { content: canvasJson, exampleCount, replacedCount };
  }

  // Only the string of each changed card is written again, so the formatting of the file stays.
  const content = canvasJson.replaceAll(JSON_STRING_REG_EXP, (literal) => {
    const newText = newTexts.get(JSON.parse(literal) as string);
    return newText === undefined ? literal : JSON.stringify(newText);
  });
  return { content, exampleCount, replacedCount };
}

function addFenceStartOffset(offsets: Set<number>, offset: number | undefined): void {
  /* v8 ignore start -- Both parsers always give a parsed code block its position. */
  if (offset === undefined) {
    return;
  }
  /* v8 ignore stop */
  offsets.add(offset);
}

function findFenceStartOffsets(markdown: string): FenceStartOffsets {
  const offsets = new Set<number>();
  let exampleCount = 0;

  // The engine of Obsidian's reading view, which decides what renders as a button.
  visitRemarkNode(parseRemark(markdown), (node) => {
    if (node.type !== 'code') {
      return;
    }
    addFenceStartOffset(offsets, node.position?.start.offset);
    exampleCount += node.value.match(EXAMPLE_REG_EXP)?.length ?? 0;
  });

  // The parser that reads a script from a note. Unlike Obsidian, it also sees a script hidden in a `%%` comment.
  visit(remark().use(remarkParse).parse(markdown), 'code', (code: Code) => {
    addFenceStartOffset(offsets, code.position?.start.offset);
  });

  return { exampleCount, offsets };
}

function getCanvasCardTexts(canvasJson: string): string[] {
  let canvasContent: CanvasContent | null;
  try {
    canvasContent = JSON.parse(canvasJson) as CanvasContent | null;
  } catch {
    return [];
  }

  return Array.isArray(canvasContent?.nodes)
    ? canvasContent.nodes
      .filter((node) => node.type === 'text')
      .map((node) => node.text)
      .filter((text): text is string => typeof text === 'string')
    : [];
}

function visitRemarkNode(node: RemarkNode, visitor: (node: RemarkNode) => void): void {
  visitor(node);
  if ('children' in node) {
    for (const child of node.children) {
      visitRemarkNode(child, visitor);
    }
  }
}
