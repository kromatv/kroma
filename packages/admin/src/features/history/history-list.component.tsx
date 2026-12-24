import { useFormat } from '@kromatv/ui';
import { ListRow } from '@kromatv/ui/kit';
import { type TitleLines, titleLines, titlePage } from '#admin/features/history/history-columns';
import {
  type CellProps,
  PlayLink,
  usePlayer,
  WatchedCell,
} from '#admin/features/history/history-facts';
import type { HistoryTableProps } from '#admin/features/history/history-table.component';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

type PlayRowProps = CellProps & { titled: boolean };

function linesOf({ play, titled }: PlayRowProps): TitleLines {
  return titled ? titleLines(play) : { lead: play.username, detail: null };
}

function useFacts({ play, titled }: PlayRowProps): string {
  const fmt = useFormat();
  const player = usePlayer(play);
  const place = play.importedFrom ? player : (play.device ?? play.player);
  const who = titled ? play.username : null;
  return [who, place, fmt.stamp(play.endedAt * 1000)].filter(Boolean).join(' · ');
}

function PlayRow(props: Readonly<PlayRowProps>) {
  const { play } = props;
  const { lead, detail } = linesOf(props);
  return (
    <PlayLink play={play}>
      <ListRow.Root chevron={titlePage(play) !== null}>
        <ListRow.Label>{lead}</ListRow.Label>
        {detail ? <ListRow.Hint>{detail}</ListRow.Hint> : null}
        <ListRow.Hint>{useFacts(props)}</ListRow.Hint>
        <ListRow.Trailing>
          <WatchedCell play={play} />
        </ListRow.Trailing>
      </ListRow.Root>
    </PlayLink>
  );
}

type HistoryListProps = Pick<HistoryTableProps, 'columns' | 'plays' | 'emptyKey' | 'loaded'>;

/** The plays on a phone, one row each: what was played, who played it, where
 *  and when, and for how long. A row opens the title's page. */
export function HistoryList({ columns, plays, emptyKey, loaded }: Readonly<HistoryListProps>) {
  const titled = columns.some(({ column }) => column === 'title');
  if (plays.length === 0) {
    return loaded ? <EmptyNote icon="history" title={emptyKey} /> : null;
  }
  return (
    <ListRow.Group>
      {plays.map((play) => (
        <PlayRow key={play.id} play={play} titled={titled} />
      ))}
    </ListRow.Group>
  );
}
