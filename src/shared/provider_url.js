// @ts-check
/**
 * CurrencyExt.providerUrl - HTTPS URL, SSRF host blocking, header validation,
 * and built-in host-permission checks for rate providers.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (!root.CurrencyExt) root.CurrencyExt = {};
  const ns = /** @type {Record<string, unknown>} */ (root.CurrencyExt);
  ns.providerUrl = api;
})(
  /** @type {typeof globalThis & { CurrencyExt?: Record<string, unknown> }} */ (
    typeof globalThis !== 'undefined' ? globalThis : this
  ),
  () => {
    const RATE_CODE_RE = /^[A-Z]{2,5}$/;
    const MAX_URL_LENGTH = 2048;
    const MAX_HEADER_LENGTH = 64;
    const MAX_FIELD_LENGTH = 128;
    const HEADER_NAME_RE = /^[A-Za-z0-9!#$%&'*+\-.^_`|~]{1,64}$/;
    const CONTROL_CHAR_RE = /[\r\n\0]/;
    const FORBIDDEN_HEADERS = new Set([
      '__proto__',
      'constructor',
      'prototype',
      'host',
      'cookie',
      'origin',
      'referer',
      'content-length',
      'transfer-encoding',
      'connection',
      'keep-alive',
      'te',
      'trailer',
      'upgrade'
    ]);

    /** @type {ReadonlyArray<string>} */
    const DEFAULT_HOST_PERMISSIONS = Object.freeze([
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/*',
      'https://latest.currency-api.pages.dev/*',
      'https://open.er-api.com/*',
      'https://api.frankfurter.dev/*'
    ]);

    const DEFAULT_HOST_SET = new Set(DEFAULT_HOST_PERMISSIONS);

    /**
     * Validates an HTTP header token name while blocking prototype keys and restricted headers.
     * @param {unknown} rawName
     * @returns {boolean}
     */
    function isValidHeaderName(rawName) {
      if (typeof rawName !== 'string') return false;
      const trimmed = rawName.trim();
      if (!HEADER_NAME_RE.test(trimmed)) return false;
      const lower = trimmed.toLowerCase();
      if (FORBIDDEN_HEADERS.has(lower)) return false;
      return !lower.startsWith('proxy-') && !lower.startsWith('sec-');
    }

    /** @param {number[]} octets */
    function isPrivateIpv4Octets(octets) {
      const [a, b, c] = octets;
      if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
      if (a === 100 && b >= 64 && b <= 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
      return a === 198 && (b === 18 || b === 19);
    }

    /** @param {string} host */
    function isPrivateIpv4(host) {
      if (!/^\d+\.\d+\.\d+\.\d+$/.test(host)) return false;
      const octets = host.split('.').map((part) => Number.parseInt(part, 10));
      if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
      return isPrivateIpv4Octets(octets);
    }

    /** @param {string} rawHost */
    function isPrivateIpv6(rawHost) {
      const ip = rawHost.replace(/^\[|\]$/g, '').toLowerCase();
      if (!ip.includes(':')) return false;
      if (ip === '::' || ip === '::1') return true;
      if (ip.startsWith('::ffff:')) {
        const tail = ip.slice(7);
        if (tail.includes('.')) return isPrivateIpv4(tail);
        const hexParts = tail.split(':');
        if (hexParts.length !== 2) return true;
        const hi = Number.parseInt(hexParts[0], 16);
        const lo = Number.parseInt(hexParts[1], 16);
        if (Number.isNaN(hi) || Number.isNaN(lo)) return true;
        return isPrivateIpv4Octets([(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff]);
      }
      const first = ip.split(':')[0];
      if (!first) return true;
      const head = Number.parseInt(first, 16);
      if (Number.isNaN(head)) return true;
      if ((head & 0xfe00) === 0xfc00) return true;
      if ((head & 0xffc0) === 0xfe80 || (head & 0xffc0) === 0xfec0) return true;
      if ((head & 0xff00) === 0xff00 || head === 0x0100) return true;
      return head === 0x2001 && ip.startsWith('2001:db8:');
    }

    /**
     * Rejects localhost, single-label internal hosts, and private, loopback, or link-local IPs.
     * @param {string} rawHostname
     * @returns {boolean}
     */
    function isDisallowedHost(rawHostname) {
      const host = rawHostname
        .toLowerCase()
        .replace(/^\[|\]$/g, '')
        .replace(/\.+$/, '');
      if (!host) return true;
      if (
        host === 'localhost' ||
        host.endsWith('.localhost') ||
        host.endsWith('.local') ||
        host.endsWith('.localdomain')
      ) {
        return true;
      }
      if (rawHostname.startsWith('[') || host.includes(':')) {
        return isPrivateIpv6(host);
      }
      if (!host.includes('.')) return true;
      return isPrivateIpv4(host);
    }

    /**
     * Parses and validates a provider HTTPS URL template, preventing userinfo smuggling,
     * authority injection via {{API_KEY}}, and requests to local or private networks.
     * @param {unknown} rawUrl
     * @returns {{ ok: true, parsed: URL, origin: string } | { ok: false, error: 'invalid_url' | 'https_required' | 'disallowed_host' }}
     */
    function parseSafeProviderUrl(rawUrl) {
      if (typeof rawUrl !== 'string') return { ok: false, error: 'invalid_url' };
      const trimmed = rawUrl.trim();
      if (!trimmed || trimmed.length > MAX_URL_LENGTH || CONTROL_CHAR_RE.test(trimmed)) {
        return { ok: false, error: 'invalid_url' };
      }
      try {
        const urlA = new URL(trimmed.replaceAll('{{API_KEY}}', 'placeholder_a'));
        const urlB = new URL(trimmed.replaceAll('{{API_KEY}}', 'placeholder_b'));
        if (urlA.protocol !== 'https:' || urlB.protocol !== 'https:') {
          return { ok: false, error: 'https_required' };
        }
        if (urlA.username || urlA.password || urlB.username || urlB.password) {
          return { ok: false, error: 'invalid_url' };
        }
        if (!urlA.hostname || urlA.origin !== urlB.origin) {
          return { ok: false, error: 'invalid_url' };
        }
        if (isDisallowedHost(urlA.hostname)) {
          return { ok: false, error: 'disallowed_host' };
        }
        return { ok: true, parsed: urlA, origin: `https://${urlA.hostname}/*` };
      } catch {
        return { ok: false, error: 'invalid_url' };
      }
    }

    /**
     * Converts an HTTPS URL into a Chrome host-permission origin match pattern.
     * @param {unknown} rawUrl
     * @returns {string | null}
     */
    function toOriginPattern(rawUrl) {
      const checked = parseSafeProviderUrl(rawUrl);
      return checked.ok ? checked.origin : null;
    }

    /**
     * Returns true only when a URL or exact match pattern is covered by manifest host_permissions.
     * @param {string | null} urlOrPattern
     */
    function isBuiltinHost(urlOrPattern) {
      if (typeof urlOrPattern !== 'string' || !urlOrPattern) return false;
      if (DEFAULT_HOST_SET.has(urlOrPattern)) return true;
      if (urlOrPattern.endsWith('/*')) return false;
      const checked = parseSafeProviderUrl(urlOrPattern);
      if (!checked.ok || checked.parsed.port) return false;
      const normalized = `${checked.parsed.origin}${checked.parsed.pathname}`;
      return DEFAULT_HOST_PERMISSIONS.some((pattern) =>
        normalized.startsWith(pattern.slice(0, -1))
      );
    }

    return Object.freeze({
      RATE_CODE_RE,
      MAX_URL_LENGTH,
      MAX_HEADER_LENGTH,
      MAX_FIELD_LENGTH,
      CONTROL_CHAR_RE,
      DEFAULT_HOST_PERMISSIONS,
      isValidHeaderName,
      parseSafeProviderUrl,
      toOriginPattern,
      isBuiltinHost
    });
  }
);
