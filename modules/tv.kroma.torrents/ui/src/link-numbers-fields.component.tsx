import { useT } from '@kromatv/module-sdk';
import { Box, Field, NumberField, Row, Text } from '@kromatv/ui/kit';
import type { LinkNumbers } from './link-body';

const NUMBER_WIDTH = 132;

interface LinkNumbersFieldsProps {
  kind: string;
  numbers: LinkNumbers;
  onChange: (patch: Partial<LinkNumbers>) => void;
}

/** Which season, and for an episode which one, a download is filed under. */
export function LinkNumbersFields({ kind, numbers, onChange }: Readonly<LinkNumbersFieldsProps>) {
  const t = useT();
  return (
    <Box gap={6}>
      <Row gap={10}>
        <NumberBox
          label={t('downloads.season')}
          value={numbers.season}
          onValueChange={(season) => onChange({ season })}
        />
        {kind === 'episode' ? (
          <NumberBox
            label={t('downloads.episode')}
            value={numbers.episode}
            onValueChange={(episode) => onChange({ episode })}
          />
        ) : null}
      </Row>
      <Text variant="meta" color="text/35">
        {t('downloads.linkNumbersHint')}
      </Text>
    </Box>
  );
}

interface NumberBoxProps {
  label: string;
  value: number;
  onValueChange: (next: number) => void;
}

function NumberBox({ label, value, onValueChange }: Readonly<NumberBoxProps>) {
  return (
    <Field.Root label={label} w={NUMBER_WIDTH}>
      <NumberField value={value} onValueChange={onValueChange} label={label} min={0} />
    </Field.Root>
  );
}
