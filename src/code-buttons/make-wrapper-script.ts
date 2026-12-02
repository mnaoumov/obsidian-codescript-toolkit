import { SequentialBabelPlugin } from '../babel/combine-babel-plugins.ts';
import { ConvertToCommonJsBabelPlugin } from '../babel/convert-to-common-js-babel-plugin.ts';
import { ReplaceDynamicImportBabelPlugin } from '../babel/replace-dynamic-import-babel-plugin.ts';
import { WrapForCodeBlockBabelPlugin } from '../babel/wrap-for-code-block-babel-plugin.ts';

/**
 * Parameters for {@link makeWrapperScript}.
 */
export interface MakeWrapperScriptParams {
  /**
   * Whether the value of the last expression is logged to the wrapper's console.
   */
  readonly shouldAutoOutput: boolean;

  /**
   * Whether an `undefined` last expression is logged too.
   */
  readonly shouldAutoOutputUndefined: boolean;

  /**
   * The code to wrap.
   */
  readonly source: string;

  /**
   * The file name the transpiler reports the code under.
   */
  readonly sourceFileName: string;

  /**
   * The vault folder the code's relative paths resolve from.
   */
  readonly sourceFolder: string;
}

/**
 * Wraps a piece of code the way a code button runs it: a CommonJS module whose `module.exports` is a function taking
 * the code button context, which gives the code `app` and the context's console.
 *
 * @param params - The parameters.
 * @returns The wrapped code.
 */
export function makeWrapperScript(params: MakeWrapperScriptParams): string {
  const {
    shouldAutoOutput,
    shouldAutoOutputUndefined,
    source,
    sourceFileName,
    sourceFolder
  } = params;
  const result = new SequentialBabelPlugin([
    new ConvertToCommonJsBabelPlugin(),
    new WrapForCodeBlockBabelPlugin({ shouldAutoOutput, shouldAutoOutputUndefined }),
    new ReplaceDynamicImportBabelPlugin()
  ]).transform({
    code: source,
    filename: sourceFileName,
    folder: sourceFolder
  });

  if (result.error) {
    throw result.error;
  }

  return result.transformedCode;
}
