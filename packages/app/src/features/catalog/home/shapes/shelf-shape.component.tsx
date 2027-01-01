import {
  entryBackdrop,
  entryId,
  entryMetadata,
  entryMetaLine,
  entryPoster,
  entryTitle,
  posterColors,
  synopsisLead,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  ArtScrim,
  Box,
  FoldRail,
  Img,
  RING_ROOM,
  styles,
  Text,
  tintGradient,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import type { Room } from '#app/shared/layout/section-room';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { EntryFacts } from '../entry-facts.component';
import type { RowEntry } from '../row-entry';
import { TitleName } from '../title-name.component';
import { TitleTile } from '../title-tile.component';
import { SectionRoom } from './section-room.component';
import type { ShapeProps } from './shape-props';
import { type ShelfRoom, shelfRoom } from './shelf-room';

const PICTURE = 16 / 9;
const LOGO = { width: 300, height: 88, share: 0.6 } as const;
const STORY = { width: 480, budget: 130 } as const;

const s = styles({
  row: { py: RING_ROOM },
  fill: { w: '100%', h: '100%' },
  words: { justify: 'flex-end', align: 'flex-start', p: 18, '@lg': { p: 28 } },
  under: { gap: 10, mt: 12, w: '100%', maxW: STORY.width },
});

interface OpenProps {
  row: RowEntry;
  size: ShelfRoom;
}

function OpenArt({ row: { entry }, size }: Readonly<OpenProps>) {
  const { client, imageUrl } = useAppPlatform();
  const across = Math.round(Math.max(size.open, size.height * PICTURE));

  return (
    <FoldRail.Picture>
      <Img
        src={client && imageUrl(entryBackdrop(client, entry, across))}
        background={tintGradient(posterColors(entryId(entry)))}
        position="50% 26%"
        opaque
        fill
      />
    </FoldRail.Picture>
  );
}

function OpenWords({ row: { entry, note }, size }: Readonly<OpenProps>) {
  const story = synopsisLead(entryMetadata(entry)?.overview, STORY.budget);

  return (
    <FoldRail.Words style={s.words}>
      <TitleName
        entry={entry}
        variant="h1"
        width={Math.round(Math.min(LOGO.width, size.open * LOGO.share))}
        height={LOGO.height}
      />
      <Box style={s.under}>
        <EntryFacts entry={entry} />
        {note ? (
          <Text variant="label" color="white" lines={1} onArt>
            {note}
          </Text>
        ) : null}
        {story ? (
          <Text variant="body" color="white/85" lines={2} onArt>
            {story}
          </Text>
        ) : null}
      </Box>
    </FoldRail.Words>
  );
}

function FoldedArt({ row, size }: Readonly<OpenProps>) {
  const { client, imageUrl } = useAppPlatform();

  return (
    <FoldRail.Folded>
      <Img
        src={client && imageUrl(entryPoster(client, row.entry, size.slice))}
        background={tintGradient(posterColors(entryId(row.entry)))}
        opaque
        fill
      />
    </FoldRail.Folded>
  );
}

interface ShelfTitleProps extends OpenProps {
  /** Whether it is the open title or next to where the row last stood, so its large picture shows
   *  or is about to. */
  near: boolean;
}

function ShelfTitle({ row, size, near }: Readonly<ShelfTitleProps>) {
  const t = useT();
  const { entry, note } = row;
  const spoken = [entryTitle(entry), entryMetaLine(t, entry), note].filter(Boolean).join(', ');

  return (
    <TitleTile row={row} label={spoken} style={s.fill} hitStyle={s.fill}>
      {(hovered) => (
        <FoldRail.Frame lit={hovered}>
          {near ? <OpenArt row={row} size={size} /> : null}
          <FoldedArt row={row} size={size} />
          {near ? (
            <>
              <FoldRail.Shade>
                <ArtScrim variant="deep" />
              </FoldRail.Shade>
              <OpenWords row={row} size={size} />
            </>
          ) : null}
        </FoldRail.Frame>
      )}
    </TitleTile>
  );
}

interface ShelfProps {
  entries: readonly RowEntry[];
  room: Room;
}

function Shelf({ entries, room }: Readonly<ShelfProps>) {
  const [open, setOpen] = useState<string | null>(null);
  const [rested, setRested] = useState(0);
  const ids: readonly string[] = entries.map(({ entry }) => entryId(entry));
  const page = open === null ? 0 : Math.max(0, ids.indexOf(open));
  const size = shelfRoom(room);

  return (
    <FoldRail.Root
      {...size}
      count={entries.length}
      page={page}
      onPageChange={(next) => setOpen(ids[next] ?? null)}
      onRest={() => setRested(page)}
      style={[s.row, room.across.margin, room.across.gutters]}
    >
      {entries.map((row, index) => (
        <FoldRail.Item key={ids[index]} index={index}>
          <ShelfTitle
            row={row}
            size={size}
            near={index === page || Math.abs(index - rested) <= 1}
          />
        </FoldRail.Item>
      ))}
    </FoldRail.Root>
  );
}

/** A section as one open title with its facts, why it is there and its story, the others whole posters beside it. */
export function ShelfShape({ renderHeading, entries }: Readonly<ShapeProps>) {
  return (
    <SectionRoom>
      {(room) => (
        <>
          {renderHeading()}
          <Shelf entries={entries} room={room} />
        </>
      )}
    </SectionRoom>
  );
}
