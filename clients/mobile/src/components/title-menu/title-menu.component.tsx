import { useState } from 'react';
import { buzz } from '#mobile/components/hold-menu/buzz';
import { useShownSheet } from '#mobile/components/hold-menu/shown-sheet.hook';
import { ActionSheet, type MoreEntry } from '#mobile/components/more-actions.component';
import { RoundAction, RoundRow } from '#mobile/components/secondary-actions.component';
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
  const { name, lead, rating, marks, report } = useQuickActions(title);
  const sheet = useShownSheet();
  const pick = (run: () => void) => sheet.current?.dismiss(run);
  return (
    <ActionSheet
      ref={sheet}
      title={name}
      top={rating.length > 0 ? <RatingRow rating={rating} onPick={pick} /> : null}
      entries={[lead, ...marks, report].map(entryOf)}
      onDismiss={onClose}
    />
  );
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
