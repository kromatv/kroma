import type { TextProps as RNTextProps } from 'react-native';
import type { TypeRole } from '#ui/core';
import { languageProps } from '#ui/lib/language/language-props';

export type HeadingLevel = 1 | 2 | 3;

const UNDER_THE_PAGE: ReadonlySet<TypeRole> = new Set([
  'h2',
  'title',
  'cardTitle',
  'label',
  'overline',
]);

const heading = (level: HeadingLevel) =>
  ({ accessibilityRole: 'header', 'aria-level': level }) as const;

const HEADINGS = { 1: heading(1), 2: heading(2), 3: heading(3) };

type Role = Pick<RNTextProps, 'accessibilityRole'>;

function headingOf({ accessibilityRole }: Role, variant: TypeRole, level?: HeadingLevel) {
  if (level) {
    return HEADINGS[level];
  }
  if (accessibilityRole !== 'header') {
    return undefined;
  }
  return HEADINGS[UNDER_THE_PAGE.has(variant) ? 2 : 1];
}

interface Spoken {
  variant: TypeRole;
  level?: HeadingLevel;
  lang?: string;
}

/** A string's props with what a screen reader is told of it: its rank as a
 *  heading, and its language. */
export function spokenProps<P extends Role>(
  props: P,
  { variant, level, lang }: Readonly<Spoken>,
): P {
  const rank = headingOf(props, variant, level);
  return rank || lang ? { ...rank, ...props, ...(lang && languageProps(lang)) } : props;
}
