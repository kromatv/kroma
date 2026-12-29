import { Choice } from '#site/components/choice.component';
import { useDownloadChannel } from '#site/components/download/channel';
import { ReleaseSummary } from '#site/components/download/release-summary.component';
import { m } from '#site/paraglide/messages';

/** Stable or canary, with what that channel gives said under it. */
export function ChannelToggle() {
  const { channel, choose } = useDownloadChannel();
  return (
    <div>
      <Choice
        name={m.download_channel_label()}
        options={[
          { value: 'stable', label: m.download_channel_stable() },
          { value: 'canary', label: m.download_channel_canary() },
        ]}
        value={channel}
        onChoose={choose}
      />
      <ReleaseSummary />
    </div>
  );
}
