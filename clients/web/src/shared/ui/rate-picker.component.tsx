import { Reaction } from '@kromatv/client/playback';
import { useT } from '@kromatv/ui';
import { ReactionPicker } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

export interface RatePickerProps {
  value: Reaction | null;
  onChange: (next: Reaction | null) => void;
  children: ReactNode;
}

/** What the viewer says of a title (not for me, like, love), opened from the
 *  `<ReactionPicker.Trigger>` it is given as children. */
export function RatePicker({ value, onChange, children }: Readonly<RatePickerProps>) {
  const t = useT();
  return (
    <ReactionPicker.Root
      label={t('content.rate')}
      value={value}
      onValueChange={(next) => onChange(Reaction.nullable().parse(next))}
    >
      {children}
      <ReactionPicker.Item
        value="not-for-me"
        icon="thumb-down"
        activeIcon="thumb-down-filled"
        label={t('content.notInterested')}
      />
      <ReactionPicker.Item
        value="like"
        icon="thumb-up"
        activeIcon="thumb-up-filled"
        label={t('content.like')}
      />
      <ReactionPicker.Item
        value="love"
        icon="heart"
        activeIcon="heart-filled"
        label={t('content.love')}
      />
    </ReactionPicker.Root>
  );
}
