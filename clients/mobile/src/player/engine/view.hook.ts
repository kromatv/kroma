import { useState } from 'react';

function patched<View extends object>(view: View, patch: Partial<View>): View {
  const next = { ...view, ...patch };
  const same = Object.entries(view).every(([name, value]) =>
    Object.is(Reflect.get(next, name), value),
  );
  return same ? view : next;
}

/** What an engine shows, and the steady function that changes part of it. */
export function useView<View extends object>(
  opening: () => View,
): [View, (patch: Partial<View>) => void] {
  const [view, setView] = useState(opening);
  const show = (patch: Partial<View>) => setView((before) => patched(before, patch));
  return [view, show];
}
