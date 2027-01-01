import type { ConsoleDebugComponent } from '@mnaoumov/obsidian-lib/components/console-debug-component';
import type { PackageJson } from '@mnaoumov/typescript-dev-toolkit/npm';
import type { Code } from 'mdast';
import type {
  Except,
  Promisable
} from 'type-fest';

import { AllWindowsEventComponent } from '@mnaoumov/obsidian-lib/components/all-windows-event-component';
import { ComponentEx } from '@mnaoumov/obsidian-lib/components/component-ex';
import { parseLink } from '@mnaoumov/obsidian-lib/parse-link';
import { noop } from '@mnaoumov/typescript-lib/function';
import {
  castTo,
  normalizeOptionalProperties
} from '@mnaoumov/typescript-lib/object-utils';
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  toPosixPath
} from '@mnaoumov/typescript-lib/path';
import {
  replaceAll,
  trimEnd,
  trimStart
} from '@mnaoumov/typescript-lib/string';
import { TypeAsserter } from '@mnaoumov/typescript-lib/type';
import { ensureNonNullable } from '@mnaoumov/typescript-lib/type-guards';
import { isUrl } from '@mnaoumov/typescript-lib/url';
import { ValueWrapper } from '@mnaoumov/typescript-lib/value-wrapper';
import { getDataAdapterEx } from '@obsidian-typings/obsidian-public-latest/implementations';
import { debuggableEval } from 'debuggable-eval';
import {
  App,
  Platform,
  requestUrl,
  TFile
} from 'obsidian';
import { remark } from 'remark';
import remarkParse from 'remark-parse';
import { visit } from 'unist-util-visit';

import type { PluginSettingsComponent } from '../settings/plugin-settings-component.ts';
// eslint-disable-next-line unicorn/name-replacements -- The `temp` in this plugin's temp-plugin API is documented public surface (demo-vault/07 Code buttons in depth/45 Code button context.md) that user scripts call by name, so it is vocabulary rather than an abbreviation.
import type { TempPluginRegistryComponent } from '../temp-plugins/temporary-plugin-registry.ts';
import type {
  ParentPathOptions,
  require,
  requireAsync,
  requireAsyncWrapper,
  RequireExFunction,
  RequireOptions
} from '../types.ts';
import type { CheckShouldTranspileParams } from './check-should-transpile.ts';

import { SequentialBabelPlugin } from '../babel/combine-babel-plugins.ts';
import { ConvertToCommonJsBabelPlugin } from '../babel/convert-to-common-js-babel-plugin.ts';
import { ExtractRequireArgumentsListBabelPlugin } from '../babel/extract-require-arguments-list-babel-plugin.ts';
import { FixSourceMapBabelPlugin } from '../babel/fix-source-map-babel-plugin.ts';
import { ReplaceDynamicImportBabelPlugin } from '../babel/replace-dynamic-import-babel-plugin.ts';
import { WrapInRequireFunctionBabelPlugin } from '../babel/wrap-in-require-function-babel-plugin.ts';
import {
  CODE_SCRIPT_BLOCK_LANGUAGE,
  OLD_CODE_SCRIPT_BLOCK_LANGUAGE
} from '../code-block-names/code-block-languages.ts';
import {
  CachedModuleProxyHandler,
  EMPTY_MODULE_SYMBOL
} from '../special-modules/cached-module-proxy-handler.ts';
import { CodeScriptToolkitModuleImpl } from '../special-modules/code-script-toolkit-module-impl.ts';
import { registerLibraryModules } from '../special-modules/library-modules.ts';
import {
  createRetiredLibraryModuleError,
  isRetiredLibraryModuleId
} from '../special-modules/retired-library-module.ts';
import { SPECIAL_MODULE_NAMES } from '../special-modules/special-module-names.ts';
import {
  CacheInvalidationMode,
  ModuleType
} from '../types.ts';
import { getCodeScriptToolkitNoteSettingsFromContent } from '../vault-scripts/code-script-toolkit-note-settings.ts';
import {
  checkShouldTranspile,
  ESM_SYNTAX_REG_EXP
} from './check-should-transpile.ts';
import { splitQuery } from './split-query.ts';

export enum ResolvedType {
  Module = 'module',
  Path = 'path',
  SpecialModule = 'specialModule',
  Url = 'url'
}

export type RequireFunction = typeof require;
interface EmptyModule {
  readonly [EMPTY_MODULE_SYMBOL]: boolean;
}
interface ExtractCodeScriptParams {
  readonly md: string;
  readonly path: string;
  readonly pluginName: string;
}
interface ExtractCodeScriptResult {
  readonly code: string;
  readonly codeScriptName: string | undefined;
}
interface GetCodeScriptNameParams {
  readonly md: string;
  readonly path: string;
  readonly pluginName: string;
}
interface GetModuleTypeFromContentTypeParams {
  readonly contentType: string | undefined;
  readonly url: string;
}
interface InFlightLoad {
  readonly promise: Promise<unknown>;
  readonly startTimestamp: number;
}
/**
 * Load bookkeeping that must be shared by every handler that shares one module cache.
 */
interface SharedLoadState {
  readonly inFlightLoads: Map<string, InFlightLoad>;
  readonly moduleRequesters: Map<string, Map<string, RequesterEdge>>;
}

/**
 * The key {@link SharedLoadState} is stored under on the module cache. It is a registered symbol, so a plugin instance from another bundle (the old instance during a plugin update) finds the same state.
 * Another version of the plugin reads this state, so its shape may only grow: never rename or retype a member.
 */
const SHARED_LOAD_STATE_KEY = Symbol.for('fix-require-modules:shared-load-state');

interface Module {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- Evaluated CommonJS scripts replace module.exports when publishing their exports.
  exports: object;
}

type PluginRequireFunction = (id: string) => unknown;

interface RequesterEdge {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- Counts the live trackers of one edge, so one of them ending does not drop an edge another still needs.
  count: number;
  readonly isResolution: boolean;
}

type RequireAsyncFunction = typeof requireAsync;

type RequireAsyncWrapperFunction = typeof requireAsyncWrapper;

interface RequireChainNode {
  /**
   * Whether this node is what the previous node resolved to (a file for an extension-less id, a code script for a note), rather than a module the previous one required.
   */
  readonly isResolution: boolean;
  readonly path: string;
}

interface RequireHandlerComponentBaseAddToModuleCacheParams {
  readonly id: string;
  readonly isLoaded?: boolean;
  readonly module: unknown;
}

interface RequireHandlerComponentBaseApplyConditionParams {
  readonly condition: string;
  readonly exportsNodeChild: PackageJson.Exports;
  readonly relativeModuleName: string;
}

interface RequireHandlerComponentBaseLoadModuleAsyncParams {
  readonly cleanResolvedId: string;
  readonly options: RequireOptions;
  readonly resolvedId: string;
  readonly resolvedType: ResolvedType;
}

interface RequireHandlerComponentBaseRequireJsonAsyncParams {
  readonly jsonString?: string;
  readonly path: string;
}

interface RequireHandlerComponentBaseRequireJsTsAsyncParams {
  readonly code?: string;
  readonly path: string;
  readonly shouldTranspile?: boolean | undefined;
}

interface RequireHandlerComponentBaseRequireMdAsyncParams {
  readonly md?: string;
  readonly path: string;
}

interface RequireHandlerComponentBaseRequireModuleAsyncParams {
  readonly moduleName: string;
  readonly options: Partial<RequireOptions>;
  readonly parentFolder: string;
}

interface RequireHandlerComponentBaseRequireNonCachedAsyncParams {
  readonly id: string;
  readonly options: Partial<RequireOptions>;
  readonly type: ResolvedType;
}

interface RequireHandlerComponentBaseResolveParams {
  readonly id: string;
  readonly parentPath: string | undefined;
}

interface RequireHandlerComponentBaseResolveRelativeOrModuleParams {
  readonly id: string;
  readonly parentPath: string | undefined;
}

interface RequireHandlerComponentBaseWrapRequireParams {
  readonly beforeRequire?: (id: string) => void;
  readonly optionsToAppend?: Partial<RequireOptions>;
  readonly optionsToPrepend?: Partial<RequireOptions>;
  readonly require: RequireExFunction;
}

interface RequireStringImplParams {
  readonly code: string;
  readonly evalPrefix: string;
  readonly path: string;
  readonly shouldTranspile?: boolean | undefined;
  readonly shouldWrapInAsyncFunction: boolean;
  readonly urlSuffix: string;
}

interface RequireStringImplResult {
  readonly exportsFunction: () => unknown;
  readonly promisable: Promisable<void>;
}

interface RequireWindow {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The require hook is installed and restored with the component lifecycle.
  require?: RequireExFunction;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The asynchronous require global is installed and removed with the component lifecycle.
  requireAsync?: RequireAsyncFunction;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The asynchronous require wrapper global is installed and removed with the component lifecycle.
  requireAsyncWrapper?: RequireAsyncWrapperFunction;
}

interface ResolveResult {
  readonly resolvedId: string;
  readonly resolvedType: ResolvedType;
}

