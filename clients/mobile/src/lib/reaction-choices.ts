import type { Reaction } from '@kromatv/client/playback';
import type { MessageKey } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';

/** One thing a viewer can say of a title, its glyph in a plain and a chosen
 *  form. */
export interface ReactionChoice {
  value: Reaction;
  label: MessageKey;
  icon: IconName;
  activeIcon: IconName;
}

/** What a viewer can say of a title, in the order every control offers it. */
export const REACTION_CHOICES: readonly ReactionChoice[] = [
  {
    value: 'not-for-me',
    label: 'content.notInterested',
    icon: 'thumb-down',
    activeIcon: 'thumb-down-filled',
  },
  {
    value: 'like',
    label: 'content.like',
    icon: 'thumb-up',
    activeIcon: 'thumb-up-filled',
  },
  {
    value: 'love',
    label: 'content.love',
    icon: 'heart',
    activeIcon: 'heart-filled',
  },
];
