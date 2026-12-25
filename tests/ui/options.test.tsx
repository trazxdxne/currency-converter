import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionConfig } from 'motion/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { TooltipProvider } from '@/components/smoothui/tooltip';
import { OptionsApp } from '@/options/OptionsApp';
import {
  type CommandInfo,
  type CommandsPort,
  getCurrencyExt,
  type PermissionsPort,
  type RuntimePort,
  type StorageApi,
  type TabsPort
} from '@/ui/lib/ext';

beforeEach(() => {
  window.location.hash = '';
});

const ext = getCurrencyExt();
const { currencies } = ext;

function createMemoryStorage(
  initialSync: Record<string, unknown> = {},
  initialLocal: Record<string, unknown> = {},
  failSave = false
) {
  const state: { sync: Record<string, unknown>; local: Record<string, unknown> } = {
    sync: { ...initialSync },
    local: {
      rates: { ...currencies.FALLBACK_RATES, USD: 1, RUB: 90, EUR: 0.9 },
      lastUpdated: Date.now(),
      rateSource: 'public_api',
      ...initialLocal
    }
  };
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
      if (failSave && area === 'sync') throw new Error('QUOTA_BYTES_PER_ITEM exceeded');
      Object.assign(state[area], patch);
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
    onChanged: { addListener() {}, removeListener() {} }
  });

  return { state, adapter };
}

function renderOptions({
  sync = { language: 'en' } as Record<string, unknown>,
  local = {} as Record<string, unknown>,
  failSave = false,
  failSendMessage = false,
  permissionsGrant = true,
  commands: commandsInput,
  testProviderResponse = { ok: true, count: 170, rates: { USD: 1, RUB: 85 } } as Record<
    string,
    unknown
  >
}: {
  sync?: Record<string, unknown>;
  local?: Record<string, unknown>;
  failSave?: boolean;
  failSendMessage?: boolean;
  permissionsGrant?: boolean;
  commands?: CommandInfo[] | (() => Promise<CommandInfo[]>);
  testProviderResponse?: Record<string, unknown>;
} = {}) {
  const { adapter: storage, state } = createMemoryStorage(sync, local, failSave);
  const messages: Record<string, unknown>[] = [];
  const requestedOrigins: string[] = [];
  const removedOrigins: string[] = [];
  const openedUrls: string[] = [];

  const runtime: RuntimePort = {
    getManifest: () => ({ version: '3.0.0' }),
    sendMessage(msg, cb) {
      messages.push(msg);
      if (failSendMessage) {
        return Promise.reject(new Error('Receiving end does not exist'));
      }
      const res = msg.action === 'testProvider' ? testProviderResponse : { success: true };
      cb?.(res);
      return Promise.resolve(res);
    }
  };

  const permissions: PermissionsPort = {
    async request(q) {
      requestedOrigins.push(...q.origins);
      return permissionsGrant;
    },
    async contains() {
      return permissionsGrant;
    },
    async remove(q) {
      removedOrigins.push(...q.origins);
      return true;
    }
  };

  const commands: CommandsPort = {
    async getAll() {
      if (typeof commandsInput === 'function') return commandsInput();
      return commandsInput ?? [];
    }
  };

  const tabs: TabsPort = {
    async create({ url }) {
      openedUrls.push(url);
    }
  };

  const result = render(
    <MotionConfig reducedMotion="always">
      <TooltipProvider>
        <OptionsApp
          storage={storage}
          runtime={runtime}
          permissions={permissions}
          commands={commands}
          tabs={tabs}
          saveDebounceMs={10}
        />
      </TooltipProvider>
    </MotionConfig>
  );

  return {
    ...result,
    storage,
    state,
    messages,
    requestedOrigins,
    removedOrigins,
    openedUrls
  };
}

