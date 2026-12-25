import { Denied, useCap, useT } from '@kromatv/module-sdk';
import { Box, PageHeader, SegmentGroup, TableSkeleton } from '@kromatv/ui/kit';
import { Suspense, useState } from 'react';
import { HistoryView } from './history-view.component';
import { ProposalsView } from './proposals-view.component';
import { RulesView } from './rules-view.component';

const TABS = ['list', 'rules', 'history'] as const;
type Tab = (typeof TABS)[number];

export default function CleanupPage() {
  const t = useT();
  const allowed = useCap('settings.manage');
  const [tab, setTab] = useState<Tab>('list');
  const [asked, setAsked] = useState<readonly number[]>([]);
  if (!allowed) {
    return <Denied />;
  }
  return (
    <Box gap={24}>
      <PageHeader.Root>
        <PageHeader.Title>{t('cleanup.title')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('cleanup.subtitle')}</PageHeader.Subtitle>
      </PageHeader.Root>
      <SegmentGroup.Root label={t('cleanup.title')} value={tab} onValueChange={setTab}>
        {TABS.map((one) => (
          <SegmentGroup.Item key={one} value={one}>
            <SegmentGroup.Label>{t(`cleanup.tab.${one}`)}</SegmentGroup.Label>
          </SegmentGroup.Item>
        ))}
      </SegmentGroup.Root>
      <Suspense fallback={<TableSkeleton rows={5} />}>
        {tab === 'list' ? <ProposalsView asked={asked} onAsked={setAsked} onTab={setTab} /> : null}
        {tab === 'rules' ? <RulesView /> : null}
        {tab === 'history' ? <HistoryView /> : null}
      </Suspense>
    </Box>
  );
}
