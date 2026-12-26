import { Button } from '@kromatv/ui/kit/atoms/button';
import { IconButton } from '@kromatv/ui/kit/atoms/icon-button';
import { ListRow } from '@kromatv/ui/kit/molecules/list-row';
import { Section } from '@kromatv/ui/kit/molecules/section';
import { useState } from 'react';
import { dayOf } from '#site/lib/facts';
import type { VersionRow } from '#site/lib/history';
import { mb } from '#site/lib/ui';

const SHOWN = 5;

const releasedOn = ({ publishedAt, size }: VersionRow) =>
  [dayOf(publishedAt), mb(size)].filter(Boolean).join(' · ');

function HistoryRow({ row }: Readonly<{ row: VersionRow }>) {
  const released = releasedOn(row);
  return (
    <ListRow.Root size="sm">
      <ListRow.Label>{row.version}</ListRow.Label>
      {released ? <ListRow.Hint>{released}</ListRow.Hint> : null}
      {row.url ? (
        <ListRow.Trailing>
          <IconButton
            variant="ghost"
            icon="download"
            label={`Download ${row.version}`}
            href={row.url}
            role="link"
          />
        </ListRow.Trailing>
      ) : null}
    </ListRow.Root>
  );
}

export interface ModuleHistoryProps {
  rows: VersionRow[];
}

/** The versions of the module that have been released, newest first: the latest
 *  five, and every one of them on request. */
export function ModuleHistory({ rows }: Readonly<ModuleHistoryProps>) {
  const [all, setAll] = useState(false);
  if (rows.length === 0) {
    return null;
  }
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title size="shelf">Versions</Section.Title>
        {!all && rows.length > SHOWN ? (
          <Button
            variant="ghost"
            size="sm"
            label={`See all ${rows.length}`}
            onPress={() => setAll(true)}
          />
        ) : null}
      </Section.Header>
      <ListRow.Group>
        {(all ? rows : rows.slice(0, SHOWN)).map((row) => (
          <HistoryRow key={row.tag} row={row} />
        ))}
      </ListRow.Group>
    </Section.Root>
  );
}
