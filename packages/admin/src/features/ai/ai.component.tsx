import { Denied, SaveBar, SettingLine, useCap } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Button, ListRow, PageHeader, Section, Switch } from '@kromatv/ui/kit';
import { type AiDraft, useAiDraft } from '#admin/features/ai/ai-config.hook';
import type { AiConfig } from '#admin/features/ai/ai-config';
import { ProviderDialog } from '#admin/features/ai/ai-provider-dialog.component';
import { ProviderRow } from '#admin/features/ai/ai-provider-row.component';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

interface PartProps {
  draft: AiDraft;
  config: AiConfig;
}

function AiHeader({ draft }: Readonly<{ draft: AiDraft }>) {
  const t = useT();
  return (
    <PageHeader.Root>
      <PageHeader.Title>{t('admin.aiTitle')}</PageHeader.Title>
      <PageHeader.Subtitle>{t('admin.aiSub')}</PageHeader.Subtitle>
      <PageHeader.Actions>
        <PageHeader.Action icon="plus" label={t('admin.aiAddProvider')} onPress={draft.add} />
      </PageHeader.Actions>
    </PageHeader.Root>
  );
}

function EnableLine({ draft, config }: Readonly<PartProps>) {
  const t = useT();
  return (
    <Box mt={24}>
      <ListRow.Group>
        <SettingLine label={t('admin.aiEnabled')} hint={t('admin.aiEnabledHint')}>
          <Switch
            checked={config.enabled}
            onCheckedChange={draft.setEnabled}
            label={t('admin.aiEnabled')}
          />
        </SettingLine>
      </ListRow.Group>
    </Box>
  );
}

function NoProvider({ onAdd }: Readonly<{ onAdd: () => void }>) {
  const t = useT();
  return (
    <EmptyNote icon="sparkles" title="admin.aiNoProvidersTitle" hint="admin.aiNoProvidersHint">
      <Button variant="glass" icon="plus" label={t('admin.aiAddProvider')} onPress={onAdd} />
    </EmptyNote>
  );
}

function ProvidersSection({ draft, config }: Readonly<PartProps>) {
  const t = useT();
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.aiProviders')}</Section.Title>
      </Section.Header>
      <ListRow.Group>
        {config.providers.map((row) => (
          <ProviderRow
            key={row.key}
            row={row}
            isDefault={config.defaultKey === row.key}
            onOpen={() => draft.open(row.key)}
          />
        ))}
      </ListRow.Group>
      <Section.Footer>{t('admin.aiProvidersHint')}</Section.Footer>
    </Section.Root>
  );
}

function OpenProvider({ draft, config }: Readonly<PartProps>) {
  const row = config.providers.find((provider) => provider.key === draft.openKey);
  return row ? (
    <ProviderDialog key={row.key} row={row} draft={draft} onSave={() => void draft.save(config)} />
  ) : null;
}

/** The AI settings: whether the server uses a language model, and the
 *  providers it can reach one through, with the default among them. */
export function AiScreen() {
  const allowed = useCap('settings.manage');
  const draft = useAiDraft({ load: allowed });
  if (!allowed) {
    return <Denied />;
  }
  const { config } = draft;
  return config ? (
    <>
      <AiHeader draft={draft} />
      <EnableLine draft={draft} config={config} />
      {config.providers.length > 0 ? (
        <ProvidersSection draft={draft} config={config} />
      ) : (
        <NoProvider onAdd={draft.add} />
      )}
      <SaveBar {...draft} onSave={() => void draft.save(config)} />
      <OpenProvider draft={draft} config={config} />
    </>
  ) : null;
}
