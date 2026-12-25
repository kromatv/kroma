// A navigator item throws with no <NavigatorRoot> above it, and a phone has none on purpose: this
// tells a <Focusable> to draw its plain pressable form there. Its own module, so the scope and the
// control do not import each other.

import { createContext, useContext } from 'react';

const InsideFocusScope = createContext(false);

/** Wrap a screen's children in this via <FocusScope>; never directly. */
const FocusPresenceProvider = InsideFocusScope.Provider;

/** True when a <FocusScope> (and so a navigator root) is above this component. */
function useInsideFocusScope(): boolean {
  return useContext(InsideFocusScope);
}

export { FocusPresenceProvider, useInsideFocusScope };
