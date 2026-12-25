import {
  Box,
  delegateOf,
  Focusable,
  FocusRing,
  motion,
  type StyleScope,
  sharedStyle,
  style,
  styles,
  useFocusVisible,
  useHover,
  useStyleScope,
  useThemeVersion,
  WatchedBadge,
} from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import {
  type PosterAction,
  PosterActionBar,
  type PosterRating,
} from '#web/shared/ui/posters/poster-action-bar.component';

const EASE = `cubic-bezier(${motion.bezier.out.join(', ')})`;

const transition = (property: string) => ({
  transitionProperty: property,
  transitionDuration: `${motion.duration.base}ms`,
  transitionTimingFunction: EASE,
});

const move = styles({
  lift: transition('transform'),
  art: transition('box-shadow'),
});

export const ART_FADE = style(transition('opacity'));

const washOf = (image: string, scope: StyleScope) =>
  sharedStyle(`poster:wash:${image}`, { backgroundImage: image }, scope);

const s = styles({
  hit: { w: '100%', radius: 'xl' },
  lift: { transform: [{ translateY: motion.focusLift }] },
  art: { aspect: 2 / 3, radius: 'xl', overflow: 'hidden' },
});

export interface PosterTileProps extends PosterRating {
  label: string;
  width?: number;
  background: string;
  watched?: boolean;
  actions: readonly PosterAction[];
  art: (engaged: boolean) => ReactNode;
  children?: ReactNode;
  asChild?: boolean;
  footer?: ReactNode;
}

export function PosterTile({
  label,
  width,
  background,
  watched = false,
  actions,
  art,
  asChild,
  children,
  footer,
  ...rating
}: Readonly<PosterTileProps>) {
  const scope = useStyleScope();
  useThemeVersion();

  const delegate = delegateOf(asChild, children);
  const { hovered, hoverProps } = useHover();
  const [focusWithin, setFocusWithin] = useState(false);
  // A click leaves DOM focus on the disc it pressed, so focus counts from the keyboard only.
  const keyboardWithin = useFocusVisible(focusWithin);
  // The bar sits over the control: hovering a disc leaves it.
  const engaged = hovered || keyboardWithin;
  // The fold and the bar share a corner.
  const fold = watched && !engaged;

  return (
    // The box that reports hover must not move: its edge would cross the cursor back and forth.
    <Box
      w={width ?? '100%'}
      shrink={0}
      {...hoverProps}
      onFocus={() => setFocusWithin(true)}
      onBlur={() => setFocusWithin(false)}
    >
      <Box style={hovered ? [move.lift, s.lift] : move.lift}>
        <Focusable label={label} asChild={asChild} style={s.hit}>
          {delegate.wrap(
            <FocusRing lit={hovered} style={[s.art, washOf(background, scope), move.art]}>
              {art(engaged)}
              {watched ? (
                <Box fill pointerEvents="none" opacity={fold ? 1 : 0}>
                  <WatchedBadge corner="top-end" />
                </Box>
              ) : null}
            </FocusRing>,
          )}
        </Focusable>
        <PosterActionBar actions={actions} shown={engaged} {...rating} />
      </Box>
      {footer}
    </Box>
  );
}
