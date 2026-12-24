import type { ButtonProps } from '@expo/ui/swift-ui';
import type { IconName } from '@kromatv/ui/kit';

type SystemSymbol = NonNullable<ButtonProps['systemImage']>;

const SYMBOLS: Partial<Record<IconName, SystemSymbol>> = {
  checkbox: 'checkmark.circle',
  checks: 'checkmark.circle',
  dots: 'ellipsis',
  eye: 'eye',
  'mood-kid': 'face.smiling',
  plus: 'plus',
  power: 'power',
  refresh: 'arrow.clockwise',
  trash: 'trash',
};

/** The drawing iOS has of its own for a glyph of the kit, where it has one. */
export function systemSymbol(icon: IconName | undefined): SystemSymbol | undefined {
  return icon && SYMBOLS[icon];
}
