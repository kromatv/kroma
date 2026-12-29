import { entryBackdrop, entryPoster, posterColors, synopsisLead } from '@kromatv/core';
import { Box, colors, Img, Peek, shade, styles, Text, tintGradient, Veil } from '@kromatv/ui/kit';
import { EntryClip } from '#tv/features/catalog/entry-clip.component';
import { heldEntry, heldFacts, isEpisode } from '#tv/features/catalog/held-title';
import { EntryLine } from '#tv/features/catalog/home/shapes/entry-line.component';
import { TitleName } from '#tv/features/catalog/home/shapes/title-name.component';
import { TitlePeekActions } from '#tv/features/catalog/title-peek-actions.component';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';
import { useClient } from '#tv/shared/navigation/router';
import { SCREEN_PAD, STAGE_W } from '#tv/shared/stage';
import { WatchedProgress } from '#tv/shared/ui/watched-progress.component';

const POSTER_W = 380;
const STILL_W = 600;
const STORY = 150;
const LOGO = { width: 600, height: 150 } as const;

const VEIL = [
  `linear-gradient(90deg, ${colors.bg} 8%, ${shade(0.82)} 38%, transparent 82%)`,
  `linear-gradient(0deg, ${colors.bg} 0%, transparent 46%)`,
].join(', ');

const s = styles({
  stage: { fill: true, row: true, align: 'center', gap: 72, px: SCREEN_PAD + 56 },
  picture: { radius: 'xl', overflow: 'hidden', w: '100%' },
  poster: { aspect: 2 / 3 },
  still: { aspect: 16 / 9 },
  bar: { absolute: true, start: 0, end: 0, bottom: 0 },
  words: { w: 760 },
  under: { gap: 14, mt: 22 },
  actions: { w: 620, mt: 34 },
});

function PeekArt({ title }: Readonly<{ title: HeldTitle }>) {
  const client = useClient();
  const entry = heldEntry(title);
  const wide = isEpisode(title);
  const width = wide ? STILL_W : POSTER_W;
  const src = wide ? entryBackdrop(client, entry, width) : entryPoster(client, entry, width);

  return (
    <Peek.Picture width={width}>
      <Box style={[s.picture, wide ? s.still : s.poster]}>
        <Img
          src={src}
          background={tintGradient(posterColors(title.item.id))}
          duration={0}
          fill
          noCrossFade
        />
        {title.kind === 'resume' ? (
          <Box style={s.bar}>
            <WatchedProgress share={title.progress} thickness={8} rounded={false} />
          </Box>
        ) : null}
      </Box>
    </Peek.Picture>
  );
}

function PeekWords({ title }: Readonly<{ title: HeldTitle }>) {
  const entry = heldEntry(title);
  const story = synopsisLead(title.item.metadata?.overview, STORY);

  return (
    <>
      <Peek.Rise>
        <TitleName entry={entry} variant="heroTv" {...LOGO} />
      </Peek.Rise>
      <Peek.Rise turn={1} style={s.under}>
        {isEpisode(title) ? (
          <Text variant="labelTv" color="text/82" lines={1}>
            {heldFacts(title)}
          </Text>
        ) : (
          <EntryLine entry={entry} />
        )}
        {story ? (
          <Text variant="bodyTv" color="text/82" lines={2}>
            {story}
          </Text>
        ) : null}
      </Peek.Rise>
    </>
  );
}

interface TitlePeekProps {
  title: HeldTitle;
  open: boolean;
  onClose: () => void;
}

function PeekGround({ title, open }: Readonly<Omit<TitlePeekProps, 'onClose'>>) {
  const client = useClient();
  const entry = heldEntry(title);
  return (
    <Peek.Ground>
      <Img
        src={entryBackdrop(client, entry, STAGE_W)}
        background={tintGradient(posterColors(title.item.id))}
        position="50% 22%"
        fill
        layered
        opaque
      />
      <Veil ramp={VEIL} />
      <EntryClip entry={entry} watched={open}>
        <Veil ramp={VEIL} />
      </EntryClip>
    </Peek.Ground>
  );
}

/** A title over the whole screen: its picture out of the row it was held in, and what can be done
 * with it. */
export function TitlePeek({ title, open, onClose }: Readonly<TitlePeekProps>) {
  return (
    <Peek.Root open={open} onClose={onClose} title={title.item.title}>
      <PeekGround title={title} open={open} />
      <Box style={s.stage}>
        <PeekArt title={title} />
        <Box style={s.words}>
          <PeekWords title={title} />
          <Peek.Rise turn={2} style={s.actions}>
            <TitlePeekActions title={title} onClose={onClose} />
          </Peek.Rise>
        </Box>
      </Box>
    </Peek.Root>
  );
}
