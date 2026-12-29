import { WEB } from '../platform';

/** The props of a short text read aloud by another name than its letters, such as a rating's badge. */
export function namedText(name: string) {
  return WEB
    ? ({ accessibilityRole: 'image', accessibilityLabel: name } as const)
    : ({ accessible: true, accessibilityRole: 'text', accessibilityLabel: name } as const);
}