interface ScriptWrapperContext {
  readonly __dirname: string;
  readonly __filename: string;
  readonly exports: object;
  readonly module: Module;
  readonly require: RequireExFunction;
  readonly requireAsync: RequireAsyncFunction;
  readonly requireAsyncWrapper: RequireAsyncWrapperFunction;
}

const CALLER_LINE_INDEX = 4;

export const ENTRY_POINT = '.';
export const EXTENSIONS = ['.js', '.cjs', '.mjs', '.ts', '.cts', '.mts', '.md'];
export const MODULE_NAME_SEPARATOR = '*';
export const NODE_MODULES_FOLDER = 'node_modules';
const PACKAGE_JSON = 'package.json';
export const PATH_SUFFIXES = ['', ...EXTENSIONS, ...EXTENSIONS.map((extension) => `/index${extension}`)];
export const PRIVATE_MODULE_PREFIX = '#';
export const RELATIVE_MODULE_PATH_SEPARATOR = '/';
export const SCOPED_MODULE_PREFIX = '@';
const WINDOWS_DRIVE_LETTER_PATH_REG_EXP = /^[a-zA-Z]:\//;
const SCRIPT_WRAPPER_CONTEXT_KEYS = new TypeAsserter<ScriptWrapperContext>().assertAllKeys([
  '__dirname',
  '__filename',
  'require',
  'requireAsync',
  'requireAsyncWrapper',
  'module',
  'exports'
]);
const WILDCARD_MODULE_CONDITION_SUFFIX = '/*';
const VAULT_ROOT_PREFIX = '//';
const PLACEHOLDER_FILE_NAME = 'placeholder.md';
const JS_EXTENSION = '.js';
const ESM_PACKAGE_TYPE = 'module';

/**
 * A hand-built module. `NodeJS.Module` requires `parent` but marks it deprecated, so this type redeclares it as the `null` such a module always carries.
 */
export interface HandBuiltModule extends Except<NodeJS.Module, 'parent'> {
  readonly parent: null;
}

export interface RequireHandler extends ComponentEx {
  readonly clearCache: () => void;
  readonly requireAsync: (id: string, options?: Partial<RequireOptions>) => Promise<unknown>;
  readonly requireStringAsync: (params: RequireStringAsyncParams) => Promise<unknown>;
  readonly requireVaultScriptAsync: (id: string) => Promise<unknown>;
}

export interface RequireHandlerComponentBaseRequireNodeBinaryAsyncParams {
  readonly arrayBuffer?: ArrayBuffer;
  readonly options: Partial<RequireOptions>;
  readonly path: string;
}

export interface RequireHandlerComponentBaseRequireNonCachedParams {
  readonly id: string;
  readonly options: Partial<RequireOptions>;
  readonly type: ResolvedType;
}

export interface RequireHandlerConstructorParams {
  readonly app: App;
  readonly consoleDebugComponent: ConsoleDebugComponent;
  readonly pluginName: string;
  readonly pluginRequire: PluginRequireFunction;
  readonly pluginSettingsComponent: PluginSettingsComponent;
  // eslint-disable-next-line unicorn/name-replacements -- The `temp` in this plugin's temp-plugin API is documented public surface (demo-vault/07 Code buttons in depth/45 Code button context.md) that user scripts call by name, so it is vocabulary rather than an abbreviation.
  readonly tempPluginRegistry: TempPluginRegistryComponent;
}

export interface RequireStringAsyncParams {
  readonly code: string;
  readonly path: string;
  readonly shouldTranspile?: boolean | undefined;
  readonly urlSuffix?: string | undefined;
}

/**
@see {@link RequireHandlerConstructorParams}
*/
type RequireHandlerComponentBaseConstructorParams = RequireHandlerConstructorParams;

/**
@see {@link RequireStringAsyncParams}
*/
type RequireHandlerComponentBaseRequireStringAsyncParams = RequireStringAsyncParams;

/**
@see {@link RequireStringImplParams}
*/
type RequireHandlerComponentBaseRequireStringImplParams = RequireStringImplParams;

/**
@see {@link CheckShouldTranspileParams}
*/
type RequireHandlerComponentBaseResolveShouldTranspileAsyncParams = CheckShouldTranspileParams;

interface RequireHandlerComponentBaseTrackModuleRequesterParams {
  /**
   * Whether {@link path} is what {@link requesterPath} resolved to, rather than a module it required.
   */
  readonly isResolution?: boolean;
  readonly path: string;
  readonly requesterPath: string | undefined;
}

export abstract class RequireHandlerComponentBase extends ComponentEx implements RequireHandler {
  protected readonly app: App;
  protected readonly canRequireSync: boolean = true;
  protected readonly currentModulesTimestampChain = new Set<string>();
  protected readonly moduleDependencies = new Map<string, Set<string>>();
  protected modulesCache: NodeJS.Dict<NodeJS.Module> = {};
  protected readonly moduleTimestamps = new Map<string, number>();

  protected readonly pluginName: string;
  protected readonly pluginSettingsComponent: PluginSettingsComponent;
  protected get requireEx(): RequireExFunction {
    if (!this._requireEx) {
      throw new Error('requireEx is not set');
    }
    return this._requireEx;
  }

  protected get vaultAbsolutePath(): string {
    return ensureNonNullable(this._vaultAbsolutePath);
  }

  private _requireEx?: RequireExFunction;

  private _vaultAbsolutePath?: string;

  private activeDependencyWalkCount = 0;

  private readonly consoleDebugComponent: ConsoleDebugComponent;

  private originalRequire?: NodeJS.Require;

  private readonly pluginRequire: PluginRequireFunction;

  private readonly specialModuleFactories = new Map<string, (options: Partial<RequireOptions>) => unknown>();

  // eslint-disable-next-line unicorn/name-replacements -- The `temp` in this plugin's temp-plugin API is documented public surface (demo-vault/07 Code buttons in depth/45 Code button context.md) that user scripts call by name, so it is vocabulary rather than an abbreviation.
  private readonly tempPluginRegistry: TempPluginRegistryComponent;
  /**
   * The loads in flight, keyed by resolved id. Kept on the module cache, so every handler sharing that cache sees them: see {@link getSharedLoadState}.
   */
  private get inFlightLoads(): Map<string, InFlightLoad> {
    return getSharedLoadState(this.modulesCache).inFlightLoads;
  }

  /**
   * For each module being loaded, the modules that requested it and are still waiting for it: the request graph `findRequireCycle` walks. Shared like {@link inFlightLoads}.
   */
  private get moduleRequesters(): Map<string, Map<string, RequesterEdge>> {
    return getSharedLoadState(this.modulesCache).moduleRequesters;
  }

  public constructor(params: RequireHandlerComponentBaseConstructorParams) {
    super();
    this.app = params.app;
    this.pluginSettingsComponent = params.pluginSettingsComponent;
    this.consoleDebugComponent = params.consoleDebugComponent;
    // eslint-disable-next-line unicorn/name-replacements -- The `temp` in this plugin's temp-plugin API is documented public surface (demo-vault/07 Code buttons in depth/45 Code button context.md) that user scripts call by name, so it is vocabulary rather than an abbreviation.
    this.tempPluginRegistry = params.tempPluginRegistry;
    this.pluginName = params.pluginName;
    this.pluginRequire = params.pluginRequire;
  }

  public clearCache(): void {
    this.moduleTimestamps.clear();
    this.currentModulesTimestampChain.clear();
    this.moduleDependencies.clear();

    for (const key of Object.keys(this.modulesCache)) {
      if (key.startsWith('electron') || key.includes('app.asar')) {
        continue;
      }

      this.deleteCacheEntry(key);
    }
  }

  public override async onloadAsync(): Promise<void> {
    await super.onloadAsync();
    this.initSpecialModuleFactories();

    const adapter = getDataAdapterEx(this.app);
    this._vaultAbsolutePath = toPosixPath(adapter.basePath);

    // eslint-disable-next-line obsidian-dev-toolkit/prefer-active-window -- The patched `require` is built on the main window's own, which outlives every popout.
    this.originalRequire = window.require;
    this._requireEx = Object.assign(this.require.bind(this), {
      cache: {}
    }, this.originalRequire) as RequireExFunction;
    this.modulesCache = this.requireEx.cache;
    this.addChild(new AllWindowsEventComponent(this.app)).registerAllWindowsHandler((win) => {
      const requireWindow = win as Partial<RequireWindow>;

      requireWindow.require = this.requireEx;
      this.register(() => {
        if (!this.originalRequire) {
          return;
        }
        requireWindow.require = castTo<RequireExFunction>(this.originalRequire);
      });

      requireWindow.requireAsync = this.requireAsync.bind(this);
      this.register(() => delete requireWindow.requireAsync);

      requireWindow.requireAsyncWrapper = this.requireAsyncWrapper.bind(this);
      this.register(() => delete requireWindow.requireAsyncWrapper);
    });
  }

