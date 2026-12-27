// @ts-check
/**
 * Builds a Firefox Manifest V3 manifest from the single-source Chromium manifest.json.
 * Derived at build time so `ver` only bumps root package.json and manifest.json.
 */
const GECKO_ID = 'currency-converter@trazxdxne.github.io';
const GECKO_MIN_VERSION = '142.0';

const FIREFOX_BACKGROUND_SCRIPTS = Object.freeze([
  'src/shared/currencies.js',
  'src/shared/settings_schema.js',
  'src/shared/domain_rules.js',
  'src/shared/secret_vault.js',
  'src/shared/provider_url.js',
  'src/shared/provider_extract.js',
  'src/shared/providers.js',
  'src/shared/storage.js',
  'src/background/rate_service.js',
  'src/background/command_handler.js',
  'src/background/service_worker.js'
]);

/**
 * @param {Record<string, any>} chromiumManifest
 * @returns {Record<string, any>}
 */
function buildFirefoxManifest(chromiumManifest) {
  const manifest = structuredClone(chromiumManifest);
  const optionsPage =
    typeof manifest.options_page === 'string' && manifest.options_page.length > 0
      ? manifest.options_page
      : 'src/options/options.html';

  delete manifest.options_page;
  manifest.options_ui = {
    page: optionsPage,
    open_in_tab: true
  };
  manifest.background = {
    scripts: [...FIREFOX_BACKGROUND_SCRIPTS]
  };
  manifest.browser_specific_settings = {
    gecko: {
      id: GECKO_ID,
      strict_min_version: GECKO_MIN_VERSION,
      data_collection_permissions: {
        required: ['none']
      }
    }
  };

  return manifest;
}

module.exports = {
  GECKO_ID,
  GECKO_MIN_VERSION,
  FIREFOX_BACKGROUND_SCRIPTS,
  buildFirefoxManifest
};
