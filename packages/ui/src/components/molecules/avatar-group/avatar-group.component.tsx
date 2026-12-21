import { Children, isValidElement, type ReactNode, useMemo } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { type ColorValue, sharedStyle, useStyleScope } from '#ui/core';
import { AvatarStackContext, useAvatarStack } from '#ui/lib/parts/avatar-stack';

const RING = 2;

interface AvatarGroupRootProps {
  /** Names the group to assistive tech: who these people are. */
  label: string;
  /** Diameter in px of every member, each drawn as a disc. Defaults to 40. */
  size?: number;
  /** The ring round each disc that parts it from the one behind: the colour the
   *  group sits on. Defaults to the page's. */
  ring?: ColorValue;
  /** The members: <Avatar>s, then an <AvatarGroup.Ellipsis> for the rest. */
  children: ReactNode;
}

/** Overlapping discs, each ringed in the colour behind them so the one in front
 *  reads as in front: a team, the people watching, the cast of a scene. */
function Root({ label, size = 40, ring = 'bg', children }: Readonly<AvatarGroupRootProps>) {
  const scope = useStyleScope();
  const stack = useMemo(() => ({ size }), [size]);
  const overlap = sharedStyle(`avatar-group:overlap:${size}`, { ms: -Math.round(size / 4) }, scope);
  return (
    <AvatarStackContext value={stack}>
      <Box row role="group" accessibilityLabel={label}>
        {Children.toArray(children).map((child, index) => (
          <Box
            key={isValidElement(child) && child.key !== null ? child.key : index}
            p={RING}
            radius="circle"
            bg={ring}
            style={index > 0 ? overlap : undefined}
          >
            {child}
          </Box>
        ))}
      </Box>
    </AvatarStackContext>
  );
}

interface AvatarGroupEllipsisProps {
  /** A glyph in place of the count. */
  icon?: IconName;
  /** The count as it is written: `+3`. */
  children?: ReactNode;
}

/** The disc at the end that stands for the members the group does not draw. */
function Ellipsis({ icon, children }: Readonly<AvatarGroupEllipsisProps>) {
  const size = useAvatarStack()?.size ?? 40;
  return (
    <Box w={size} h={size} center radius="circle" bg="surface3">
      {icon ? <Icon name={icon} size={Math.round(size * 0.4)} color="textMuted" /> : null}
      {children === undefined ? null : (
        <Text variant="meta" color="textMuted" lines={1}>
          {children}
        </Text>
      )}
    </Box>
  );
}

const AvatarGroup = { Root, Ellipsis };

export type { AvatarGroupEllipsisProps, AvatarGroupRootProps };
export { AvatarGroup };
