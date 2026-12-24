import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { useChromeText } from '#ui/components/organisms/player/hooks/use-chrome-text.hook';
import { scaler } from '#ui/components/organisms/player/lib/metrics';
import { styles, useStyles } from '#ui/core';

export interface SeekBarLabelsProps {
  elapsed: string;
  total: string;
  endsAt: string;
  chapterLabel?: string;
  /** Pressing the chapter's name opens the chapter list. Without it the name is text. */
  onChapters?: () => void;
  scale?: number;
}

export function SeekBarLabels({
  elapsed,
  total,
  endsAt,
  chapterLabel,
  onChapters,
  scale = 1,
}: Readonly<SeekBarLabelsProps>) {
  const s = useStyles(sDefinition);
  const time = useChromeText(scale)('time');
  const px = scaler(scale);

  return (
    <Box row align="baseline" between gap={px(12)} mb={px(13)}>
      <Text lines={1} style={[s.time, time, s.shrink]}>
        {elapsed}
        {chapterLabel ? (
          <Text style={[s.time, time, s.muted]} color="text/50" onPress={onChapters}>
            {onChapters ? ` · ${chapterLabel} ›` : ` · ${chapterLabel}`}
          </Text>
        ) : null}
      </Text>
      <Text lines={1} style={[s.time, time]} color="text/50">
        {total}
        {endsAt ? (
          <Text style={[s.time, time, s.muted]} color="text/38">{` · ${endsAt}`}</Text>
        ) : null}
      </Text>
    </Box>
  );
}

const sDefinition = styles({
  time: { font: 'ui', fontWeight: '600', color: 'text', fontVariant: ['tabular-nums'] },
  muted: { fontWeight: '500' },
  shrink: { shrink: 1 },
});
