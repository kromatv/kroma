import { Text, type TextProps } from '@kromatv/ui/kit';
import type { StyleProp, TextStyle } from 'react-native';

const SECTION: TextProps & { 'aria-level': number } = {
  accessibilityRole: 'header',
  'aria-level': 2,
};

interface ShapeHeadingProps extends Pick<TextProps, 'variant' | 'lines' | 'onArt' | 'color'> {
  style?: StyleProp<TextStyle>;
  children: string;
}

/** The heading of a section that sets its own words, one level under the page's title. */
export function ShapeHeading({ variant = 'h2', ...text }: Readonly<ShapeHeadingProps>) {
  return <Text {...SECTION} variant={variant} {...text} />;
}
