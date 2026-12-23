import { TooltipProvider } from '@/components/smoothui/tooltip';
import { PopupApp } from '@/popup/PopupApp';
import { type RuntimePort, type StorageApi, type TabsPort, getCurrencyExt } from '@/ui/lib/ext';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionConfig } from 'motion/react';
import { describe, expect, it, vi } from 'vitest';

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
  const openOptionsPage = vi.fn();
  let lastError: { message?: string } | null = null;

  const runtime: RuntimePort = {
    get lastError() {
      return lastError;
    },
    getManifest: () => ({ version: manifestVersion }),
    openOptionsPage,
    sendMessage(msg, cb) {
      if (msg.action === 'refreshRates') {
        if (refreshResponse instanceof Error) {
          lastError = { message: refreshResponse.message };
          cb?.(undefined);
          lastError = null;
        } else {
          cb?.(refreshResponse);
        }
      }
      return undefined;
    }
  };

  const tabs: TabsPort = {
    async query() {
      return activeTabs;
    },
    sendMessage(_tabId, msg, cb) {
      if (msg.action === 'getPageDomain') {
        if (!pageDomainReply) {
          lastError = { message: 'No receiving end' };
          cb(null);
          lastError = null;
        } else {
          cb({ domain: pageDomainReply });
        }
      }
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
    clipboardRead
  };
}

describe('PopupApp (SmoothUI)', () => {
  it('syncs Current Website Pause/Resume card two-way with ignoredSites and dynamic version badge', async () => {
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

  it('falls back to getPageDomain when tab.url is omitted and disables pause on system tabs', async () => {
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
    fallbackCtx.unmount();

    const sysCtx = renderPopup({
      sync: { language: 'en' },
      activeTabs: [{ id: 1, url: 'chrome://extensions/' } as chrome.tabs.Tab]
    });
    await waitFor(() => {
      expect(sysCtx.container.querySelector('#currentSiteBadge')?.textContent).toContain(
        'Not Supported'
      );
    });
    expect(sysCtx.container.querySelector('#toggleSiteBtn')).toBeDisabled();
    expect(sysCtx.container.querySelector('#currentSiteHint')).toBeInTheDocument();
  });

  it('opens Options via runtime.openOptionsPage with transient tab key', async () => {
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
    expect(await ctx.storage.consumeTargetOptionsTab()).toBe('sites');
  });

  it('evaluates multipliers ($1.5k), swap direction, presets, and source currency picker', async () => {
    const user = userEvent.setup();
    const ctx = renderPopup({
      sync: { language: 'en', targetCurrency: 'RUB', rounding: '0' }
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#calcInput')).toBeInTheDocument();
    });

    const input = ctx.container.querySelector('#calcInput') as HTMLInputElement;
    await user.clear(input);
    await user.type(input, '$1.5k');

    expect(ctx.container.querySelector('#calcResult [aria-hidden="false"]')?.textContent).toBe(
      '135 000 ₽'
    );
    expect(ctx.container.querySelector('#calcRateHint')?.textContent).toBe('1 USD = 90.00 RUB');

    await user.click(ctx.container.querySelector('#calcSwapBtn') as HTMLButtonElement);
    await user.clear(input);
    await user.type(input, '9000');

    expect(ctx.container.querySelector('#calcSwapText')?.textContent).toBe('RUB → USD');
    expect(ctx.container.querySelector('#calcResult [aria-hidden="false"]')?.textContent).toBe(
      '$100'
    );

    // Preset pill updates input
    await user.click(
      ctx.container.querySelector('.preset-pill[data-preset="25"]') as HTMLButtonElement
    );
    expect(input.value).toBe('25');

    // Picking EUR from interactive source currency combobox switches bare number source to EUR
    const sourceTrigger = ctx.container.querySelector('#calcSourceCurrency') as HTMLButtonElement;
    await user.click(sourceTrigger);
    const eurOption = await screen.findByText('Euro');
    await user.click(eurOption);
    expect(ctx.container.querySelector('#calcSwapText')?.textContent).toBe('EUR → RUB');
    expect(ctx.container.querySelector('#calcResult [aria-hidden="false"]')?.textContent).toBe(
      '2 500 ₽'
    );
  });

  it('handles awaited clipboard copy/paste, target currency switch, global toggle, and sync errors', async () => {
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
      expect(ctx.container.querySelector('#lastUpdated')?.textContent).toBe('Never updated');
    });

    await user.click(ctx.container.querySelector('#calcCopyBtn') as HTMLButtonElement);
    await waitFor(() => {
      expect(writeMock).toHaveBeenCalledWith('9 000 ₽');
    });

    await user.click(ctx.container.querySelector('#calcPasteBtn') as HTMLButtonElement);
    await waitFor(() => {
      expect((ctx.container.querySelector('#calcInput') as HTMLInputElement).value).toBe('250 EUR');
    });

    // Global toggle off updates site badge to Disabled globally
    await user.click(ctx.container.querySelector('#toggleEnabled') as HTMLButtonElement);
    await waitFor(() => {
      expect(ctx.container.querySelector('#currentSiteBadge')?.textContent).toContain(
        'Disabled globally'
      );
    });

    // Refresh success path
    await ctx.storage.saveRates({ ...currencies.FALLBACK_RATES, USD: 1, RUB: 95 }, 'fawazahmed0');
    await user.click(ctx.container.querySelector('#refreshBtn') as HTMLButtonElement);
    await waitFor(() => {
      expect(ctx.container.querySelector('#lastUpdated')?.textContent).toMatch(/just now/i);
    });
    expect(ctx.container.querySelector('#rateAttributionLink')).not.toBeInTheDocument();

    // Target currency combobox switch
    await user.click(ctx.container.querySelector('#popupTargetCurrency') as HTMLButtonElement);
    const usdOption = await screen.findByText('US Dollar');
    await user.click(usdOption);
    await waitFor(async () => {
      expect((await ctx.storage.getSettings()).targetCurrency).toBe('USD');
    });
    ctx.unmount();

    // Sync failure shows Alert banner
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
});
