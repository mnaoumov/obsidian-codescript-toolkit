import type { Plugin } from 'esbuild';

import { build } from '@mnaoumov/obsidian-dev-toolkit/bundlers/esbuild';
import { wrapCliTask } from '@mnaoumov/typescript-dev-toolkit/cli-utils';

/*
 * `main.js` must stay under the 5 MB file-size limit of the Obsidian Sync Standard plan, or that plan does not sync
 * the plugin. Babel is most of the bundle, so the production build takes all of it from ONE pre-minified copy:
 *
 * 1. `@babel/standalone` resolves to its own `babel.min.js` instead of its full-size `babel.js`.
 * 2. The runtime imports of `@babel/types` and `@babel/core` resolve to the copies `@babel/standalone` already
 *    carries in its `packages` export, instead of bundling a second Babel beside it.
 *
 * Only the bundle changes: type-checking and unit tests keep the real packages.
 */
const BABEL_STANDALONE_MIN_JS = '@babel/standalone/babel.min.js';
const BABEL_STANDALONE_PACKAGE_NAMESPACE = 'babel-standalone-package';
const BABEL_STANDALONE_PACKAGE_MODULES = new Map<string, string>([
  ['@babel/core', `module.exports = { template: require('${BABEL_STANDALONE_MIN_JS}').packages.template.default };`],
  ['@babel/types', `module.exports = require('${BABEL_STANDALONE_MIN_JS}').packages.types;`]
]);

const babelStandalonePackagesPlugin: Plugin = {
  name: 'babel-standalone-packages',
  setup(pluginBuild) {
    pluginBuild.onResolve({ filter: /^@babel\/standalone$/ }, async (resolveArguments) =>
      // eslint-disable-next-line unicorn/name-replacements -- `resolveDir` is the name `esbuild`'s API uses.
      await pluginBuild.resolve(BABEL_STANDALONE_MIN_JS, { kind: resolveArguments.kind, resolveDir: resolveArguments.resolveDir }));
    pluginBuild.onResolve({ filter: /^@babel\/(?:core|types)$/ }, (resolveArguments) => ({
      namespace: BABEL_STANDALONE_PACKAGE_NAMESPACE,
      path: resolveArguments.path
    }));
    pluginBuild.onLoad({ filter: /.*/, namespace: BABEL_STANDALONE_PACKAGE_NAMESPACE }, (loadArguments) => ({
      contents: BABEL_STANDALONE_PACKAGE_MODULES.get(loadArguments.path) ?? '',
      loader: 'js',
      // eslint-disable-next-line unicorn/name-replacements -- `resolveDir` is the name `esbuild`'s API uses.
      resolveDir: process.cwd()
    }));
  }
};

await wrapCliTask(() =>
  build({
    customEsbuildPlugins: [babelStandalonePackagesPlugin]
  })
);
