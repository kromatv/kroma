import type { ComponentProps, Ref } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Spinner } from '#ui/components/atoms/spinner';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { classes } from '#ui/lib/style/classed';
import { type DropzoneRootProps, SURFACE_SHAPE } from './dropzone-parts.component';
import { handOver } from './dropzone-sift';
import { useDropTarget } from './use-drop-target.hook';
import { useFilePicker } from './use-file-picker.hook';

const sDefinition = styles({
  surface: {
    display: 'flex',
    width: '100%',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SURFACE_SHAPE.gap,
    borderWidth: SURFACE_SHAPE.borderWidth,
    borderStyle: 'dashed',
    borderRadius: SURFACE_SHAPE.borderRadius,
    py: SURFACE_SHAPE.paddingY,
    px: SURFACE_SHAPE.paddingX,
    transition: 'border-color 140ms ease, background 140ms ease',
  },
  rest: { borderColor: 'border', bg: 'transparent' },
  over: { borderColor: 'accent', bg: 'accentSoft' },
  hand: { cursor: 'pointer' },
  inert: { cursor: 'default' },
  dim: { opacity: 0.5 },
  hidden: { display: 'none' },
});

interface DropSurfaceProps extends ComponentProps<'button'> {
  over: boolean;
  dim: boolean;
}

function DropSurface({ over, dim, ...button }: Readonly<DropSurfaceProps>) {
  const s = useStyles(sDefinition);
  return (
    <button
      {...button}
      type="button"
      data-drag-active={over || undefined}
      className={classes(
        s.surface,
        over ? s.over : s.rest,
        button.disabled ? s.inert : s.hand,
        dim ? s.dim : null,
      )}
    />
  );
}

interface PickerProps extends Pick<DropzoneRootProps, 'label' | 'accept' | 'multiple'> {
  ref: Ref<HTMLInputElement>;
  disabled: boolean;
  onPick: (files: FileList | null) => void;
}

function Picker({ label, onPick, ...input }: Readonly<PickerProps>) {
  const s = useStyles(sDefinition);
  return (
    <input
      {...input}
      type="file"
      aria-label={label}
      tabIndex={-1}
      className={classes(s.hidden)}
      onChange={({ target }) => {
        onPick(target.files);
        target.value = '';
      }}
    />
  );
}

function DropRoot(props: Readonly<DropzoneRootProps>) {
  const { label, accept, multiple, disabled = false, loading = false, children } = props;
  const inert = disabled || loading;
  const take = (files: FileList | null) => handOver(files, props);
  const { over, ...target } = useDropTarget({ inert, onFiles: take });
  const { input, ...picker } = useFilePicker({ inert });
  return (
    <>
      <DropSurface
        {...picker}
        {...target}
        aria-label={label}
        over={over}
        dim={disabled}
        disabled={inert}
      >
        <Box center gap={SURFACE_SHAPE.gap}>
          {loading ? <Spinner /> : children}
        </Box>
      </DropSurface>
      <Picker
        ref={input}
        label={label}
        accept={accept}
        multiple={multiple}
        disabled={inert}
        onPick={take}
      />
    </>
  );
}

export { DropRoot };
