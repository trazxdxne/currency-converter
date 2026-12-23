import { TooltipProvider } from '@/components/smoothui/tooltip';
import { OptionsApp } from '@/options/OptionsApp';
import {
  type PermissionsPort,
  type RuntimePort,
  type StorageApi,
  getCurrencyExt
} from '@/ui/lib/ext';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionConfig } from 'motion/react';
import { beforeEach, describe, expect, it } from 'vitest';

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
  testProviderResponse = { ok: true, count: 170, rates: { USD: 1, RUB: 85 } } as Record<
    string,
    unknown
  >
} = {}) {
  const { adapter: storage, state } = createMemoryStorage(sync, local, failSave);
  const messages: Record<string, unknown>[] = [];
  const requestedOrigins: string[] = [];
  const removedOrigins: string[] = [];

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

  const result = render(
    <MotionConfig reducedMotion="always">
      <TooltipProvider>
        <OptionsApp
          storage={storage}
          runtime={runtime}
          permissions={permissions}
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
    removedOrigins
  };
}

describe('OptionsApp (SmoothUI 4-Tab Architecture)', () => {
  it('renders 4 SmoothUI tabs without bare-$ checkbox inside Display Style card', async () => {
    const user = userEvent.setup();
    const ctx = renderOptions({ sync: { language: 'en' } });

    await waitFor(() => {
      expect(ctx.container.querySelector('#optionsVersionBadge')?.textContent).toBe('v3.0.0');
    });

    expect(ctx.container.querySelector('#tab-general')).toBeInTheDocument();
    expect(ctx.container.querySelector('#tab-currencies')).toBeInTheDocument();
    expect(ctx.container.querySelector('#tab-formatting')).toBeInTheDocument();
    expect(ctx.container.querySelector('#tab-sites')).toBeInTheDocument();
    // Old awkwardly placed checkbox is completely gone from General / Display Style
    expect(ctx.container.querySelector('#assumeDollarIsUSD')).not.toBeInTheDocument();

    // Switching display mode via NotchedOption persists replace mode
    const replaceInput = ctx.container.querySelector('#modeReplace') as HTMLInputElement;
    await user.click(replaceInput);
    await waitFor(async () => {
      expect((await ctx.storage.getSettings()).displayMode).toBe('replace');
    });

    // Dark theme toggle adds .dark on documentElement
    await user.click(screen.getByRole('button', { name: /Dark/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('handles Bare "$" segmented selector (USD/CAD/AUD/Off), Combobox custom code, and Clear vs Reset presets', async () => {
    const user = userEvent.setup();
    const ctx = renderOptions({
      sync: { language: 'en', enabledCurrencies: ['USD'] }
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#tab-currencies')).toBeInTheDocument();
    });
    await user.click(ctx.container.querySelector('#tab-currencies') as HTMLButtonElement);

    // Switch bare "$" mapping to CAD -> Off -> USD
    await user.click(screen.getByRole('button', { name: 'CAD' }));
    await waitFor(() => {
      expect(ctx.container.querySelector('#dollarMappingExample')?.textContent).toContain('CAD');
    });
    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.dollarCurrency).toBe('CAD');
      expect(saved.assumeDollarIsUSD).toBe(true);
    });

    await user.click(screen.getByRole('button', { name: 'Off' }));
    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.dollarCurrency).toBe('none');
      expect(saved.assumeDollarIsUSD).toBe(false);
    });

    // Add custom ISO code via unified CurrencyCombobox
    await user.click(ctx.container.querySelector('#sourceCurrenciesSelect') as HTMLButtonElement);
    const search = await screen.findByPlaceholderText(/Search currency or ISO code/i);
    await user.type(search, 'VND');
    const addCustom = await screen.findByText(/Add code "VND"/i);
    await user.click(addCustom);
    await waitFor(async () => {
      expect((await ctx.storage.getSettings()).enabledCurrencies).toContain('VND');
    });

    // Clear vs Reset (15 defaults) vs Core (4) vs All
    await user.click(ctx.container.querySelector('#presetClearBtn') as HTMLButtonElement);
    await waitFor(async () => {
      expect((await ctx.storage.getSettings()).enabledCurrencies).toEqual([]);
    });

    await user.click(ctx.container.querySelector('#presetResetBtn') as HTMLButtonElement);
    await waitFor(async () => {
      expect((await ctx.storage.getSettings()).enabledCurrencies).toEqual([
        ...currencies.DEFAULT_ENABLED_CURRENCIES
      ]);
    });

    await user.click(ctx.container.querySelector('#presetPopularBtn') as HTMLButtonElement);
    await waitFor(async () => {
      expect((await ctx.storage.getSettings()).enabledCurrencies).toEqual([
        'USD',
        'EUR',
        'GBP',
        'CNY'
      ]);
    });
  });

  it('shows smart rounding options only in smart mode and guards separator conflicts', async () => {
    const user = userEvent.setup();
    const ctx = renderOptions({
      sync: { language: 'en', rounding: '0', thousandSeparator: ' ', decimalSeparator: ',' }
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#tab-formatting')).toBeInTheDocument();
    });
    await user.click(ctx.container.querySelector('#tab-formatting') as HTMLButtonElement);

    expect(ctx.container.querySelector('#smartOptionsRow')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Smart' }));
    await waitFor(() => {
      expect(ctx.container.querySelector('#smartOptionsRow')).toBeInTheDocument();
    });

    // Setting dot as decimal flips thousand separator from space/dot safely
    await user.click(screen.getByRole('button', { name: /Dot \(0\.99/i }));
    await user.click(screen.getByRole('button', { name: 'Dot (.)' }));
    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.thousandSeparator).toBe('.');
      expect(saved.decimalSeparator).toBe(',');
    });
  });

  it('manages ignored domains, masked local-only API key, custom API builder, permissions, and Reset AlertDialog', async () => {
    const user = userEvent.setup();
    const ctx = renderOptions({
      sync: { language: 'en', rateProvider: 'openexchangerates' },
      local: { appId: 'local-secret-123', targetOptionsTab: 'sites' }
    });

    await waitFor(() => {
      expect(ctx.container.querySelector('#appId')).toBeInTheDocument();
    });

    // API key is password-masked and stored locally only
    const appId = ctx.container.querySelector('#appId') as HTMLInputElement;
    expect(appId.type).toBe('password');
    expect(appId.value).toBe('local-secret-123');
    await user.click(ctx.container.querySelector('#toggleAppIdBtn') as HTMLButtonElement);
    expect(appId.type).toBe('text');

    // Add and remove ignored domain
    const domainInput = ctx.container.querySelector('#newDomainInput') as HTMLInputElement;
    await user.type(domainInput, 'https://www.amazon.de/deals');
    await user.click(ctx.container.querySelector('#addDomainBtn') as HTMLButtonElement);
    await waitFor(() => {
      expect(
        ctx.container.querySelector('#domainChipsContainer [data-domain="amazon.de"]')
      ).toBeInTheDocument();
    });

    // Switch provider to custom via SmoothUI Select -> apply CurrencyLayer template -> Grant Access & Test
    await user.click(ctx.container.querySelector('#rateProvider') as HTMLButtonElement);
    const customOpt = await screen.findByText(/Custom HTTPS JSON API/i);
    await user.click(customOpt);

    await waitFor(() => {
      expect(ctx.container.querySelector('#customApiBuilder')).toBeInTheDocument();
    });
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
    expect(ctx.state.local.providerSecrets).toMatchObject({ custom: 'cl-secret' });
    expect(ctx.state.sync.appId).toBeUndefined();

    // Reset via AlertDialog
    await user.click(ctx.container.querySelector('#resetSettingsBtn') as HTMLButtonElement);
    const confirmBtn = await screen.findByRole('button', { name: /Confirm reset/i });
    await user.click(confirmBtn);
    await waitFor(() => {
      expect(ctx.container.querySelector('#backupStatusText')?.textContent).toMatch(
        /сброшены|reset/i
      );
    });
  });

  it('surfaces error save state when storage.saveSettings throws and evaluates Live Sandbox edge cases', async () => {
    const user = userEvent.setup();
    const ctx = renderOptions({
      sync: { language: 'en', enabledCurrencies: ['USD'] },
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

    fireEvent.change(liveInput, { target: { value: '500 KZT' } });
    expect(ctx.container.querySelector('#livePreviewSrc')?.textContent).toMatch(/KZT is disabled/);

    fireEvent.change(liveInput, { target: { value: '500' } });
    expect(ctx.container.querySelector('#livePreviewSrc')?.textContent).toMatch(
      /Include a currency/
    );

    // Trigger autosave failure
    await user.click(screen.getByRole('button', { name: 'Русский' }));
    await user.click(ctx.container.querySelector('#modeReplace') as HTMLInputElement);
    await waitFor(() => {
      expect(ctx.container.querySelector('#optionsSaveIndicator')?.getAttribute('data-state')).toBe(
        'error'
      );
    });
  });

  it('handles JSON import validation and valid import', async () => {
    const ctx = renderOptions({ sync: { language: 'en' } });
    await waitFor(() => {
      expect(ctx.container.querySelector('#tab-sites')).toBeInTheDocument();
    });
    await userEvent.click(ctx.container.querySelector('#tab-sites') as HTMLButtonElement);

    const fileInput = ctx.container.querySelector('#importSettingsFile') as HTMLInputElement;
    const badFile = new File(['{broken'], 'bad.json', { type: 'application/json' });
    Object.defineProperty(badFile, 'text', { value: async () => '{broken' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    await waitFor(() => {
      expect(ctx.container.querySelector('#backupStatusText')?.textContent).toMatch(/invalid/i);
    });

    const goodPayload = JSON.stringify({
      language: 'en',
      targetCurrency: 'EUR',
      dollarCurrency: 'CAD'
    });
    const goodFile = new File([goodPayload], 'settings.json', { type: 'application/json' });
    Object.defineProperty(goodFile, 'text', { value: async () => goodPayload });
    fireEvent.change(fileInput, { target: { files: [goodFile] } });
    await waitFor(async () => {
      const saved = await ctx.storage.getSettings();
      expect(saved.targetCurrency).toBe('EUR');
      expect(saved.dollarCurrency).toBe('CAD');
    });
  });
});
