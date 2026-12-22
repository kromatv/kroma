import type { ReleasesView } from '@kromatv/client/releases';
import { useT } from '@kromatv/ui';
import { Box, EmptyState, PageHeader, Row, StatusDot, Text, useBreakpoint } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ReleaseArticle } from '#web/features/releases/release-article.component';
import { useMarkReleaseSeen } from '#web/features/releases/use-mark-release-seen.hook';
import { VersionList } from '#web/features/releases/version-list.component';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { PageFrame } from '#web/shared/ui';

const NO_NOTES: ReleasesView = { current: '', unseen: null, releases: [] };

export function WhatsNewPage() {
  const { queries } = useWebRuntime();
  const t = useT();
  const { data, isPending } = useQuery(queries.userQueries.releases());
  const view = data ?? NO_NOTES;
  useMarkReleaseSeen(view.unseen);
  return (
    <PageFrame>
      <PageHeader.Root>
        <PageHeader.Title>{t('releases.title')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('releases.subtitle')}</PageHeader.Subtitle>
        {data ? (
          <PageHeader.Actions>
            <UpToDate version={data.current} />
          </PageHeader.Actions>
        ) : null}
      </PageHeader.Root>
      {isPending ? null : <Releases current={view.current} releases={view.releases} />}
    </PageFrame>
  );
}

function UpToDate({ version }: Readonly<{ version: string }>) {
  const t = useT();
  return (
    <Row gap={10} px={16} py={8} radius="pill" bg="surface1" border="border">
      <StatusDot online size={7} />
      <Text variant="meta" color="textMuted">
        {t('releases.upToDate')}
      </Text>
      <Text variant="meta">{version}</Text>
    </Row>
  );
}

function Releases({ current, releases }: Readonly<Omit<ReleasesView, 'unseen'>>) {
  const t = useT();
  const step = useBreakpoint();
  const wide = step === 'lg' || step === 'tv';
  const [picked, setPicked] = useState<string | null>(null);
  const shown = releases.find(({ version }) => version === picked) ?? releases[0];
  if (!shown) {
    return (
      <Box mt={40}>
        <EmptyState.Root icon="sparkles">
          <EmptyState.Title>{t('releases.empty')}</EmptyState.Title>
        </EmptyState.Root>
      </Box>
    );
  }
  return (
    <Box row={wide} gap={wide ? 56 : 24} mt={40}>
      <VersionList
        releases={releases}
        current={current}
        selected={shown.version}
        onSelect={setPicked}
        horizontal={!wide}
      />
      <Box flex={wide} minW={0} maxW={760}>
        <ReleaseArticle release={shown} />
      </Box>
    </Box>
  );
}
