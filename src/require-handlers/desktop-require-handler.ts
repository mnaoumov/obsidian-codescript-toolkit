import type { PackageJson } from '@mnaoumov/typescript-dev-toolkit/npm';

import { noopAsync } from '@mnaoumov/typescript-lib/function';
import { normalizeOptionalProperties } from '@mnaoumov/typescript-lib/object-utils';
import {
  dirname,
  join,
  toPosixPath
} from '@mnaoumov/typescript-lib/path';
import { ensureNonNullable } from '@mnaoumov/typescript-lib/type-guards';
import {
  FileSystemAdapter,
  TFile
} from 'obsidian';

import type { RequireOptions } from '../types.ts';
import type {
  RequireFunction,
  RequireHandlerComponentBaseRequireNodeBinaryAsyncParams,
  RequireHandlerComponentBaseRequireNonCachedParams
} from './require-handler.ts';

import {
  CacheInvalidationMode,
  ModuleType
} from '../types.ts';
import { ModuleRequirePatchComponent } from './module-require-patch-component.ts';
import {
  ENTRY_POINT,
  extractCodeScript,
  getModuleTypeFromPath,
  MODULE_NAME_SEPARATOR,
  NODE_MODULES_FOLDER,
  PATH_SUFFIXES,
  PRIVATE_MODULE_PREFIX,
  RELATIVE_MODULE_PATH_SEPARATOR,
  RequireHandlerComponentBase,
  ResolvedType,
  SCOPED_MODULE_PREFIX
} from './require-handler.ts';
import { splitQuery } from './split-query.ts';

type NodeFsModule = typeof import('node:fs');
type NodeFsPromisesModule = typeof import('node:fs/promises');

interface RequireHandlerDesktopComponentGetUrlDependencyErrorMessageParams {
  readonly cacheInvalidationMode?: CacheInvalidationMode;
  readonly path: string;
  readonly resolvedId: string;
}

interface RequireHandlerDesktopComponentRequireModuleParams {
  readonly moduleName: string;
  readonly options: Partial<RequireOptions>;
  readonly parentFolder: string;
}

interface RequireHandlerDesktopComponentRequireStringParams {
  readonly code: string;
  readonly path: string;
}

export class RequireHandlerDesktopComponent extends RequireHandlerComponentBase {
  private _fs: NodeFsModule | null = null;
  private _fsPromises: NodeFsPromisesModule | null = null;
  private originalModulePrototypeRequire?: RequireFunction;

  private get fileSystemAdapter(): FileSystemAdapter {
    const adapter = this.app.vault.adapter;
    if (!(adapter instanceof FileSystemAdapter)) {
      throw new TypeError('Vault adapter is not a FileSystemAdapter.');
    }

    return adapter;
  }

  private get fs(): typeof import('node:fs') {
    if (this._fs) {
      return this._fs;
    }

    const fs = (this.originalModulePrototypeRequireWrapped('node:fs', {}) ?? this.fileSystemAdapter.fs) as typeof import('node:fs');
    this._fs = fs;
    return this._fs;
  }

  private get fsPromises(): typeof import('node:fs/promises') {
    if (this._fsPromises) {
      return this._fsPromises;
    }

    const fsPromises = (this.originalModulePrototypeRequireWrapped('node:fs/promises', {}) ?? this.fileSystemAdapter.fsPromises) as typeof import('node:fs/promises');
    this._fsPromises = fsPromises;
    return this._fsPromises;
  }

  public override existsFileAsync(path: string): Promise<boolean> {
    return Promise.resolve(this.existsFile(path));
  }

  public override existsFolderAsync(path: string): Promise<boolean> {
    return Promise.resolve(this.existsFolder(path));
  }

  public override async getTimestampAsync(path: string): Promise<number> {
    path = splitQuery(path).cleanString;
    const stats = await this.fsPromises.stat(path);
    return stats.mtimeMs;
  }

