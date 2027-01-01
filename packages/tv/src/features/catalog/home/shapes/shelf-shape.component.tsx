import {
  entryBackdrop,
  entryId,
  entryMetadata,
  entryMetaLine,
  entryPoster,
  synopsisLead,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  ArtScrim,
  Box,
  Focusable,
  FocusRegion,
  FoldRail,
  gutter,
  Img,
  RING_ROOM,
  styles,
  Text,
  tintGradient,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { type HomeTile, useHomeTile } from '#tv/features/catalog/home/use-home-tile.hook';
import { useClient } from '#tv/shared/navigation/router';
import { EntryLine } from './entry-line.component';
import type { SectionTitle, ShapeProps } from './shape-props';
import { TitleName } from './title-name.component';

const SIZE = { open: 1152, slice: 302, height: 453, gap: 18 } as const;
const LOGO = { width: 520, height: 140 } as const;
const PICTURE_W = 1280;
const STORY = 190;

const s = styles({
  block: { gap: 4, mt: 18, mb: 16 },
  heading: { px: gutter.tv },
  row: { w: '100%', py: RING_ROOM, px: gutter.tv },
  fill: { w: '100%', h: '100%', radius: 'lg' },
  words: { justify: 'flex-end', align: 'flex-start', p: 40 },
  under: { gap: 14, mt: 18, maxW: 820 },
});

interface ArtProps {
  entry: SectionTitle;
  tile: HomeTile;
}

function OpenArt({ entry, tile }: Readonly<ArtProps>) {
  const client = useClient();

  return (
    <FoldRail.Picture>
      <Img
        src={entryBackdrop(client, entry, PICTURE_W)}
        background={tintGradient(tile.tint)}
        position="50% 26%"
        noCrossFade
        opaque
        fill
      />
    </FoldRail.Picture>
  );
}

function FoldedArt({ entry, tile }: Readonly<ArtProps>) {
  const client = useClient();

  return (
    <FoldRail.Folded>
      <Img
        src={entryPoster(client, entry, SIZE.slice)}
        background={tintGradient(tile.tint)}
        noCrossFade
        opaque
        fill
      />
    </FoldRail.Folded>
  );
}

interface OpenWordsProps {
  entry: SectionTitle;
  note: string | undefined;
}

function OpenWords({ entry, note }: Readonly<OpenWordsProps>) {
  const story = synopsisLead(entryMetadata(entry)?.overview, STORY);

  return (
    <>
      <FoldRail.Shade>
        <ArtScrim variant="deep" />
      </FoldRail.Shade>
      <FoldRail.Words style={s.words}>
        <TitleName entry={entry} variant="bannerTv" {...LOGO} />
        <Box style={s.under}>
          <EntryLine entry={entry} />
          {note ? (
            <Text variant="labelTv" color="white" lines={1} onArt>
              {note}
            </Text>
          ) : null}
          {story ? (
            <Text variant="captionTv" color="white/85" lines={2} onArt>
              {story}
            </Text>
          ) : null}
        </Box>
      </FoldRail.Words>
    </>
  );
}

interface ShelfTitleProps extends OpenWordsProps {
  index: number;
  /** Whether it is the open title or next to it, so its large picture is about to show. */
  near: boolean;
  tileOf: (entry: SectionTitle) => HomeTile;
  onOpen: (index: number) => void;
}

function ShelfTitle({ entry, note, index, near, tileOf, onOpen }: Readonly<ShelfTitleProps>) {
  const t = useT();
  const tile = tileOf(entry);

  return (
    <FoldRail.Item index={index}>
      <Focusable
        label={[tile.title, entryMetaLine(t, entry), note].filter(Boolean).join(', ')}
        onPress={tile.onPress}
        onLongPress={tile.onLongPress}
        onFocus={() => {
          onOpen(index);
          tile.onFocus();
        }}
        focusScale={1}
        style={s.fill}
      >
        <FoldRail.Frame>
          {near ? <OpenArt entry={entry} tile={tile} /> : null}
          <FoldedArt entry={entry} tile={tile} />
          {near ? <OpenWords entry={entry} note={note} /> : null}
        </FoldRail.Frame>
      </Focusable>
    </FoldRail.Item>
  );
}

/** A section as one open title with its facts, why it is there and its story, the others whole posters beside it. */
export function ShelfShape({ section, onHold }: Readonly<ShapeProps>) {
  const tileOf = useHomeTile(onHold);
  const [open, setOpen] = useState(0);
  const count = section.items.length;
  const page = Math.min(open, count - 1);

  return (
    <Box style={s.block}>
      <Text variant="subheadingTv" accessibilityRole="header" style={s.heading}>
        {section.title}
      </Text>
      <FocusRegion>
        <FoldRail.Root {...SIZE} count={count} page={page} onPageChange={setOpen} style={s.row}>
          {section.items.map((entry, index) => (
            <ShelfTitle
              // oxlint-disable-next-line react/no-array-index-key -- the index IS the identity here - it is the slot in the row.
              key={index}
              entry={entry}
              note={section.notes[entryId(entry)]}
              index={index}
              near={Math.abs(index - page) <= 1}
              tileOf={tileOf}
              onOpen={setOpen}
            />
          ))}
        </FoldRail.Root>
      </FocusRegion>
    </Box>
  );
}
