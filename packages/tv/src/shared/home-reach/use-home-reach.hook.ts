import type { ModuleId } from '@kromatv/client/modules';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { createContext, useContext, useEffect, useState } from 'react';
import type { EventTap } from '#tv/shared/events/event-tap';
import { createHomeConsent, type HomeConsent } from '#tv/shared/home-reach/home-consent';
import {
  createLanResponder,
  type HomeRequest,
  type ModuleSource,
  moduleName,
} from '#tv/shared/home-reach/lan-responder';

const HomeConsentContext = createContext<HomeConsent | null>(null);

/** Hands the consent {@link useHomeReach} keeps to the questions on screen. */
export const HomeConsentProvider = HomeConsentContext.Provider;

/** The consent the app root keeps, or null outside one. */
export function useHomeConsent(): HomeConsent | null {
  return useContext(HomeConsentContext);
}

/** Answers, over the socket `tap` holds, the requests modules send this
 * television for its home network, for as long as the component is mounted. A
 * shell with no `request` says nothing, and no module lists this television.
 * `source` names the module on the question. */
export function useHomeReach(
  tap: EventTap,
  request: HomeRequest | null | undefined,
  source: ModuleSource | null,
): HomeConsent {
  const storage = useDeviceStore();
  const [consent] = useState(() => createHomeConsent(storage));
  useEffect(() => {
    if (!request) {
      return undefined;
    }
    const nameOf = (module: ModuleId) => moduleName(source, module);
    return createLanResponder(tap, { request, consent, nameOf });
  }, [tap, request, consent, source]);
  return consent;
}
