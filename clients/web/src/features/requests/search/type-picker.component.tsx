import { DiscoverType } from '@kromatv/client/discovery';
import { useT } from '@kromatv/ui';
import { Box, Select, styles } from '@kromatv/ui/kit';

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

const s = styles({ picker: { w: '100%', '@md': { w: 200 } } });

export function TypePicker({ type, onTypeChange }: Readonly<TypePickerProps>) {
  const t = useT();
  return (
    <Box style={s.picker}>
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
