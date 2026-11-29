import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Img } from '#ui/components/atoms/img';
import { activeTheme, radiusValue, useStyleScope } from '#ui/core';
import { nestedRadius } from '#ui/core/tokens';
import { type AttachmentShape, type AttachmentState, useAttachment } from './attachment-context';

const PICTURE_RATIO = 4 / 3;

interface AttachmentMediaProps {
  /** A glyph from the icon set, sized to the attachment. */
  name?: IconName;
  /** A picture. Under `vertical` it runs the card's width, otherwise it fills
   *  the well a glyph would sit in. */
  src?: string;
  /** Names the picture to assistive tech; without it, it is decorative. */
  alt?: string;
  /** Media the kit cannot size from a name, such as a <Spinner size={16} />. */
  children?: ReactNode;
}

function Mark({
  name,
  src,
  alt,
  children,
  shape,
  state,
}: Readonly<AttachmentMediaProps & { shape: AttachmentShape; state: AttachmentState }>) {
  if (src !== undefined) {
    return <Img src={src} alt={alt} fill />;
  }
  if (name !== undefined) {
    return (
      <Icon name={name} size={shape.glyph} color={state === 'error' ? 'danger' : 'textMuted'} />
    );
  }
  return children;
}

/** What the attachment is: its type's glyph, or the picture itself. */
function Media(props: Readonly<AttachmentMediaProps>) {
  const { shape, state, vertical } = useAttachment('Media');
  const scope = useStyleScope();
  const corner = nestedRadius(
    radiusValue(shape.radius, undefined, activeTheme(scope.theme)),
    shape.pad,
  );
  const well = props.src === undefined && state === 'error' ? 'danger/16' : 'tint/6';
  return (
    <Box
      center
      w={vertical ? undefined : shape.well}
      h={vertical ? undefined : shape.well}
      aspect={vertical ? PICTURE_RATIO : undefined}
      radius={corner}
      overflow="hidden"
      bg={well}
    >
      <Mark {...props} shape={shape} state={state} />
    </Box>
  );
}

export type { AttachmentMediaProps };
export { Media };
