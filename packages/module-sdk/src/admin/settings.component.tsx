// Generic settings renderer: fetches a settings view (general / network / vpn /
// acquisition / ...) and renders its groups of toggle/select/text/value rows.
// Changes persist immediately (optimistic) via PUT /api/admin/settings. Shared
// by the built-in settings pages AND the VPN / Acquisition module pages.

import type { SettingGroup } from '@kromatv/client/admin';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, CardSkeleton, ListRow, PageHeader, Section, Text } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { Denied } from './denied.component';
import { useCap } from './hooks';
import { ModuleFailed, ModuleLoading } from './page-states.component';
import { Row } from './row.component';
import { type Refusal, useSettingGroups } from './setting-groups.hook';

interface SettingsViewProps {
  view: string;
  titleKey: MessageKey;
  subtitleKey: MessageKey;
  embedded?: boolean;
}

export function SettingsView(props: Readonly<SettingsViewProps>) {
  // Settings views require the `settings.manage` capability (server enforces it
  // too); deny cleanly instead of rendering a page that would 403 on every call.
  if (!useCap('settings.manage')) {
    return <Denied />;
  }
  return <SettingsViewInner {...props} />;
}

const SAVED_MS = 1500;

interface GroupSectionProps {
  group: SettingGroup;
  refusal: Refusal | null;
  onChange: (key: string, v: unknown) => void;
}

function GroupSection({ group, refusal, onChange }: Readonly<GroupSectionProps>) {
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{group.title}</Section.Title>
      </Section.Header>
      <ListRow.Group>
        {group.rows.map((r) => (
          <Row
            key={r.key}
            row={r}
            refusal={refusal?.key === r.key ? refusal.text : undefined}
            onChange={onChange}
          />
        ))}
      </ListRow.Group>
      {group.desc ? <Section.Footer>{group.desc}</Section.Footer> : null}
    </Section.Root>
  );
}

function useSavedNotice() {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) {
      return undefined;
    }
    const timer = setTimeout(() => setSaved(false), SAVED_MS);
    return () => clearTimeout(timer);
  }, [saved]);
  return { saved, markSaved: () => setSaved(true) };
}

function SettingsHeader({
  titleKey,
  subtitleKey,
  saved,
}: Readonly<{ titleKey: MessageKey; subtitleKey: MessageKey; saved: boolean }>) {
  const t = useT();
  return (
    <PageHeader.Root>
      <PageHeader.Title>{t(titleKey)}</PageHeader.Title>
      <PageHeader.Subtitle>{t(subtitleKey)}</PageHeader.Subtitle>
      {saved ? (
        <PageHeader.Actions>
          <Text variant="meta" color="success">
            {t('admin.saved')}
          </Text>
        </PageHeader.Actions>
      ) : null}
    </PageHeader.Root>
  );
}

function SettingsViewInner({ view, titleKey, subtitleKey, embedded }: Readonly<SettingsViewProps>) {
  const { saved, markSaved } = useSavedNotice();
  const { groups, failure, refusal, set, retry } = useSettingGroups(view, markSaved);

  // Before the first answer there is nothing to show and nothing to claim: an
  // empty page would read as a settings view with no settings in it.
  if (!groups) {
    if (failure) {
      return <ModuleFailed error={failure.error} retry={retry} />;
    }
    return embedded ? <CardSkeleton fields={3} /> : <ModuleLoading panels={2} />;
  }

  return (
    <Box gap={embedded ? 0 : 24}>
      {embedded ? null : (
        <SettingsHeader titleKey={titleKey} subtitleKey={subtitleKey} saved={saved} />
      )}
      <Box gap={28}>
        {groups.map((g) => (
          <GroupSection key={g.title} group={g} refusal={refusal} onChange={set} />
        ))}
      </Box>
    </Box>
  );
}
