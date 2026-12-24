import { Box, styles, Text } from '@kromatv/ui/kit';

const s = styles({ noCaps: { textTransform: 'none' } });

const TONES = {
  quiet: { bg: 'white/8', ink: 'white/50' },
  accent: { bg: 'accent/20', ink: 'accent' },
} as const;

interface ChipProps {
  tone?: keyof typeof TONES;
  children: string;
}

export function Chip({ tone = 'quiet', children }: Readonly<ChipProps>) {
  const { bg, ink } = TONES[tone];
  return (
    <Box radius="pill" px={6} py={2} bg={bg}>
      <Text variant="overline" color={ink} style={s.noCaps}>
        {children}
      </Text>
    </Box>
  );
}
