import { canary, release } from 'virtual:kroma-releases';
import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { useDownloadChannelChoice } from '#site/components/download/use-channel-choice.hook';
import { canaryRelease, type DownloadChannel } from '#site/lib/download-channel';
import { useCanaryDownloads } from '#site/lib/use-canary-downloads.hook';
import type { SiteRelease } from '#site/lib/releases';
import { m } from '#site/paraglide/messages';

interface ChannelState {
  channel: DownloadChannel;
  release: SiteRelease | null;
  choose: (channel: DownloadChannel) => void;
}

const ChannelContext = createContext<ChannelState>({
  channel: 'stable',
  release,
  choose: () => undefined,
});

export function DownloadChannelProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { channel } = useDownloadChannelChoice();
  const builds = useCanaryDownloads(canary, channel === 'canary');
  const value = useMemo<ChannelState>(
    () => ({
      channel,
      release: channel === 'canary' ? canaryRelease(builds) : release,
      choose,
    }),
    [channel, builds],
  );
  return <ChannelContext.Provider value={value}>{children}</ChannelContext.Provider>;
}

/** The release the buttons below the toggle hand over. */
export const useDownloadRelease = () => useContext(ChannelContext).release;

/** The channel the reader chose. */
export const useDownloadChannel = () => useContext(ChannelContext).channel;

/** Stable or canary, with what canary costs said beside it. Available even before the first canary upload. */
export function ChannelToggle() {
  const { channel, choose: chooseChannel } = useContext(ChannelContext);

  return (
    <div className="max-w-lg">
      <div
        role="radiogroup"
        aria-label={m.download_channel_label()}
        className="inline-flex rounded-full bg-surface-1 p-1"
      >
        <Option active={channel === 'stable'} onSelect={() => chooseChannel('stable')}>
          {m.download_channel_stable()}
        </Option>
        <Option active={channel === 'canary'} onSelect={() => chooseChannel('canary')}>
          {m.download_channel_canary()}
        </Option>
      </div>
      {channel === 'canary' && (
        <p className="mt-2.5 text-sm leading-relaxed text-muted">
          {m.download_channel_canary_note()}
        </p>
      )}
    </div>
  );
}

function Option({
  active,
  onSelect,
  children,
}: Readonly<{ active: boolean; onSelect: () => void; children: ReactNode }>) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onSelect}
      className={[
        'rounded-full px-4 py-1.5 font-sans text-sm font-semibold transition-colors',
        active
          ? 'bg-surface-3 text-text'
          : 'text-muted hover:text-text focus-visible:text-text',
      ].join(' ')}
    >
      {children}
    </button>
  );
}
