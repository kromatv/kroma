import type { ButtonProps } from '@expo/ui/swift-ui';
import type { IconName } from '@kromatv/ui/kit';

type SystemSymbol = NonNullable<ButtonProps['systemImage']>;

const SYMBOLS: Partial<Record<IconName, SystemSymbol>> = {
  archive: 'archivebox',
  bookmark: 'bookmark',
  'bookmark-off': 'bookmark.slash',
  checkbox: 'checkmark.circle',
  checks: 'checkmark.circle',
  'device-tv': 'tv',
  dots: 'ellipsis',
  eye: 'eye',
  'eye-off': 'eye.slash',
  flag: 'flag',
  heart: 'heart',
  'heart-filled': 'heart.fill',
  'info-circle': 'info.circle',
  mail: 'envelope.badge',
  'mail-opened': 'envelope.open',
  'mood-kid': 'face.smiling',
  'player-pause-filled': 'pause.fill',
  'player-play-filled': 'play.fill',
  plus: 'plus',
  power: 'power',
  refresh: 'arrow.clockwise',
  restore: 'tray.and.arrow.down',
  'thumb-down': 'hand.thumbsdown',
  'thumb-down-filled': 'hand.thumbsdown.fill',
  'thumb-up': 'hand.thumbsup',
  'thumb-up-filled': 'hand.thumbsup.fill',
  trash: 'trash',
  x: 'xmark',
};

/** The drawing iOS has of its own for a glyph of the kit, where it has one. */
export function systemSymbol(icon: IconName | undefined): SystemSymbol | undefined {
  return icon && SYMBOLS[icon];
}
