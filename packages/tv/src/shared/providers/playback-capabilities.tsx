import { capabilities, type DecoderFrameLimits, type PlaybackCapabilities } from '@kromatv/core';
import { createContext, type ReactNode, useContext, useMemo } from 'react';

const Context = createContext<PlaybackCapabilities>(capabilities());
/** Decoder ceilings belong to this television, including its remounted player,
 * and so does whether it opens AV1 files. */
export function PlaybackCapabilitiesProvider({
  limits,
  av1,
  children,
}: {
  readonly limits?: DecoderFrameLimits;
  readonly av1?: boolean;
  readonly children: ReactNode;
}) {
  const value = useMemo(() => {
    const probed = capabilities();
    return { ...probed, frameLimits: limits ?? probed.frameLimits, av1: av1 ?? probed.av1 };
  }, [limits, av1]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function usePlaybackCapabilities() {
  return useContext(Context);
}
