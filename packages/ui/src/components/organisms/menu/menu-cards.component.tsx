import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { ListRow } from '#ui/components/molecules/list-row';
import type { MenuRowState } from './menu-context';
import { RowSlot } from './menu-entries.component';
import { GroupFrame } from './menu-group.component';
import { isHeader, isRule, type MenuEntry } from './menu-tree';

type RowEntry = Extract<MenuEntry, { kind: 'row' }>;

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

interface MenuCardsProps {
  entries: readonly MenuEntry[];
  rowAt: (row: number) => MenuRowState;
}

/** A level's entries as the lists of a phone's page: the rows between two
 *  separators on one card, a group's label over its own. */
export function MenuCards({ entries, rowAt }: Readonly<MenuCardsProps>) {
  const draw = (block: Block): ReactNode => {
    if (block.kind === 'face') {
      return block.element;
    }
    if (block.kind === 'group') {
      return (
        <GroupFrame key={block.key} labelled={block.labelled}>
          <MenuCards entries={block.entries} rowAt={rowAt} />
        </GroupFrame>
      );
    }
    return (
      <ListRow.Group key={`card-${block.rows[0]?.row}`}>
        {block.rows.map(({ element, row }) => (
          <RowSlot key={element.key} element={element} row={row} rowAt={rowAt} />
        ))}
      </ListRow.Group>
    );
  };
  return <Box gap={12}>{blocksOf(entries).map(draw)}</Box>;
}
