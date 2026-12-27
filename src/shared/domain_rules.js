// @ts-check
/**
 * CurrencyExt.domainRules - Pure domain normalization, boundary matching,
 * and denylist/allowlist toggling helpers shared across extension contexts.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, unknown>} */ (root.CurrencyExt);
  ns.domainRules = api;
})(
  /** @type {typeof globalThis & { CurrencyExt?: Record<string, unknown> }} */ (
    typeof globalThis !== 'undefined' ? globalThis : this
  ),
  () => {
    const MAX_DOMAIN_INPUT_LEN = 2048;
    const MAX_HOSTNAME_LEN = 253;

    /**
     * Normalizes a raw URL or domain string to a bare lowercase hostname without leading www.
     * Returns null for invalid or empty inputs.
     * @param {unknown} rawInput
     * @returns {string | null}
     */
    function normalizeDomain(rawInput) {
      if (typeof rawInput !== 'string' || rawInput.length > MAX_DOMAIN_INPUT_LEN) return null;
      const trimmed = rawInput.trim().toLowerCase();
      if (!trimmed || /\s/.test(trimmed)) return null;

      const withProto = /^[a-z][a-z0-9+.-]*:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`;
      try {
        const parsed = new URL(withProto);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          return null;
        }
        const host = parsed.hostname.replace(/\.+$/, '').replace(/^www\./, '');
        if (!host || host.length > MAX_HOSTNAME_LEN) return null;
        if (host === 'localhost') return 'localhost';
        if (!host.includes('.') || !/^[a-z0-9.-]+$/.test(host) || host.length < 3) {
          return null;
        }
        return host;
      } catch {
        return null;
      }
    }

    /**
     * Checks whether hostname matches or is a subdomain of any entry in list.
     * @param {unknown} hostname
     * @param {unknown} list
     * @returns {boolean}
     */
    function matchesDomainList(hostname, list) {
      const host = normalizeDomain(hostname);
      if (!host || !Array.isArray(list)) return false;

      for (const item of list) {
        const domain = normalizeDomain(item);
        if (!domain) continue;
        if (host === domain || host.endsWith(`.${domain}`)) {
          return true;
        }
      }
      return false;
    }

    /**
     * Checks whether hostname matches or is a subdomain of any entry in ignoredSites.
     * @param {unknown} hostname
     * @param {unknown} ignoredSites
     * @returns {boolean}
     */
    function isDomainIgnored(hostname, ignoredSites) {
      return matchesDomainList(hostname, ignoredSites);
    }

    /**
     * Immutably adds or removes a domain and any matching parent or child rule in a domain list.
     * @param {unknown} rawUrlOrHost
     * @param {readonly string[]} [rawList=[]]
     * @returns {{ domain: string | null, inList: boolean, list: string[] }}
     */
    function toggleDomainInList(rawUrlOrHost, rawList = []) {
      const domain = normalizeDomain(rawUrlOrHost);
      const cleanExisting = Array.isArray(rawList)
        ? Array.from(
            new Set(
              rawList
                .map((s) => normalizeDomain(s))
                .filter(/** @returns {d is string} */ (d) => Boolean(d))
            )
          )
        : [];

      if (!domain) {
        return { domain: null, inList: false, list: cleanExisting };
      }

      if (matchesDomainList(domain, cleanExisting)) {
        const filtered = cleanExisting.filter(
          (entry) =>
            domain !== entry && !domain.endsWith(`.${entry}`) && !entry.endsWith(`.${domain}`)
        );
        return { domain, inList: false, list: filtered };
      }

      return {
        domain,
        inList: true,
        list: [...cleanExisting, domain]
      };
    }

    /**
     * Immutably adds or removes a domain and any matching parent or child rule in ignoredSites.
     * @param {unknown} rawUrlOrHost
     * @param {readonly string[]} [ignoredSites=[]]
     * @returns {{ domain: string | null, isIgnored: boolean, ignoredSites: string[] }}
     */
    function toggleIgnoredDomain(rawUrlOrHost, ignoredSites = []) {
      const res = toggleDomainInList(rawUrlOrHost, ignoredSites);
      return { domain: res.domain, isIgnored: res.inList, ignoredSites: res.list };
    }

    /**
     * Returns whether automatic conversion is active for hostname under settings.
     * @param {unknown} hostname
     * @param {{ enabled?: boolean, siteListMode?: string, allowedSites?: string[], ignoredSites?: string[] } | null | undefined} settings
     * @returns {boolean}
     */
    function isSiteActive(hostname, settings) {
      if (!settings?.enabled) return false;
      if (settings.siteListMode === 'allowlist') {
        return matchesDomainList(hostname, settings.allowedSites);
      }
      return !matchesDomainList(hostname, settings.ignoredSites);
    }

    /**
     * Toggles rawUrlOrHost in the active list for settings.siteListMode.
     * @param {unknown} rawUrlOrHost
     * @param {{ siteListMode?: string, allowedSites?: string[], ignoredSites?: string[] } | null | undefined} settings
     * @returns {{ domain: string | null, isActive: boolean, patch: { allowedSites?: string[], ignoredSites?: string[] } }}
     */
    function toggleSiteForMode(rawUrlOrHost, settings) {
      if (settings?.siteListMode === 'allowlist') {
        const res = toggleDomainInList(rawUrlOrHost, settings.allowedSites);
        return {
          domain: res.domain,
          isActive: res.inList,
          patch: { allowedSites: res.list }
        };
      }
      const res = toggleDomainInList(rawUrlOrHost, settings?.ignoredSites);
      return {
        domain: res.domain,
        isActive: !res.inList,
        patch: { ignoredSites: res.list }
      };
    }

    return Object.freeze({
      normalizeDomain,
      matchesDomainList,
      isDomainIgnored,
      toggleDomainInList,
      toggleIgnoredDomain,
      isSiteActive,
      toggleSiteForMode
    });
  }
);
