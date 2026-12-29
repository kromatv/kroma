import {
  entryBackdrop,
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

interface ShelfTitleProps {
  entry: SectionTitle;
  tile: HomeTile;
  /** Whether it is the open title or next to it, so its large picture is about to show. */
  near: boolean;
  onFocus: () => void;
}

function OpenArt({ entry, tile }: Readonly<Pick<ShelfTitleProps, 'entry' | 'tile'>>) {
  const client = useClient();

  return (
    <FoldRail.Picture>
      <Img
        src={entryBackdrop(client, entry, PICTURE_W)}
        background={tintGradient(tile.tint)}
        position="50% 26%"
        opaque
        fill
      />
    </FoldRail.Picture>
  );
}

function OpenWords({ entry }: Readonly<{ entry: SectionTitle }>) {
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

function ShelfTitle({ entry, tile, near, onFocus }: Readonly<ShelfTitleProps>) {
  const t = useT();
  const client = useClient();

  return (
    <Focusable
      label={[tile.title, entryMetaLine(t, entry)].filter(Boolean).join(', ')}
      onPress={tile.onPress}
      onLongPress={tile.onLongPress}
      onFocus={() => {
        onFocus();
        tile.onFocus();
      }}
      focusScale={1}
      style={s.fill}
    >
      <FoldRail.Frame>
        {near ? <OpenArt entry={entry} tile={tile} /> : null}
        <FoldRail.Folded>
          <Img
            src={entryPoster(client, entry, SIZE.slice)}
            background={tintGradient(tile.tint)}
            opaque
            fill
          />
        </FoldRail.Folded>
        {near ? <OpenWords entry={entry} /> : null}
      </FoldRail.Frame>
    </Focusable>
  );
}

/** The viewer's list as one open title with its facts and story, the others whole posters beside it. */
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
            // oxlint-disable-next-line react/no-array-index-key -- the index IS the identity here - it is the slot in the row.
            <FoldRail.Item key={index} index={index}>
              <ShelfTitle
                entry={entry}
                tile={tileOf(entry)}
                near={Math.abs(index - page) <= 1}
                onFocus={() => setOpen(index)}
              />
            </FoldRail.Item>
          ))}
        </FoldRail.Root>
      </FocusRegion>
    </Box>
  );
}
