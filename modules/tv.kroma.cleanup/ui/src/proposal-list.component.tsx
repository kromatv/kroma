import { useFormat, useT } from '@kromatv/module-sdk';
import { Button, ListRow, Section } from '@kromatv/ui/kit';
import { useState } from 'react';
import { type Proposal, useRules } from './api.gen';
import { EpisodesDialog } from './episodes-dialog.component';
import { Pages } from './pages.component';
import { freedBy, type ProposalGroup } from './proposal-groups';
import { ProposalRow } from './proposal-row.component';
import { amountOf } from './title-text';
import { usePages } from './use-pages.hook';
import type { Selection } from './use-selection.hook';

const PER_PAGE = 50;

interface ProposalListProps {
  proposals: readonly Proposal[];
  groups: readonly ProposalGroup[];
  selection: Selection;
}

/** Every film and show the rules match, a page at a time. */
export function ProposalList({ proposals, groups, selection }: Readonly<ProposalListProps>) {
  const t = useT();
  const libraries = useRules();
  const pages = usePages(groups, PER_PAGE);
  const [opened, setOpened] = useState<string | null>(null);
  const show = groups.find(({ key }) => key === opened);
  const ruleOf = ({ head }: ProposalGroup) =>
    libraries.find(({ id }) => id === head.title.library)?.name ?? '';
  return (
    <Section.Root>
      <ListHeader proposals={proposals} selection={selection} />
      <ListRow.Group>
        {pages.shown.map((group) => (
          <ProposalRow
            key={group.key}
            group={group}
            library={ruleOf(group)}
            selection={selection}
            onEpisodes={() => setOpened(group.key)}
          />
        ))}
      </ListRow.Group>
      <Pages pages={pages} label={t('cleanup.tab.list')} />
      {show ? (
        <EpisodesDialog show={show} selection={selection} onClose={() => setOpened(null)} />
      ) : null}
    </Section.Root>
  );
}

function ListHeader({
  proposals,
  selection,
}: Readonly<Pick<ProposalListProps, 'proposals' | 'selection'>>) {
  const t = useT();
  const fmt = useFormat();
  const items = proposals.map(({ title }) => title.item);
  return (
    <Section.Header>
      <Section.Title>
        {`${amountOf(t, proposals)} · ${t('cleanup.toFree', { size: fmt.bytes(freedBy(proposals)) })}`}
      </Section.Title>
      <Section.Actions>
        <Button
          size="sm"
          variant="glass"
          label={t('cleanup.selectAll')}
          disabled={selection.chosen.length === proposals.length}
          onPress={() => selection.replace(items, items)}
        />
      </Section.Actions>
    </Section.Header>
  );
}
