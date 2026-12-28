import { type ReactNode, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { ScrollArea } from '#ui/components/atoms/scroll-area';
import { GenreChoice, type GenreChoiceProps } from '#ui/components/molecules/genre-choice';
import { Dialog } from '#ui/components/organisms/dialog';
import { Popover } from '#ui/components/organisms/popover';
import { useBreakpoint } from '#ui/core';
import { Slot } from '#ui/lib/parts/slot.component';
import {
  type ResolvedPresentation,
  type SurfacePresentation,
  useSurfacePresentation,
} from '#ui/lib/surface/surface-presentation.hook';
import { dialogPad, SURFACE_WIDTH } from '#ui/lib/surface/surface-shell';
import { useTDefault } from '#ui/services/i18n';

const PANEL_SHARE = 0.44;
const PANEL_PAD = 16;

export interface GenrePickerProps extends Omit<GenreChoiceProps, 'size' | 'width'> {
  /** Where the genres appear: `auto` (the default) puts them over the screen on
   *  a phone and under a D-pad, and beside the control under a pointer. */
  presentation?: SurfacePresentation;
  /** The one control that opens the genres, told when they are open. */
  children: ReactNode;
}

interface SurfaceProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  tiles: ReactNode;
  children: ReactNode;
}

function InDialog({ open, setOpen, tiles, children }: Readonly<SurfaceProps>) {
  const t = useTDefault();
  return (
    <>
      <Slot expanded={open} onPress={() => setOpen(true)}>
        {children}
      </Slot>
      <Dialog.Root open={open} onClose={() => setOpen(false)} title={t('nav.genres')} width="2xl">
        {tiles}
      </Dialog.Root>
    </>
  );
}

function InPanel({ open, setOpen, tiles, children }: Readonly<SurfaceProps>) {
  const t = useTDefault();
  const { height } = useWindowDimensions();
  return (
    <Popover.Root presentation="panel" label={t('nav.genres')} open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Popup align="end" width="lg">
        <ScrollArea maxH={Math.round(height * PANEL_SHARE)}>{tiles}</ScrollArea>
      </Popover.Popup>
    </Popover.Root>
  );
}

function roomIn(shown: ResolvedPresentation, window: number): number {
  if (shown === 'panel') {
    return SURFACE_WIDTH.lg - 2 * PANEL_PAD;
  }
  return Math.min(window, SURFACE_WIDTH['2xl']) - 2 * dialogPad(window);
}

/** Every genre behind one control: in a panel beside it under a pointer, over
 *  the screen on a phone and under a D-pad. A pick closes it.
 *
 * ```tsx
 * <GenrePicker genres={genres} value={genre} all={titles.length} onPick={setGenre}>
 *   <Chip icon="category" label="Genres" />
 * </GenrePicker>
 * ```
 */
export function GenrePicker(props: Readonly<GenrePickerProps>) {
  const { presentation = 'auto', children, onPick, ...choice } = props;
  const [open, setOpen] = useState(false);
  const overAPhone = useBreakpoint() === 'base' && presentation === 'auto';
  const shown = useSurfacePresentation(overAPhone ? 'dialog' : presentation);
  const Surface = shown === 'dialog' ? InDialog : InPanel;
  const width = roomIn(shown, useWindowDimensions().width);
  const pick = (slug: string | null) => {
    setOpen(false);
    onPick(slug);
  };
  return (
    <Surface
      open={open}
      setOpen={setOpen}
      tiles={<GenreChoice {...choice} width={width} onPick={pick} />}
    >
      {children}
    </Surface>
  );
}
