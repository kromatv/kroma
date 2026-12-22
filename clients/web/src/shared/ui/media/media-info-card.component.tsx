import type { MediaFile } from '@kromatv/client/media';
import { useFormat, useT } from '@kromatv/ui';
import {
  activeTheme,
  Box,
  classes,
  color,
  DataField,
  Grid,
  Row,
  styles,
  Text,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { IconFileInfo } from '@tabler/icons-react';
import { Chip } from '#web/shared/ui/media/chip.component';
import { FileTracks } from '#web/shared/ui/media/file-tracks.component';

const sDefinition = styles({
  topRule: { borderTopWidth: 1, borderTopColor: 'white/6' },
  bottomRule: { borderBottomWidth: 1, borderBottomColor: 'white/6' },
  glyph: { mt: 2, flexShrink: 0 },
  path: { wordBreak: 'break-all' },
});

interface FileCardProps {
  file: MediaFile;
  /** The file's place among the title's own, from 1, where it has several. */
  number?: number;
}

/** One file of a title: its name and place on disk, its container, size and
 *  length, and the streams found in it. */
export function FileCard({ file, number }: Readonly<FileCardProps>) {
  return (
    <Box overflow="hidden" radius="xl" border="white/8" bg="white/2">
      <FileHeader file={file} number={number} />
      <FileFacts file={file} />
      <FileStreams file={file} />
    </Box>
  );
}

function FileGlyph() {
  const scope = useStyleScope();
  useThemeVersion();
  const s = useStyles(sDefinition);
  return (
    <IconFileInfo
      size={18}
      stroke={1.9}
      color={color('white/40', activeTheme(scope.theme))}
      className={classes(s.glyph)}
    />
  );
}

function FileHeader({ file, number }: Readonly<FileCardProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const name = file.relPath?.split('/').pop() ?? t('mediaInfo.unknownFile');
  return (
    <Box row align="flex-start" gap={12} px={16} py={12} style={s.bottomRule}>
      <FileGlyph />
      <Box minW={0} flex>
        <Row wrap gap={8}>
          <Text variant="label" lines={1}>
            {name}
          </Text>
          {number ? <Chip>{`#${number}`}</Chip> : null}
          {file.edition ? <Chip tone="accent">{file.edition}</Chip> : null}
        </Row>
        {file.relPath ? (
          <div className={classes(s.path)}>
            <Text variant="meta" font="mono" color="white/35" mt={2}>
              {file.relPath}
            </Text>
          </div>
        ) : null}
      </Box>
    </Box>
  );
}

function FileFacts({ file }: Readonly<{ file: MediaFile }>) {
  const t = useT();
  const fmt = useFormat();
  const facts = [
    { label: t('mediaInfo.container'), value: file.container.toUpperCase() },
    { label: t('mediaInfo.size'), value: file.size === null ? '-' : fmt.bytes(file.size) },
    {
      label: t('mediaInfo.duration'),
      value: file.durationMs === null ? '-' : fmt.duration(file.durationMs),
    },
  ];
  return (
    <Box px={16} py={14}>
      <Grid columns={3} gap={20} rowGap={10}>
        {facts.map(({ label, value }) => (
          <DataField.Root key={label} size="sm">
            <DataField.Label>{label}</DataField.Label>
            <DataField.Value lines={1}>{value}</DataField.Value>
          </DataField.Root>
        ))}
      </Grid>
    </Box>
  );
}

function FileStreams({ file }: Readonly<{ file: MediaFile }>) {
  if (file.unreadable) {
    return <Unreadable reason={file.unreadable} />;
  }
  return file.probed ? <FileTracks file={file} /> : <Unprobed />;
}

function Unprobed() {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Box px={16} py={12} style={s.topRule}>
      <Text variant="meta" color="accent/80">
        {t('mediaInfo.unprobed')}
      </Text>
    </Box>
  );
}

function Unreadable({ reason }: Readonly<{ reason: string }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Box px={16} py={12} gap={4} style={s.topRule}>
      <Text variant="meta" color="danger">
        {t('mediaInfo.unreadable')}
      </Text>
      <Text variant="meta" font="mono" color="white/55">
        {reason}
      </Text>
    </Box>
  );
}
