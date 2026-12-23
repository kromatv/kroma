import type { ViewStyle } from 'react-native';
import { type BoxStyleProps, splitShorthand } from '#ui/core';
import { useStyleScope } from '#ui/core/style-context';
import { useBreakpointStep } from '#ui/core/use-breakpoint.hook';
import { sharedBoxStyle } from './box-style';

interface AskedStyle {
  rest: Record<string, unknown>;
  asked: ViewStyle | null;
}

/** The style a bag of `<Box>` props asks for through the shorthand vocabulary,
 *  for a component that lays it among styles of its own, and the props left. */
export function useAskedStyle(box: object): AskedStyle {
  const scope = useStyleScope();
  const split = splitShorthand(box);
  const step = useBreakpointStep(split.breakpoints);
  const key = split.breakpoints === 0 ? split.key : `${step}|${split.key}`;
  const shorthand: BoxStyleProps = split.shorthand;
  return { rest: split.rest, asked: split.key ? sharedBoxStyle(key, shorthand, scope) : null };
}
