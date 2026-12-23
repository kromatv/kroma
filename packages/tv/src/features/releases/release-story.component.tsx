import type { Release } from '@kromatv/client/releases';
import { formatDay } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Box, Text } from '@kromatv/ui/kit';
import { ReleasePane } from '#tv/features/releases/release-pane.component';
import { ReleaseRowList } from '#tv/features/releases/release-row-list.component';
import { releaseRows, releaseSummary } from '#tv/features/releases/release-rows';

interface ReleaseStoryProps {
  release: Release;
  picked: number;
  onPick: (row: number) => void;
}

/** One version: when it came out and what is in it on the left, and the picked
 * part of it on the right. */
export function ReleaseStory({ release, picked, onPick }: Readonly<ReleaseStoryProps>) {
  const rows = releaseRows(release);
  const row = rows[picked];
  return (
    <>
      <Box w={700}>
        <ReleaseHeading release={release} />
        <ReleaseRowList rows={rows} picked={picked} onPick={onPick} />
      </Box>
      {row ? <ReleasePane row={row} /> : null}
    </>
  );
}

function ReleaseHeading({ release }: Readonly<{ release: Release }>) {
  const t = useT();
  const date = formatDay(release.date, useLocale());
  const summary = releaseSummary(release, t);
  return (
    <>
      {date ? (
        <Text variant="overlineTv" color="accentText">
          {date}
        </Text>
      ) : null}
      <Text variant="bannerTv" mt={14}>
        {t('releases.version', { version: release.version })}
      </Text>
      {summary ? (
        <Text variant="labelTv" color="textMuted" mt={14}>
          {summary}
        </Text>
      ) : null}
    </>
  );
}
