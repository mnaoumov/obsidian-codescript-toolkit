/**
 * @file
 *
 * This plugin's documentation site, built from its demo vault, shared by `astro.config.ts` and the `docs:*` scripts.
 */

import type { PluginDocsSiteConfig } from '@mnaoumov/obsidian-dev-toolkit/docs-site/plugin-docs-site';

export const DOCS_SITE_CONFIG: PluginDocsSiteConfig = {
  codeBlockLanguages: {
    'datacorejs': 'js',
    'datacorejsx': 'jsx',
    'datacorets': 'ts',
    'datacoretsx': 'tsx',
    'dataviewjs': 'js',
    'js-engine': 'js',
    'wat': 'wasm'
  },
  repo: 'obsidian-codescript-toolkit',
  repoHomepage: 'set',
  title: 'CodeScript Toolkit'
};
