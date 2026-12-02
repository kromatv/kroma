import { BottomSheetModal } from '@gorhom/bottom-sheet';
import {
  Icon,
  type IconName,
  styles,
  Text,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { useRef } from 'react';
import { Pressable } from 'react-native';
import { RoundAction } from '#mobile/components/secondary-actions.component';
import { SheetBody, SheetTitle, sheetChrome } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { radius, spacing, type } from '#mobile/lib/theme';

/** One line of a title's More sheet. */
export interface MoreEntry {
  key: string;
  icon: IconName;
  label: string;
  onSelect(): void;
}

function applies(entry: MoreEntry | null): entry is MoreEntry {
  return entry !== null;
}

function EntryRow({ entry, onPress }: Readonly<{ entry: MoreEntry; onPress(): void }>) {
  const s = useStyles(sDefinition);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [s.row, pressed && s.pressed]}
    >
      <Icon name={entry.icon} size={22} thickness={1.8} />
      <Text lines={1} style={s.rowLabel}>
        {entry.label}
      </Text>
    </Pressable>
  );
}

/** The More round, and the sheet it opens on the title's other actions: one
 *  row per entry, in order, skipping the nulls. A row closes the sheet, then
 *  acts. */
export function MoreActions({
  title,
  entries,
}: Readonly<{ title: string; entries: readonly (MoreEntry | null)[] }>) {
  const scope = useStyleScope();
  useThemeVersion();
  const t = useT();
  const sheet = useRef<BottomSheetModal>(null);
  return (
    <>
      <RoundAction icon="dots" label={t('content.more')} onPress={() => sheet.current?.present()} />
      <BottomSheetModal ref={sheet} {...sheetChrome(scope)}>
        <SheetBody>
          <SheetTitle>{title}</SheetTitle>
          {entries.filter(applies).map((entry) => (
            <EntryRow
              key={entry.key}
              entry={entry}
              onPress={() => {
                sheet.current?.dismiss();
                entry.onSelect();
              }}
            />
          ))}
        </SheetBody>
      </BottomSheetModal>
    </>
  );
}

const sDefinition = styles({
  row: { row: true, align: 'center', gap: spacing.md, minH: 52, px: spacing.sm, radius: radius.md },
  pressed: { bg: 'surface3' },
  rowLabel: { ...type.body, flex: true },
});
