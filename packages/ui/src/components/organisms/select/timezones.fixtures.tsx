import { Box } from '#ui/components/atoms/box';
import { Select } from './select.component';

const ZONES = [
  {
    region: 'North America',
    zones: [
      { value: 'est', label: 'Eastern Standard Time' },
      { value: 'cst', label: 'Central Standard Time' },
      { value: 'mst', label: 'Mountain Standard Time' },
      { value: 'pst', label: 'Pacific Standard Time' },
      { value: 'akst', label: 'Alaska Standard Time' },
      { value: 'hst', label: 'Hawaii Standard Time' },
    ],
  },
  {
    region: 'Europe & Africa',
    zones: [
      { value: 'gmt', label: 'Greenwich Mean Time' },
      { value: 'cet', label: 'Central European Time' },
      { value: 'eet', label: 'Eastern European Time' },
      { value: 'west', label: 'Western European Summer Time' },
      { value: 'cat', label: 'Central Africa Time' },
      { value: 'eat', label: 'East Africa Time' },
    ],
  },
  {
    region: 'Asia',
    zones: [
      { value: 'msk', label: 'Moscow Time' },
      { value: 'ist', label: 'India Standard Time' },
      { value: 'cst_china', label: 'China Standard Time' },
      { value: 'jst', label: 'Japan Standard Time' },
      { value: 'kst', label: 'Korea Standard Time' },
      { value: 'ist_indonesia', label: 'Indonesia Central Standard Time' },
    ],
  },
  {
    region: 'Australia & Pacific',
    zones: [
      { value: 'awst', label: 'Australian Western Standard Time' },
      { value: 'acst', label: 'Australian Central Standard Time' },
      { value: 'aest', label: 'Australian Eastern Standard Time' },
      { value: 'nzst', label: 'New Zealand Standard Time' },
      { value: 'fjt', label: 'Fiji Time' },
    ],
  },
  {
    region: 'South America',
    zones: [
      { value: 'art', label: 'Argentina Time' },
      { value: 'bot', label: 'Bolivia Time' },
      { value: 'brt', label: 'Brasilia Time' },
      { value: 'clt', label: 'Chile Standard Time' },
    ],
  },
];

/** Twenty-seven options in five groups, open, so the list scrolls. */
export function Timezones() {
  return (
    <Box w={256} h={380} self="center">
      <Select.Root
        label="Timezone"
        placeholder="Select a timezone"
        presentation="panel"
        defaultOpen
      >
        <Select.Trigger block />
        {ZONES.map((group) => (
          <Select.Group key={group.region}>
            <Select.GroupLabel>{group.region}</Select.GroupLabel>
            {group.zones.map((zone) => (
              <Select.Item key={zone.value} value={zone.value}>
                {zone.label}
              </Select.Item>
            ))}
          </Select.Group>
        ))}
      </Select.Root>
    </Box>
  );
}
