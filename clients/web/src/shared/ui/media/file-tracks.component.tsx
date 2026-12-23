import type { MediaFile } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Box, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { Chip } from '#web/shared/ui/media/chip.component';
import {
  audioLine,
  audioTracksIn,
  subtitleLine,
  subtitleTracksIn,
  videoLine,
} from '#web/shared/ui/media/file-lines';

const sDefinition = styles({
  rule: { borderBottomWidth: 1, borderBottomColor: 'white/6' },
});

interface SectionProps {
  label: string;
  empty?: string;
  last?: boolean;
  children: ReactNode[];
}

function Section({ label, empty = '-', last = false, children }: Readonly<SectionProps>) {
  const s = useStyles(sDefinition);
  return (
    <Box px={16} py={12} style={last ? undefined : s.rule}>
      <Text variant="overline" color="white/35" mb={6}>
        {label}
      </Text>
      <Box gap={4}>
        {children.length > 0 ? (
          children
        ) : (
          <Text variant="meta" color="white/35">
            {empty}
          </Text>
        )}
      </Box>
    </Box>
  );
}

function Track({ line, badge }: Readonly<{ line: string; badge?: string }>) {
  return (
    <Box row wrap align="center" gapX={8} gapY={4}>
      {badge ? <Chip tone="accent">{badge}</Chip> : null}
      <Text variant="meta" color="white/75">
        {line}
      </Text>
    </Box>
  );
}

/** What was found inside a file: its picture, its audio tracks and its subtitles. */
export function FileTracks({ file }: Readonly<{ file: MediaFile }>) {
  const t = useT();
  return (
    <>
      <Section label={t('mediaInfo.video')}>
        {file.video ? [<Track key="video" line={videoLine(t, file.video)} />] : []}
      </Section>
      <Section label={t('mediaInfo.audio')}>
        {audioTracksIn(file).map((track) => (
          <Track
            key={`audio-${track.index}`}
            line={audioLine(t, track)}
            badge={track.default ? t('mediaInfo.default') : undefined}
          />
        ))}
      </Section>
      <Section label={t('mediaInfo.subtitles')} empty={t('mediaInfo.noSubs')} last>
        {subtitleTracksIn(file).map((track) => (
          <Track
            key={`sub-${track.index}`}
            line={subtitleLine(t, track)}
            badge={track.forced ? t('player.subForced') : undefined}
          />
        ))}
      </Section>
    </>
  );
}
