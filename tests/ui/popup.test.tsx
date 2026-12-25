import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionConfig } from 'motion/react';
import { describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/smoothui/tooltip';
import { PopupApp } from '@/popup/PopupApp';
import { getCurrencyExt, type RuntimePort, type StorageApi, type TabsPort } from '@/ui/lib/ext';

const ext = getCurrencyExt();
const { currencies } = ext;

function createMemoryStorage(
  initialSync: Record<string, unknown> = {},
  initialLocal: Record<string, unknown> = {}
) {
  const state: { sync: Record<string, unknown>; local: Record<string, unknown> } = {
    sync: { ...initialSync },
    local: {
      rates: { ...currencies.FALLBACK_RATES, USD: 1, RUB: 90, EUR: 0.9 },
      lastUpdated: Date.now() - 120_000,
      rateSource: 'public_api',
      ...initialLocal
    }
  };
  const listeners = new Set<(changes: Record<string, unknown>, area: string) => void>();

  const makeArea = (area: 'sync' | 'local') => ({
    async get(keys?: string | string[] | null) {
      if (keys === null || keys === undefined) return { ...state[area] };
      const list = Array.isArray(keys) ? keys : [keys];
      const out: Record<string, unknown> = {};
      for (const k of list) {
        if (k in state[area]) out[k] = state[area][k];
      }
      return out;
    },
    async set(patch: Record<string, unknown>) {
      const changes: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(patch)) {
        changes[k] = { oldValue: state[area][k], newValue: v };
        state[area][k] = v;
      }
      for (const fn of listeners) fn(changes, area);
    },
    async remove(keys: string | string[]) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) delete state[area][k];
    }
  });

  const adapter = (
    ext.storage as unknown as { createStorage: (p: unknown) => StorageApi }
  ).createStorage({
    sync: makeArea('sync'),
    local: makeArea('local'),
    onChanged: {
      addListener: (fn: (changes: Record<string, unknown>, area: string) => void) =>
        listeners.add(fn),
      removeListener: (fn: (changes: Record<string, unknown>, area: string) => void) =>
        listeners.delete(fn)
    }
  });

  return { state, adapter };
}

function renderPopup({
  sync = { language: 'en' } as Record<string, unknown>,
  local = {} as Record<string, unknown>,
  activeTabs = [{ id: 7, url: 'https://www.ebay.com/itm/42' }] as chrome.tabs.Tab[],
  pageDomainReply = null as string | null,
  clipboardWrite = vi.fn(async (_text: string) => {}),
  clipboardRead = vi.fn(async () => ''),
  refreshResponse = { success: true } as Record<string, unknown> | Error,
  manifestVersion = '3.0.0'
} = {}) {
  const { adapter: storage, state } = createMemoryStorage(sync, local);
  const openOptionsPage = vi.fn(async () => {});

  const runtime: RuntimePort = {
    getManifest: () => ({ version: manifestVersion }),
    openOptionsPage,
    sendMessage(msg) {
      if (msg.action === 'refreshRates') {
        if (refreshResponse instanceof Error) {
          return Promise.reject(refreshResponse);
        }
        return Promise.resolve(refreshResponse);
      }
      return Promise.resolve(undefined);
    }
  };

  const sentTabOptions: Array<{ frameId?: number } | undefined> = [];
  const tabs: TabsPort = {
    async query() {
      return activeTabs;
    },
    sendMessage(_tabId, msg, options) {
      sentTabOptions.push(options);
      if (msg.action === 'getPageDomain') {
        if (!pageDomainReply) {
          return Promise.reject(new Error('No receiving end'));
        }
        return Promise.resolve({ domain: pageDomainReply });
      }
      return Promise.resolve(undefined);
    }
  };

  const result = render(
    <MotionConfig reducedMotion="always">
      <TooltipProvider>
        <PopupApp
          storage={storage}
          runtime={runtime}
          tabs={tabs}
          clipboard={{ writeText: clipboardWrite, readText: clipboardRead }}
        />
      </TooltipProvider>
    </MotionConfig>
  );

  return {
    ...result,
    storage,
    state,
    openOptionsPage,
    clipboardWrite,
    clipboardRead,
    sentTabOptions
  };
}