  public modulePrototypeRequire(id: string | TFile, $module: NodeJS.Module): unknown {
    /**
     * The caller line index is 6 because the call stack is as follows:
     *
     * 0: Error
     * 1:     at RequireHandlerImpl.getParentPathFromCallStack (plugin:fix-require-modules:?:?)
     * 2:     at RequireHandlerImpl.modulePrototypeRequire (plugin:fix-require-modules:?:?)
     * 3:     at Module.modulePrototypeRequirePatched (plugin:fix-require-modules:?:?)
     * 4:     at Module.wrapper [as require] (plugin:fix-require-modules:?:?)
     * 5:     at require (node:internal/modules/helpers:?:?)
     * 6:     at functionName (path/to/caller.js:?:?)
     */
    const CALLER_LINE_INDEX = 6;
    const parentPath = this.getParentPathFromCallStack(CALLER_LINE_INDEX) ?? undefined;
    const options = normalizeOptionalProperties<RequireOptions>({
      parentModule: $module,
      parentPath
    });
    return this.requireEx(id, options);
  }

  public override async onloadAsync(): Promise<void> {
    await super.onloadAsync();

    const patch = this.addChild(new ModuleRequirePatchComponent(this));
    this.originalModulePrototypeRequire = ensureNonNullable(patch.originalModulePrototypeRequire);
  }

  public override async readFileAsync(path: string): Promise<string> {
    path = splitQuery(path).cleanString;
    return await this.fsPromises.readFile(path, 'utf-8');
  }

  public override async readFileBinaryAsync(path: string): Promise<ArrayBuffer> {
    path = splitQuery(path).cleanString;
    const buffer = await this.fsPromises.readFile(path);
    const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
    return arrayBuffer;
  }

  public override async requireAsync(id: string, options?: Partial<RequireOptions>): Promise<unknown> {
    try {
      return await super.requireAsync(id, options);
    } catch (error) {
      if (this.pluginSettingsComponent.settings.shouldUseSyncFallback) {
        console.warn(`requireAsync('${id}') failed with error:`, error);
        console.warn('Trying a synchronous fallback.');
        this.currentModulesTimestampChain.clear();
        return this.requireEx(id, options ?? {});
      }

      throw error;
    }
  }

  protected override canRequireNonCached(type: ResolvedType): boolean {
    return type !== ResolvedType.Url;
  }

  protected override handleCodeWithTopLevelAwait(path: string): void {
    throw new Error(`Cannot load module: ${path}.
Top-level await is not supported in sync require.
Consider putting them inside an async function.
${this.getRequireAsyncAdvice(path)}`);
  }

  protected requireAsarPackedModule(id: string, options: Partial<RequireOptions>): unknown {
    return this.originalModulePrototypeRequireWrapped(id, options);
  }

  protected override requireElectronModule(id: string, options: Partial<RequireOptions>): unknown {
    return this.originalModulePrototypeRequireWrapped(id, options);
  }

  // eslint-disable-next-line typescript-dev-toolkit/params-options-name-match -- Overrides the base method and must share its params type.
  protected override async requireNodeBinaryAsync(params: RequireHandlerComponentBaseRequireNodeBinaryAsyncParams): Promise<unknown> {
    const {
      arrayBuffer,
      options,
      path
    } = params;
    await noopAsync();
    if (arrayBuffer) {
      const temporaryDirectory = join(this.app.vault.configDir, 'temp');
      if (!this.existsFolder(temporaryDirectory)) {
        await this.fsPromises.mkdir(temporaryDirectory);
      }
      const temporaryFilePath = join(temporaryDirectory, `${String(Date.now())}.node`);
      await this.writeFileBinaryAsync(temporaryFilePath, arrayBuffer);
      try {
        return this.requireNodeBinary(temporaryFilePath, options);
      } finally {
        await this.fsPromises.rm(temporaryFilePath);
      }
    }

    return this.requireNodeBinary(path, options);
  }

  protected override requireNodeBuiltInModule(id: string, options: Partial<RequireOptions>): unknown {
    return this.originalModulePrototypeRequireWrapped(id, options);
  }

  // eslint-disable-next-line typescript-dev-toolkit/params-options-name-match -- Overrides the base method and must share its params type.
  protected override requireNonCached(params: RequireHandlerComponentBaseRequireNonCachedParams): unknown {
    const { id, options, type } = params;
    switch (type) {
      case ResolvedType.Module: {
        const [parentFolder = '', moduleName = ''] = id.split(MODULE_NAME_SEPARATOR);
        return this.requireModule({ moduleName, options, parentFolder });
      }
      case ResolvedType.Path: {
        return this.requirePath(id, options);
      }
      case ResolvedType.SpecialModule: {
        return this.requireSpecialModule(id, options);
      }
      case ResolvedType.Url: {
        throw new Error(`Cannot require synchronously from URL. ${this.getRequireAsyncAdvice(id)}`);
      }
      default: {
        throw new Error(`Unknown type: '${String(type)}'.`);
      }
    }
  }

