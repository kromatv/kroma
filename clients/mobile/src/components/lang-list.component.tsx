import type { BottomSheetFlatListMethods } from '@gorhom/bottom-sheet';
import { LANG_OFF } from '@kromatv/core';
import { Icon, lineBox, styles, Text, useStyles, useTypeScale } from '@kromatv/ui/kit';
import type { Ref } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SheetFlatList } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { radius, spacing, type } from '#mobile/lib/theme';
import { isChosen, type LangChoice } from './lang-choices';

const ROW_PADDING = 30;

const useRowHeight = () => ROW_PADDING + lineBox(type.body.lineHeight ?? 22, 1, useTypeScale());

interface LangListProps {
  ref: Ref<BottomSheetFlatListMethods>;
  choices: readonly LangChoice[];
  stored: string | null | undefined;
  onPick: (value: string | null) => void;
}

/** The languages of a sheet, the stored one ticked, on rows of one height so
 *  the list can scroll straight to any of them. */
export function LangList({ ref, choices, stored, onPick }: Readonly<LangListProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const insets = useSafeAreaInsets();
  const length = useRowHeight();
  return (
    <SheetFlatList
      ref={ref}
      style={s.box}
      data={choices}
      keyExtractor={({ value }) => value ?? 'none'}
      getItemLayout={(_, index) => ({ length, offset: length * index, index })}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={[s.list, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}
      renderItem={({ item, index }) => (
        <LangRow
          choice={item}
          active={isChosen(item, stored)}
          ruled={!item.code && choices[index + 1]?.value !== LANG_OFF}
          height={length}
          onPress={() => onPick(item.value)}
        />
      )}
      ListEmptyComponent={<Text style={s.empty}>{t('search.noResults')}</Text>}
    />
  );
}

interface LangRowProps {
  choice: LangChoice;
  active: boolean;
  ruled: boolean;
  height: number;
  onPress: () => void;
}

function LangRow({ choice, active, ruled, height, onPress }: Readonly<LangRowProps>) {
  const s = useStyles(sDefinition);
  const code = choice.code ? <Text style={s.code}>{choice.code.toUpperCase()}</Text> : null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [s.row, { height }, ruled && s.ruled, pressed && s.rowPressed]}
    >
      <Text lines={1} style={[s.label, active && s.labelActive]}>
        {choice.label}
      </Text>
      {active ? <Icon name="check" size={17} thickness={2.4} color="accentText" /> : code}
    </Pressable>
  );
}

const sDefinition = styles({
  // @gorhom applies its own flex on Android only; on iOS the list overflows the sheet without it.
  box: { flex: true },
  list: { px: spacing.sm },
  row: {
    row: true,
    between: true,
    align: 'center',
    gap: spacing.md,
    px: spacing.md,
    radius: radius.md,
  },
  ruled: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'border' },
  rowPressed: { bg: 'surface3' },
  label: { ...type.body, shrink: 1, color: 'text', fontWeight: '500' },
  labelActive: { color: 'accentText', fontWeight: '800' },
  code: { ...type.small, color: 'textDim', letterSpacing: 0.5 },
  empty: { ...type.caption, py: spacing.lg, textAlign: 'center' },
});
