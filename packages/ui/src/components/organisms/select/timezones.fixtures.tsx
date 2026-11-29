import { Box } from '#ui/components/atoms/box';
import { Select } from './select.component';

const ZONES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'North America': {
    est: 'Eastern Standard Time',
    cst: 'Central Standard Time',
    mst: 'Mountain Standard Time',
    pst: 'Pacific Standard Time',
    akst: 'Alaska Standard Time',
    hst: 'Hawaii Standard Time',
  },
  'Europe & Africa': {
    gmt: 'Greenwich Mean Time',
    cet: 'Central European Time',
    eet: 'Eastern European Time',
    west: 'Western European Summer Time',
    cat: 'Central Africa Time',
    eat: 'East Africa Time',
  },
  Asia: {
    msk: 'Moscow Time',
    ist: 'India Standard Time',
    cst_china: 'China Standard Time',
    jst: 'Japan Standard Time',
    kst: 'Korea Standard Time',
    ist_indonesia: 'Indonesia Central Standard Time',
  },
  'Australia & Pacific': {
    awst: 'Australian Western Standard Time',
    acst: 'Australian Central Standard Time',
    aest: 'Australian Eastern Standard Time',
    nzst: 'New Zealand Standard Time',
    fjt: 'Fiji Time',
  },
  'South America': {
    art: 'Argentina Time',
    bot: 'Bolivia Time',
    brt: 'Brasilia Time',
    clt: 'Chile Standard Time',
  },
};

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
        {Object.entries(ZONES).map(([region, zones]) => (
          <Select.Group key={region}>
            <Select.GroupLabel>{region}</Select.GroupLabel>
            {Object.entries(zones).map(([value, label]) => (
              <Select.Item key={value} value={value}>
                {label}
              </Select.Item>
            ))}
          </Select.Group>
        ))}
      </Select.Root>
    </Box>
  );
}
