import { useFormat, useT } from '@kromatv/module-sdk';
import { CheckboxFace, ListRow, Menu, Row, Text } from '@kromatv/ui/kit';
import { Poster } from './poster.component';
import type { ProposalGroup } from './proposal-groups';
import { whichOf } from './title-text';
import { useKeepIt } from './use-keep-it.hook';
import type { Selection } from './use-selection.hook';

const CHECKBOX = 'checkbox';

interface ProposalRowProps {
  group: ProposalGroup;
  library: string;
  selection: Selection;
  onEpisodes: () => void;
}

function chosenAmong(group: ProposalGroup, selection: Selection): number {
  return group.rows.filter(({ title }) => selection.has(title.item)).length;
}

/** A film or a show that could go: the row chooses it, its menu chooses among
 *  the episodes or keeps it. */
export function ProposalRow(props: Readonly<ProposalRowProps>) {
  const { group, selection } = props;
  const { title } = group.head;
  const chosen = chosenAmong(group, selection);
  const some = chosen > 0 && chosen < group.rows.length;
  const all = chosen === group.rows.length;
  return (
    <ListRow.Root
      chevron={false}
      role={CHECKBOX}
      checked={some ? 'mixed' : all}
      label={title.title}
      onPress={() => selection.toggle(group.rows.map((one) => one.title.item))}
    >
      <ListRow.Leading>
        <Row gap={12} align="center">
          <CheckboxFace checked={all} indeterminate={some} />
          <Poster title={title} />
        </Row>
      </ListRow.Leading>
      <ListRow.Label>{title.title}</ListRow.Label>
      <Facts {...props} chosen={some ? chosen : 0} />
      <ListRow.Trailing>
        <RowMenu {...props} />
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

function followedBy(facts: readonly string[]): string {
  return facts
    .filter(Boolean)
    .map((fact) => ` · ${fact}`)
    .join('');
}

function Facts({
  group,
  library,
  chosen,
}: Readonly<Pick<ProposalRowProps, 'group' | 'library'> & { chosen: number }>) {
  const t = useT();
  const fmt = useFormat();
  const { days } = group.head;
  const which = whichOf(t, group.rows);
  const played = t('cleanup.lastPlayed', { when: fmt.elapsed(group.lastPlayed) });
  const picked = t('cleanup.partOf', { chosen, count: group.rows.length });
  return (
    <>
      <ListRow.Hint>
        <Text variant="meta" color="text">
          {fmt.bytes(group.frees)}
        </Text>
        {followedBy([chosen > 0 ? picked : which, played])}
      </ListRow.Hint>
      <ListRow.Hint>{t('cleanup.rule', { library, count: days })}</ListRow.Hint>
      {group.held > 0 ? (
        <Text variant="meta" color="accentText">
          {t('cleanup.held', { size: fmt.bytes(group.held) })}
        </Text>
      ) : null}
    </>
  );
}

function RowMenu({ group, onEpisodes }: Readonly<ProposalRowProps>) {
  const t = useT();
  const keep = useKeepIt();
  const { title } = group.head;
  const kept = title.show ? { kind: 'show', id: title.show } : { kind: title.kind, id: title.item };
  return (
    <Menu.Root label={t('cleanup.optionsOf', { title: title.title })} align="end">
      <Menu.Trigger diameter={40} />
      {title.show ? (
        <Menu.Item icon="list-check" label={t('cleanup.chooseEpisodes')} onSelect={onEpisodes} />
      ) : null}
      <Menu.Item
        icon="lock"
        label={t(title.show ? 'cleanup.keepShow' : 'cleanup.keepFilm')}
        onSelect={() => void keep(kept)}
      />
    </Menu.Root>
  );
}