  public async requireAsync(id: string | TFile, options?: Partial<RequireOptions>): Promise<unknown> {
    if (id instanceof TFile) {
      return await this.requireAsync(`${VAULT_ROOT_PREFIX}${id.path}`, options);
    }

    const resolvedLink = this.resolveLink(id, options);
    if (resolvedLink) {
      return await this.requireAsync(resolvedLink, options);
    }

    const DEFAULT_OPTIONS: RequireOptions = {
      cacheInvalidationMode: CacheInvalidationMode.WhenPossible
    };
    const fullOptions = {
      ...DEFAULT_OPTIONS,
      ...options
    };

    const specialModule = this.requireSpecialModule(id, fullOptions);
    if (specialModule !== undefined) {
      return specialModule;
    }

    const { resolvedId, resolvedType } = this.resolve({ id, parentPath: fullOptions.parentPath });

    let cleanResolvedId: string;
    let query: string;

    if (resolvedType === ResolvedType.Url) {
      cleanResolvedId = resolvedId;
      query = '';
    } else {
      ({ cleanString: cleanResolvedId, query } = splitQuery(resolvedId));
    }

    const inFlightLoad = this.inFlightLoads.get(resolvedId);
    if (inFlightLoad) {
      const cycle = this.findRequireCycle(resolvedId, fullOptions.parentPath);
      if (cycle) {
        console.warn(this.formatCircularDependencyMessage(cycle));
        return this.modulesCache[resolvedId]?.exports;
      }

      // The same module is already being loaded by a require that is not on this one's chain, e.g. a concurrent top-level require, so wait for that load rather than starting a second one.
      // The wait is recorded as a request edge, so a load further down that requires this caller back is still recognized as a cycle instead of waiting forever.
      const untrack = this.trackModuleRequester({ path: resolvedId, requesterPath: fullOptions.parentPath });
      try {
        return await inFlightLoad.promise;
      } finally {
        untrack();
      }
    }

    const cachedModuleEntry = this.modulesCache[resolvedId];

    if (cachedModuleEntry) {
      if (!cachedModuleEntry.loaded) {
        this.warnModuleStillLoading(resolvedId, fullOptions.parentPath);
        return cachedModuleEntry.exports;
      }

      if (this.currentModulesTimestampChain.has(resolvedId)) {
        return cachedModuleEntry.exports;
      }

      switch (fullOptions.cacheInvalidationMode) {
        case CacheInvalidationMode.Always: {
          break;
        }
        case CacheInvalidationMode.Never: {
          return cachedModuleEntry.exports;
        }
        case CacheInvalidationMode.WhenPossible: {
          if (query) {
            return cachedModuleEntry.exports;
          }
          break;
        }
        default: {
          throw new Error(`Unknown cacheInvalidationMode: '${String(fullOptions.cacheInvalidationMode)}'.`);
        }
      }
    }

    const promise = this.loadModuleAsync({ cleanResolvedId, options: fullOptions, resolvedId, resolvedType });
    this.inFlightLoads.set(resolvedId, { promise, startTimestamp: performance.now() });
    const untrack = this.trackModuleRequester({ path: resolvedId, requesterPath: fullOptions.parentPath });
    try {
      return await promise;
    } finally {
      untrack();
      // No second load of this id can have replaced this one meanwhile: a require that finds it in flight waits for it or reports a cycle.
      this.inFlightLoads.delete(resolvedId);
    }
  }

  public async requireStringAsync(params: RequireHandlerComponentBaseRequireStringAsyncParams): Promise<unknown> {
    const urlSuffix = params.urlSuffix ? `/${params.urlSuffix}` : '';

    try {
      return await this.initModuleAndAddToCacheAsync(params.path, async () => {
        const result = this.requireStringImpl({
          code: params.code,
          evalPrefix: 'requireStringAsync',
          path: params.path,
          shouldTranspile: params.shouldTranspile,
          shouldWrapInAsyncFunction: true,
          urlSuffix
        });
        await result.promisable;
        return result.exportsFunction();
      });
    } catch (error) {
      throw new Error(`Failed to load module: '${params.path}'.`, { cause: error });
    }
  }

  public async requireVaultScriptAsync(id: string): Promise<unknown> {
    return this.requireAsync(VAULT_ROOT_PREFIX + id);
  }

  /**
   * Starts a dependency walk. The walks share `currentModulesTimestampChain`, so it is cleared only when the last concurrent walk ends: clearing it when the walk that happened to find it empty ends would leave the other walks' entries in it for good.
   */
  protected beginDependencyWalk(): void {
    this.activeDependencyWalkCount++;
  }

  protected abstract canRequireNonCached(type: ResolvedType, options: Partial<RequireOptions>): boolean;

  /**
   * Catches a cycle that comes back to a file under another id (`./a` while `./a.js` is loading), which the in-flight check in {@link requireAsync} cannot see, because it is keyed by id.
   *
   * @param existingFilePath - The file an id resolved to.
   * @param requesterPath - The id that resolved to it.
   * @returns Whether the require is circular. It has been reported if so.
   */
  protected checkCircularPathRequire(existingFilePath: string, requesterPath: string | undefined): boolean {
    if (requesterPath === undefined || requesterPath === existingFilePath || this.modulesCache[existingFilePath]?.loaded !== false) {
      return false;
    }

    const cycle = this.findRequireCycle(existingFilePath, requesterPath);
    if (!cycle) {
      return false;
    }

    // The chain ends at the id that resolved to the file it starts with, so that id is the file itself.
    console.warn(this.formatCircularDependencyMessage(cycle.slice(0, -1)));
    return true;
  }

  protected endDependencyWalk(): void {
    this.activeDependencyWalkCount--;
    if (this.activeDependencyWalkCount === 0) {
      this.currentModulesTimestampChain.clear();
    }
  }

  protected abstract existsFileAsync(path: string): Promise<boolean>;

  protected abstract existsFolderAsync(path: string): Promise<boolean>;

  protected getCachedModule(id: string): unknown {
    return this.modulesCache[id]?.loaded ? this.modulesCache[id].exports : null;
  }

  protected getPackageJsonPath(packageFolder: string): string {
    return join(packageFolder, PACKAGE_JSON);
  }

  protected getParentPathFromCallStack(callerLineIndex = CALLER_LINE_INDEX): null | string {
    const callStackLines = new Error().stack?.split('\n') ?? [];
    this.consoleDebugComponent.consoleDebug('callStackLines', { callStackLines });
    const callStackMatch = callStackLines.at(callerLineIndex)?.match(/^ {4}at .+? \((?<ParentPath>.+?):\d+:\d+\)$/);
    let parentPath = callStackMatch?.groups?.['ParentPath'] ?? null;

    if (parentPath) {
      parentPath = trimStart({ $string: parentPath, prefix: 'requireString/' });
    }

    return parentPath?.includes('<anonymous>') || parentPath?.startsWith('plugin:') ? null : parentPath;
  }

  protected getRelativeModulePaths(packageJson: PackageJson, relativeModuleName: string): string[] {
    const isPrivateModule = relativeModuleName.startsWith(PRIVATE_MODULE_PREFIX);
    const importsExportsNode = isPrivateModule ? packageJson.imports : packageJson.exports;
    const paths = this.getExportsRelativeModulePaths(importsExportsNode, relativeModuleName);

    if (relativeModuleName === ENTRY_POINT) {
      paths.push(packageJson.main ?? ENTRY_POINT);
    }

    if (!importsExportsNode && !isPrivateModule) {
      paths.push(relativeModuleName);
    }

    return paths;
  }

  protected getRequireAsyncAdvice(id: string): string {
    return `You cannot use synchronous require('${id}'), as it is not supported on Mobile for most features and on Desktop for some features as well. In order to use it with desired feature, you need to slightly modify your code. See https://github.com/mnaoumov/obsidian-codescript-toolkit/blob/main/demo-vault/02%20Core%20functions.md#migrate-to-async to adjust your code to work for the desired feature.`;
  }

  protected abstract getTimestampAsync(path: string): Promise<number>;

  protected handleCodeWithTopLevelAwait(_path: string): void {
    noop();
  }

  protected initModuleAndAddToCache(id: string, moduleInitializer: () => unknown): unknown {
    // eslint-disable-next-line unicorn/no-computed-property-existence-check -- The key is a constant module identifier, and the check is on a mock registry object.
    if (!this.modulesCache[id] || this.modulesCache[id].loaded) {
      this.deleteCacheEntry(id);
      this.addToModuleCache({ id, isLoaded: false, module: this.createEmptyModule(id) });
    }
    try {
      const $module = moduleInitializer();
      const cachedModule = this.getCachedModule(id);
      if (cachedModule) {
        return cachedModule;
      }
      /* v8 ignore start -- empty module check applies during circular dependency resolution when initializer returns the proxy itself. */
      if (!this.isEmptyModule($module)) {
        this.addToModuleCache({ id, module: $module });
      }
      /* v8 ignore stop */

      return $module;
    } catch (error) {
      this.deleteCacheEntry(id);
      throw error;
    }
  }

  protected abstract readFileAsync(path: string): Promise<string>;

  protected abstract readFileBinaryAsync(path: string): Promise<ArrayBuffer>;

  protected abstract requireAsarPackedModule(id: string, options: Partial<RequireOptions>): unknown;

  protected abstract requireElectronModule(id: string, options: Partial<RequireOptions>): unknown;

  protected abstract requireNodeBinaryAsync(params: RequireHandlerComponentBaseRequireNodeBinaryAsyncParams): Promise<unknown>;

  protected abstract requireNodeBuiltInModule(id: string, options: Partial<RequireOptions>): unknown;

