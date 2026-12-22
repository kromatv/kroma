import {
  activeTheme,
  Box,
  color,
  Icon,
  styles,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { Pressable } from 'react-native';
import { SheetTextInput } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { radius, spacing, type } from '#mobile/lib/theme';

interface SheetSearchProps {
  value: string;
  placeholder: string;
  onSearch: (typed: string) => void;
}

/** The search field over a sheet's list, with a button that empties it. */
export function SheetSearch({ value, placeholder, onSearch }: Readonly<SheetSearchProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const hint = useHintColor();
  return (
    <Box style={s.box}>
      <Icon name="search" size={17} thickness={2} color="textDim" />
      <SheetTextInput
        value={value}
        onChangeText={onSearch}
        placeholder={placeholder}
        placeholderTextColor={hint}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        style={s.input}
      />
      {value ? (
        <Pressable
          onPress={() => onSearch('')}
          accessibilityRole="button"
          accessibilityLabel={t('common.clear')}
          hitSlop={10}
        >
          <Icon name="x" size={16} thickness={2.4} color="textDim" />
        </Pressable>
      ) : null}
    </Box>
  );
}

function useHintColor(): string {
  const scope = useStyleScope();
  useThemeVersion();
  return color('textDim', activeTheme(scope.theme));
}

const sDefinition = styles({
  box: {
    row: true,
    align: 'center',
    gap: spacing.sm,
    h: 44,
    px: spacing.sm,
    bg: 'surface1',
    radius: radius.md,
    border: 'border',
  },
  input: { ...type.body, flex: true, p: 0, color: 'text' },
});
