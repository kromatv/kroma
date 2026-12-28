import { type ReactNode, useState } from 'react';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { Dialog } from '#ui/components/organisms/dialog';
import { createFocusEntry, FocusEntryProvider } from '#ui/lib/focus/focus-entry';
import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import { usePointerDriving } from '#ui/lib/input/input-source';
import { useTDefault } from '#ui/services/i18n';
import { MenuEntries, type MenuSurfaceProps } from './menu-entries.component';
import { useMenuLevels } from './menu-levels.hook';
import { menuItemVariants, ROW_GLYPH, useDialogRowSize } from './menu-row.component';

function LevelEntry({ children }: Readonly<{ children: ReactNode }>) {
  const [entry] = useState(createFocusEntry);
  return <FocusEntryProvider value={entry}>{children}</FocusEntryProvider>;
}

function BackRow({ onPress }: Readonly<{ onPress: () => void }>) {
  const t = useTDefault();
  const size = useDialogRowSize();
  return (
    <Focusable label={t('common.back')} onPress={onPress} sv={menuItemVariants} vars={{ size }}>
      {(focus) => (
        <>
          <Icon name="arrow-left" size={ROW_GLYPH[size]} color="text/80" />
          <Text variant="body" style={focus.slots.ink}>
            {t('common.back')}
          </Text>
        </>
      )}
    </Focusable>
  );
}

export function MenuSurfaceDialog(surface: Readonly<MenuSurfaceProps>) {
  const { open, onDismiss } = surface;
  const tv = useDialogRowSize() === 'tv';
  const pointerDriving = usePointerDriving();
  const { level, deep, visit, pop, rowAt } = useMenuLevels(surface, {
    presentation: 'dialog',
    dismiss: onDismiss,
  });
  const close = () => {
    if (pointerDriving()) {
      onDismiss('outside');
    } else if (deep) {
      pop();
    } else {
      onDismiss('back');
    }
  };
  return (
    <Dialog.Root open={open} title={level.label} width={tv ? 'md' : 'sm'} onClose={close}>
      <LevelEntry key={visit}>
        <FocusColumn>
          {deep ? <BackRow onPress={pop} /> : null}
          <MenuEntries entries={level.entries} rowAt={rowAt} />
        </FocusColumn>
      </LevelEntry>
    </Dialog.Root>
  );
}