  protected override resolveModulesRootPath(id: string): string {
    const modulesRootPath = super.resolveModulesRootPath(id);
    if (this.findExistingFilePath(modulesRootPath) !== null) {
      return modulesRootPath;
    }

    const { cleanString, query } = splitQuery(id);
    if (!this.existsFile(cleanString) && !this.existsFolder(cleanString)) {
      return modulesRootPath;
    }

    // Other plugins pass native POSIX paths to window.require. Let Node resolve
    // package directories (including package.json main) without prepending our scripts root.
    const { createRequire } = this.originalModulePrototypeRequireWrapped('node:module', {}) as typeof import('node:module');
    const nativeRequire = createRequire(join(this.vaultAbsolutePath, 'package.json'));
    return nativeRequire.resolve(cleanString) + query;
  }

  private existsFile(path: string): boolean {
    path = splitQuery(path).cleanString;
    return this.fs.existsSync(path) && this.fs.statSync(path).isFile();
  }

  private existsFolder(path: string): boolean {
    path = splitQuery(path).cleanString;
    return this.fs.existsSync(path) && this.fs.statSync(path).isDirectory();
  }

  private findExistingFilePath(path: string): null | string {
    for (const suffix of PATH_SUFFIXES) {
      const newPath = path + suffix;
      if (this.existsFile(newPath)) {
        return newPath;
      }
    }

    return null;
  }

  private getDependenciesTimestampChangedAndReloadIfNeeded(path: string, options: Partial<RequireOptions>): number {
    if (this.currentModulesTimestampChain.has(path)) {
      return this.moduleTimestamps.get(path) ?? 0;
    }

    this.currentModulesTimestampChain.add(path);

    const updateTimestamp = (newTimestamp: number): void => {
      timestamp = Math.max(timestamp, newTimestamp);
      this.moduleTimestamps.set(path, timestamp);
    };

    const cachedTimestamp = this.moduleTimestamps.get(path) ?? 0;
    let timestamp = 0;
    updateTimestamp(this.getTimestamp(path));
    const dependencies = this.moduleDependencies.get(path) ?? [];
    for (const dependency of dependencies) {
      const { resolvedId, resolvedType } = this.resolve({ id: dependency, parentPath: path });
      switch (resolvedType) {
        case ResolvedType.Module: {
          for (const rootFolder of this.getRootFolders(path)) {
            const packageJsonPath = this.getPackageJsonPath(rootFolder);
            if (!this.existsFile(packageJsonPath)) {
              continue;
            }

            const dependencyTimestamp = this.getDependenciesTimestampChangedAndReloadIfNeeded(packageJsonPath, options);
            updateTimestamp(dependencyTimestamp);
          }
          break;
        }
        case ResolvedType.Path: {
          const existingFilePath = this.findExistingFilePath(resolvedId);
          if (existingFilePath === null) {
            continue;
          }

          const untrack = this.trackModuleRequester({ path: existingFilePath, requesterPath: path });
          try {
            const dependencyTimestamp = this.getDependenciesTimestampChangedAndReloadIfNeeded(existingFilePath, options);
            updateTimestamp(dependencyTimestamp);
          } finally {
            untrack();
          }
          break;
        }
        case ResolvedType.SpecialModule: {
          break;
        }
        case ResolvedType.Url: {
          const errorMessage = this.getUrlDependencyErrorMessage(
            normalizeOptionalProperties<RequireHandlerDesktopComponentGetUrlDependencyErrorMessageParams>({
              cacheInvalidationMode: options.cacheInvalidationMode,
              path,
              resolvedId
            })
          );
          switch (options.cacheInvalidationMode) {
            case CacheInvalidationMode.Always: {
              throw new Error(errorMessage);
            }
            case CacheInvalidationMode.Never: {
              break;
            }
            case CacheInvalidationMode.WhenPossible: {
              console.warn(errorMessage);
              break;
            }
            default: {
              throw new Error(`Unknown cacheInvalidationMode: '${String(options.cacheInvalidationMode)}'.`);
            }
          }
          break;
        }
        default: {
          throw new Error(`Unknown type: '${String(resolvedType)}'.`);
        }
      }
    }

    if (timestamp > cachedTimestamp || !this.getCachedModule(path)) {
      this.initModuleAndAddToCache(path, () => this.requirePathImpl(path, options));
    }
    return timestamp;
  }

