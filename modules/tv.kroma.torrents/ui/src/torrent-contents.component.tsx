import type { TorrentAnalysis } from '@kromatv/module-acquisition/schemas';
import { useT } from '@kromatv/module-sdk';
import { Box, Row, ScrollArea, Text } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { ContentsCheckbox } from './contents-checkbox.component';
import {
  bytesOf,
  type ContentsSelection,
  contentsLayout,
  groupContents,
  pickedOf,
} from './contents-files';
import { ContentsGroup } from './contents-group.component';
import { ContentsSize } from './contents-size.component';
import { NO_EPISODES, type SeasonEpisodes } from './use-episode-names.hook';

interface TorrentContentsProps {
  analysis: TorrentAnalysis;
  selection?: ContentsSelection;
  episodes?: SeasonEpisodes;
}

export function TorrentContents({
  analysis,
  selection,
  episodes = NO_EPISODES,
}: Readonly<TorrentContentsProps>) {
  const groups = useMemo(() => groupContents(analysis.files), [analysis.files]);
  const { showHeadings, showTotal } = contentsLayout(groups);
  return (
    <Box gap={10}>
      {showTotal ? <TotalRow analysis={analysis} selection={selection} /> : null}
      <ScrollArea maxH={360}>
        <Box gap={12}>
          {groups.map((group) => (
            <ContentsGroup
              key={group.key}
              group={group}
              selection={selection}
              episodes={(group.season === episodes.season ? episodes : NO_EPISODES).byNumber}
              showHeading={showHeadings}
            />
          ))}
        </Box>
      </ScrollArea>
    </Box>
  );
}

function TotalRow({
  analysis,
  selection,
}: Readonly<{ analysis: TorrentAnalysis; selection?: ContentsSelection }>) {
  const t = useT();
  const videos = analysis.files.filter((file) => file.isVideo);
  const picked = pickedOf(selection, videos);
  return (
    <Row between gap={12} align="center" px={6}>
      <Row gap={8} align="center" shrink={1} minW={0}>
        {selection ? (
          <ContentsCheckbox selection={selection} files={videos} label={t('contents.selectAll')} />
        ) : null}
        <Text variant="meta" color="text/50">
          {selection
            ? t('contents.selected', { count: picked.length, total: videos.length })
            : t('contents.videos', { count: videos.length })}
        </Text>
      </Row>
      <ContentsSize bytes={bytesOf(selection ? picked : analysis.files)} color="text/35" />
    </Row>
  );
}