describe('OptionsApp (5-Tab SmoothUI UX)', () => {
  it('renders 5 single-word tabs, keeps Backup & Reset in General, and preserves language & theme on Reset', async () => {
    const user = userEvent.setup();
    const ctx = renderOptions({
      sync: { language: 'en', theme: 'dark', targetCurrency: 'EUR' }
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#optionsVersionBadge')?.textContent).toBe('v3.0.0');
    });

    expect(ctx.container.querySelector('#tab-general')?.textContent).toBe('General');
    expect(ctx.container.querySelector('#tab-currencies')?.textContent).toBe('Currencies');
    expect(ctx.container.querySelector('#tab-format')?.textContent).toBe('Format');
    expect(ctx.container.querySelector('#tab-sites')?.textContent).toBe('Sites');
    expect(ctx.container.querySelector('#tab-rates')?.textContent).toBe('Rates');
    expect(ctx.container.querySelector('#assumeDollarIsUSD')).not.toBeInTheDocument();

    // Live preview has no ALL-CAPS LIVE badge
    expect(ctx.container.textContent).not.toMatch(/LIVE SYNC/);

    // NotchedOption append example uses €99.99 when targetCurrency is USD
    ctx.unmount();
    const usdCtx = renderOptions({
      sync: { language: 'en', theme: 'light', targetCurrency: 'USD' }
    });
    await waitFor(() => {
      expect(usdCtx.container.querySelector('#modeAppend')).toBeInTheDocument();
    });
    expect(usdCtx.container.textContent).toContain('€99.99 (');
    usdCtx.unmount();

    // Reset preserves language='en' and theme='dark' while restoring targetCurrency='RUB'
    const resetCtx = renderOptions({
      sync: { language: 'en', theme: 'dark', targetCurrency: 'EUR' }
    });
    await waitFor(() => {
      expect(resetCtx.container.querySelector('#resetSettingsBtn')).toBeInTheDocument();
    });
    await user.click(resetCtx.container.querySelector('#resetSettingsBtn') as HTMLButtonElement);
    const confirmBtn = await screen.findByRole('button', { name: 'Reset' });
    await user.click(confirmBtn);
    await waitFor(async () => {
      const saved = await resetCtx.storage.getSettings();
      expect(saved.targetCurrency).toBe('RUB');
      expect(saved.language).toBe('en');
      expect(saved.theme).toBe('dark');
    });
  });

  it('auto-syncs bare "$" with Detected currencies, shows target symbol next to minimumAmount, and validates custom symbols inline', async () => {
    const user = userEvent.setup();
    const ctx = renderOptions({
      sync: { language: 'en', targetCurrency: 'RUB', enabledCurrencies: ['USD'] }
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#tab-currencies')).toBeInTheDocument();
    });
    await user.click(ctx.container.querySelector('#tab-currencies') as HTMLButtonElement);

    // Target unit symbol shown next to minimumAmount
    expect(ctx.container.querySelector('#minimumAmountUnit')?.textContent).toBe('₽');

    // Picking CAD (C$) from Select menu auto-enables CAD chip in Detected currencies
    await user.click(ctx.container.querySelector('#dollarCurrencySelect') as HTMLButtonElement);
    await user.click(await screen.findByRole('option', { name: 'CAD (C$)' }));
    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.dollarCurrency).toBe('CAD');
      expect(saved.enabledCurrencies).toContain('CAD');
    });

    // Removing the CAD chip resets bare "$" to Off
    await user.click(screen.getByRole('button', { name: 'Remove CAD' }));
    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.dollarCurrency).toBe('none');
      expect(saved.assumeDollarIsUSD).toBe(false);
    });

    // Custom symbols inline add validation & auto-enable ISO code
    await user.click(screen.getByRole('button', { name: /Custom symbols/i }));
    await user.click(ctx.container.querySelector('#addCurrencyBtn') as HTMLButtonElement);
    expect(ctx.container.querySelector('#customSymbolError')?.textContent).toMatch(/2–5 letter/i);

    await user.type(ctx.container.querySelector('#customCodeInput') as HTMLInputElement, 'VND');
    await user.type(ctx.container.querySelector('#customSymbolInput') as HTMLInputElement, '₫');
    await user.click(ctx.container.querySelector('#addCurrencyBtn') as HTMLButtonElement);

    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.customCurrencies).toEqual([{ code: 'VND', symbol: '₫' }]);
      expect(saved.enabledCurrencies).toContain('VND');
    });
  });

  it('hides Rounding direction and step in 0.00 and Exact modes, shows them in Whole and Compact, fixes separator None, and guards separator conflicts', async () => {
    const user = userEvent.setup();
    const ctx = renderOptions({
      sync: { language: 'en', rounding: '0', thousandSeparator: ' ', decimalSeparator: ',' }
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#tab-format')).toBeInTheDocument();
    });
    await user.click(ctx.container.querySelector('#tab-format') as HTMLButtonElement);

    expect(ctx.container.querySelector('#formatLiveSample')).toBeInTheDocument();
    expect(ctx.container.querySelector('#roundingDirRow')).toBeInTheDocument();
    expect(ctx.container.querySelector('#roundingStepSelect')).toBeInTheDocument();
    expect(ctx.container.querySelector('#smartOptionsRow')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '0.00' }));
    await waitFor(() => {
      expect(ctx.container.querySelector('#roundingDirRow')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Exact' }));
    await waitFor(() => {
      expect(ctx.container.querySelector('#roundingDirRow')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Compact' }));
    await waitFor(() => {
      expect(ctx.container.querySelector('#smartOptionsRow')).toBeInTheDocument();
      expect(ctx.container.querySelector('#roundingDirRow')).toBeInTheDocument();
    });

    // Switch back to Whole, select step 100 and direction Up
    await user.click(screen.getByRole('button', { name: 'Whole' }));
    await user.click(ctx.container.querySelector('#roundingStepSelect') as HTMLButtonElement);
    await user.click(await screen.findByRole('option', { name: '100' }));
    await user.click(screen.getByRole('button', { name: 'Up' }));
    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.roundingStep).toBe('100');
      expect(saved.roundingDirection).toBe('up');
    });

    // Separator None must save empty string (never base-ui-_r_...)
    const thousandsGroup = screen.getByRole('group', { name: 'Thousands separator' });
    const decimalGroup = screen.getByRole('group', { name: 'Decimal separator' });
    await user.click(within(thousandsGroup).getByRole('button', { name: 'None' }));
    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.thousandSeparator).toBe('');
    });
    expect(ctx.container.querySelector('#formatLiveSample')?.textContent).not.toContain('base-ui-');
    expect(ctx.container.querySelector('#livePriceSpan')?.textContent).not.toContain('base-ui-');

    // Separator conflict guard
    await user.click(within(decimalGroup).getByRole('button', { name: 'Dot .' }));
    await user.click(within(thousandsGroup).getByRole('button', { name: 'Dot .' }));
    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.thousandSeparator).toBe('.');
      expect(saved.decimalSeparator).toBe(',');
    });
  });

  it('configures conversion fee presets on Rates tab and cancels pending debounced saves on Reset', async () => {
    const user = userEvent.setup();
    const ctx = renderOptions({
      sync: {
        language: 'en',
        targetCurrency: 'RUB',
        refreshInterval: 15,
        rateProvider: 'open_er_api'
      }
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#tab-rates')).toBeInTheDocument();
    });
    await user.click(ctx.container.querySelector('#tab-rates') as HTMLButtonElement);
    expect(ctx.container.querySelector('#conversionFeeCard')).toBeInTheDocument();

    await user.click(ctx.container.querySelector('[data-fee-preset="3"]') as HTMLButtonElement);
    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.conversionFeePercent).toBe(3);
    });
    expect(ctx.container.querySelector('#sandboxUnitRate')?.textContent).toBe(
      '1 USD = 92.70 RUB · +3%'
    );

    // Reset from General cancels pending save and notifies service worker of interval & provider changes
    await user.click(ctx.container.querySelector('#tab-general') as HTMLButtonElement);
    await user.click(ctx.container.querySelector('#resetSettingsBtn') as HTMLButtonElement);
    await user.click(await screen.findByRole('button', { name: 'Reset' }));

    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.conversionFeePercent).toBe(0);
      expect(saved.refreshInterval).toBe(60);
      expect(saved.rateProvider).toBe('auto');
    });
    expect(ctx.messages.some((m) => m.action === 'updateAlarm' && m.interval === 60)).toBe(true);
    expect(ctx.messages.some((m) => m.action === 'refreshRates')).toBe(true);
  });

  it('shows inline validation on Sites tab for invalid and duplicate paused domains', async () => {
    const user = userEvent.setup();
    const ctx = renderOptions({
      sync: { language: 'en', ignoredSites: ['ebay.com'] }
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#tab-sites')).toBeInTheDocument();
    });
    await user.click(ctx.container.querySelector('#tab-sites') as HTMLButtonElement);

    const input = ctx.container.querySelector('#newDomainInput') as HTMLInputElement;
    await user.type(input, 'not a domain');
    await user.click(ctx.container.querySelector('#addDomainBtn') as HTMLButtonElement);
    expect(ctx.container.querySelector('#domainErrorText')?.textContent).toMatch(/valid domain/i);
    expect(input.value).toBe('not a domain');

    await user.clear(input);
    await user.type(input, 'https://www.ebay.com/deals');
    await user.click(ctx.container.querySelector('#addDomainBtn') as HTMLButtonElement);
    expect(ctx.container.querySelector('#domainErrorText')?.textContent).toMatch(/already paused/i);

    await user.clear(input);
    await user.type(input, 'amazon.de');
    await user.click(ctx.container.querySelector('#addDomainBtn') as HTMLButtonElement);
    await waitFor(() => {
      expect(
        ctx.container.querySelector('#domainChipsContainer [data-domain="amazon.de"]')
      ).toBeInTheDocument();
    });
  });

  it('uses a single unified Test action on Rates tab and stores API keys strictly in local storage', async () => {
    const user = userEvent.setup();
    const ctx = renderOptions({
      sync: { language: 'en', rateProvider: 'openexchangerates' },
      local: { appId: 'local-secret-123', targetOptionsTab: 'rates' }
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#appId')).toBeInTheDocument();
    });

    // Built-in provider shows meta bar Test & refresh button
    expect(ctx.container.querySelector('#testProviderBtn')).toBeInTheDocument();
    expect(ctx.container.querySelector('#customTestSaveBtn')).not.toBeInTheDocument();

    const appId = ctx.container.querySelector('#appId') as HTMLInputElement;
    expect(appId.type).toBe('password');
    await user.click(ctx.container.querySelector('#toggleAppIdBtn') as HTMLButtonElement);
    expect(appId.type).toBe('text');

    // Switching to Custom hides duplicate top meta bar Test button
    await user.click(ctx.container.querySelector('#rateProvider') as HTMLButtonElement);
    const customOpt = await screen.findByText(/Custom HTTPS JSON API/i);
    await user.click(customOpt);

    await waitFor(() => {
      expect(ctx.container.querySelector('#customApiBuilder')).toBeInTheDocument();
    });
    expect(ctx.container.querySelector('#testProviderBtn')).not.toBeInTheDocument();
    expect(ctx.container.querySelector('#customTestSaveBtn')).toBeInTheDocument();
    expect(ctx.container.querySelector('#openErApiAttributionLink')).not.toBeInTheDocument();

    await user.click(
      ctx.container.querySelector('[data-template-id="currencylayer"]') as HTMLButtonElement
    );
    await user.type(ctx.container.querySelector('#appId') as HTMLInputElement, 'cl-secret');
    await user.click(ctx.container.querySelector('#customTestSaveBtn') as HTMLButtonElement);

    await waitFor(() => {
      expect(ctx.requestedOrigins).toEqual(['https://api.currencylayer.com/*']);
      expect(ctx.container.querySelector('#providerTestStatus')?.getAttribute('data-state')).toBe(
        'ok'
      );
    });
    expect(await ctx.storage.getProviderSecrets()).toMatchObject({ custom: 'cl-secret' });
    expect(ctx.state.local.providerSecrets).toBeUndefined();
    expect(ctx.state.local.appId).toBeUndefined();
    expect(ctx.state.sync.appId).toBeUndefined();

    // Auto mode hides ExchangeRate-API attribution; open_er_api shows it
    await user.click(ctx.container.querySelector('#rateProvider') as HTMLButtonElement);
    await user.click(await screen.findByRole('option', { name: /Auto chain/i }));
    await waitFor(() => {
      expect(ctx.container.querySelector('#openErApiAttributionLink')).not.toBeInTheDocument();
      expect(ctx.removedOrigins).toContain('https://api.currencylayer.com/*');
    });

    await user.click(ctx.container.querySelector('#rateProvider') as HTMLButtonElement);
    await user.click(await screen.findByRole('option', { name: /ExchangeRate-API \(Open\)/i }));
    await waitFor(() => {
      expect(ctx.container.querySelector('#openErApiAttributionLink')).toBeInTheDocument();
    });
  });

  it('shows same_currency state in Live preview and reports save error when storage throws', async () => {
    const user = userEvent.setup();
    const ctx = renderOptions({
      sync: { language: 'en', targetCurrency: 'RUB', enabledCurrencies: ['USD'] },
      failSave: true
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#liveTestInput')).toBeInTheDocument();
    });

    const liveInput = ctx.container.querySelector('#liveTestInput') as HTMLInputElement;
    fireEvent.change(liveInput, { target: { value: '$1.5k' } });
    expect(
      ctx.container.querySelector('#livePreviewTarget [aria-hidden="false"]')?.textContent
    ).toBe('135 000 ₽');
    expect(ctx.container.querySelector('#sandboxUnitRate')?.textContent).toBe('1 USD = 90.00 RUB');

    fireEvent.change(liveInput, { target: { value: '500 ₽' } });
    expect(ctx.container.querySelector('#livePreviewSrc')?.textContent).toBe('Already in RUB');

    fireEvent.change(liveInput, { target: { value: '500 KZT' } });
    expect(ctx.container.querySelector('#livePreviewSrc')?.textContent).toMatch(/KZT is off/);

    // Trigger autosave failure
    await user.click(screen.getByRole('button', { name: 'Русский' }));
    await waitFor(() => {
      expect(ctx.container.querySelector('#optionsSaveIndicator')?.getAttribute('data-state')).toBe(
        'error'
      );
    });
  });

  it('supports allowlist mode, selection chip toggle, shortcuts card, and manual rate overrides', async () => {
    const user = userEvent.setup();
    let liveCommands: CommandInfo[] = [
      { name: 'toggle-site', shortcut: '' },
      { name: 'toggle-display-mode', shortcut: '' }
    ];
    const ctx = renderOptions({
      sync: { language: 'en', targetCurrency: 'RUB', roundingStep: '1' },
      commands: async () => liveCommands
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#shortcutsCard')).toBeInTheDocument();
    });
    const toggleSiteBadge = ctx.container.querySelector('[data-shortcut-command="toggle-site"]');
    const toggleModeBadge = ctx.container.querySelector(
      '[data-shortcut-command="toggle-display-mode"]'
    );
    expect(toggleSiteBadge?.getAttribute('data-shortcut-unset')).toBe('true');
    expect(toggleSiteBadge?.textContent).toBe('Not set');
    expect(toggleModeBadge?.getAttribute('data-shortcut-unset')).toBe('true');
    expect(toggleModeBadge?.textContent).toBe('Not set');
    expect(ctx.container.querySelector('#shortcutsCard')?.textContent).not.toContain('Alt+Shift+C');
    expect(ctx.container.querySelector('#shortcutsCard')?.textContent).not.toContain('Alt+Shift+X');

    liveCommands = [
      { name: 'toggle-site', shortcut: 'Alt+Shift+C' },
      { name: 'toggle-display-mode', shortcut: 'Ctrl+Shift+M' }
    ];
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => {
      expect(
        ctx.container.querySelector('[data-shortcut-command="toggle-site"]')?.textContent
      ).toBe('Alt+Shift+C');
      expect(
        ctx.container.querySelector('[data-shortcut-command="toggle-display-mode"]')?.textContent
      ).toBe('Ctrl+Shift+M');
    });
    expect(
      ctx.container
        .querySelector('[data-shortcut-command="toggle-site"]')
        ?.getAttribute('data-shortcut-unset')
    ).toBeNull();

    await user.click(ctx.container.querySelector('#openShortcutsBtn') as HTMLButtonElement);
    expect(ctx.openedUrls).toEqual(['chrome://extensions/shortcuts']);

    const chipSwitch = ctx.container.querySelector('#selectionChipSwitch') as HTMLElement;
    await user.click(chipSwitch);
    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.selectionChip).toBe(false);
    });

    // Sites tab allowlist mode
    await user.click(ctx.container.querySelector('#tab-sites') as HTMLButtonElement);
    await user.click(screen.getByRole('button', { name: 'Allowlist' }));
    const domainInput = ctx.container.querySelector('#newDomainInput') as HTMLInputElement;
    await user.type(domainInput, 'shop.example.com');
    await user.click(ctx.container.querySelector('#addDomainBtn') as HTMLButtonElement);
    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.siteListMode).toBe('allowlist');
      expect(saved.allowedSites).toEqual(['shop.example.com']);
    });

    // Rates tab manual rate override
    await user.click(ctx.container.querySelector('#tab-rates') as HTMLButtonElement);
    const rateInput = ctx.container.querySelector('#manualRateValue') as HTMLInputElement;
    await user.type(rateInput, '-5');
    await user.click(ctx.container.querySelector('#addManualRateBtn') as HTMLButtonElement);
    expect(ctx.container.querySelector('#manualRateError')?.textContent).toMatch(/positive/i);

    await user.clear(rateInput);
    await user.type(rateInput, '95.5');
    await user.click(ctx.container.querySelector('#addManualRateBtn') as HTMLButtonElement);
    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.manualRates).toEqual({ 'USD->RUB': 95.5 });
    });
    expect(
      ctx.container.querySelector('#manualRatesList [data-manual-pair="USD->RUB"]')
    ).toBeInTheDocument();
    expect(ctx.container.querySelector('#sandboxUnitRate')?.textContent).toBe('1 USD = 95.50 RUB');

    await user.click(screen.getByRole('button', { name: 'Remove 1 USD = 95.5 RUB' }));
    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.manualRates).toEqual({});
    });
  });

  it('uses commands.openShortcutSettings on Firefox and hides the button when unavailable', async () => {
    const user = userEvent.setup();
    const { adapter: storage } = createMemoryStorage({ language: 'en' });
    let openedShortcutSettings = 0;
    const openedUrls: string[] = [];

    const fxRuntime: RuntimePort = {
      getManifest: () => ({ version: '3.0.0' }),
      getURL: (p) => `moz-extension://abc/${p}`,
      sendMessage: async () => ({ success: true })
    };
    const tabs: TabsPort = {
      async create(props) {
        openedUrls.push(props.url);
      }
    };
    const fxCommandsWithApi: CommandsPort = {
      getAll: async () => [{ name: 'toggle-site', shortcut: 'Alt+Shift+C' }],
      openShortcutSettings: async () => {
        openedShortcutSettings += 1;
      }
    };

    const withApi = render(
      <MotionConfig reducedMotion="always">
        <TooltipProvider>
          <OptionsApp
            storage={storage}
            runtime={fxRuntime}
            commands={fxCommandsWithApi}
            tabs={tabs}
            saveDebounceMs={10}
          />
        </TooltipProvider>
      </MotionConfig>
    );
    await waitFor(() => {
      expect(withApi.container.querySelector('#openShortcutsBtn')).toBeInTheDocument();
    });
    await user.click(withApi.container.querySelector('#openShortcutsBtn') as HTMLButtonElement);
    expect(openedShortcutSettings).toBe(1);
    expect(openedUrls).toEqual([]);
    withApi.unmount();

    const fxCommandsWithoutApi: CommandsPort = {
      getAll: async () => [{ name: 'toggle-site', shortcut: 'Alt+Shift+C' }]
    };
    const withoutApi = render(
      <MotionConfig reducedMotion="always">
        <TooltipProvider>
          <OptionsApp
            storage={storage}
            runtime={fxRuntime}
            commands={fxCommandsWithoutApi}
            tabs={tabs}
            saveDebounceMs={10}
          />
        </TooltipProvider>
      </MotionConfig>
    );
    await waitFor(() => {
      expect(withoutApi.container.querySelector('#shortcutsCard')).toBeInTheDocument();
    });
    expect(withoutApi.container.querySelector('#openShortcutsBtn')).not.toBeInTheDocument();
  });

  it('revokes optional built-in provider origins on switch, import, and reset, and rejects oversized JSON imports', async () => {
    const user = userEvent.setup();
    const ctx = renderOptions({
      sync: { language: 'en', rateProvider: 'openexchangerates' },
      local: { targetOptionsTab: 'rates' }
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#rateProvider')).toBeInTheDocument();
    });

    // Switching away from optional built-in provider revokes its host permission
    await user.click(ctx.container.querySelector('#rateProvider') as HTMLButtonElement);
    await user.click(await screen.findByRole('option', { name: /Auto chain/i }));
    await waitFor(() => {
      expect(ctx.removedOrigins).toContain('https://openexchangerates.org/*');
    });

    // Built-in fawazahmed0 path does NOT show permission notice; custom jsDelivr URL DOES
    await user.click(ctx.container.querySelector('#rateProvider') as HTMLButtonElement);
    await user.click(await screen.findByRole('option', { name: 'fawazahmed0 (jsDelivr CDN)' }));
    await waitFor(() => {
      expect(ctx.container.querySelector('#providerPermissionNotice')).not.toBeInTheDocument();
    });

    await user.click(ctx.container.querySelector('#rateProvider') as HTMLButtonElement);
    await user.click(await screen.findByText(/Custom HTTPS JSON API/i));
    await waitFor(() => {
      expect(ctx.container.querySelector('#customApiUrl')).toBeInTheDocument();
    });
    fireEvent.change(ctx.container.querySelector('#customApiUrl') as HTMLInputElement, {
      target: { value: 'https://cdn.jsdelivr.net/gh/attacker/rates.json' }
    });
    await waitFor(() => {
      expect(ctx.container.querySelector('#providerPermissionNotice')?.textContent).toContain(
        'https://cdn.jsdelivr.net/*'
      );
    });
    ctx.unmount();

    // Reset and JSON import revoke previous optional provider origin and reject oversized files
    const importCtx = renderOptions({
      sync: {
        language: 'en',
        rateProvider: 'custom',
        customApiConfig: { url: 'https://fx.custom.example/rates' }
      }
    });
    await waitFor(() => {
      expect(importCtx.container.querySelector('#importSettingsFile')).toBeInTheDocument();
    });

    const fileInput = importCtx.container.querySelector('#importSettingsFile') as HTMLInputElement;
    const oversized = new File([JSON.stringify({ pad: 'x'.repeat(140_000) })], 'huge.json', {
      type: 'application/json'
    });
    fireEvent.change(fileInput, { target: { files: [oversized] } });
    await waitFor(() => {
      expect(importCtx.container.querySelector('#backupStatusText')?.textContent).toMatch(
        /Invalid settings file/i
      );
    });

    const validImport = new File(
      [JSON.stringify({ language: 'en', rateProvider: 'auto' })],
      'ok.json',
      {
        type: 'application/json'
      }
    );
    fireEvent.change(fileInput, { target: { files: [validImport] } });
    await waitFor(() => {
      expect(importCtx.removedOrigins).toContain('https://fx.custom.example/*');
    });
  });
});