describe('PopupApp (SmoothUI UX)', () => {
  it('syncs Current site Pause/Resume card two-way with ignoredSites and dynamic version badge', async () => {
    const user = userEvent.setup();
    const ctx = renderPopup({
      sync: { language: 'en', ignoredSites: [] },
      activeTabs: [{ id: 10, url: 'https://shop.ebay.com/deals' } as chrome.tabs.Tab],
      manifestVersion: '3.0.0'
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#currentSiteDomain')?.textContent).toBe('shop.ebay.com');
    });

    expect(ctx.container.querySelector('#versionBadge')?.textContent).toBe('v3.0.0');
    expect(ctx.container.querySelector('#rateAttributionLink')).toBeInTheDocument();
    expect(ctx.container.querySelector('#currentSiteBadge')?.textContent).toContain('Active');

    const toggleSiteBtn = ctx.container.querySelector('#toggleSiteBtn') as HTMLButtonElement;
    expect(toggleSiteBtn.textContent).toContain('Pause');
    await user.click(toggleSiteBtn);

    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.ignoredSites).toEqual(['shop.ebay.com']);
    });
    expect(ctx.container.querySelector('#currentSiteBadge')?.textContent).toContain('Paused');
    expect(toggleSiteBtn.textContent).toContain('Resume');

    await user.click(toggleSiteBtn);
    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.ignoredSites).toEqual([]);
    });
    expect(ctx.container.querySelector('#currentSiteBadge')?.textContent).toContain('Active');
  });

  it('shows compact one-line notice on system tabs without a disabled Pause button and falls back to getPageDomain', async () => {
    const fallbackCtx = renderPopup({
      sync: { language: 'en', ignoredSites: ['amazon.com'] },
      activeTabs: [{ id: 12 } as chrome.tabs.Tab],
      pageDomainReply: 'smile.amazon.com'
    });

    await waitFor(() => {
      expect(fallbackCtx.container.querySelector('#currentSiteDomain')?.textContent).toBe(
        'smile.amazon.com'
      );
    });
    expect(fallbackCtx.container.querySelector('#currentSiteBadge')?.textContent).toContain(
      'Paused'
    );
    expect(fallbackCtx.sentTabOptions).toEqual([{ frameId: 0 }]);
    fallbackCtx.unmount();

    const sysCtx = renderPopup({
      sync: { language: 'en' },
      activeTabs: [{ id: 1, url: 'chrome://extensions/' } as chrome.tabs.Tab]
    });
    await waitFor(() => {
      expect(sysCtx.container.querySelector('#currentSiteHint')?.textContent).toMatch(
        /unavailable/i
      );
    });
    expect(sysCtx.container.querySelector('#toggleSiteBtn')).not.toBeInTheDocument();
  });

  it('opens Options General and Rates tabs via runtime.openOptionsPage', async () => {
    const user = userEvent.setup();
    const ctx = renderPopup({ sync: { language: 'en' } });

    await waitFor(() => {
      expect(ctx.container.querySelector('#optionsBtn')).toBeInTheDocument();
    });

    await user.click(ctx.container.querySelector('#optionsBtn') as HTMLButtonElement);
    expect(ctx.openOptionsPage).toHaveBeenCalledTimes(1);
    expect(await ctx.storage.consumeTargetOptionsTab()).toBe('general');

    await user.click(ctx.container.querySelector('#rateSource') as HTMLButtonElement);
    expect(ctx.openOptionsPage).toHaveBeenCalledTimes(2);
    expect(await ctx.storage.consumeTargetOptionsTab()).toBe('rates');
  });

  it('strips typed currency tokens into explicit From selector, removes presets, swaps cleanly, and disables Copy when empty', async () => {
    const user = userEvent.setup();
    const ctx = renderPopup({
      sync: { language: 'en', targetCurrency: 'RUB', rounding: '0' }
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#calcInput')).toBeInTheDocument();
    });

    // No preset pills exist anymore
    expect(ctx.container.querySelectorAll('.preset-pill').length).toBe(0);

    // From button displays both symbol and ISO code
    expect(ctx.container.querySelector('#calcSourceCurrency')?.textContent).toContain('USD');

    const input = ctx.container.querySelector('#calcInput') as HTMLInputElement;
    await user.clear(input);
    expect(ctx.container.querySelector('#calcCopyBtn')).toBeDisabled();

    await user.type(input, '$1.5k');
    // "$" is stripped cleanly so input holds "1.5k" and From stays USD
    expect(input.value).toBe('1.5k');
    expect(ctx.container.querySelector('#calcResult [aria-hidden="false"]')?.textContent).toBe(
      '135 000 ₽'
    );
    expect(ctx.container.querySelector('#calcRateHint')?.textContent).toBe('1 USD = 90.00 RUB');

    // Swapping converts 9000 RUB -> USD cleanly
    await user.click(ctx.container.querySelector('#calcSwapBtn') as HTMLButtonElement);
    await user.clear(input);
    await user.type(input, '9000');

    expect(ctx.container.querySelector('#calcSwapText')?.textContent).toBe('RUB → USD');
    expect(ctx.container.querySelector('#calcResult [aria-hidden="false"]')?.textContent).toBe(
      '$100'
    );

    // Picking EUR from From combobox changes pair unambiguously
    const sourceTrigger = ctx.container.querySelector('#calcSourceCurrency') as HTMLButtonElement;
    await user.click(sourceTrigger);
    const eurOption = await screen.findByText('Euro');
    await user.click(eurOption);
    expect(ctx.container.querySelector('#calcSwapText')?.textContent).toBe('EUR → USD');
  });

  it('shows compact global-off strip with Turn on button, strips pasted currency tokens, and displays sync errors', async () => {
    const user = userEvent.setup();
    const writeMock = vi.fn(async () => {});
    const readMock = vi.fn(async () => '  250 EUR  ');
    const ctx = renderPopup({
      sync: { language: 'en', targetCurrency: 'RUB', enabled: true },
      local: { lastUpdated: 0 },
      clipboardWrite: writeMock,
      clipboardRead: readMock,
      refreshResponse: { success: true }
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#lastUpdated')?.textContent).toMatch(/not refreshed/i);
    });

    await user.click(ctx.container.querySelector('#calcCopyBtn') as HTMLButtonElement);
    await waitFor(() => {
      expect(writeMock).toHaveBeenCalledWith('9 000 ₽');
    });

    await user.click(ctx.container.querySelector('#calcPasteBtn') as HTMLButtonElement);
    await waitFor(() => {
      expect((ctx.container.querySelector('#calcInput') as HTMLInputElement).value).toBe('250');
      expect(ctx.container.querySelector('#calcSwapText')?.textContent).toBe('EUR → RUB');
    });

    // Global toggle off replaces site card with compact globalOffStrip + Turn on button
    await user.click(ctx.container.querySelector('#toggleEnabled') as HTMLButtonElement);
    await waitFor(() => {
      expect(ctx.container.querySelector('#globalOffStrip')).toBeInTheDocument();
    });
    expect(ctx.container.querySelector('#toggleSiteBtn')).not.toBeInTheDocument();

    // Clicking Turn on restores site card
    await user.click(ctx.container.querySelector('#turnOnBtn') as HTMLButtonElement);
    await waitFor(() => {
      expect(ctx.container.querySelector('#currentSiteCard')).toBeInTheDocument();
    });

    // Refresh success path
    await ctx.storage.saveRates({ ...currencies.FALLBACK_RATES, USD: 1, RUB: 95 }, 'fawazahmed0');
    await user.click(ctx.container.querySelector('#refreshBtn') as HTMLButtonElement);
    await waitFor(() => {
      expect(ctx.container.querySelector('#lastUpdated')?.textContent).toMatch(/just now/i);
    });
    expect(ctx.container.querySelector('#rateAttributionLink')).not.toBeInTheDocument();

    // Sync failure shows Alert banner
    ctx.unmount();
    const failCtx = renderPopup({
      sync: { language: 'en' },
      refreshResponse: { success: false, error: 'timeout' }
    });
    await waitFor(() => {
      expect(failCtx.container.querySelector('#refreshBtn')).toBeInTheDocument();
    });
    await user.click(failCtx.container.querySelector('#refreshBtn') as HTMLButtonElement);
    await waitFor(() => {
      expect(failCtx.container.querySelector('#syncErrorText')?.textContent).toMatch(/timed out/i);
    });
    expect(failCtx.container.querySelector('#syncStatusDot')?.getAttribute('data-status')).toBe(
      'busy'
    );
  });

  it('reloads rates on local storage updates, strips currency aliases like kc/TL, and shows conversion fee in rate hint', async () => {
    const user = userEvent.setup();
    const ctx = renderPopup({
      sync: { language: 'en', targetCurrency: 'RUB', conversionFeePercent: 3, roundingStep: '1' }
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#calcRateHint')?.textContent).toBe(
        '1 USD = 92.70 RUB · +3%'
      );
    });

    // Background rate update pushes new local rates into open popup
    await ctx.storage.saveRates({ ...currencies.FALLBACK_RATES, USD: 1, RUB: 100 }, 'fawazahmed0');
    await waitFor(() => {
      expect(ctx.container.querySelector('#calcRateHint')?.textContent).toBe(
        '1 USD = 103.00 RUB · +3%'
      );
    });

    // Dynamic alias stripping: kc -> CZK, TL -> TRY
    const input = ctx.container.querySelector('#calcInput') as HTMLInputElement;
    await user.clear(input);
    await user.type(input, '500 kc');
    expect(input.value).toBe('500');
    expect(ctx.container.querySelector('#calcSwapText')?.textContent).toBe('CZK → RUB');

    await user.clear(input);
    await user.type(input, '100 TL');
    expect(input.value).toBe('100');
    expect(ctx.container.querySelector('#calcSwapText')?.textContent).toBe('TRY → RUB');
  });

  it('supports allowlist mode toggling and shows pinned manual rates in rate hint', async () => {
    const user = userEvent.setup();
    const ctx = renderPopup({
      sync: {
        language: 'en',
        targetCurrency: 'RUB',
        siteListMode: 'allowlist',
        allowedSites: [],
        manualRates: { 'USD->RUB': 97 }
      },
      activeTabs: [{ id: 22, url: 'https://shop.example.com/item' } as chrome.tabs.Tab]
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#currentSiteDomain')?.textContent).toBe(
        'shop.example.com'
      );
    });
    expect(ctx.container.querySelector('#calcRateHint')?.textContent).toBe('1 USD = 97.00 RUB');
    expect(ctx.container.querySelector('#currentSiteBadge')?.textContent).toContain('Paused');

    const toggleSiteBtn = ctx.container.querySelector('#toggleSiteBtn') as HTMLButtonElement;
    await user.click(toggleSiteBtn);
    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.allowedSites).toEqual(['shop.example.com']);
    });
    expect(ctx.container.querySelector('#currentSiteBadge')?.textContent).toContain('Active');
  });

  it('treats Firefox system and moz-extension tabs as unavailable and handles rejected refreshRates promises', async () => {
    const user = userEvent.setup();
    const aboutCtx = renderPopup({
      sync: { language: 'en' },
      activeTabs: [{ id: 1, url: 'about:addons' } as chrome.tabs.Tab],
      refreshResponse: new Error('Receiving end does not exist')
    });

    await waitFor(() => {
      expect(aboutCtx.container.querySelector('#currentSiteHint')?.textContent).toMatch(
        /unavailable/i
      );
    });
    expect(aboutCtx.container.querySelector('#toggleSiteBtn')).not.toBeInTheDocument();

    await user.click(aboutCtx.container.querySelector('#refreshBtn') as HTMLButtonElement);
    await waitFor(() => {
      expect(aboutCtx.container.querySelector('#syncStatusDot')?.getAttribute('data-status')).toBe(
        'busy'
      );
    });
    aboutCtx.unmount();

    const mozExtCtx = renderPopup({
      sync: { language: 'en' },
      activeTabs: [
        { id: 2, url: 'moz-extension://1234/src/options/options.html' } as chrome.tabs.Tab
      ]
    });
    await waitFor(() => {
      expect(mozExtCtx.container.querySelector('#currentSiteHint')?.textContent).toMatch(
        /unavailable/i
      );
    });
  });
});
