import { apiErrorText } from '@kromatv/client';
import type { FlagAudience, FlagList, FlagRow, FlagStage } from '@kromatv/client/flags';
import { useAdminHost, useAsyncAction, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, ListRow, Section, Text } from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import { FeatureLine } from '#admin/features/feature-flags/feature-line.component';
import { FeaturePeopleDialog } from '#admin/features/feature-flags/feature-people-dialog.component';
import { ConsoleHeader } from '#admin/shared/console/console-header.component';
import { DialogError } from '#admin/shared/dialogs/dialog-error.component';
import { CapGate } from '#admin/shared/page/cap-gate.component';
import { Polled } from '#admin/shared/page/poll-status.component';

const POLL_MS = 30_000;

function useFeatures() {
  const t = useT();
  const { client } = useAdminHost();
  const poll = usePoll(['admin', 'flags'], () => client.flags.list(), POLL_MS);
  const { busy, error, run } = useAsyncAction();
  const choose = (feature: FlagRow, audience: FlagAudience) =>
    void run(
      async () => {
        await client.flags.choose(feature.key, audience);
        await poll.reload();
      },
      (reason) => apiErrorText(reason, t('error.serverBody')),
    );
  return { poll, busy, error, choose };
}

type Choose = ReturnType<typeof useFeatures>['choose'];

function BetaFeatures({ children }: Readonly<{ children: ReactNode }>) {
  const t = useT();
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{t('admin.featureBeta')}</Section.Title>
      </Section.Header>
      <ListRow.Group>{children}</ListRow.Group>
      <Text variant="meta" color="textDim">
        {t('admin.featureBetaNote')}
      </Text>
    </Section.Root>
  );
}

interface FeaturesProps {
  data: FlagList;
  busy: boolean;
  choose: Choose;
}

function Features({ data, busy, choose }: Readonly<FeaturesProps>) {
  const [asked, setAsked] = useState<FlagRow | null>(null);
  const lines = (stage: FlagStage): ReactNode[] =>
    data.flags
      .filter((feature) => feature.stage === stage)
      .map((feature) => (
        <FeatureLine
          key={feature.key}
          feature={feature}
          disabled={busy}
          onAudience={(audience) => choose(feature, audience)}
          onChoosePeople={() => setAsked(feature)}
        />
      ));
  const [released, beta] = [lines('released'), lines('beta')];
  return (
    <Box gap={28} mt={24}>
      {released.length > 0 ? <ListRow.Group>{released}</ListRow.Group> : null}
      {beta.length > 0 ? <BetaFeatures>{beta}</BetaFeatures> : null}
      {asked ? (
        <FeaturePeopleDialog
          feature={asked}
          people={data.people}
          onAudience={(audience) => choose(asked, audience)}
          onClose={() => setAsked(null)}
        />
      ) : null}
    </Box>
  );
}

function ChosenFeatures() {
  const { poll, busy, error, choose } = useFeatures();
  return (
    <>
      {error ? (
        <Box mt={20} accessibilityRole="alert">
          <DialogError error={error} />
        </Box>
      ) : null}
      <Polled poll={poll} rows={3}>
        {(data) => <Features data={data} busy={busy} choose={choose} />}
      </Polled>
    </>
  );
}

/** The features of the server, each with a menu of who has it: everyone,
 *  administrators, the people chosen by name, or nobody. A choice applies at
 *  once, and the ones still being tried stand under a title of their own. */
export function FeaturesScreen() {
  const t = useT();
  return (
    <CapGate cap="settings.manage">
      <ConsoleHeader title={t('admin.navFeatures')} subtitle={t('admin.featuresSub')} />
      <ChosenFeatures />
    </CapGate>
  );
}
