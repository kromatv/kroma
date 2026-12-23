import type { TextStyle } from 'react-native';
import { activeTheme, sharedStyle, type TypeRole } from '#ui/core';
import type { StyleScope } from '#ui/core/style-scope';
import type { TypeSpec } from '#ui/core/tokens/typography';

function resizedRhythm({ ratio, em }: TypeSpec, size: number, stated: TextStyle): TextStyle {
  const rhythm: TextStyle = {};
  if (stated.lineHeight === undefined) {
    rhythm.lineHeight = Math.round(size * ratio);
  }
  if (stated.letterSpacing === undefined && em !== undefined) {
    rhythm.letterSpacing = Math.round(size * em * 100) / 100;
  }
  return rhythm;
}

/** The line height and the tracking of a role at the size a style gives it, or `null`
 * where the style keeps the role's size or states both. The role authors a ratio and an
 * em, so its px would clip a larger text on native and drift its tracking everywhere. */
export function sizeFix(
  variant: TypeRole,
  stated: TextStyle | undefined,
  scope: StyleScope,
): TextStyle | null {
  const size = stated?.fontSize;
  if (!stated || typeof size !== 'number') {
    return null;
  }
  const spec = activeTheme(scope.theme).typeSpec[variant];
  if (size === spec.size) {
    return null;
  }
  const rhythm = resizedRhythm(spec, size, stated);
  const fixed = Object.keys(rhythm);
  return fixed.length === 0
    ? null
    : sharedStyle(`txt:fix:${variant}:${size}:${fixed.join('+')}`, rhythm, scope);
}