  protected abstract requireNonCached(params: RequireHandlerComponentBaseRequireNonCachedParams): unknown;

  protected requireSpecialModule(id: string, options: Partial<RequireOptions>): unknown {
    if (options.parentModule?.path.includes('app.asar')) {
      return this.requireElectronModule(id, options);
    }

    const cleanId = splitQuery(id).cleanString;
    if (isRetiredLibraryModuleId(cleanId)) {
      throw createRetiredLibraryModuleError(cleanId);
    }

    return this.specialModuleFactories.get(cleanId)?.(options);
  }

  protected requireStringImpl(options: RequireHandlerComponentBaseRequireStringImplParams): RequireStringImplResult {
    type ScriptWrapper = (context: ScriptWrapperContext) => Promisable<void>;
    const folder = isUrl(options.path) ? '' : dirname(options.path);
    const filename = isUrl(options.path) ? options.path : basename(options.path);
    const url = convertPathToObsidianUrl(options.path) + options.urlSuffix;

    const shouldTranspile = checkShouldTranspile({ canRequireSync: this.canRequireSync, code: options.code, path: options.path, shouldTranspile: options.shouldTranspile });

    let wrappedCode: string;
    if (shouldTranspile) {
      const transformResult = new SequentialBabelPlugin([
        new ConvertToCommonJsBabelPlugin(),
        new WrapInRequireFunctionBabelPlugin({ contextKeys: SCRIPT_WRAPPER_CONTEXT_KEYS, isAsync: options.shouldWrapInAsyncFunction }),
        new ReplaceDynamicImportBabelPlugin(),
        new FixSourceMapBabelPlugin(url)
      ]).transform({
        code: options.code,
        filename,
        folder
      });

      if (transformResult.error) {
        throw new Error(`Failed to transform code from: '${options.path}'.`, { cause: transformResult.error });
      }

      /* v8 ignore start -- SequentialBabelPlugin.getCombinedData reads plugin.data which is never mutated by ConvertToCommonJsBabelPlugin.transform, so hasTopLevelAwait is always false. */
      if (transformResult.data.hasTopLevelAwait) {
        this.handleCodeWithTopLevelAwait(options.path);
      }
      /* v8 ignore stop */

      wrappedCode = transformResult.transformedCode;
    } else {
      wrappedCode = wrapModuleCodeWithoutTranspilation(options.code);
    }

    const scriptWrapper = debuggableEval(wrappedCode, `${options.evalPrefix}/${options.path}${options.urlSuffix}`) as ScriptWrapper;
    const $module = { exports: {} };

    const context: ScriptWrapperContext = {
      __dirname: dirname(options.path),
      __filename: options.path,
      exports: $module.exports,
      module: $module,
      require: this.makeChildRequire(options.path),
      requireAsync: this.makeChildRequireAsync(options.path),
      requireAsyncWrapper: this.requireAsyncWrapper.bind(this)
    };
    const promisable = scriptWrapper(context);
    return {
      exportsFunction: () => $module.exports,
      promisable
    };
  }

  protected resolve(params: RequireHandlerComponentBaseResolveParams): ResolveResult {
    const { parentPath } = params;
    const id = toPosixPath(params.id);

    const cleanId = splitQuery(id).cleanString;
    if (this.specialModuleFactories.has(cleanId) || isRetiredLibraryModuleId(cleanId)) {
      return { resolvedId: id, resolvedType: ResolvedType.SpecialModule };
    }

    // Check Windows drive-letter paths before URLs to prevent drive letters (e.g., C:/) from being misidentified as URL schemes
    if (WINDOWS_DRIVE_LETTER_PATH_REG_EXP.test(id)) {
      return { resolvedId: id, resolvedType: ResolvedType.Path };
    }

    // Check for URL resolution
    const urlResult = this.resolveUrl(id);
    if (urlResult) {
      return urlResult;
    }

    // Check for path prefix resolution
    const prefixResult = this.resolvePathPrefix(id);
    if (prefixResult) {
      return prefixResult;
    }

    /* v8 ignore start -- unreachable in POSIX: all absolute paths start with / which is caught by resolvePathPrefix above. */
    if (isAbsolute(id)) {
      return { resolvedId: id, resolvedType: ResolvedType.Path };
    }
    /* v8 ignore stop */

    // Handle relative paths and modules
    return this.resolveRelativeOrModule({ id, parentPath });
  }

  protected resolveModulesRootPath(id: string): string {
    return join(this.vaultAbsolutePath, this.pluginSettingsComponent.settings.modulesRoot, trimStart({ $string: id, prefix: '/' }));
  }

  /**
   * Records that {@link RequireHandlerComponentBaseTrackModuleRequesterParams.requesterPath} is waiting for {@link RequireHandlerComponentBaseTrackModuleRequesterParams.path} to load.
   *
   * @returns A function that removes the record once the wait is over.
   */
  protected trackModuleRequester(params: RequireHandlerComponentBaseTrackModuleRequesterParams): () => void {
    const { isResolution = false, path, requesterPath } = params;
    if (requesterPath === undefined || requesterPath === path) {
      return noop;
    }

    let requesters = this.moduleRequesters.get(path);
    if (!requesters) {
      requesters = new Map<string, RequesterEdge>();
      this.moduleRequesters.set(path, requesters);
    }

    let edge = requesters.get(requesterPath);
    if (!edge) {
      edge = { count: 0, isResolution };
      requesters.set(requesterPath, edge);
    }
    edge.count++;
    const trackedEdge = edge;
    const trackedRequesters = requesters;

    return (): void => {
      trackedEdge.count--;
      if (trackedEdge.count > 0) {
        return;
      }
      trackedRequesters.delete(requesterPath);
      if (trackedRequesters.size === 0) {
        this.moduleRequesters.delete(path);
      }
    };
  }

  private addToModuleCache(params: RequireHandlerComponentBaseAddToModuleCacheParams): NodeJS.Module {
    const { id, isLoaded = true, module: $module } = params;
    this.modulesCache[id] = {
      children: [],
      exports: $module,
      filename: '',
      id,
      isPreloading: false,
      loaded: isLoaded,
      parent: null,
      path: '',
      paths: [],
      require: this.requireEx
    } satisfies HandBuiltModule;
    if (
      !this.isEmptyModule($module) && (typeof $module === 'object' || typeof $module === 'function') && $module !== null && !('default' in $module)
      && Object.isExtensible($module)
    ) {
      Object.defineProperty($module, 'default', {
        configurable: false,
        enumerable: false,
        value: $module,
        writable: false
      });
    }

    return this.modulesCache[id];
  }

  private applyCondition(params: RequireHandlerComponentBaseApplyConditionParams): string[] {
    const { condition, exportsNodeChild, relativeModuleName } = params;
    if (condition === 'types') {
      return [];
    }

    if (condition === relativeModuleName) {
      return this.getExportsRelativeModulePaths(exportsNodeChild, ENTRY_POINT);
    }

    if (!condition.startsWith(ENTRY_POINT)) {
      return this.getExportsRelativeModulePaths(exportsNodeChild, relativeModuleName);
    }

    if (condition.endsWith(WILDCARD_MODULE_CONDITION_SUFFIX)) {
      const parentCondition = trimEnd({ $string: condition, suffix: WILDCARD_MODULE_CONDITION_SUFFIX });
      const separatorIndex = relativeModuleName.lastIndexOf(RELATIVE_MODULE_PATH_SEPARATOR);
      /* v8 ignore start -- separatorIndex is always >= 0 when a wildcard condition matches because the condition contains a separator. */
      const parentRelativeModuleName = separatorIndex === -1 ? relativeModuleName : relativeModuleName.slice(0, separatorIndex);
      const leafRelativeModuleName = separatorIndex === -1 ? '' : relativeModuleName.slice(separatorIndex + 1);
      /* v8 ignore stop */

      /* v8 ignore start -- falsy branch requires wildcard condition that does not match the module name. */
      if (parentCondition === parentRelativeModuleName && leafRelativeModuleName) {
        return this.getExportsRelativeModulePaths(exportsNodeChild, join(ENTRY_POINT, leafRelativeModuleName));
      }
      /* v8 ignore stop */
    }

    return [];
  }

  private async checkHasCommonJsPackageEvidenceAsync(cleanPath: string): Promise<boolean> {
    const rootFolder = await this.getRootFolderAsync(dirname(cleanPath));
    if (rootFolder === null) {
      return false;
    }

    // Transpilation detection is best-effort: a malformed or unexpected package.json must not break loading a sibling module, so any read/parse failure is treated as "no CommonJS evidence" and the module is transpiled (the safe default).
    // A package.json whose `type` is absent, empty, or anything other than `"module"` is CommonJS per Node semantics.
    try {
      const packageJson = await this.readPackageJsonAsync(this.getPackageJsonPath(rootFolder));
      return packageJson.type !== ESM_PACKAGE_TYPE;
    } catch {
      return false;
    }
  }

  private createEmptyModule(id: string): EmptyModule {
    const loadingModule = {};
    /* v8 ignore start -- proxy callback is invoked on demand at property access time during circular dependency resolution. */
    const emptyModule = new Proxy({}, new CachedModuleProxyHandler(() => this.getCachedModule(id) ?? loadingModule));
    /* v8 ignore stop */
    return emptyModule as EmptyModule;
  }

