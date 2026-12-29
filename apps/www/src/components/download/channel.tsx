import { canary, release as stable } from 'virtual:kroma-releases';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useDownloadChannelChoice } from '#site/components/download/use-channel-choice.hook';
import {
  type Channels,
  canaryRelease,
  type DownloadChannel,
  fileIn,
  type Offer,
  offerFor,
} from '#site/lib/download-channel';
import type { TargetId } from '#site/lib/release-targets';
import { useCanaryDownloads } from '#site/lib/use-canary-downloads.hook';

interface ChannelState {
  channel: DownloadChannel;
  channels: Channels;
  choose: (channel: DownloadChannel) => void;
  /** Asks for the canary files of this minute, for what a release lacks. */
  refresh: () => void;
}

const NOTHING = () => undefined;

const ChannelContext = createContext<ChannelState>({
  channel: 'stable',
  channels: { stable, canary: null },
  choose: NOTHING,
  refresh: NOTHING,
});

export function DownloadChannelProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { channel, choose } = useDownloadChannelChoice();
  const [isAsked, setIsAsked] = useState(false);
  const refresh = useCallback(() => setIsAsked(true), []);
  const builds = useCanaryDownloads(canary, isAsked || channel === 'canary');
  const channels = useMemo<Channels>(() => ({ stable, canary: canaryRelease(builds) }), [builds]);
  const value = useMemo<ChannelState>(
    () => ({ channel, channels, choose, refresh }),
    [channel, channels, choose, refresh],
  );
  return <ChannelContext.Provider value={value}>{children}</ChannelContext.Provider>;
}

/** The channel the reader chose, and how to choose the other one. */
export function useDownloadChannel() {
  const { channel, choose } = useContext(ChannelContext);
  return { channel, choose };
}

/** The release of the chosen channel. */
export function useDownloadRelease() {
  const { channel, channels } = useContext(ChannelContext);
  return channels[channel];
}

/** The file to hand over for a platform, from the chosen channel if it has one. */
export function useOffer(target: TargetId): Offer | null {
  const { channel, channels, refresh } = useContext(ChannelContext);
  const isMissing = fileIn(channels[channel], target) === null;
  useEffect(() => {
    if (isMissing) {
      refresh();
    }
  }, [isMissing, refresh]);
  return offerFor(target, channels, channel);
}
