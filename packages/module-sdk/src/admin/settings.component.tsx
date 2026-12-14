// Generic settings renderer: fetches a settings view (general / network / vpn /
// acquisition / ...) and renders its groups of toggle/select/text/value rows.
// Changes persist immediately (optimistic) via PUT /api/admin/settings. Shared
// by the built-in settings pages AND the VPN / Acquisition module pages.

import type { SettingGroup } from '@kromatv/client/admin';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  Box,
  CardSkeleton,
  ListRow,
  PageHeader,
  Section,
  Text,
  useStableCallback,
} from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { useAdminHost } from './context';
import { Denied } from './denied.component';
import { useCap } from './hooks';
import { ModuleFailed, ModuleLoading } from './page-states.component';
import { Row } from './row.component';
import { applySetting } from './apply-setting';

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

function GroupSection({
  group,
  onChange,
}: Readonly<{ group: SettingGroup; onChange: (key: string, v: unknown) => void }>) {
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{group.title}</Section.Title>
      </Section.Header>
      <ListRow.Group>
        {group.rows.map((r) => (
          <Row key={r.key} row={r} onChange={onChange} />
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

function useSettingGroups(view: string, onSaved: () => void) {
  const { client } = useAdminHost();
  // `null` is "not answered yet"; an empty array is a view with no groups.
  const [groups, setGroups] = useState<SettingGroup[] | null>(null);
  const [failed, setFailed] = useState<{
    error: unknown;
    view: string;
    attempt: number;
  } | null>(null);

  // One fetch, reused as the retry: a view that failed offers to ask again
  // rather than stranding the page on an empty panel.
  const [attempt, setAttempt] = useState(0);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `attempt` is an intentional re-run key (the retry), not something the effect reads
  useEffect(() => {
    let active = true;
    client.admin
      .settings(view)
      .then((r) => active && setGroups(r.groups))
      .catch((e: unknown) => active && setFailed({ error: e, view, attempt }));
    return () => {
      active = false;
    };
  }, [client, view, attempt]);

  const set = useStableCallback((key: string, value: unknown) => {
    setGroups((gs) => (gs ? applySetting(gs, key, value) : gs));
    client.admin
      .updateSettings({ [key]: value })
      .then(onSaved)
      .catch(() => undefined);
  });

  const failure = failed?.view === view && failed.attempt === attempt ? failed : null;
  return { groups, failure, set, retry: () => setAttempt((n) => n + 1) };
}

function SettingsViewInner({ view, titleKey, subtitleKey, embedded }: Readonly<SettingsViewProps>) {
  const { saved, markSaved } = useSavedNotice();
  const { groups, failure, set, retry } = useSettingGroups(view, markSaved);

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
          <GroupSection key={g.title} group={g} onChange={set} />
        ))}
      </Box>
    </Box>
  );
}
