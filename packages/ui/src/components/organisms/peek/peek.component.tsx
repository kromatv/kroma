import { type ReactNode, useMemo } from 'react';
import { Box } from '#ui/components/atoms/box';
import { styles } from '#ui/core';
import { useFocusNav } from '#ui/lib/focus/focus-nav.hook';
import { useFocusedBox } from '#ui/lib/focus/focused-box.hook';
import { useMountedThroughExit } from '#ui/lib/motion/mounted-through-exit.hook';
import { usePainted } from '#ui/lib/motion/painted.hook';
import { useReducedMotion } from '#ui/lib/motion/reduced-motion.hook';
import { DismissBackdrop } from '#ui/lib/overlay/dismiss-backdrop.component';
import { type FocusHold, HeldFocus } from '#ui/lib/overlay/held-focus.component';
import { useModalSurface } from '#ui/lib/overlay/modal-surface.hook';
import { WayOutScope } from '#ui/lib/surface/way-out';
import { PeekContext, type PeekState } from './peek-context';
import { Ground, PEEK_MS, Picture, Rise } from './peek-parts.component';

const FOCUS_SCOPE = { focusScope: '' } as const;

const s = styles({ fill: { flex: true } });

interface PeekRootProps {
  open: boolean;
  onClose: () => void;
  /** What it is about, for a screen reader. */
  title: string;
  children: ReactNode;
}

type SurfaceProps = FocusHold &
  Omit<PeekRootProps, 'open'> & { state: Omit<PeekState, 'shown'>; open: boolean };

function usePeekState({
  open,
  source,
  still,
}: SurfaceProps['state'] & { open: boolean }): PeekState {
  const shown = usePainted({ ready: true }) && open;
  return useMemo(() => ({ shown, source, still }), [shown, source, still]);
}

function Surface({
  open,
  state,
  trapped,
  bridge,
  title,
  onClose,
  children,
}: Readonly<SurfaceProps>) {
  useFocusNav({ onBack: onClose });
  const peek = usePeekState({ ...state, open });
  return (
    <HeldFocus trapped={trapped} bridge={bridge}>
      <Box
        style={s.fill}
        role="dialog"
        aria-modal
        accessibilityLabel={title}
        pointerEvents={open ? 'auto' : 'none'}
        dataSet={FOCUS_SCOPE}
      >
        <PeekContext value={peek}>
          <DismissBackdrop onPress={onClose} />
          <WayOutScope onClose={onClose}>{children}</WayOutScope>
        </PeekContext>
      </Box>
    </HeldFocus>
  );
}

function Root({ open, onClose, title, children }: Readonly<PeekRootProps>) {
  const mounted = useMountedThroughExit({ shown: open, ms: PEEK_MS });
  const still = useReducedMotion();
  const source = useFocusedBox({ asked: open });
  return useModalSurface({ open, mounted, onClose, animationType: 'none' }, (hold) => (
    <Surface {...hold} open={open} state={{ source, still }} title={title} onClose={onClose}>
      {children}
    </Surface>
  ));
}

/**
 * A look at one thing over the whole screen, opened from the control that shows it: the control's
 * picture leaves it for its place here, and goes back to it when this closes.
 *
 * ```tsx
 * <Peek.Root open={open} onClose={close} title="Arrival">
 *   <Peek.Ground><Img src={backdrop} fill /></Peek.Ground>
 *   <Peek.Picture width={372}><Img src={poster} style={s.poster} /></Peek.Picture>
 *   <Peek.Rise><Text variant="heroTv">Arrival</Text></Peek.Rise>
 *   <Peek.Rise turn={1}>…</Peek.Rise>
 * </Peek.Root>
 * ```
 *
 * It opens from the control that holds the focus. With none, everything fades in where it stands.
 */
const Peek = { Root, Ground, Picture, Rise };

export type { PeekRootProps };
export { Peek };
