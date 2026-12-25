import { Box } from '../src/components/atoms/box';
import { Text } from '../src/components/atoms/text';
import { styles } from '#ui/core';
import type { ThemeRuntime } from '../src/core/theme';
import { useThemeControls } from '../src/core/use-theme.hook';

const s = styles({ tile: { bg: 'accent', px: 8, '@lg': { px: 32 } } });
/** Exercise the shipped compiler's caches with unchanged props across root updates. */
export function CompiledStyleRoot({ expose }: Readonly<{ expose: (root: ThemeRuntime) => void }>) {
  expose(useThemeControls());
  return (
    <Box testID="declaration" style={s.tile}>
      <Box testID="shorthand" bg="accent" radius="lg">
        <Text testID="type" color="accent">
          Scoped
        </Text>
      </Box>
    </Box>
  );
}
