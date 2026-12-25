import { useEffect, useRef } from 'react';
import type { SheetHandle } from '#mobile/components/ui';

/** The handle of a sheet that opens as soon as it is drawn, for a view that
 *  draws one only once it is held. */
export function useShownSheet() {
  const sheet = useRef<SheetHandle>(null);
  useEffect(() => {
    sheet.current?.present();
  }, []);
  return sheet;
}
