import { type ModuleTranslate, useFormat, useT } from '@kromatv/module-sdk';
import { Button, ChoiceList, Dialog, Section } from '@kromatv/ui/kit';
import type { Proposal } from './api.gen';
import { bySeason, type ProposalGroup } from './proposal-groups';
import type { RowGroup } from './rows';
import { episodeName } from './title-text';
import { useKeepIt } from './use-keep-it.hook';
import type { Selection } from './use-selection.hook';

interface EpisodesDialogProps {
  show: ProposalGroup;
  selection: Selection;
  onClose: () => void;
}

/** The episodes of one show the rules match, to choose one by one. */
export function EpisodesDialog({ show, selection, onClose }: Readonly<EpisodesDialogProps>) {
  const t = useT();
  return (
    <Dialog.Root open onClose={onClose} title={show.head.title.title}>
      {bySeason(show.rows).map((season) => (
        <Season key={season.key} season={season} selection={selection} />
      ))}
      <Dialog.Footer>
        <Dialog.Actions confirmLabel={t('common.done')} onConfirm={onClose} />
      </Dialog.Footer>
    </Dialog.Root>
  );
}

interface SeasonProps {
  season: RowGroup<Proposal>;
  selection: Selection;
}

function Season({ season, selection }: Readonly<SeasonProps>) {
  const t = useT();
  const items = season.rows.map(({ title }) => title.item);
  return (
    <Section.Root>
      <SeasonHeader season={season} />
      <ChoiceList.Root
        mode="multiple"
        size="sm"
        label={seasonName(t, season)}
        value={items.filter(selection.has)}
        onValueChange={(next) => selection.replace(items, next)}
      >
        {season.rows.map((episode) => (
          <Episode key={episode.title.item} episode={episode} />
        ))}
      </ChoiceList.Root>
    </Section.Root>
  );
}

function seasonName(t: ModuleTranslate, { head }: RowGroup<Proposal>): string {
  return t('content.season', { number: head.title.season ?? 0 });
}

function SeasonHeader({ season }: Readonly<Pick<SeasonProps, 'season'>>) {
  const t = useT();
  const keep = useKeepIt();
  const { show, season: number } = season.head.title;
  return (
    <Section.Header>
      <Section.Title>{seasonName(t, season)}</Section.Title>
      <Section.Actions>
        <Button
          size="sm"
          variant="glass"
          icon="lock"
          label={t('cleanup.keepSeason')}
          onPress={() => void keep({ kind: 'season', id: show ?? '', season: number })}
        />
      </Section.Actions>
    </Section.Header>
  );
}

function Episode({ episode }: Readonly<{ episode: Proposal }>) {
  const t = useT();
  const fmt = useFormat();
  const played = t('cleanup.lastPlayed', { when: fmt.elapsed(episode.lastPlayed) });
  return (
    <ChoiceList.Item value={episode.title.item}>
      <ChoiceList.Label>{episodeName(episode.title)}</ChoiceList.Label>
      <ChoiceList.Hint>{`${played} · ${fmt.bytes(episode.frees)}`}</ChoiceList.Hint>
    </ChoiceList.Item>
  );
}
