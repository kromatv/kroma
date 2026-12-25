import type { ReactElement } from 'react';
import { Platform, type StyleProp, StyleSheet, type TextStyle } from 'react-native';
import type { HostPlace } from './host-place.hook';
import { NativeText } from '#ui/lib/host/native-host';
import { isWords, type Words } from './words';

const PASS = new Set(['accessibilityLanguage', 'children', 'testID']);

// The style keys React Native's Text turns into the platform's own.
const TRANSLATED = ['userSelect', 'verticalAlign'] as const;

type StaticRest = { children?: Words | null; testID?: string };

/** Whether a string can skip React Native's Text: words alone, nothing beside
 *  them to translate, and no Text around it. */
export function isStaticText(
  rest: Readonly<Record<string, unknown>>,
  { insideText }: HostPlace,
  stated?: Readonly<TextStyle>,
): rest is StaticRest {
  if (insideText || (stated && TRANSLATED.some((key) => stated[key] !== undefined))) {
    return false;
  }
  for (const key in rest) {
    if (!PASS.has(key)) {
      return false;
    }
  }
  return isWords(rest.children);
}

export interface StaticTextProps extends StaticRest {
  style?: StyleProp<TextStyle>;
  lines?: number;
  /** How far the system's text size may grow it. */
  growth?: number;
}

const s = StyleSheet.create({ clip: { overflow: 'hidden' } });

const READ_ALOUD = Platform.OS === 'ios';

/** The platform's text a string is, returned by a component as its own element. */
export function staticText(
  { lines, growth, style, ...rest }: Readonly<StaticTextProps>,
  _place: HostPlace,
): ReactElement {
  return (
    <NativeText
      accessible={READ_ALOUD}
      allowFontScaling
      ellipsizeMode="tail"
      lineBreakStrategyIOS="hangul-word"
      maxFontSizeMultiplier={growth}
      numberOfLines={lines}
      style={[s.clip, style]}
      {...rest}
    />
  );
}
