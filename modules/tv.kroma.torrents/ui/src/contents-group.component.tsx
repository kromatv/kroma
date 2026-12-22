import type { TorrentFileView } from '@kromatv/module-acquisition/schemas';
import { type ModuleTranslate, useT } from '@kromatv/module-sdk';
import { Box, Icon, type IconName, Row, Text } from '@kromatv/ui/kit';
import { ContentsCheckbox } from './contents-checkbox.component';
import { ContentsFileRow } from './contents-file-row.component';
import {
  bytesOf,
  type ContentsGroup as Group,
  type ContentsGroupKind,
  type ContentsSelection,
  pickedOf,
} from './contents-files';
import { ContentsSize } from './contents-size.component';
import type { EpisodeInfo } from './schemas';

interface GroupFace {
  icon: IconName;
  heading: (group: Group, t: ModuleTranslate) => string;
}

const FACES: Record<ContentsGroupKind, GroupFace> = {
  season: {
    icon: 'stack',
    heading: ({ season, files }, t) =>
      t('contents.season', { season: season ?? 0, count: files.length }),
  },
  film: { icon: 'movie', heading: (_group, t) => t('contents.film') },
  extras: {
    icon: 'file-text',
    heading: ({ files }, t) => t('contents.extras', { count: files.length }),
  },
};

interface ContentsGroupProps {
  group: Group;
  selection?: ContentsSelection;
  episodes: ReadonlyMap<number, EpisodeInfo>;
  showHeading: boolean;
}

/** One group of a torrent's files under its heading. Extras are never offered
 *  for selection. */
export function ContentsGroup({
  group,
  selection,
  episodes,
  showHeading,
}: Readonly<ContentsGroupProps>) {
  const selectable = group.kind === 'extras' ? undefined : selection;
  const episodeOf = (file: TorrentFileView) =>
    file.episode === null ? undefined : episodes.get(file.episode);
  return (
    <Box gap={4}>
      {showHeading ? <GroupHeading group={group} selection={selectable} /> : null}
      <Box>
        {group.files.map((file) => (
          <ContentsFileRow
            key={file.index}
            file={file}
            episode={episodeOf(file)}
            showStill={episodes.size > 0 && file.episode !== null}
            selection={selectable}
          />
        ))}
      </Box>
    </Box>
  );
}

function GroupHeading({
  group,
  selection,
}: Readonly<{ group: Group; selection?: ContentsSelection }>) {
  const { files } = group;
  const face = FACES[group.kind];
  const heading = face.heading(group, useT());
  return (
    <Row between gap={10} align="center" px={6}>
      <Row gap={8} align="center" shrink={1} minW={0}>
        {selection ? (
          <ContentsCheckbox selection={selection} files={files} label={heading} />
        ) : null}
        <Icon name={face.icon} size={12} thickness={2} color="glyphDim" />
        <Text variant="overline" color="textDim" lines={1}>
          {heading}
        </Text>
      </Row>
      {files.length > 1 ? (
        <ContentsSize bytes={bytesOf(pickedOf(selection, files))} color="text/30" />
      ) : null}
    </Row>
  );
}
