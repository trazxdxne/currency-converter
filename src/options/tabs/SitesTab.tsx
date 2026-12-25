import { Ban, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import Input from '@/components/smoothui/input';
import InputGroup, { InputGroupAddon } from '@/components/smoothui/input-group';
import SmoothButton from '@/components/smoothui/smooth-button';
import { RemovableTagList } from '@/ui/components/RemovableTagList';
import { SegmentedControl } from '@/ui/components/SegmentedControl';
import { SettingsCard } from '@/ui/components/SettingsCard';
import type { ExtensionSettings, I18nApi, SiteListMode, StorageApi } from '@/ui/lib/ext';

export interface SitesTabProps {
  settings: ExtensionSettings;
  storage: StorageApi;
  i18n: I18nApi;
  onPatch: (patch: Partial<ExtensionSettings>) => void;
}

export function SitesTab({ settings, storage, i18n, onPatch }: SitesTabProps) {
  const lang = settings.language || 'ru';
  const isAllowlist = settings.siteListMode === 'allowlist';
  const activeList = isAllowlist ? settings.allowedSites : settings.ignoredSites;
  const [domainInput, setDomainInput] = useState('');
  const [domainError, setDomainError] = useState<string | null>(null);

  const handleAddDomain = () => {
    const raw = domainInput.trim();
    if (!raw) return;
    const normalized = storage.normalizeDomain(raw);
    if (!normalized) {
      setDomainError(i18n.t(lang, 'domainInvalidError'));
      return;
    }
    if (activeList.includes(normalized)) {
      setDomainError(
        i18n.t(lang, isAllowlist ? 'domainDuplicateAllowedError' : 'domainDuplicateError')
      );
      return;
    }
    setDomainError(null);
    const nextList = [...activeList, normalized];
    onPatch(isAllowlist ? { allowedSites: nextList } : { ignoredSites: nextList });
    setDomainInput('');
  };

  const handleRemoveDomain = (domain: string) => {
    const nextList = activeList.filter((d) => d !== domain);
    onPatch(isAllowlist ? { allowedSites: nextList } : { ignoredSites: nextList });
  };

  const cardTitle = i18n.t(lang, isAllowlist ? 'allowedDomainsTitle' : 'ignoredDomainsTitle');
  const cardDesc = i18n.t(lang, isAllowlist ? 'allowedDomainsSub' : 'ignoredDomainsSub');
  const emptyText = i18n.t(lang, isAllowlist ? 'noAllowedDomains' : 'noIgnoredDomains');

  return (
    <div className="flex flex-col gap-4">
      <SettingsCard
        icon={
          isAllowlist ? (
            <CheckCircle2 className="size-4" aria-hidden="true" />
          ) : (
            <Ban className="size-4" aria-hidden="true" />
          )
        }
        title={cardTitle}
        description={cardDesc}
      >
        <div className="flex flex-col gap-1.5">
          <span className="font-semibold text-foreground text-xs">
            {i18n.t(lang, 'siteListModeLabel')}
          </span>
          <SegmentedControl<SiteListMode>
            value={settings.siteListMode}
            fullWidth
            size="sm"
            aria-label={i18n.t(lang, 'siteListModeLabel')}
            onValueChange={(next) => {
              setDomainError(null);
              onPatch({ siteListMode: next });
            }}
            options={[
              { value: 'denylist', label: i18n.t(lang, 'siteModeDenylist') },
              { value: 'allowlist', label: i18n.t(lang, 'siteModeAllowlist') }
            ]}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <InputGroup className="h-9 rounded-lg border border-input bg-background px-1 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/25">
            <Input
              id="newDomainInput"
              type="text"
              value={domainInput}
              aria-invalid={Boolean(domainError)}
              onChange={(e) => {
                setDomainInput(e.target.value);
                if (domainError) setDomainError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddDomain();
                }
              }}
              placeholder={i18n.t(lang, 'domainPlaceholder')}
              aria-label={cardTitle}
              autoComplete="off"
              spellCheck={false}
              className="h-8 flex-1 border-0 bg-transparent px-2 font-mono text-xs shadow-none focus-visible:ring-0"
            />
            <InputGroupAddon align="end">
              <SmoothButton
                id="addDomainBtn"
                type="button"
                variant="candy"
                color="accent"
                size="xs"
                onClick={handleAddDomain}
              >
                {i18n.t(lang, 'addBtn')}
              </SmoothButton>
            </InputGroupAddon>
          </InputGroup>

          {domainError && (
            <p id="domainErrorText" role="alert" className="font-medium text-foreground text-xs">
              {domainError}
            </p>
          )}
        </div>

        <RemovableTagList
          id="domainChipsContainer"
          items={activeList.map((d) => ({ id: d, label: d }))}
          emptyText={emptyText}
          removeLabel={(label) => i18n.t(lang, 'removeItemAria', { item: label })}
          onRemove={handleRemoveDomain}
          tagAttrName="data-domain"
        />
      </SettingsCard>
    </div>
  );
}
