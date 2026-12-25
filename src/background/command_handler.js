// @ts-check
/**
 * CurrencyExt.commandHandler - handles MV3 keyboard commands without extra permissions.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, any>} */ (root.CurrencyExt);
  ns.commandHandler = api;
})(/** @type {any} */ (typeof globalThis !== 'undefined' ? globalThis : this), () => {
  /**
   * @param {{
   *   storage: {
   *     getSettings: () => Promise<any>,
   *     saveSettings: (patch: Record<string, any>) => Promise<void>,
   *     normalizeDomain: (raw: unknown) => string | null,
   *     toggleSiteForMode: (raw: unknown, settings: any) => { domain: string | null, isActive: boolean, patch: Record<string, any> }
   *   },
   *   tabs?: {
   *     query?: (info: { active: boolean, currentWindow: boolean }) => Promise<Array<{ id?: number, url?: string }>>,
   *     sendMessage?: (tabId: number, msg: Record<string, any>, options?: { frameId?: number }) => Promise<{ domain?: string } | undefined>
   *   } | null,
   *   logger?: { warn?: (...args: any[]) => void }
   * }} deps
   */
  function create({ storage, tabs, logger = console }) {
    /** @type {Promise<any>} */
    let queue = Promise.resolve();

    /**
     * @template T
     * @param {() => Promise<T>} fn
     * @returns {Promise<T>}
     */
    function enqueue(fn) {
      const next = queue.then(fn, fn);
      queue = next.catch(() => {});
      return next;
    }

    /** @param {{ id?: number, url?: string } | null | undefined} tab */
    async function resolveActiveTab(tab) {
      if (tab) return tab;
      if (!tabs?.query) return null;
      try {
        const list = await tabs.query({ active: true, currentWindow: true });
        return Array.isArray(list) ? list[0] || null : null;
      } catch (err) {
        logger?.warn?.('command query active tab failed', err);
        return null;
      }
    }

    /** @param {{ id?: number, url?: string } | null | undefined} tab */
    async function resolveDomain(tab) {
      if (tab?.url) {
        return storage.normalizeDomain(tab.url);
      }
      if (typeof tab?.id === 'number' && tabs?.sendMessage) {
        try {
          const reply = await tabs.sendMessage(tab.id, { action: 'getPageDomain' }, { frameId: 0 });
          return reply?.domain ? storage.normalizeDomain(reply.domain) : null;
        } catch {
          return null;
        }
      }
      return null;
    }

    /**
     * @param {string} command
     * @param {{ id?: number, url?: string } | null | undefined} [tab]
     */
    async function handleCommand(command, tab) {
      if (command === 'toggle-display-mode') {
        return enqueue(async () => {
          const settings = await storage.getSettings();
          const displayMode = settings.displayMode === 'replace' ? 'append' : 'replace';
          await storage.saveSettings({ displayMode });
          return { handled: true, displayMode };
        });
      }

      if (command === 'toggle-site') {
        const activeTab = await resolveActiveTab(tab);
        const domain = await resolveDomain(activeTab);
        if (!domain) {
          return { handled: false, reason: 'no_domain' };
        }
        return enqueue(async () => {
          const settings = await storage.getSettings();
          const toggled = storage.toggleSiteForMode(domain, settings);
          await storage.saveSettings(toggled.patch);
          return { handled: true, domain: toggled.domain, isActive: toggled.isActive };
        });
      }

      return { handled: false, reason: 'unknown_command' };
    }

    return Object.freeze({ handleCommand });
  }

  return Object.freeze({ create });
});
