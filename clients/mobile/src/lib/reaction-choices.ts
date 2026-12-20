import type { ButtonProps } from '@expo/ui/swift-ui';
import type { Reaction } from '@kromatv/client/playback';
import type { MessageKey } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';

type Symbol = NonNullable<ButtonProps['systemImage']>;

/** One thing a viewer can say of a title, with its glyph in the app and in the
 *  system's menus, each in a plain and a chosen form. */
export interface ReactionChoice {
  value: Reaction;
  label: MessageKey;
  icon: IconName;
  activeIcon: IconName;
  symbol: Symbol;
  activeSymbol: Symbol;
}

/** What a viewer can say of a title, in the order every control offers it. */
export const REACTION_CHOICES: readonly ReactionChoice[] = [
  {
    value: 'not-for-me',
    label: 'content.notInterested',
    icon: 'thumb-down',
    activeIcon: 'thumb-down-filled',
    symbol: 'hand.thumbsdown',
    activeSymbol: 'hand.thumbsdown.fill',
  },
  {
    value: 'like',
    label: 'content.like',
    icon: 'thumb-up',
    activeIcon: 'thumb-up-filled',
    symbol: 'hand.thumbsup',
    activeSymbol: 'hand.thumbsup.fill',
  },
  {
    value: 'love',
    label: 'content.love',
    icon: 'heart',
    activeIcon: 'heart-filled',
    symbol: 'heart',
    activeSymbol: 'heart.fill',
  },
];
