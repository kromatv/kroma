import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { ListRow } from '#ui/components/molecules/list-row';
import type { MenuRowState } from './menu-context';
import { RowSlot } from './menu-entries.component';
import { GroupFrame } from './menu-group.component';
import { isHeader, isRule, type MenuEntry, type RowEntry } from './menu-tree';

const TILE_GAP = 8;

type Block = { kind: 'card'; rows: RowEntry[] } | Exclude<MenuEntry, RowEntry>;

function blocksOf(entries: readonly MenuEntry[]): Block[] {
  const blocks: Block[] = [];
  let card: RowEntry[] | null = null;
  for (const entry of entries) {
    if (entry.kind !== 'row') {
      card = null;
      blocks.push(entry);
    } else if (card) {
      card.push(entry);
    } else {
      card = [entry];
      blocks.push({ kind: 'card', rows: card });
    }
  }
  return blocks.filter((block) => block.kind !== 'face' || !leftOut(block));
}

const leftOut = ({ element }: Extract<MenuEntry, { kind: 'face' }>) =>
  isRule(element) || isHeader(element);

interface RowCardsProps {
  rows: readonly RowEntry[];
  rowAt: (entry: RowEntry) => MenuRowState;
}

function RowCard({ rows, rowAt }: Readonly<RowCardsProps>) {
  return (
    <ListRow.Group>
      {rows.map((entry) => (
        <RowSlot key={entry.element.key} entry={entry} rowAt={rowAt} />
      ))}
    </ListRow.Group>
  );
}

function Tiles({ rows, rowAt }: Readonly<RowCardsProps>) {
  const tileAt = (entry: RowEntry): MenuRowState => ({ ...rowAt(entry), presentation: 'tile' });
  return (
    <Box row gap={TILE_GAP}>
      {rows.map((entry) => (
        <RowSlot key={entry.element.key} entry={entry} rowAt={tileAt} />
      ))}
    </Box>
  );
}

interface MenuCardsProps {
  entries: readonly MenuEntry[];
  rowAt: (entry: RowEntry) => MenuRowState;
  row?: boolean;
}

/** A level's entries as the lists of a phone's page: the rows between two
 *  separators on one card, a group's label over its own. Those of a `row` are
 *  side by side, each on a card of its own. */
export function MenuCards({ entries, rowAt, row = false }: Readonly<MenuCardsProps>) {
  const Card = row ? Tiles : RowCard;
  const draw = (block: Block): ReactNode => {
    if (block.kind === 'face') {
      return block.element;
    }
    if (block.kind === 'group') {
      return (
        <GroupFrame key={block.key} labelled={block.labelled}>
          <MenuCards entries={block.entries} rowAt={rowAt} row={block.row} />
        </GroupFrame>
      );
    }
    return <Card key={`card-${block.rows[0]?.row}`} rows={block.rows} rowAt={rowAt} />;
  };
  return <Box gap={12}>{blocksOf(entries).map(draw)}</Box>;
}