  private getRootFolder(cwd: string): null | string {
    let currentFolder = toPosixPath(cwd);
    while (currentFolder !== '.' && currentFolder !== '/') {
      if (this.existsFile(join(currentFolder, 'package.json'))) {
        return toPosixPath(currentFolder);
      }
      currentFolder = dirname(currentFolder);
    }

    return null;
  }

  private getRootFolders(folder: string): string[] {
    const modulesRootFolder = this.pluginSettingsComponent.settings.modulesRoot
      ? join(this.vaultAbsolutePath, this.pluginSettingsComponent.settings.modulesRoot)
      : null;

    const ans: string[] = [];
    for (const possibleFolder of new Set([folder, modulesRootFolder])) {
      if (possibleFolder === null) {
        continue;
      }

      const rootFolder = this.getRootFolder(possibleFolder);
      if (rootFolder === null) {
        continue;
      }

      ans.push(rootFolder);
    }

    return ans;
  }

  private getTimestamp(path: string): number {
    path = splitQuery(path).cleanString;
    return this.fs.statSync(path).mtimeMs;
  }

  private getUrlDependencyErrorMessage(params: RequireHandlerDesktopComponentGetUrlDependencyErrorMessageParams): string {
    const {
      cacheInvalidationMode,
      path,
      resolvedId
    } = params;
    return `Module ${path} depends on URL ${resolvedId}.
URL dependencies validation is not supported when cacheInvalidationMode=${cacheInvalidationMode ?? CacheInvalidationMode.WhenPossible}.
Consider using cacheInvalidationMode=${CacheInvalidationMode.Never}.
${this.getRequireAsyncAdvice(path)}`;
  }

  private originalModulePrototypeRequireWrapped(id: string, options: Partial<RequireOptions>): unknown {
    // eslint-disable-next-line obsidian-dev-toolkit/prefer-active-window -- Obsidian exposes the Node module system on the main window, which outlives every popout.
    const $module = options.parentModule ?? window.module;
    return this.originalModulePrototypeRequire?.call($module, id, options);
  }

  private readFile(path: string): string {
    path = splitQuery(path).cleanString;
    return this.fs.readFileSync(path, 'utf-8');
  }

  private readPackageJson(path: string): PackageJson {
    path = splitQuery(path).cleanString;
    // eslint-disable-next-line unicorn/consistent-json-file-read -- `readFile` is this class's own single-argument method, not `node:fs`, so the fixer's encoding argument does not compile.
    const content = this.readFile(path);
    return JSON.parse(content) as PackageJson;
  }

  private requireJson(path: string): unknown {
    path = splitQuery(path).cleanString;
    // eslint-disable-next-line unicorn/consistent-json-file-read -- `readFile` is this class's own single-argument method, not `node:fs`, so the fixer's encoding argument does not compile.
    const jsonString = this.readFile(path);
    return JSON.parse(jsonString);
  }

  private requireJsTs(path: string): unknown {
    path = splitQuery(path).cleanString;
    const code = this.readFile(path);
    return this.requireString({ code, path });
  }

  private requireMd(path: string): unknown {
    const md = this.readFile(path);
    const { code, codeScriptName = '(default)' } = extractCodeScript({ md, path, pluginName: this.pluginName });
    const codeScriptPath = `${path}.code-script.${codeScriptName}.ts`;
    const untrack = this.trackModuleRequester({ isResolution: true, path: codeScriptPath, requesterPath: path });
    try {
      return this.requireString({ code, path: codeScriptPath });
    } finally {
      untrack();
    }
  }

