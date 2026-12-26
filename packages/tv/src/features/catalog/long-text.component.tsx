import { ClampedText, type ClampedTextProps, Focusable, styles } from '@kromatv/ui/kit';
import { useState } from 'react';
import { type TvRoutes, useNav } from '#tv/shared/navigation/router';

interface LongTextProps extends Omit<TvRoutes['reading'], 'text'> {
  children: string;
  /** Defaults to 3. */
  lines?: number;
}

/** A text held to a few lines. While they cut it the remote stops on it, and OK
 * opens the whole of it on a page of its own, under `kicker` and `title`. */
export function LongText({ children, lines, ...heading }: Readonly<LongTextProps>) {
  const { go } = useNav();
  const [cut, setCut] = useState(false);
  const held = { lines, children, variant: 'bodyTv', onCut: setCut } satisfies ClampedTextProps;
  return cut ? (
    <Focusable
      ring={false}
      style={s.stop}
      onPress={() => go('reading', { ...heading, text: children })}
    >
      {({ focused }) => <ClampedText {...held} color={focused ? 'text' : 'text/82'} />}
    </Focusable>
  ) : (
    <ClampedText {...held} color="text/82" />
  );
}

const s = styles({
  stop: {
    mx: -20,
    px: 20,
    my: -10,
    py: 10,
    radius: 'lg',
    ':focus': { bg: 'tint/14' },
  },
});
