import { useT } from '@kromatv/module-sdk';
import { Box, Dropzone, type IconName, SegmentGroup } from '@kromatv/ui/kit';
import { useState } from 'react';
import { FailureNote } from './failure-note.component';
import { LinkDoor } from './manual-grab-link.component';
import { SearchPanel } from './manual-grab-search.component';
import { type ReleaseSource, sourceFromRelease } from './release-source';
import type { IndexerSearch } from './use-indexer-search.hook';
import { type TorrentFile, useTorrentFile } from './use-torrent-file.hook';

const MAX_TORRENT_BYTES = 1024 * 1024;

const DOORS = [
  { value: 'search', icon: 'search', labelKey: 'manual.sourceSearch' },
  { value: 'magnet', icon: 'magnet', labelKey: 'manual.sourceMagnet' },
  { value: 'file', icon: 'file-upload', labelKey: 'manual.sourceFile' },
] as const satisfies readonly { value: string; icon: IconName; labelKey: string }[];

type Door = (typeof DOORS)[number]['value'];

interface SourceStepProps {
  search: IndexerSearch;
  protocols: readonly string[];
  onPicked: (source: ReleaseSource) => void;
}

/** Step one of a manual add: where the release comes from. */
export function SourceStep({ search, protocols, onPicked }: Readonly<SourceStepProps>) {
  const [door, setDoor] = useState<Door>('search');
  const file = useTorrentFile(onPicked);
  return (
    <Box gap={14}>
      <DoorPicker door={door} onDoorChange={setDoor} />
      {door === 'search' ? (
        <SearchPanel search={search} onPick={(release) => onPicked(sourceFromRelease(release))} />
      ) : null}
      {door === 'magnet' ? <LinkDoor protocols={protocols} onPicked={onPicked} /> : null}
      {door === 'file' ? <FileDoor file={file} /> : null}
      <FailureNote text={file.refusal} />
      <FailureNote text={file.error} />
    </Box>
  );
}

function DoorPicker({
  door,
  onDoorChange,
}: Readonly<{ door: Door; onDoorChange: (next: Door) => void }>) {
  const t = useT();
  return (
    <SegmentGroup.Root
      value={door}
      onValueChange={onDoorChange}
      label={t('manual.sourceLabel')}
      stretch
    >
      {DOORS.map(({ value, icon, labelKey }) => (
        <SegmentGroup.Item key={value} value={value} icon={icon}>
          <SegmentGroup.Label>{t(labelKey)}</SegmentGroup.Label>
        </SegmentGroup.Item>
      ))}
    </SegmentGroup.Root>
  );
}

function FileDoor({ file }: Readonly<{ file: TorrentFile }>) {
  const t = useT();
  return (
    <Dropzone.Root
      label={t('manual.chooseFile')}
      accept=".torrent,application/x-bittorrent"
      maxSize={MAX_TORRENT_BYTES}
      loading={file.busy}
      onDrop={([dropped]) => file.take(dropped)}
      onReject={([turnedAway]) => file.refuse(turnedAway)}
    >
      <Dropzone.Icon />
      <Dropzone.Title>{t('manual.chooseFile')}</Dropzone.Title>
      <Dropzone.Description>{t('manual.fileHint')}</Dropzone.Description>
    </Dropzone.Root>
  );
}
