import { DiscoverType } from '@kromatv/client/discovery';
import { useT } from '@kromatv/ui';
import { Box, Select } from '@kromatv/ui/kit';

const TYPES = [
  { value: 'all', label: 'discover.typeAll' },
  { value: 'movie', label: 'discover.movies' },
  { value: 'tv', label: 'discover.shows' },
] as const;

const PickedType = DiscoverType.catch('all');

interface TypePickerProps {
  type: DiscoverType;
  onTypeChange: (type: DiscoverType) => void;
}

export function TypePicker({ type, onTypeChange }: Readonly<TypePickerProps>) {
  const t = useT();
  return (
    <Box w={{ base: '100%', md: 200 }}>
      <Select.Root
        label={t('discover.typeLabel')}
        value={type}
        onValueChange={(next) => onTypeChange(PickedType.parse(next))}
      >
        <Select.Trigger block size="md" />
        {TYPES.map(({ value, label }) => (
          <Select.Item key={value} value={value} label={t(label)} />
        ))}
      </Select.Root>
    </Box>
  );
}
