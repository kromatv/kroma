import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Spinner } from '#ui/components/atoms/spinner';
import { style } from '#ui/core';
import { HAND } from '#ui/lib/pointer/cursor';
import { DomOnly } from '#ui/lib/dom/dom-only.component';
import { DropRoot } from './dropzone-drop-root.component';
import {
  DropzoneDescription,
  DropzoneIcon,
  type DropzoneRootProps,
  DropzoneTitle,
  SURFACE_SHAPE,
} from './dropzone-parts.component';

const SURFACE = style({
  alignItems: 'center',
  justifyContent: 'center',
  borderWidth: SURFACE_SHAPE.borderWidth,
  borderStyle: 'dashed',
  borderColor: 'tint/25',
  borderRadius: SURFACE_SHAPE.borderRadius,
  paddingHorizontal: SURFACE_SHAPE.paddingX,
  paddingVertical: SURFACE_SHAPE.paddingY,
});

function PressRoot(props: Readonly<DropzoneRootProps>) {
  const { label, disabled = false, loading = false, onBrowse, children } = props;
  return (
    <Focusable
      role="button"
      label={label}
      disabled={disabled || loading}
      onPress={onBrowse}
      style={[SURFACE, HAND]}
    >
      <Box center gap={SURFACE_SHAPE.gap}>
        {loading ? <Spinner /> : children}
      </Box>
    </Focusable>
  );
}

function Root(props: Readonly<DropzoneRootProps>) {
  return (
    <DomOnly fallback={<PressRoot {...props} />}>
      <DropRoot {...props} />
    </DomOnly>
  );
}

/**
 * A surface files are dropped on, or clicked to browse for.
 *
 * ```tsx
 * <Dropzone.Root accept=".torrent" maxSize={1024 * 1024} onDrop={([file]) => queue(file)}>
 *   <Dropzone.Icon />
 *   <Dropzone.Title>Drop a .torrent here</Dropzone.Title>
 *   <Dropzone.Description>or click to browse</Dropzone.Description>
 * </Dropzone.Root>
 * ```
 */
const Dropzone = {
  Root,
  Icon: DropzoneIcon,
  Title: DropzoneTitle,
  Description: DropzoneDescription,
};

export type { DropzoneRejection, DropzoneRootProps } from './dropzone-parts.component';
export { Dropzone };
