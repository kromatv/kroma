import { useT } from '@kromatv/module-sdk';
import { Box, Button, EmptyState } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { type Proposal, useProposals, useRules } from './api.gen';
import { BinNotice } from './bin-notice.component';
import { proposalGroups } from './proposal-groups';
import { ProposalList } from './proposal-list.component';
import { RemovalBar } from './removal-bar.component';
import { useLiveBin } from './use-live-bin.hook';
import { useSelection } from './use-selection.hook';
import { WorkNotice } from './work-notice.component';

interface ProposalsViewProps {
  asked: readonly number[];
  onAsked: (removals: readonly number[]) => void;
  onTab: (tab: 'rules' | 'history') => void;
}

/** What the rules match, for an admin to choose from and confirm. */
export function ProposalsView({ asked, onAsked, onTab }: Readonly<ProposalsViewProps>) {
  const bin = useLiveBin();
  const proposals = useProposals();
  return (
    <Box gap={20}>
      <BinNotice bin={bin} />
      <WorkNotice asked={asked} onHistory={() => onTab('history')} />
      {proposals.length > 0 ? (
        <Choices proposals={proposals} held={Boolean(bin.problem)} onAsked={onAsked} />
      ) : (
        <Nothing onRules={() => onTab('rules')} />
      )}
    </Box>
  );
}

interface ChoicesProps extends Pick<ProposalsViewProps, 'onAsked'> {
  proposals: readonly Proposal[];
  held: boolean;
}

function Choices({ proposals, held, onAsked }: Readonly<ChoicesProps>) {
  const selection = useSelection(proposals);
  const groups = useMemo(() => proposalGroups(proposals), [proposals]);
  return (
    <>
      <ProposalList proposals={proposals} groups={groups} selection={selection} />
      <RemovalBar selection={selection} held={held} onAsked={onAsked} />
    </>
  );
}

function Nothing({ onRules }: Readonly<{ onRules: () => void }>) {
  const t = useT();
  const ruled = useRules().some(({ days }) => days);
  if (ruled) {
    return (
      <EmptyState.Root icon="circle-check">
        <EmptyState.Title>{t('cleanup.nothing')}</EmptyState.Title>
        <EmptyState.Hint>{t('cleanup.nothingHint')}</EmptyState.Hint>
      </EmptyState.Root>
    );
  }
  return (
    <EmptyState.Root icon="recycle">
      <EmptyState.Title>{t('cleanup.noRules')}</EmptyState.Title>
      <EmptyState.Hint>{t('cleanup.noRulesHint')}</EmptyState.Hint>
      <EmptyState.Actions>
        <Button icon="plus" label={t('cleanup.writeRule')} onPress={onRules} />
      </EmptyState.Actions>
    </EmptyState.Root>
  );
}
