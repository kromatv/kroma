import {
  activeTheme,
  Box,
  color,
  Icon,
  lineBox,
  styles,
  Text,
  useStyleScope,
  useStyles,
  useThemeVersion,
  useTypeScale,
} from '@kromatv/ui/kit';

// Playback-language picker sheet: searches across ~200 languages in a
// virtualized list. Sized to a fixed screen share, not to content:
// @gorhom/bottom-sheet's dynamic sizing measures only the header, so the list
// would draw over the search field otherwise.

import {
  BottomSheetFlatList,
  type BottomSheetFlatListMethods,
  BottomSheetModal,
  BottomSheetTextInput,
} from '@gorhom/bottom-sheet';
import { LANG_OFF, langOptions, offeredLang } from '@kromatv/core';

import { type Ref, useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SheetTitle, sheetChrome } from '#mobile/components/ui';
import { useI18n, useT } from '#mobile/lib/i18n';
import { radius, spacing, type } from '#mobile/lib/theme';

// Must equal every row's actual rendered height: `getItemLayout` assumes a
// constant row height and scrolls to the wrong place otherwise.
const ROW_PADDING = 30;

const useRowHeight = () => ROW_PADDING + lineBox(type.body.lineHeight ?? 22, 1, useTypeScale());

const SNAP_POINTS = ['85%'];

export type LangPickerRef = BottomSheetModal;

interface LangPickerSheetProps {
  title: string;
  value?: string | null;
  offerOff?: boolean;
  onPick: (code: string | null) => void;
  ref?: Ref<BottomSheetModal>;
}

interface Row {
  value: string | null;
  label: string;
  code?: string;
  sentinel?: boolean;
  search: string;
}

export function LangPickerSheet({
  title,
  value,
  offerOff,
  onPick,
  ref,
}: Readonly<LangPickerSheetProps>) {
  const scope = useStyleScope();
  useThemeVersion();

  const s = useStyles(sDefinition);
  const rowHeight = useRowHeight();

  const t = useT();
  const { locale } = useI18n();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const list = useRef<BottomSheetFlatListMethods>(null);

  const rows = useMemo<Row[]>(() => {
    const languages = langOptions(t, locale).map(({ code, label }) => ({
      value: code as string | null,
      label,
      code,
      search: fold(`${label} ${code}`),
    }));
    const sentinel = (v: string | null, label: string): Row => ({
      value: v,
      label,
      sentinel: true,
      search: fold(label),
    });
    const head = [sentinel(null, t('account.noPreference'))];
    if (offerOff) {
      head.push(sentinel(LANG_OFF, t('player.subtitlesOff')));
    }
    return [...head, ...languages];
  }, [t, locale, offerOff]);

  // Matches the most specific stored value: `fr-CA` ticks "Français (Canada)",
  // not the base "Français": comparing on the base would lose the variant.
  const current = value && value !== LANG_OFF ? offeredLang(value) : null;
  const isActive = useCallback(
    (row: Row) => {
      if (row.value == null) {
        return !value;
      }
      if (row.value === LANG_OFF) {
        return value === LANG_OFF;
      }
      return row.value === current;
    },
    [value, current],
  );

  const shown = useMemo(() => {
    const q = fold(query.trim());
    if (!q) {
      return rows;
    }
    return rows.filter((row) => row.search.includes(q));
  }, [rows, query]);

  // Scrolls to the current choice on each present, not via
  // `initialScrollIndex` (read once at mount; the sheet stays mounted for the screen's life).
  const onChange = useCallback(
    (index: number) => {
      if (index < 0) {
        return;
      }
      const at = shown.findIndex(isActive);
      if (at > 0) {
        list.current?.scrollToIndex({ index: at, animated: false, viewPosition: 0.5 });
      }
    },
    [shown, isActive],
  );

  return (
    <BottomSheetModal
      ref={ref}
      {...sheetChrome(scope)}
      snapPoints={SNAP_POINTS}
      enableDynamicSizing={false}
      onChange={onChange}
      // `extend`, not `interactive`: the search field is at the top, so there
      // is nothing to lift above the keyboard.
      keyboardBehavior="extend"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      onDismiss={() => setQuery('')}
    >
      <Box style={s.header}>
        <SheetTitle>{title}</SheetTitle>
        <Box style={s.searchBox}>
          <Icon name="search" size={17} thickness={2} color="textDim" />
          <BottomSheetTextInput
            value={query}
            // Reset scroll on each keystroke, or a prior scroll offset can
            // land past the end of a newly filtered (shorter) list.
            onChangeText={(next) => {
              setQuery(next);
              list.current?.scrollToOffset({ offset: 0, animated: false });
            }}
            placeholder={t('account.langSearch')}
            placeholderTextColor={color('textDim', activeTheme(scope.theme))}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            style={s.searchInput}
          />
          {query ? (
            <Pressable
              onPress={() => {
                setQuery('');
                list.current?.scrollToOffset({ offset: 0, animated: false });
              }}
              accessibilityRole="button"
              accessibilityLabel={t('common.clear')}
              hitSlop={10}
            >
              <Icon name="x" size={16} thickness={2.4} color="textDim" />
            </Pressable>
          ) : null}
        </Box>
      </Box>

      <BottomSheetFlatList
        ref={list}
        // @gorhom only applies its own flex on Android (ScrollableContainer.android);
        // iOS needs it explicit or the list overflows the sheet.
        style={s.listBox}
        data={shown}
        keyExtractor={(row) => row.value ?? 'none'}
        getItemLayout={(_, index) => ({
          length: rowHeight,
          offset: rowHeight * index,
          index,
        })}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[s.list, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}
        renderItem={({ item, index }) => (
          <LangRow
            row={item}
            active={isActive(item)}
            ruled={Boolean(item.sentinel) && !shown[index + 1]?.sentinel}
            height={rowHeight}
            onPress={() => onPick(item.value)}
          />
        )}
        ListEmptyComponent={<Text style={s.empty}>{t('search.noResults')}</Text>}
      />
    </BottomSheetModal>
  );
}

