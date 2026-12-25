import { useT } from '@kromatv/module-sdk';
import { Box, Button, Field, Row, Text } from '@kromatv/ui/kit';
import type { GrabTarget } from './grab-target';

const KINDS = [
  { kind: 'movie', labelKey: 'manual.kindMovie' },
  { kind: 'season', labelKey: 'manual.kindSeason' },
  { kind: 'episode', labelKey: 'manual.kindEpisode' },
] as const;

interface ManualShapeProps {
  target: GrabTarget;
  onChange: (patch: Partial<GrabTarget>) => void;
}

/** What a torrent is, said by hand: a film, a season or one episode, with the
 *  numbers that takes. */
export function ManualShape({ target, onChange }: Readonly<ManualShapeProps>) {
  const t = useT();
  return (
    <Box gap={10}>
      <Row gap={8} wrap align="center">
        <Text variant="meta" color="text/40">
          {t('manual.shapeLabel')}
        </Text>
        {KINDS.map(({ kind, labelKey }) => (
          <Button
            key={kind}
            variant="outline"
            size="sm"
            label={t(labelKey)}
            active={target.kind === kind}
            pressed={target.kind === kind}
            onPress={() => onChange({ kind })}
          />
        ))}
      </Row>
      {target.kind === 'movie' ? null : <Numbers target={target} onChange={onChange} />}
    </Box>
  );
}

function Numbers({ target, onChange }: Readonly<ManualShapeProps>) {
  const t = useT();
  return (
    <Row gap={12}>
      <NumberBox
        label={t('manual.season')}
        value={target.season}
        onValueChange={(season) => onChange({ season })}
      />
      {target.kind === 'episode' ? (
        <NumberBox
          label={t('manual.episode')}
          value={target.episode}
          onValueChange={(episode) => onChange({ episode })}
        />
      ) : null}
    </Row>
  );
}

interface NumberBoxProps {
  label: string;
  value: string;
  onValueChange: (next: string) => void;
}

function NumberBox({ label, value, onValueChange }: Readonly<NumberBoxProps>) {
  return (
    <Field.Root label={label} value={value} onValueChange={onValueChange} flex size="sm">
      <Field.Input placeholder="1" />
    </Field.Root>
  );
}
