/**
 * Drops the paths inside a `node_modules` folder from an explicit path list.
 *
 * The shared `lint` skips `node_modules` only when it walks the repo itself; paths passed to it are linted as given.
 * The pre-commit hook passes the vendored packages under `demo-vault/_assets/CodeScriptToolkit/node_modules` by path,
 * so their upstream READMEs were rewritten by `--fix` and failed the link check on links of their own.
 *
 * @param paths - The paths given on the command line.
 * @returns The paths outside any `node_modules` folder.
 */
export function dropNodeModulesPaths(paths: readonly string[]): string[] {
  return paths.filter((path) => !/(?:^|[/\\])node_modules[/\\]/.test(path));
}
