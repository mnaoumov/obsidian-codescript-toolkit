import type {
  File,
  PluginObject,
  PluginPass
} from '@babel/core';
import type { Visitor } from '@babel/traverse';

import { transform as babelTransform } from '@babel/standalone';
import { noop } from '@mnaoumov/typescript-lib/function';
import { ValueWrapper } from '@mnaoumov/typescript-lib/value-wrapper';

export interface BabelPluginBaseTransformParams {
  readonly code: string;
  readonly filename: string;
  readonly folder?: string;
}

export interface TransformResult<Data> {
  readonly data: Data;
  readonly error?: Error;
  readonly transformedCode: string;
}

export abstract class BabelPluginBase<Data = unknown> {
  protected constructor(public readonly data: Data) {
    noop();
  }

  public transform(params: BabelPluginBaseTransformParams): TransformResult<Data> {
    const { code, filename, folder } = params;
    try {
      const result = babelTransform(code, {
        filename,
        // eslint-disable-next-line unicorn/name-replacements -- Named by a dependency's API - Obsidian's MetadataCache/Vault and Babel's InputOptions.
        parserOpts: {
          allowReturnOutsideFunction: true
        },
        plugins: [
          (): PluginObject => this.getPluginObject()
        ],
        presets: ['typescript'],
        sourceMaps: 'inline',
        ...(folder !== undefined && { cwd: folder })
      });

      if (result.code === null || result.code === undefined) {
        throw new Error('Unknown error.');
      }

      return {
        data: this.data,
        transformedCode: result.code
      };
    } catch (error) {
      return {
        data: this.data,
        error: error as Error,
        transformedCode: ''
      };
    }
  }

  protected getVisitor(): Visitor<PluginPass> {
    noop();
    return {};
  }

  private getInherits(): PluginObject['inherits'] {
    return undefined;
  }

  private getPluginObject(): PluginObject {
    const thisWrapper = ValueWrapper.of(this);
    const visitor = this.getVisitor();
    const inherits = this.getInherits();

    // eslint-disable-next-line unicorn/name-replacements -- Named by a dependency's API - Obsidian's MetadataCache/Vault and Babel's InputOptions.
    function manipulateOptions(options: unknown, parserOpts: unknown): void {
      thisWrapper.value.manipulateOptions(options, parserOpts);
    }

    function pre(this: PluginPass, file: File): void {
      thisWrapper.value.pre(this, file);
    }

    function post(this: PluginPass, file: File): void {
      thisWrapper.value.post(this, file);
    }

    return {
      manipulateOptions,
      post,
      pre,
      visitor,
      ...(inherits !== undefined && { inherits })
    };
  }

  private manipulateOptions(_options: unknown, _parserOptions: unknown): void {
    noop();
  }

  private post(_state: PluginPass, _file: File): void {
    noop();
  }

  private pre(_state: PluginPass, _file: File): void {
    noop();
  }
}
