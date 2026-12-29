import { Box, Icon, styles, Text } from '@kromatv/ui/kit';

const s = styles({ line: { row: true, align: 'center', gap: 10 } });

/** Why a title is offered, on one line. */
export function Reason({ note }: Readonly<{ note: string }>) {
  return (
    <Box style={s.line}>
      <Icon name="sparkles" size={26} color="accentText" />
      <Text variant="labelTv" lines={1}>
        {note}
      </Text>
    </Box>
  );
}