function LangRow({
  row,
  active,
  ruled,
  height,
  onPress,
}: Readonly<{ row: Row; active: boolean; ruled: boolean; height: number; onPress(): void }>) {
  const s = useStyles(sDefinition);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [s.row, { height }, ruled && s.ruled, pressed && s.rowPressed]}
    >
      <Text lines={1} style={[s.rowLabel, active && s.rowLabelActive]}>
        {row.label}
      </Text>
      {active ? <Icon name="check" size={17} thickness={2.4} color="accentText" /> : null}
      {row.code && !active ? <Text style={s.rowCode}>{row.code.toUpperCase()}</Text> : null}
    </Pressable>
  );
}

// Combining-marks range, not `\p{Diacritic}`: not every Hermes build supports
// unicode property escapes.
function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

const sDefinition = styles({
  header: { px: spacing.md, pt: spacing.sm, pb: spacing.sm },
  searchBox: {
    row: true,
    align: 'center',
    gap: spacing.sm,
    h: 44,
    px: spacing.sm,
    bg: 'surface1',
    radius: radius.md,
    border: 'border',
  },
  searchInput: { ...type.body, flex: true, p: 0, color: 'text' },
  listBox: { flex: true },
  list: { px: spacing.sm },
  row: {
    row: true,
    between: true,
    align: 'center',
    gap: spacing.md,
    px: spacing.md,
    radius: radius.md,
  },
  // Border must be inset, not additive, or it breaks the fixed row height
  // getItemLayout relies on.
  ruled: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'border' },
  rowPressed: { bg: 'surface3' },
  rowLabel: { ...type.body, shrink: 1, color: 'text', fontWeight: '500' },
  rowLabelActive: { color: 'accentText', fontWeight: '800' },
  rowCode: { ...type.small, color: 'textDim', letterSpacing: 0.5 },
  empty: { ...type.caption, py: spacing.lg, textAlign: 'center' },
});
