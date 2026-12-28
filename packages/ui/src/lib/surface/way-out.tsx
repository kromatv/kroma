import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTDefault } from '#ui/services/i18n';
import { useInsideFocusScope } from '../focus/focus-presence';

type Hold = () => () => void;

const IDLE: Hold = () => () => undefined;

const HoldContext = createContext<Hold>(IDLE);

interface WayOut {
  onClose: (() => void) | undefined;
  /** Nothing drawn in the surface closes it, and no remote drives it, whose
   *  Back button would. */
  missing: boolean;
}

const WayOutContext = createContext<WayOut>({ onClose: undefined, missing: false });

function useHeldCount() {
  const held = useRef(0);
  const [none, setNone] = useState(false);
  const settle = useCallback(() => setNone(held.current === 0), []);
  const hold = useCallback<Hold>(() => {
    held.current += 1;
    settle();
    return () => {
      held.current -= 1;
      settle();
    };
  }, [settle]);
  useLayoutEffect(settle, [settle]);
  return { none, hold };
}

/** Knows, for the surface it wraps, whether anything drawn in it closes it. */
function WayOutScope({
  onClose,
  children,
}: Readonly<{ onClose: (() => void) | undefined; children: ReactNode }>) {
  const { none, hold } = useHeldCount();
  const remote = useInsideFocusScope();
  const missing = none && !remote && onClose !== undefined;
  const wayOut = useMemo(() => ({ onClose, missing }), [onClose, missing]);
  return (
    <HoldContext value={hold}>
      <WayOutContext value={wayOut}>{children}</WayOutContext>
    </HoldContext>
  );
}

const useWayOut = () => useContext(WayOutContext);

/** Stands in a control that closes the surface around it, so the surface draws
 *  no close button of its own. */
function ClosesSurface() {
  const hold = useContext(HoldContext);
  useLayoutEffect(hold, [hold]);
  return null;
}

/** {@link ClosesSurface} for an X, which closes the surface only where Close is
 *  its name: another one clears a field. */
function ClosesSurfaceAs({ label }: Readonly<{ label: string | undefined }>) {
  const t = useTDefault();
  return label === t('common.close') ? <ClosesSurface /> : null;
}

/** Keeps the close button a surface draws for itself out of its own count. */
function Uncounted({ children }: Readonly<{ children: ReactNode }>) {
  return <HoldContext value={IDLE}>{children}</HoldContext>;
}

export { ClosesSurface, ClosesSurfaceAs, Uncounted, useWayOut, WayOutScope };
