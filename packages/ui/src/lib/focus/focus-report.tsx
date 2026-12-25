// A navigator node only says that the focus is somewhere inside it. The tiles of a virtual row are
// nodes already, so this spares them a second registration.

import { createContext, type ReactNode, useContext, useMemo } from 'react';

type Report = () => void;

const FocusReportContext = createContext<Report | null>(null);

/** Called by `<Focusable>` when it takes the focus. */
function useFocusReport(): Report | null {
  return useContext(FocusReportContext);
}

type ReporterProps = Readonly<
  { children: ReactNode } & (
    | { onFocus: Report; index?: undefined }
    | { onFocus: (index: number) => void; index: number }
  )
>;

/** Wrap one row item so its focus is reported without passing an index down.
 *  With `index`, the handler is shared by every item and the reporter binds it,
 *  so the context value stays put across re-renders of the row. */
function FocusReporter(props: ReporterProps) {
  const { onFocus, index, children } = props;
  const value = useMemo<Report>(
    () => (index === undefined ? onFocus : () => onFocus(index)),
    [onFocus, index],
  );
  return <FocusReportContext value={value}>{children}</FocusReportContext>;
}

export { FocusReporter, useFocusReport };
