import { useT } from '@kromatv/module-sdk';
import { Box, Button, Field, SegmentGroup } from '@kromatv/ui/kit';
import { useState } from 'react';
import { protocolLabel, TORRENT } from './protocol';
import { type ReleaseSource, sourceFromLink } from './release-source';

interface LinkDoorProps {
  protocols: readonly string[];
  onPicked: (source: ReleaseSource) => void;
}

/** A pasted magnet or download link, in one of the `protocols` the clients
 *  take. */
export function LinkDoor({ protocols, onPicked }: Readonly<LinkDoorProps>) {
  const t = useT();
  const [link, setLink] = useState('');
  const [picked, setPicked] = useState(TORRENT);
  const protocol = protocols.includes(picked) ? picked : (protocols[0] ?? TORRENT);
  return (
    <Box gap={10}>
      {protocols.length > 1 ? (
        <ProtocolPicker protocols={protocols} value={protocol} onValueChange={setPicked} />
      ) : null}
      <LinkField protocol={protocol} value={link} onValueChange={setLink} />
      <Button
        variant="primary"
        icon="arrow-right"
        label={t('manual.next')}
        disabled={!link.trim()}
        onPress={() => onPicked(sourceFromLink(link, protocol))}
      />
    </Box>
  );
}

interface ProtocolPickerProps {
  protocols: readonly string[];
  value: string;
  onValueChange: (next: string) => void;
}

function ProtocolPicker({ protocols, value, onValueChange }: Readonly<ProtocolPickerProps>) {
  const t = useT();
  return (
    <SegmentGroup.Root
      value={value}
      onValueChange={onValueChange}
      label={t('manual.protocol')}
      size="sm"
    >
      {protocols.map((one) => (
        <SegmentGroup.Item key={one} value={one}>
          <SegmentGroup.Label>{protocolLabel(t, one)}</SegmentGroup.Label>
        </SegmentGroup.Item>
      ))}
    </SegmentGroup.Root>
  );
}

const MAGNET_COPY = {
  label: 'manual.magnet',
  hint: 'manual.magnetHint',
  placeholder: 'magnet:?xt=urn:btih:...',
} as const;

const LINK_COPY = {
  label: 'manual.link',
  hint: 'manual.linkHint',
  placeholder: 'https://...',
} as const;

interface LinkFieldProps {
  protocol: string;
  value: string;
  onValueChange: (next: string) => void;
}

function LinkField({ protocol, value, onValueChange }: Readonly<LinkFieldProps>) {
  const t = useT();
  const copy = protocol === TORRENT ? MAGNET_COPY : LINK_COPY;
  return (
    <Field.Root label={t(copy.label)} value={value} onValueChange={onValueChange}>
      <Field.Input placeholder={copy.placeholder} />
      <Field.Hint>{t(copy.hint)}</Field.Hint>
    </Field.Root>
  );
}
