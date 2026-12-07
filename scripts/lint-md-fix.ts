import { lint } from '@mnaoumov/obsidian-dev-toolkit/linters/markdownlint';
import { wrapCliTask } from '@mnaoumov/typescript-dev-toolkit/cli-utils';
import process from 'node:process';

import { dropNodeModulesPaths } from './helpers/drop-node-modules-paths.ts';

const [, , ...givenPaths] = process.argv;
const paths = dropNodeModulesPaths(givenPaths);

await wrapCliTask(async () => {
  // Every given path was inside `node_modules`: linting an empty list would lint the whole repo instead.
  if (givenPaths.length > 0 && paths.length === 0) {
    return;
  }
  await lint({ paths, shouldFix: true });
});