  private deleteCacheEntry(id: string): void {
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- Need to delete cache entry.
    delete this.modulesCache[id];
  }

  /**
   * Drops the placeholder a finished top-level load left behind, which happens when the load handed back another module's partial exports (a cycle through another id).
   * Kept, it would make every later require of this id report the module as still loading.
   */
  private deleteUnloadedCacheEntry(id: string): void {
    if (this.modulesCache[id]?.loaded === false) {
      this.deleteCacheEntry(id);
    }
  }

  private async findExistingFilePathAsync(path: string): Promise<null | string> {
    const { cleanString: cleanPath, query } = splitQuery(path);
    for (const suffix of PATH_SUFFIXES) {
      const newPath = cleanPath + suffix;
      if (await this.existsFileAsync(newPath)) {
        return newPath + query;
      }
    }

    return null;
  }

  /**
   * Finds the request chain that makes requiring {@link id} from {@link parentPath} a cycle: {@link parentPath} is (transitively) being loaded on behalf of {@link id}.
   *
   * @returns The chain from {@link id} down to {@link parentPath}, or `null` when {@link parentPath} is not part of {@link id}'s load.
   */
  private findRequireCycle(id: string, parentPath: string | undefined): null | RequireChainNode[] {
    if (parentPath === undefined) {
      return null;
    }

    const visited = new Set<string>();
    const search = (node: RequireChainNode): null | RequireChainNode[] => {
      if (node.path === id) {
        return [node];
      }
      if (visited.has(node.path)) {
        return null;
      }
      visited.add(node.path);

      for (const [requesterPath, edge] of this.moduleRequesters.get(node.path) ?? []) {
        const chain = search({ isResolution: false, path: requesterPath });
        if (chain) {
          chain.push({ isResolution: edge.isResolution, path: node.path });
          return chain;
        }
      }

      return null;
    };

    return search({ isResolution: false, path: parentPath });
  }

  private formatCircularDependencyMessage(chain: readonly RequireChainNode[]): string {
    // A node the next one merely resolves to (`./Note` -> `./Note.ts`) is the same module, so only the resolved path is shown.
    const paths = chain.filter((_node, index) => !chain[index + 1]?.isResolution).map((node) => node.path);
    const firstPath = ensureNonNullable(paths[0]);
    return `Circular dependency detected: ${[...paths, firstPath].join(' -> ')}. The partially initialized exports of ${firstPath} are returned.`;
  }

