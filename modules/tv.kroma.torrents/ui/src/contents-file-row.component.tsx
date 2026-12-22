import type { TorrentFileView } from '@kromatv/module-acquisition/schemas';
import { useFormat } from '@kromatv/module-sdk';
import { Badge, Box, Icon, Img, Row, styles, Text, useStyles } from '@kromatv/ui/kit';
import { ContentsCheckbox } from './contents-checkbox.component';
import { type ContentsSelection, fileNameOf } from './contents-files';
import { ContentsSize } from './contents-size.component';
import type { EpisodeInfo } from './schemas';

const STILL_WIDTH = 64;
const STILL_HEIGHT = 36;

const sDefinition = styles({ tabular: { fontVariant: ['tabular-nums'] } });

const episodeTag = (episode: number) => `E${String(episode).padStart(2, '0')}`;

type EpisodeFace = Pick<EpisodeInfo, 'name' | 'airDate' | 'stillUrl'>;

const UNKNOWN: EpisodeFace = { name: null, airDate: null, stillUrl: null };

interface ContentsFileRowProps {
  file: TorrentFileView;
  episode?: EpisodeFace;
  showStill: boolean;
  selection?: ContentsSelection;
}

export function ContentsFileRow({
  file,
  episode = UNKNOWN,
  showStill,
  selection,
}: Readonly<ContentsFileRowProps>) {
  const { name, airDate, stillUrl } = episode;
  return (
    <Row gap={10} align="center" py={4} px={6} radius="sm" minW={0}>
      {selection ? (
        <ContentsCheckbox
          selection={selection}
          files={[file]}
          label={name ?? fileNameOf(file.path)}
        />
      ) : null}
      {showStill ? <Still url={stillUrl} /> : null}
      {file.episode === null ? null : <Badge tone="info">{episodeTag(file.episode)}</Badge>}
      <FileTitle file={file} name={name} />
      <Box shrink={0} align="flex-end">
        <ContentsSize bytes={file.sizeBytes} color="text/35" />
        {airDate ? <AirDate at={airDate} /> : null}
      </Box>
    </Row>
  );
}

function Still({ url }: Readonly<{ url: string | null }>) {
  return (
    <Box
      w={STILL_WIDTH}
      h={STILL_HEIGHT}
      shrink={0}
      center
      radius={4}
      overflow="hidden"
      bg="tint/5"
    >
      {url ? <Img src={url} fill /> : <Icon name="movie" size={14} color="glyphDim" />}
    </Box>
  );
}

function FileTitle({ file, name }: Readonly<{ file: TorrentFileView; name: string | null }>) {
  const fileName = fileNameOf(file.path);
  return (
    <Box flex minW={0}>
      <Text
        variant={name ? 'label' : 'meta'}
        color={file.isVideo ? 'text' : 'text/35'}
        lines={1}
        accessibilityLabel={file.path}
      >
        {name ?? fileName}
      </Text>
      {name ? (
        <Text variant="meta" color="text/25" lines={1}>
          {fileName}
        </Text>
      ) : null}
    </Box>
  );
}

function AirDate({ at }: Readonly<{ at: string }>) {
  const s = useStyles(sDefinition);
  const fmt = useFormat();
  return (
    <Text variant="meta" color="text/20" style={s.tabular}>
      {fmt.elapsed(at)}
    </Text>
  );
}