  private requireModule(params: RequireHandlerDesktopComponentRequireModuleParams): unknown {
    const {
      moduleName,
      options,
      parentFolder
    } = params;
    let separatorIndex = moduleName.indexOf(RELATIVE_MODULE_PATH_SEPARATOR);

    if (moduleName.startsWith(SCOPED_MODULE_PREFIX)) {
      if (separatorIndex === -1) {
        throw new Error(`Invalid scoped module name: '${moduleName}'.`);
      }
      separatorIndex = moduleName.indexOf(RELATIVE_MODULE_PATH_SEPARATOR, separatorIndex + 1);
    }

    const baseModuleName = separatorIndex === -1 ? moduleName : moduleName.slice(0, separatorIndex);
    let relativeModuleName = ENTRY_POINT + (separatorIndex === -1 ? '' : moduleName.slice(separatorIndex));

    for (const rootFolder of this.getRootFolders(parentFolder)) {
      let packageFolder: string;
      if (moduleName.startsWith(PRIVATE_MODULE_PREFIX) || moduleName === ENTRY_POINT) {
        packageFolder = rootFolder;
        relativeModuleName = moduleName;
      } else {
        packageFolder = join(rootFolder, NODE_MODULES_FOLDER, baseModuleName);
      }

      if (!this.existsFolder(packageFolder)) {
        continue;
      }

      const packageJsonPath = this.getPackageJsonPath(packageFolder);
      if (!this.existsFile(packageJsonPath)) {
        continue;
      }

      const packageJson = this.readPackageJson(packageJsonPath);
      const relativeModulePaths = this.getRelativeModulePaths(packageJson, relativeModuleName);

      for (const relativeModulePath of relativeModulePaths) {
        const fullModulePath = join(packageFolder, relativeModulePath);
        const existingPath = this.findExistingFilePath(fullModulePath);
        if (!existingPath) {
          continue;
        }

        return this.requirePath(existingPath, options);
      }
    }

    throw new Error(`Could not resolve module: '${moduleName}'.`);
  }

  private requireNodeBinary(path: string, options: Partial<RequireOptions>): unknown {
    // Node shares this cache. An unloaded toolkit placeholder would make its
    // native loader return empty exports without ever loading the binary.
    if (this.modulesCache[path]?.loaded === false) {
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- Node must create its own native module cache entry.
      delete this.modulesCache[path];
    }
    return this.originalModulePrototypeRequireWrapped(path, options);
  }

  private requirePath(path: string, options: Partial<RequireOptions>): unknown {
    const existingFilePath = this.findExistingFilePath(path);
    if (existingFilePath === null) {
      throw new Error(`File not found: '${path}'.`);
    }

    if (this.checkCircularPathRequire(existingFilePath, options.parentPath)) {
      return this.modulesCache[existingFilePath]?.exports;
    }

    const untrack = this.trackModuleRequester({ isResolution: true, path: existingFilePath, requesterPath: options.parentPath });
    this.beginDependencyWalk();
    try {
      this.getDependenciesTimestampChangedAndReloadIfNeeded(existingFilePath, options);
    } finally {
      this.endDependencyWalk();
      untrack();
    }
    return this.modulesCache[existingFilePath]?.exports;
  }

  private requirePathImpl(path: string, options: Partial<RequireOptions>): unknown {
    const moduleType = options.moduleType ?? getModuleTypeFromPath(path);
    switch (moduleType) {
      case ModuleType.Json: {
        return this.requireJson(path);
      }
      case ModuleType.JsTs: {
        return this.requireJsTs(path);
      }
      case ModuleType.Markdown: {
        return this.requireMd(path);
      }
      case ModuleType.Node: {
        return this.requireNodeBinary(path, options);
      }
      case ModuleType.Wasm: {
        return this.requireWasm(path);
      }
      default: {
        // eslint-disable-next-line @typescript-eslint/no-unsafe-never -- The switch is exhaustive, so the type is `never` here, but a value outside the enum can still arrive at runtime.
        throw new Error(`Unknown module type: '${moduleType as string}'.`);
      }
    }
  }

  private requireString(params: RequireHandlerDesktopComponentRequireStringParams): unknown {
    const { code, path } = params;
    try {
      return this.initModuleAndAddToCache(path, () => {
        const result = this.requireStringImpl({
          code,
          evalPrefix: 'requireString',
          path,
          shouldWrapInAsyncFunction: false,
          urlSuffix: ''
        });
        return result.exportsFunction();
      });
    } catch (error) {
      throw new Error(`Failed to load module: ${path}`, { cause: error });
    }
  }

  private requireWasm(path: string): unknown {
    throw new Error(`Cannot require WASM synchronously. ${this.getRequireAsyncAdvice(path)}`);
  }

  private async writeFileBinaryAsync(path: string, arrayBuffer: ArrayBuffer): Promise<void> {
    path = splitQuery(path).cleanString;
    const buffer = Buffer.from(arrayBuffer);
    await this.fsPromises.writeFile(path, buffer);
  }
}