  private async getDependenciesTimestampChangedAndReloadIfNeededAsync(path: string, options: Partial<RequireOptions>): Promise<number> {
    if (this.currentModulesTimestampChain.has(path)) {
      /* v8 ignore start -- timestamp is always set before adding to chain so the fallback to 0 is defensive. */
      return this.moduleTimestamps.get(path) ?? 0;
      /* v8 ignore stop */
    }

    this.currentModulesTimestampChain.add(path);

    const updateTimestamp = (newTimestamp: number): void => {
      timestamp = Math.max(timestamp, newTimestamp);
      this.moduleTimestamps.set(path, timestamp);
    };

    const cachedTimestamp = this.moduleTimestamps.get(path) ?? 0;
    let timestamp = 0;
    updateTimestamp(await this.getTimestampAsync(path));
    const dependencies = this.moduleDependencies.get(path) ?? [];
    for (const dependency of dependencies) {
      const { resolvedId, resolvedType } = this.resolve({ id: dependency, parentPath: path });
      switch (resolvedType) {
        case ResolvedType.Module: {
          for (const rootFolder of await this.getRootFoldersAsync(path)) {
            const packageJsonPath = this.getPackageJsonPath(rootFolder);
            if (!await this.existsFileAsync(packageJsonPath)) {
              continue;
            }

            const dependencyTimestamp = await this.getDependenciesTimestampChangedAndReloadIfNeededAsync(packageJsonPath, options);
            updateTimestamp(dependencyTimestamp);
          }
          break;
        }
        case ResolvedType.Path: {
          const existingFilePath = await this.findExistingFilePathAsync(resolvedId);
          if (existingFilePath === null) {
            throw new Error(`File not found: '${resolvedId}'.`);
          }

          const untrack = this.trackModuleRequester({ path: existingFilePath, requesterPath: path });
          try {
            const dependencyTimestamp = await this.getDependenciesTimestampChangedAndReloadIfNeededAsync(existingFilePath, options);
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
          if (options.cacheInvalidationMode !== CacheInvalidationMode.Never) {
            updateTimestamp(Date.now());
          }
          break;
        }
        /* v8 ignore start -- defensive default case: all ResolvedType values are handled above. */
        default: {
          throw new Error(`Unknown resolvedType: '${String(resolvedType)}'.`);
        }
          /* v8 ignore stop */
      }
    }

    /* v8 ignore start -- skip-reload branch requires both unchanged timestamp and cached module, which only occurs during concurrent circular dependency loads. */
    if (timestamp > cachedTimestamp || !this.getCachedModule(path)) {
      await this.initModuleAndAddToCacheAsync(path, () => this.requirePathImplAsync(path, options));
    }
    /* v8 ignore stop */
    return timestamp;
  }

  private getExportsRelativeModulePaths(exportsNode: PackageJson.Exports | undefined, relativeModuleName: string): string[] {
    if (!exportsNode) {
      return [];
    }

    if (typeof exportsNode === 'string') {
      let path = exportsNode;

      if (!path.includes(MODULE_NAME_SEPARATOR)) {
        path = join(path, MODULE_NAME_SEPARATOR);
      }

      const resolvedPath = replaceAll({ $string: path, replacer: relativeModuleName, searchValue: MODULE_NAME_SEPARATOR });
      return [resolvedPath];
    }

    const CONDITIONS = ['browser', 'import', 'default', 'require', 'node'];

    if (!Array.isArray(exportsNode)) {
      const conditions = exportsNode;
      return Object.entries(conditions)
        .sort((entry1, entry2) => {
          const key1 = entry1[0];
          const key2 = entry2[0];
          const NOT_FOUND_INDEX = -1;

          let index1 = CONDITIONS.indexOf(key1);
          if (index1 === NOT_FOUND_INDEX) {
            index1 = CONDITIONS.length;
          }
          let index2 = CONDITIONS.indexOf(key2);
          if (index2 === -1) {
            index2 = CONDITIONS.length;
          }
          return index1 - index2;
        })
        .flatMap(([condition, exportsNodeChild]) => this.applyCondition({ condition, exportsNodeChild, relativeModuleName }));
    }

    const array = exportsNode;
    return array.flatMap((exportsNodeChild) => this.getExportsRelativeModulePaths(exportsNodeChild, relativeModuleName));
  }

  private async getRootFolderAsync(cwd: string): Promise<null | string> {
    let currentFolder = toPosixPath(cwd);
    while (currentFolder !== '.' && currentFolder !== '/') {
      if (await this.existsFileAsync(this.getPackageJsonPath(currentFolder))) {
        return toPosixPath(currentFolder);
      }
      currentFolder = dirname(currentFolder);
    }
    return null;
  }

  private async getRootFoldersAsync(folder: string): Promise<string[]> {
    const modulesRootFolder = this.pluginSettingsComponent.settings.modulesRoot
      ? join(this.vaultAbsolutePath, this.pluginSettingsComponent.settings.modulesRoot)
      : null;

    const ans: string[] = [];
    for (const possibleFolder of new Set([folder, modulesRootFolder])) {
      if (possibleFolder === null) {
        continue;
      }

      const rootFolder = await this.getRootFolderAsync(possibleFolder);
      if (rootFolder === null) {
        continue;
      }

      ans.push(rootFolder);
    }

    return ans;
  }

  private async initModuleAndAddToCacheAsync(id: string, moduleInitializer: () => Promise<unknown>): Promise<unknown> {
    // eslint-disable-next-line unicorn/no-computed-property-existence-check -- The key is a constant module identifier, and the check is on a mock registry object.
    if (!this.modulesCache[id] || this.modulesCache[id].loaded) {
      this.deleteCacheEntry(id);
      this.addToModuleCache({ id, isLoaded: false, module: this.createEmptyModule(id) });
    }
    try {
      const $module = await moduleInitializer();
      const cachedModule = this.getCachedModule(id);
      if (cachedModule) {
        return cachedModule;
      }
      /* v8 ignore start -- empty module check applies during circular dependency resolution when initializer returns the proxy itself. */
      if (!this.isEmptyModule($module)) {
        this.addToModuleCache({ id, module: $module });
      }
      /* v8 ignore stop */
      return $module;
    } catch (error) {
      this.deleteCacheEntry(id);
      throw error;
    }
  }

  private initSpecialModuleFactories(): void {
    this.specialModuleFactories.set('obsidian/app', () => this.app);
    this.specialModuleFactories.set('obsidian/specialModuleNames', () => SPECIAL_MODULE_NAMES);
    this.specialModuleFactories.set('codescript-toolkit', () => new CodeScriptToolkitModuleImpl(this.tempPluginRegistry));
    registerLibraryModules(this.specialModuleFactories);

    for (const id of SPECIAL_MODULE_NAMES.obsidianBuiltInModuleNames) {
      this.specialModuleFactories.set(id, () => this.pluginRequire(id));
    }

    for (const id of SPECIAL_MODULE_NAMES.nodeBuiltInModuleNames) {
      this.specialModuleFactories.set(id, (options) => this.requireNodeBuiltInModule(id, options));
      const NODE_BUILT_IN_MODULE_PREFIX = 'node:';
      this.specialModuleFactories.set(NODE_BUILT_IN_MODULE_PREFIX + id, (options) => this.requireNodeBuiltInModule(id, options));
    }

    for (const id of SPECIAL_MODULE_NAMES.electronModuleNames) {
      this.specialModuleFactories.set(id, (options) => this.requireElectronModule(id, options));
    }

    for (const id of SPECIAL_MODULE_NAMES.asarPackedModuleNames) {
      this.specialModuleFactories.set(id, (options) => this.requireAsarPackedModule(id, options));
    }

    for (const id of SPECIAL_MODULE_NAMES.deprecatedObsidianBuiltInModuleNames) {
      this.specialModuleFactories.set(id, () => this.requireDeprecatedObsidianBuiltInModule(id));
    }
  }

  private isEmptyModule($module: unknown): boolean {
    return ($module as Partial<EmptyModule> | undefined)?.[EMPTY_MODULE_SYMBOL] === true;
  }

  private async loadModuleAsync(params: RequireHandlerComponentBaseLoadModuleAsyncParams): Promise<unknown> {
    const { cleanResolvedId, resolvedId, resolvedType } = params;
    // Everything this load requires is requested by the module itself, which is what lets `findRequireCycle` walk from a dependency back to it.
    const options = { ...params.options, parentPath: resolvedId };

    if (cleanResolvedId.endsWith('.md')) {
      const $module = await this.initModuleAndAddToCacheAsync(
        resolvedId,
        () => this.requireNonCachedAsync({ id: resolvedId, options, type: resolvedType })
      );
      this.deleteUnloadedCacheEntry(resolvedId);
      return $module;
    }

    const untrack = this.trackModuleRequester({ isResolution: true, path: cleanResolvedId, requesterPath: resolvedId });
    try {
      const $module = await this.initModuleAndAddToCacheAsync(
        cleanResolvedId,
        () => this.requireNonCachedAsync({ id: cleanResolvedId, options: { ...options, parentPath: cleanResolvedId }, type: resolvedType })
      );
      this.deleteUnloadedCacheEntry(cleanResolvedId);
      if (resolvedId !== cleanResolvedId) {
        this.initModuleAndAddToCache(resolvedId, () => $module);
      }
      return $module;
    } finally {
      untrack();
    }
  }

  private makeChildRequire(parentPath: string): RequireExFunction {
    return this.wrapRequire({
      beforeRequire: (id: string): void => {
        let dependencies = this.moduleDependencies.get(parentPath);
        if (!dependencies) {
          dependencies = new Set<string>();
          this.moduleDependencies.set(parentPath, dependencies);
        }
        dependencies.add(id);
      },
      optionsToPrepend: { parentPath },
      require: this.requireEx
    });
  }

  private makeChildRequireAsync(parentPath: string): RequireAsyncFunction {
    const thisWrapper = ValueWrapper.of(this);
    return wrapped;

    async function wrapped(id: string | TFile, options?: Partial<RequireOptions>): Promise<unknown> {
      const newOptions = normalizeOptionalProperties<Partial<RequireOptions>>({ parentPath, ...options });
      return await thisWrapper.value.requireAsync(id, newOptions);
    }
  }

  private async readPackageJsonAsync(path: string): Promise<PackageJson> {
    const content = await this.readFileAsync(path);
    return JSON.parse(content) as PackageJson;
  }

  private require(id: string | TFile, options?: Partial<RequireOptions>): unknown {
    if (id instanceof TFile) {
      return this.require(`${VAULT_ROOT_PREFIX}${id.path}`, options);
    }

    const resolvedLink = this.resolveLink(id, options);
    if (resolvedLink) {
      return this.require(resolvedLink, options);
    }

    const DEFAULT_OPTIONS: RequireOptions = {
      cacheInvalidationMode: CacheInvalidationMode.WhenPossible
    };
    const fullOptions = {
      ...DEFAULT_OPTIONS,
      ...options
    };
    const specialModule = this.requireSpecialModule(id, fullOptions);
    if (specialModule !== undefined) {
      return specialModule;
    }

    const { resolvedId, resolvedType } = this.resolve({ id, parentPath: fullOptions.parentPath });

    let cleanResolvedId: string;
    let query: string;

    if (resolvedType === ResolvedType.Url) {
      cleanResolvedId = resolvedId;
      query = '';
    } else {
      ({ cleanString: cleanResolvedId, query } = splitQuery(resolvedId));
    }

    const cachedModuleEntry = this.modulesCache[resolvedId];

    if (cachedModuleEntry) {
      if (!cachedModuleEntry.loaded) {
        this.warnModuleStillLoading(resolvedId, fullOptions.parentPath);
        return cachedModuleEntry.exports;
      }

      if (this.currentModulesTimestampChain.has(resolvedId)) {
        return cachedModuleEntry.exports;
      }

      switch (fullOptions.cacheInvalidationMode) {
        case CacheInvalidationMode.Always: {
          if (!this.canRequireNonCached(resolvedType, fullOptions)) {
            throw new Error(
              `Cached module ${resolvedId} cannot be invalidated synchronously when cacheInvalidationMode=${CacheInvalidationMode.Always}. ${this.getRequireAsyncAdvice(resolvedId)}`
            );
          }
          break;
        }
        case CacheInvalidationMode.Never: {
          return cachedModuleEntry.exports;
        }
        case CacheInvalidationMode.WhenPossible: {
          if (query) {
            return cachedModuleEntry.exports;
          }

          if (!this.canRequireNonCached(resolvedType, fullOptions)) {
            console.warn(
              `Cached module ${resolvedId} cannot be invalidated synchronously when cacheInvalidationMode=${CacheInvalidationMode.WhenPossible}. The cached version will be used. ${this.getRequireAsyncAdvice(resolvedId)}`
            );
            return cachedModuleEntry.exports;
          }
          break;
        }
        default: {
          throw new Error(`Unknown cacheInvalidationMode: '${String(fullOptions.cacheInvalidationMode)}'.`);
        }
      }
    }

    const untrackRequester = this.trackModuleRequester({ path: resolvedId, requesterPath: fullOptions.parentPath });
    // Everything this load requires is requested by the module itself, which is what lets `findRequireCycle` walk from a dependency back to it.
    const loadOptions = { ...fullOptions, parentPath: resolvedId };
    try {
      if (cleanResolvedId.endsWith('.md')) {
        const $mdModule = this.initModuleAndAddToCache(
          resolvedId,
          () => this.requireNonCached({ id: resolvedId, options: loadOptions, type: resolvedType })
        );
        this.deleteUnloadedCacheEntry(resolvedId);
        return $mdModule;
      }

      const untrackResolution = this.trackModuleRequester({ isResolution: true, path: cleanResolvedId, requesterPath: resolvedId });
      try {
        const $module = this.initModuleAndAddToCache(
          cleanResolvedId,
          () => this.requireNonCached({ id: cleanResolvedId, options: { ...loadOptions, parentPath: cleanResolvedId }, type: resolvedType })
        );
        this.deleteUnloadedCacheEntry(cleanResolvedId);
        if (resolvedId !== cleanResolvedId) {
          this.initModuleAndAddToCache(resolvedId, () => $module);
        }
        return $module;
      } finally {
        untrackResolution();
      }
    } finally {
      untrackRequester();
    }
  }

  private async requireAsyncWrapper(requireFunction: (require: RequireExFunction) => Promisable<unknown>, require?: RequireExFunction): Promise<unknown> {
    const result = new ExtractRequireArgumentsListBabelPlugin().transform({ code: requireFunction.toString(), filename: 'extract-requires.js' });
    const requireArgumentsList = result.data.requireArgumentsList;
    const idErrorMap = new Map<string, Error>();
    for (const requireArguments of requireArgumentsList) {
      const { id, options } = requireArguments;
      const newOptions = normalizeOptionalProperties<Partial<RequireOptions>>({ parentPath: require?.parentPath, ...options });
      try {
        await this.requireAsync(id, newOptions);
      } catch (error) {
        idErrorMap.set(id, error as Error);
      }
    }
    return await requireFunction(this.wrapRequire({
      beforeRequire: (id: string): void => {
        const error = idErrorMap.get(id);
        if (error) {
          throw error;
        }
      },
      require: require ?? this.requireEx
    }));
  }

  private requireDeprecatedObsidianBuiltInModule(id: string): unknown {
    throw new Error(`Could not require module: ${id}. Deprecated Obsidian built-in modules are no longer available.`);
  }

  private async requireJsonAsync(params: RequireHandlerComponentBaseRequireJsonAsyncParams): Promise<unknown> {
    const { path } = params;
    const jsonString = params.jsonString ?? await this.readFileAsync(splitQuery(path).cleanString);
    return JSON.parse(jsonString);
  }

  private async requireJsTsAsync(params: RequireHandlerComponentBaseRequireJsTsAsyncParams): Promise<unknown> {
    const { path } = params;
    const code = params.code ?? await this.readFileAsync(splitQuery(path).cleanString);
    const shouldTranspile = await this.resolveShouldTranspileAsync({ code, path, shouldTranspile: params.shouldTranspile });
    return this.requireStringAsync({ code, path, shouldTranspile });
  }

  private async requireMdAsync(params: RequireHandlerComponentBaseRequireMdAsyncParams): Promise<unknown> {
    const { path } = params;
    const md = params.md ?? await this.readFileAsync(splitQuery(path).cleanString);
    const { code, codeScriptName = '(default)' } = extractCodeScript({ md, path, pluginName: this.pluginName });
    const codeScriptPath = `${path}.code-script.${codeScriptName}.ts`;
    const untrack = this.trackModuleRequester({ isResolution: true, path: codeScriptPath, requesterPath: path });
    try {
      return await this.requireStringAsync({
        code,
        path: codeScriptPath
      });
    } finally {
      untrack();
    }
  }

  private async requireModuleAsync(params: RequireHandlerComponentBaseRequireModuleAsyncParams): Promise<unknown> {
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

    for (const rootFolder of await this.getRootFoldersAsync(parentFolder)) {
      let packageFolder: string;
      if (moduleName.startsWith(PRIVATE_MODULE_PREFIX) || moduleName === ENTRY_POINT) {
        packageFolder = rootFolder;
        relativeModuleName = moduleName;
      } else {
        packageFolder = join(rootFolder, NODE_MODULES_FOLDER, baseModuleName);
      }

      if (!await this.existsFolderAsync(packageFolder)) {
        continue;
      }

      const packageJsonPath = this.getPackageJsonPath(packageFolder);
      if (!await this.existsFileAsync(packageJsonPath)) {
        continue;
      }

      const packageJson = await this.readPackageJsonAsync(packageJsonPath);
      const relativeModulePaths = this.getRelativeModulePaths(packageJson, relativeModuleName);

      for (const relativeModulePath of relativeModulePaths) {
        const fullModulePath = join(packageFolder, relativeModulePath);
        const existingPath = await this.findExistingFilePathAsync(fullModulePath);
        if (!existingPath) {
          continue;
        }

        return this.requirePathAsync(existingPath, options);
      }
    }

    throw new Error(`Could not resolve module: '${moduleName}'.`);
  }

  /* v8 ignore start -- special modules are handled early in requireAsync before reaching requireNonCachedAsync so the SpecialModule case branch is unreachable. */
  private async requireNonCachedAsync(params: RequireHandlerComponentBaseRequireNonCachedAsyncParams): Promise<unknown> {
    const { id, options, type } = params;
    switch (type) {
      /* v8 ignore stop */
      case ResolvedType.Module: {
        const [parentFolder = '', moduleName = ''] = id.split(MODULE_NAME_SEPARATOR);
        return await this.requireModuleAsync({ moduleName, options, parentFolder });
      }
      case ResolvedType.Path: {
        return await this.requirePathAsync(id, options);
      }
      /* v8 ignore start -- special modules are handled early in requireAsync before reaching requireNonCachedAsync. */
      case ResolvedType.SpecialModule: {
        return this.requireSpecialModule(id, options);
      }
      /* v8 ignore stop */
      case ResolvedType.Url: {
        return await this.requireUrlAsync(id, options);
      }
      /* v8 ignore start -- defensive default case: all ResolvedType values are handled above. */
      default: {
        throw new Error(`Unknown resolvedType: '${String(type)}'.`);
      }
        /* v8 ignore stop */
    }
  }

  private async requirePathAsync(path: string, options: Partial<RequireOptions>): Promise<unknown> {
    const existingFilePath = await this.findExistingFilePathAsync(path);
    if (existingFilePath === null) {
      throw new Error(`File not found: '${path}'.`);
    }

    if (this.checkCircularPathRequire(existingFilePath, options.parentPath)) {
      return this.modulesCache[existingFilePath]?.exports;
    }

    const untrack = this.trackModuleRequester({ isResolution: true, path: existingFilePath, requesterPath: options.parentPath });
    this.beginDependencyWalk();
    try {
      await this.getDependenciesTimestampChangedAndReloadIfNeededAsync(existingFilePath, options);
    } finally {
      this.endDependencyWalk();
      untrack();
    }

    return this.modulesCache[existingFilePath]?.exports;
  }

  private async requirePathImplAsync(path: string, options: Partial<RequireOptions>): Promise<unknown> {
    const moduleType = options.moduleType ?? getModuleTypeFromPath(path);
    switch (moduleType) {
      case ModuleType.Json: {
        return this.requireJsonAsync({ path });
      }
      case ModuleType.JsTs: {
        return this.requireJsTsAsync({ path, shouldTranspile: options.shouldTranspile });
      }
      case ModuleType.Markdown: {
        return this.requireMdAsync({ path });
      }
      case ModuleType.Node: {
        return this.requireNodeBinaryAsync({ options, path });
      }
      case ModuleType.Wasm: {
        return this.requireWasmAsync(path);
      }
      default: {
        // eslint-disable-next-line @typescript-eslint/no-unsafe-never -- The switch is exhaustive, so the type is `never` here, but a value outside the enum can still arrive at runtime.
        throw new Error(`Unknown module type: '${moduleType as string}'.`);
      }
    }
  }

  private async requireUrlAsync(url: string, options: Partial<RequireOptions>): Promise<unknown> {
    const response = await requestUrl(url);
    const moduleType = options.moduleType ?? getModuleTypeFromContentType({ contentType: response.headers['content-type'], url });

    switch (moduleType) {
      case ModuleType.Json: {
        return this.requireJsonAsync({ jsonString: response.text, path: url });
      }
      case ModuleType.JsTs: {
        return this.requireJsTsAsync({ code: response.text, path: url, shouldTranspile: options.shouldTranspile });
      }
      case ModuleType.Markdown: {
        return this.requireMdAsync({ md: response.text, path: url });
      }
      case ModuleType.Node: {
        return this.requireNodeBinaryAsync({ arrayBuffer: response.arrayBuffer, options, path: url });
      }
      case ModuleType.Wasm: {
        return this.requireWasmAsync(url, response.arrayBuffer);
      }
      default: {
        // eslint-disable-next-line @typescript-eslint/no-unsafe-never -- The switch is exhaustive, so the type is `never` here, but a value outside the enum can still arrive at runtime.
        throw new Error(`Unknown module type: '${moduleType as string}'.`);
      }
    }
  }

  private async requireWasmAsync(path: string, arrayBuffer?: ArrayBuffer): Promise<unknown> {
    arrayBuffer ??= await this.readFileBinaryAsync(path);
    const wasm = await WebAssembly.instantiate(arrayBuffer);
    return wasm.instance.exports;
  }

  private resolveLink(id: string, options?: Partial<RequireOptions>): null | string | TFile {
    if (isUrl(id) || id.startsWith(VAULT_ROOT_PREFIX)) {
      return null;
    }

    const parsedLink = parseLink(id);
    if (!parsedLink) {
      return null;
    }
    if (parsedLink.isExternal) {
      return ensureNonNullable(parsedLink.encodedUrl);
    }
    const resolvedFile = this.app.metadataCache.getFirstLinkpathDest(parsedLink.url, join(options?.parentPath ?? '', PLACEHOLDER_FILE_NAME));
    return resolvedFile ?? `${VAULT_ROOT_PREFIX}${parsedLink.url}`;
  }

  private resolvePathPrefix(id: string): null | ResolveResult {
    if (id.startsWith(VAULT_ROOT_PREFIX)) {
      return { resolvedId: join(this.vaultAbsolutePath, trimStart({ $string: id, prefix: VAULT_ROOT_PREFIX })), resolvedType: ResolvedType.Path };
    }

    const SYSTEM_ROOT_PATH_PREFIX = '~/';
    if (id.startsWith(SYSTEM_ROOT_PATH_PREFIX)) {
      return { resolvedId: `/${trimStart({ $string: id, prefix: SYSTEM_ROOT_PATH_PREFIX })}`, resolvedType: ResolvedType.Path };
    }

    const MODULES_ROOT_PATH_PREFIX = '/';
    if (id.startsWith(MODULES_ROOT_PATH_PREFIX)) {
      return {
        resolvedId: this.resolveModulesRootPath(id),
        resolvedType: ResolvedType.Path
      };
    }

    return null;
  }

  private resolveRelativeOrModule(params: RequireHandlerComponentBaseResolveRelativeOrModuleParams): ResolveResult {
    const { id } = params;
    /* v8 ignore start -- call stack and active file fallback branches depend on runtime environment. */
    let parentPath = params.parentPath ? toPosixPath(params.parentPath) : this.getParentPathFromCallStack() ?? this.app.workspace.getActiveFile()?.path ?? 'fakeRoot.js';
    /* v8 ignore stop */
    if (!isAbsolute(parentPath)) {
      parentPath = join(this.vaultAbsolutePath, parentPath);
    }
    const parentFolder = dirname(parentPath);

    return id.startsWith('./') || id.startsWith('../') ? { resolvedId: join(parentFolder, id), resolvedType: ResolvedType.Path } : { resolvedId: `${parentFolder}${MODULE_NAME_SEPARATOR}${id}`, resolvedType: ResolvedType.Module };
  }

  private async resolveShouldTranspileAsync(params: RequireHandlerComponentBaseResolveShouldTranspileAsyncParams): Promise<boolean> {
    if (params.shouldTranspile !== undefined) {
      return params.shouldTranspile;
    }

    const cleanPath = splitQuery(params.path).cleanString;
    // A bare `.js` runs raw only with positive CommonJS evidence: a nearest package.json that does not declare `"type": "module"`.
    // This rules out ESM-only features (e.g. top-level await) that the content regex cannot detect.
    // Without such evidence (no package.json, `"type": "module"`, a bad package.json, or a URL) the file is transpiled — the safe default.
    // `.cjs`/`.mjs`/`.ts` are unambiguous by extension and handled by checkShouldTranspile.
    // A Windows drive-letter path (e.g. `C:/...`) is a filesystem path, not a URL, but `isUrl` reads the drive as a URL scheme, so treat it as a filesystem path explicitly (mirroring resolve()).
    const isFileSystemPath = WINDOWS_DRIVE_LETTER_PATH_REG_EXP.test(cleanPath) || !isUrl(cleanPath);
    return isFileSystemPath && extname(cleanPath) === JS_EXTENSION && await this.checkHasCommonJsPackageEvidenceAsync(cleanPath) ? ESM_SYNTAX_REG_EXP.test(params.code) : checkShouldTranspile({ canRequireSync: this.canRequireSync, code: params.code, path: params.path });
  }

  private resolveUrl(id: string): null | ResolveResult {
    if (!isUrl(id)) {
      return null;
    }

    const FILE_URL_PREFIX = 'file:///';
    if (id.toLowerCase().startsWith(FILE_URL_PREFIX)) {
      return { resolvedId: id.slice(FILE_URL_PREFIX.length), resolvedType: ResolvedType.Path };
    }

    return id.toLowerCase().startsWith(Platform.resourcePathPrefix) ? { resolvedId: id.slice(Platform.resourcePathPrefix.length), resolvedType: ResolvedType.Path } : { resolvedId: id, resolvedType: ResolvedType.Url };
  }

  private warnModuleStillLoading(id: string, parentPath: string | undefined): void {
    const cycle = this.findRequireCycle(id, parentPath);
    if (cycle) {
      console.warn(this.formatCircularDependencyMessage(cycle));
      return;
    }

    const requester = parentPath === undefined ? 'the top level' : `'${parentPath}'`;
    const inFlightLoad = this.inFlightLoads.get(id);
    if (inFlightLoad) {
      const elapsedMilliseconds = Math.round(performance.now() - inFlightLoad.startTimestamp);
      console.warn(
        `Module '${id}' has been loading for ${String(elapsedMilliseconds)} ms, and a synchronous require from ${requester} cannot wait for it. Its partially initialized exports are returned. ${this.getRequireAsyncAdvice(id)}`
      );
      return;
    }

    console.warn(`Module '${id}' is required from ${requester} while it is still loading. Its partially initialized exports are returned.`);
  }

  private wrapRequire(options: RequireHandlerComponentBaseWrapRequireParams): RequireExFunction {
    function wrapped(id: string, requireOptions?: Partial<RequireOptions>): unknown {
      options.beforeRequire?.(id);
      const newOptions = { ...options.optionsToPrepend, ...requireOptions, ...options.optionsToAppend };
      return options.require(id, newOptions);
    }

    return Object.assign(
      wrapped,
      options.require,
      normalizeOptionalProperties<ParentPathOptions>({ parentPath: options.optionsToPrepend?.parentPath })
    ) as RequireExFunction;
  }
}

export function extractCodeScript(params: ExtractCodeScriptParams): ExtractCodeScriptResult {
  const { md, path, pluginName } = params;
  const processor = remark().use(remarkParse);
  const root = processor.parse(md);

  const codes: Code[] = [];

  visit(root, 'code', (code: Code) => {
    if (code.lang !== CODE_SCRIPT_BLOCK_LANGUAGE && code.lang !== OLD_CODE_SCRIPT_BLOCK_LANGUAGE) {
      return;
    }

    codes.push(code);
  });

  /* v8 ignore start -- remark parser always provides position info on code nodes. */
  codes.sort((a, b) => (a.position?.start.offset ?? 0) - (b.position?.start.offset ?? 0));
  /* v8 ignore stop */

  if (codes.length === 0) {
    throw new Error(`No ${CODE_SCRIPT_BLOCK_LANGUAGE} code block found in '${path}'.`);
  }

  const codeScriptName = getCodeScriptName({ md, path, pluginName });

  if (!codeScriptName) {
    /* v8 ignore start -- codes array is guaranteed non-empty here due to the length check above. */
    return { code: codes[0]?.value ?? '', codeScriptName: undefined };
    /* v8 ignore stop */
  }

  const code = codes.find((c) => c.value.startsWith(`// codeScriptName: ${codeScriptName}\n`));
  if (!code) {
    throw new Error(`Code script with name ${codeScriptName} not found in '${path}'.`);
  }

  return { code: code.value, codeScriptName };
}

export function getModuleTypeFromPath(path: string): ModuleType {
  const extension = extname(splitQuery(path).cleanString);
  switch (extension) {
    case '.cjs':
    case '.cts':
    case '.js':
    case '.mjs':
    case '.mts':
    case '.ts': {
      return ModuleType.JsTs;
    }
    case '.json': {
      return ModuleType.Json;
    }
    case '.md': {
      return ModuleType.Markdown;
    }
    case '.node': {
      return ModuleType.Node;
    }
    case '.wasm': {
      return ModuleType.Wasm;
    }
    default: {
      throw new Error(`Unsupported file extension: '${extension}'.`);
    }
  }
}

function convertPathToObsidianUrl(path: string): string {
  return isAbsolute(path) ? Platform.resourcePathPrefix + path.replaceAll('\\', '/') : path;
}

function getCodeScriptName(params: GetCodeScriptNameParams): null | string {
  const { md, path, pluginName } = params;
  const query = splitQuery(path).query;

  if (!query) {
    const settings = getCodeScriptToolkitNoteSettingsFromContent(md, pluginName);
    return settings.defaultCodeScriptName;
  }

  const match = /^\?codeScriptName=(?<CodeScriptName>\S+)$/.exec(query);

  if (!match) {
    throw new Error(`Invalid query: '${query}'.`);
  }

  return ensureNonNullable(match.groups?.['CodeScriptName']);
}

function getModuleTypeFromContentType(params: GetModuleTypeFromContentTypeParams): ModuleType {
  const { url } = params;
  let contentType = params.contentType;
  contentType ??= '';
  switch (contentType) {
    case 'application/javascript':
    case 'application/typescript': {
      return ModuleType.JsTs;
    }
    case 'application/json': {
      return ModuleType.Json;
    }
    case 'application/octet-stream': {
      return ModuleType.Node;
    }
    case 'application/wasm': {
      return ModuleType.Wasm;
    }
    case 'text/markdown': {
      return ModuleType.Markdown;
    }
    default: {
      console.warn(`URL: ${url} returned unsupported content type: ${contentType}.
Assuming it's a JavaScript/TypeScript file.
Consider passing moduleType explicitly:

const module = await requireAsync(url, { moduleType: 'jsTs' });`);
      return ModuleType.JsTs;
    }
  }
}

/**
 * Returns the load bookkeeping stored on a module cache, creating it on first use.
 *
 * The cache is Node's own `require.cache`, which every plugin instance shares. A plugin update loads the new instance while the old one may still be loading the same vault scripts.
 * With per-instance bookkeeping, each instance found the other's placeholder in the shared cache and returned its partially initialized exports, instead of waiting for that load.
 *
 * @param modulesCache - The module cache.
 * @returns The shared state.
 */
function getSharedLoadState(modulesCache: NodeJS.Dict<NodeJS.Module>): SharedLoadState {
  const holder = modulesCache as Partial<Record<typeof SHARED_LOAD_STATE_KEY, SharedLoadState>>;
  let state = holder[SHARED_LOAD_STATE_KEY];
  if (!state) {
    state = {
      inFlightLoads: new Map<string, InFlightLoad>(),
      moduleRequesters: new Map<string, Map<string, RequesterEdge>>()
    };
    // Not enumerable, so nothing that walks the cache's entries sees it.
    Object.defineProperty(holder, SHARED_LOAD_STATE_KEY, {
      configurable: true,
      enumerable: false,
      value: state,
      writable: false
    });
  }
  return state;
}

function wrapModuleCodeWithoutTranspilation(code: string): string {
  // Node-style module wrapper built with plain string concatenation instead of a Babel pass.
  // The opening brace stays on the same line as the original code so line numbers stay aligned for debugging.
  // The wrapper is synchronous: a module run without transpilation is treated as already-runnable CommonJS, so no `requireAsyncWrapper` is needed.
  return `(function scriptWrapper({ ${SCRIPT_WRAPPER_CONTEXT_KEYS.join(', ')} }) { ${code}\n})`;
}
