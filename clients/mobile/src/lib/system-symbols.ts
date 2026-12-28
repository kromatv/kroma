import type { ButtonProps } from '@expo/ui/swift-ui';
import type { IconName } from '@kromatv/ui/kit';

type SystemSymbol = NonNullable<ButtonProps['systemImage']>;

const SYMBOLS: Partial<Record<IconName, SystemSymbol>> = {
  archive: 'archivebox',
  checkbox: 'checkmark.circle',
  checks: 'checkmark.circle',
  dots: 'ellipsis',
  eye: 'eye',
  mail: 'envelope.badge',
  'mail-opened': 'envelope.open',
  'mood-kid': 'face.smiling',
  'player-pause-filled': 'pause.fill',
  'player-play-filled': 'play.fill',
  plus: 'plus',
  power: 'power',
  refresh: 'arrow.clockwise',
  restore: 'tray.and.arrow.down',
  trash: 'trash',
  x: 'xmark',
};

/** The drawing iOS has of its own for a glyph of the kit, where it has one. */
export function systemSymbol(icon: IconName | undefined): SystemSymbol | undefined {
  return icon && SYMBOLS[icon];
}
