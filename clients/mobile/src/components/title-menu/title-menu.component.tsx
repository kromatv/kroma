import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { ActionSheet, type MoreEntry } from '#mobile/components/more-actions.component';
import { RoundAction, RoundRow } from '#mobile/components/secondary-actions.component';
import type { SheetHandle } from '#mobile/components/ui';
import { type MenuTitle, type QuickAction, useQuickActions } from './quick-actions.hook';
import type { PhoneTitleMenuProps } from './title-menu-props';

const entryOf = (action: QuickAction): MoreEntry => ({
  key: action.id,
  icon: action.icon,
  label: action.label,
  onSelect: action.run,
});

function RatingRow({
  rating,
  onPick,
}: Readonly<{ rating: readonly QuickAction[]; onPick: (run: () => void) => void }>) {
  return (
    <RoundRow>
      {rating.map((action) => (
        <RoundAction
          key={action.id}
          icon={action.icon}
          label={action.label}
          on={action.on}
          onPress={() => onPick(action.run)}
        />
      ))}
    </RoundRow>
  );
}

function QuickSheet({ title, onClose }: Readonly<{ title: MenuTitle; onClose: () => void }>) {
  const actions = useQuickActions(title);
  const sheet = useRef<SheetHandle>(null);
  useEffect(() => {
    sheet.current?.present();
  }, []);
  const close = (then: () => void) => sheet.current?.dismiss(then);
  const rating =
    actions.rating.length > 0 ? <RatingRow rating={actions.rating} onPick={close} /> : null;
  return (
    <ActionSheet
      ref={sheet}
      title={actions.name}
      top={rating}
      entries={[actions.lead, ...actions.marks, actions.report].map(entryOf)}
      onDismiss={onClose}
    />
  );
}

function buzz(): void {
  Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Long_Press).catch(() => undefined);
}

/** A tile whose long press buzzes and opens a sheet of its title's quick
 *  actions, where the system has no context menu of its own. */
export function TitleMenu({ title, children }: Readonly<PhoneTitleMenuProps>) {
  const [held, setHeld] = useState(false);
  return (
    <>
      {children({
        onLongPress: () => {
          buzz();
          setHeld(true);
        },
      })}
      {held ? <QuickSheet title={title} onClose={() => setHeld(false)} /> : null}
    </>
  );
}
