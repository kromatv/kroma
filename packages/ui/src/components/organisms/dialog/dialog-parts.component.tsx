import { RING_ROOM, type StyleScope, sharedStyle, styles, useStyleScope } from '#ui/core';

// The panel's three bands, and what the surface tells them: only the middle one
// scrolls, the other two stay put.

import { createContext, type ReactNode, useContext } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Icon, type IconName } from '#ui/components/atoms/icon';

import { useStyles } from '#ui/core/styles';
import { FocusScrollView } from '#ui/lib/scroll/focus-scroll-view.component';
import { SurfaceBand } from '#ui/lib/surface/surface-band.component';
import { DIALOG_PAD } from '#ui/lib/surface/surface-shell';

interface Shell {
  pad: number;
  hasHeader: boolean;
  hasFooter: boolean;
}

const ShellContext = createContext<Shell>({
  pad: DIALOG_PAD,
  hasHeader: false,
  hasFooter: false,
});

const useShell = () => useContext(ShellContext);

const GAP = 24;

// What a pinned band spends towards the gap to the panel: the rest of it is the
// panel's, as room for a focus ring, and the two always sum to GAP.
const band = (pad: number) => (pad > 0 ? GAP - RING_ROOM : 0);

/** The pinned top of the panel: it stays put while the content scrolls under it. */

const bandOf = (pad: number, top: number, bottom: number, gap: number, scope: StyleScope) =>
  sharedStyle(
    `dialog:band:${pad}:${top}:${bottom}:${gap}`,
    {
      paddingHorizontal: pad,
      paddingTop: top,
      paddingBottom: bottom,
      gap,
    },
    scope,
  );
function Header({ children }: Readonly<{ children: ReactNode }>) {
  const { pad } = useShell();
  return (
    <SurfaceBand part="Dialog.Header">
      <Box shrink={0} gap={8} px={pad} pt={pad} pb={band(pad)}>
        {children}
      </Box>
    </SurfaceBand>
  );
}

/** The scrolling middle, and the only part of the panel that scrolls. */
function Panel({ children }: Readonly<{ children: ReactNode }>) {
  const scope = useStyleScope();

  const s = useStyles(sDefinition);

  const { pad, hasHeader, hasFooter } = useShell();
  const gap = pad > 0 ? GAP : 0;
  // Against a pinned neighbour the panel spends only the room a focus ring
  // needs, and the band gives back exactly that much: the panel CLIPS, so a
  // control flush with its edge loses the side of its ring that stands outside.
  const room = pad > 0 ? RING_ROOM : 0;
  return (
    <SurfaceBand part="Dialog.Panel">
      <FocusScrollView
        style={s.panel}
        contentContainerStyle={bandOf(
          pad,
          hasHeader ? room : pad,
          hasFooter ? room : pad,
          gap,
          scope,
        )}
      >
        {children}
      </FocusScrollView>
    </SurfaceBand>
  );
}

/** The pinned bottom: a shelf, not a row. Put a <Dialog.Actions> in it. */
function Footer({ children }: Readonly<{ children: ReactNode }>) {
  const { pad } = useShell();
  return (
    <SurfaceBand part="Dialog.Footer">
      <Box shrink={0} px={pad} pt={band(pad)} pb={pad}>
        {children}
      </Box>
    </SurfaceBand>
  );
}

type DialogMediaTone = 'neutral' | 'danger';

interface DialogMediaProps {
  /** A glyph the kit sizes and tints. Children instead, for media that brings
   *  its own shape. */
  name?: IconName;
  /** `danger` tints the well and the glyph for a question that destroys something. */
  tone?: DialogMediaTone;
  children?: ReactNode;
}

const MEDIA_GLYPH = 32;

/** The mark the question is about, in a well above the title. As a direct
 *  child of the Root it heads the header the Root draws; inside a
 *  <Dialog.Header> of your own it sits where it is written. */
function Media({ name, tone = 'neutral', children }: Readonly<DialogMediaProps>) {
  const s = useStyles(sDefinition);
  const danger = tone === 'danger';
  return (
    <Box style={[s.media, danger ? s.mediaDanger : null]}>
      {name ? <Icon name={name} size={MEDIA_GLYPH} color={danger ? 'danger' : 'text'} /> : children}
    </Box>
  );
}

const sDefinition = styles({
  panel: { shrink: 1 },
  media: { center: true, w: 64, h: 64, radius: 'md', bg: 'tint/5', mb: 8 },
  mediaDanger: { bg: 'danger/10' },
});

export type { DialogMediaProps, DialogMediaTone, Shell };
export { Footer, Header, Media, Panel, ShellContext };
