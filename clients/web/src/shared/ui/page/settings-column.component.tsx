import { Box, type BoxProps } from '@kromatv/ui/kit';

const COLUMN = 920;

/** The column a page of settings or facts keeps to, so that its lines stay
 * short enough to read across. */
export function SettingsColumn(props: Readonly<Omit<BoxProps, 'w' | 'maxW' | 'self'>>) {
  return <Box w="100%" maxW={COLUMN} self="center" {...props} />;
}
