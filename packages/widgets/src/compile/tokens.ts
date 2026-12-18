import { colors } from '@kromatv/ui/tokens/colors';
import { mobileRadius, mobileSpace, mobileTypeSpec } from '@kromatv/ui/tokens/mobile';
import type { Tokens, TypeStyle } from '../template/schema';

const SCRIM = [
  { at: 0, alpha: 0.94 },
  { at: 0.3, alpha: 0.86 },
  { at: 0.55, alpha: 0.66 },
  { at: 0.75, alpha: 0.24 },
  { at: 0.92, alpha: 0 },
];

type Spec = { size: number; weight: string; ratio: number; em?: number };

function style(spec: Spec, overrides: Partial<TypeStyle> = {}): TypeStyle {
  return {
    size: spec.size,
    weight: Number(spec.weight),
    lineHeight: Math.round(spec.size * spec.ratio),
    tracking: Math.round(spec.size * (spec.em ?? 0) * 100) / 100,
    uppercase: false,
    ...overrides,
  };
}

/** The kit's phone tokens, as a template carries them: one design system for
 * the app and its widgets. */
export function kromaTokens(): Tokens {
  const { body, caption, small } = mobileTypeSpec;
  return {
    colors: { ...colors },
    space: { none: 0, ...mobileSpace },
    radius: { none: 0, ...mobileRadius },
    type: {
      heading: style(small, { weight: 700, tracking: 0.66, uppercase: true }),
      title: style({ ...body, weight: '700', ratio: 1.25 }),
      subtitle: style(caption),
      detail: style(small),
    },
    scrim: SCRIM,
  };
}
