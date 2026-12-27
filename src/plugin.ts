import { OpenDemoVaultCommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/open-demo-vault-command-handler';
import { OpenSettingsCommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/open-settings-command-handler';
import { PluginSettingsTabComponent } from '@mnaoumov/obsidian-lib/components/plugin-settings-tab-component';
import { PluginDataHandler } from '@mnaoumov/obsidian-lib/data-handler';
import { PluginMarkdownCodeBlockProcessorRegistrar } from '@mnaoumov/obsidian-lib/markdown-code-block-processor-registrar';
import { PluginMarkdownPostProcessorRegistrar } from '@mnaoumov/obsidian-lib/markdown-post-processor-registrar';
import { PluginBase } from '@mnaoumov/obsidian-lib/plugin/plugin';
import { PluginEventSourceImpl } from '@mnaoumov/obsidian-lib/plugin/plugin-event-source';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { ensureNonNullable } from '@mnaoumov/typescript-lib/type-guards';

import { OldCodeBlockNamesNoticeComponent } from './code-block-names/old-code-block-names-notice-component.ts';
import { OldCodeBlockNamesReplacer } from './code-block-names/old-code-block-names-replacer.ts';
import { CodeButtonBlockComponent } from './code-buttons/code-button-block.ts';
import { CodeButtonCodeHighlighterComponent } from './code-buttons/code-button-code-highlighter-component.ts';
import { ClearCacheCommandHandler } from './command-handlers/clear-cache-command-handler.ts';
import { EditScratchScriptCommandHandler } from './command-handlers/edit-scratch-script-command-handler.ts';
import { InsertSampleCodeButtonCommandHandler } from './command-handlers/insert-sample-code-button-command-handler.ts';
import { InvokeScriptChooseCommandHandler } from './command-handlers/invoke-script-choose-command-handler.ts';
import { ReloadStartupScriptCommandHandler } from './command-handlers/reload-startup-script-command-handler.ts';
import { ReplaceOldCodeBlockNamesCommandHandler } from './command-handlers/replace-old-code-block-names-command-handler.ts';
import { RunEditorCodeAndInsertOutputCommandHandler } from './command-handlers/run-editor-code-and-insert-output-command-handler.ts';
import { RunEditorCodeCommandHandler } from './command-handlers/run-editor-code-command-handler.ts';
import { RunScratchScriptCommandHandler } from './command-handlers/run-scratch-script-command-handler.ts';
import { TrustInvocableScriptsFolderCommandHandler } from './command-handlers/trust-invocable-scripts-folder-command-handler.ts';
import { TrustStartupScriptCommandHandler } from './command-handlers/trust-startup-script-command-handler.ts';
import { UnloadTempPluginsCommandHandler as UnloadTemporaryPluginsCommandHandler } from './command-handlers/unload-temp-plugins-command-handler.ts';
import { UntrustInvocableScriptsFolderCommandHandler } from './command-handlers/untrust-invocable-scripts-folder-command-handler.ts';
import { UntrustStartupScriptCommandHandler } from './command-handlers/untrust-startup-script-command-handler.ts';
import { EditorCodeRunner } from './editor-code/editor-code-runner.ts';
import { ProtocolHandlerComponent } from './protocol-handler-component.ts';
import { RequireHandlerFactoryComponent } from './require-handlers/require-handler-factory.ts';
import { ScriptFolderWatcherFactoryComponent } from './script-folder-watchers/script-folder-watcher-factory.ts';
import { PluginSettingsComponent } from './settings/plugin-settings-component.ts';
import { PluginSettingsTab } from './settings/plugin-settings-tab.ts';
// eslint-disable-next-line unicorn/name-replacements -- The `temp` in this plugin's temp-plugin API is documented public surface (demo-vault/07 Code buttons in depth/45 Code button context.md) that user scripts call by name, so it is vocabulary rather than an abbreviation.
import { TempPluginRegistryComponent } from './temp-plugins/temporary-plugin-registry.ts';
import { CodeScriptCodeHighlighterComponent } from './vault-scripts/code-script-code-highlighter-component.ts';
import { InvocableScriptsFolderTrust } from './vault-scripts/invocable-scripts-folder-trust.ts';
import { ScratchScript } from './vault-scripts/scratch-script.ts';
import { ScriptRegistryComponent } from './vault-scripts/script-registry.ts';
import { ScriptManager } from './vault-scripts/script.ts';
import { StartupScriptTrust } from './vault-scripts/startup-script-trust.ts';
import { StartupScriptComponent } from './vault-scripts/startup-script.ts';

export class Plugin extends PluginBase {
  /**
   * The settings component, exposed so anything holding this plugin instance -- a script, another plugin,
   * `@mnaoumov/obsidian-lib`' `configureCommunityPlugin` -- can read and change the settings of the RUNNING
   * plugin through {@link PluginSettingsComponent.editAndSave}, which both applies them immediately and
   * persists them. Writing `data.json` directly would need a reload to take effect.
   *
   * `PluginBase` owns the storage as a `protected` accessor; this override widens it back to `public` and
   * narrows the type to this plugin's own component, which is what those external callers need.
   *
   * @returns The settings component.
   */
  public override get pluginSettingsComponent(): PluginSettingsComponent {
    return castTo<PluginSettingsComponent>(super.pluginSettingsComponent);
  }

  /**
   * Sets the settings component.
   *
   * @param value - The settings component.
   */
  public override set pluginSettingsComponent(value: PluginSettingsComponent) {
    super.pluginSettingsComponent = value;
  }

  private invocableScriptsFolderTrust?: InvocableScriptsFolderTrust;

  private scriptManager?: ScriptManager;

  private startupScriptComponent?: StartupScriptComponent;

  private startupScriptTrust?: StartupScriptTrust;

  /**
   * Trusts the configured invocable scripts folder on this device without asking, and registers its scripts.
   *
   * For code that already runs with the user's consent -- a code button the user clicked, an integration test -- and
   * needs the folder's commands. Anything able to call this can already run arbitrary code, so it grants nothing new.
   */
  public async trustInvocableScriptsFolder(): Promise<void> {
    ensureNonNullable(this.invocableScriptsFolderTrust).trust();
    await ensureNonNullable(this.scriptManager).registerInvocableScripts();
  }

  /**
   * Trusts the configured startup script on this device without asking, and runs it.
   *
   * For code that already runs with the user's consent -- a code button the user clicked, an integration test. Anything
   * able to call this can already run arbitrary code, so it grants nothing new.
   */
  public async trustStartupScript(): Promise<void> {
    ensureNonNullable(this.startupScriptTrust).trust();
    await ensureNonNullable(this.startupScriptComponent).reloadStartupScript();
  }

  protected override getGitHubRepo(): string {
    return 'mnaoumov/obsidian-codescript-toolkit';
  }

  protected override async onloadImpl(): Promise<void> {
    const markdownCodeBlockProcessorRegistrar = new PluginMarkdownCodeBlockProcessorRegistrar(this);

    const pluginSettingsComponent = this.addChild(
      new PluginSettingsComponent({
        app: this.app,
        dataHandler: new PluginDataHandler(this),
        pluginEventSource: new PluginEventSourceImpl(this)
      })
    );
    this.pluginSettingsComponent = pluginSettingsComponent;

    // A child is loaded as it is added, so the settings' async load tail runs
    // in parallel with the components added below instead of before them. Every one of them reads the
    // settings as it loads — StartupScriptComponent asks for `getStartupScriptPath()` in its `onloadAsync`
    // and silently does nothing when it reads the empty default, so a configured startup script never ran.
    await pluginSettingsComponent.loadWithPromises();

    // eslint-disable-next-line unicorn/name-replacements -- The `temp` in this plugin's temp-plugin API is documented public surface (demo-vault/07 Code buttons in depth/45 Code button context.md) that user scripts call by name, so it is vocabulary rather than an abbreviation.
    const tempPluginRegistry = this.addChild(
      new TempPluginRegistryComponent({
        app: this.app,
        commandHandlerComponent: this.commandHandlerComponent,
        pluginNoticeComponent: this.pluginNoticeComponent,
        pluginSettingsComponent
      })
    );

    const requireHandlerFactory = this.addChild(
      new RequireHandlerFactoryComponent({
        app: this.app,
        consoleDebugComponent: this.consoleDebugComponent,
        pluginName: this.manifest.name,
        // eslint-disable-next-line unicorn/prefer-module -- The bundle is CommonJS, and the require handlers need the `require` Obsidian gives the plugin.
        pluginRequire: require,
        pluginSettingsComponent,

        tempPluginRegistry
      })
    );

    const startupScriptTrust = new StartupScriptTrust({
      app: this.app,
      pluginSettingsComponent
    });

    const startupScriptComponent = this.addChild(
      new StartupScriptComponent({
        app: this.app,
        pluginNoticeComponent: this.pluginNoticeComponent,
        pluginSettingsComponent,
        requireHandlerFactoryComponent: requireHandlerFactory,
        startupScriptTrust
      })
    );
    this.startupScriptComponent = startupScriptComponent;
    this.startupScriptTrust = startupScriptTrust;
    function reloadStartupScript(): Promise<void> {
      return startupScriptComponent.reloadStartupScript();
    }
    function stopStartupScript(): Promise<void> {
      return startupScriptComponent.stopStartupScript();
    }

    const scriptRegistry = this.addChild(
      new ScriptRegistryComponent({
        app: this.app,
        commandHandlerComponent: this.commandHandlerComponent,
        consoleDebugComponent: this.consoleDebugComponent,
        pluginName: this.manifest.name,
        pluginNoticeComponent: this.pluginNoticeComponent,
        pluginSettingsComponent,
        RequireHandlerFactoryComponent: requireHandlerFactory
      })
    );

    const invocableScriptsFolderTrust = new InvocableScriptsFolderTrust({
      app: this.app,
      pluginSettingsComponent
    });
    this.invocableScriptsFolderTrust = invocableScriptsFolderTrust;

    const scriptManager = new ScriptManager({
      app: this.app,
      consoleDebugComponent: this.consoleDebugComponent,
      invocableScriptsFolderTrust,
      pluginName: this.manifest.name,
      pluginNoticeComponent: this.pluginNoticeComponent,
      pluginSettingsComponent,
      scriptRegistry
    });
    this.scriptManager = scriptManager;
    function registerInvocableScripts(): Promise<void> {
      return scriptManager.registerInvocableScripts();
    }

    const scratchScript = new ScratchScript({
      app: this.app,
      pluginNoticeComponent: this.pluginNoticeComponent,
      pluginSettingsComponent,
      requireHandlerFactoryComponent: requireHandlerFactory
    });

    const editorCodeRunner = new EditorCodeRunner({
      app: this.app,
      pluginNoticeComponent: this.pluginNoticeComponent,
      requireHandlerFactoryComponent: requireHandlerFactory
    });

    const oldCodeBlockNamesReplacer = new OldCodeBlockNamesReplacer({
      app: this.app,
      pluginNoticeComponent: this.pluginNoticeComponent,
      pluginSettingsComponent,
      resourceLockComponent: this.resourceLockComponent
    });

    this.addChild(new CodeScriptCodeHighlighterComponent(new PluginMarkdownPostProcessorRegistrar(this)));
    this.addChild(new CodeButtonCodeHighlighterComponent());

    const pluginSettingsTab = new PluginSettingsTab({
      invocableScriptsFolderTrust,
      plugin: this,
      pluginName: this.manifest.name,
      pluginSettingsComponent,
      registerInvocableScripts,
      reloadStartupScript,
      startupScriptTrust,
      stopStartupScript
    });

    this.addChild(
      new PluginSettingsTabComponent({
        commandHandlerComponent: this.commandHandlerComponent,
        gitHubRepo: 'mnaoumov/obsidian-codescript-toolkit',
        plugin: this,
        pluginSettingsTab
      })
    );

    await this.commandHandlerComponent.registerCommandHandlers(() => [
      new ClearCacheCommandHandler(requireHandlerFactory),
      new EditScratchScriptCommandHandler(scratchScript),
      new InsertSampleCodeButtonCommandHandler(),
      new InvokeScriptChooseCommandHandler(scriptManager),
      new OpenDemoVaultCommandHandler({
        app: this.app,
        pluginId: this.manifest.id,
        pluginNoticeComponent: this.pluginNoticeComponent,
        pluginVersion: this.manifest.version
      }),
      new OpenSettingsCommandHandler({
        app: this.app,
        settingTab: pluginSettingsTab
      }),
      new ReloadStartupScriptCommandHandler(startupScriptComponent),
      new ReplaceOldCodeBlockNamesCommandHandler(oldCodeBlockNamesReplacer),
      new RunEditorCodeAndInsertOutputCommandHandler(editorCodeRunner),
      new RunEditorCodeCommandHandler(editorCodeRunner),
      new RunScratchScriptCommandHandler(scratchScript),
      new TrustInvocableScriptsFolderCommandHandler({ invocableScriptsFolderTrust, registerInvocableScripts }),
      new TrustStartupScriptCommandHandler({ reloadStartupScript, startupScriptTrust }),
      new UnloadTemporaryPluginsCommandHandler(tempPluginRegistry),
      new UntrustInvocableScriptsFolderCommandHandler({ invocableScriptsFolderTrust, registerInvocableScripts }),
      new UntrustStartupScriptCommandHandler({ startupScriptTrust, stopStartupScript })
    ]);

    this.addChild(
      new ProtocolHandlerComponent({
        app: this.app,
        consoleDebugComponent: this.consoleDebugComponent,
        pluginSettingsComponent,
        RequireHandlerFactoryComponent: requireHandlerFactory
      })
    );

    this.addChild(
      new ScriptFolderWatcherFactoryComponent({
        app: this.app,
        pluginNoticeComponent: this.pluginNoticeComponent,
        pluginSettingsComponent,
        scriptManager
      })
    );

    this.addChild(
      new CodeButtonBlockComponent({
        app: this.app,
        markdownCodeBlockProcessorRegistrar,
        oldCodeBlockNamesReplacer,
        pluginNoticeComponent: this.pluginNoticeComponent,
        pluginSettingsComponent,
        RequireHandlerFactoryComponent: requireHandlerFactory,
        resourceLockComponent: this.resourceLockComponent,

        tempPluginRegistry
      })
    );

    this.addChild(
      new OldCodeBlockNamesNoticeComponent({
        app: this.app,
        oldCodeBlockNamesReplacer,
        pluginNoticeComponent: this.pluginNoticeComponent,
        pluginSettingsComponent
      })
    );
  }
}
