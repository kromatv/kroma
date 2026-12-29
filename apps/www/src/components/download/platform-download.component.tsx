import { ArchiveLink } from '#site/components/download/archive-link.component';
import { useDownloadChannel, useOffer } from '#site/components/download/channel';
import { DownloadButton } from '#site/components/download/download-button.component';
import { fromDownload } from '#site/lib/build-file';
import type { DownloadChannel, Offer } from '#site/lib/download-channel';
import { TARGETS, type TargetId } from '#site/lib/release-targets';
import { megabytes } from '#site/lib/releases';
import { m } from '#site/paraglide/messages';

const CHANNEL_NAMES = {
  stable: m.download_channel_stable,
  canary: m.download_channel_canary,
} as const;

const ONLY_THERE = {
  stable: m.download_only_stable,
  canary: m.download_only_canary,
} as const;

function metaOf({ file, channel }: Offer, chosen: DownloadChannel): string {
  const { ext } = TARGETS[file.target];
  const facts = [ext, megabytes(file.bytes)];
  return (channel === chosen ? facts : [CHANNEL_NAMES[channel](), ...facts]).join(' · ');
}

function Unavailable({ target }: Readonly<{ target: TargetId }>) {
  return (
    <div className="space-y-2 rounded-xl border border-dashed border-border p-3">
      <p className="text-sm text-muted">
        {m.download_unavailable({ platform: TARGETS[target].label })}
      </p>
      <ArchiveLink />
    </div>
  );
}

/**
 * One clearly labeled installer per device. A device whose app is only in the
 * other channel is offered that one, and told so. A `secondary` installer, for
 * older devices, is drawn quieter and left out when the chosen channel has none.
 */
export function PlatformDownload({
  target,
  label,
  secondary = false,
}: Readonly<{ target: TargetId; label: string; secondary?: boolean }>) {
  const { channel } = useDownloadChannel();
  const offer = useOffer(target);
  const isElsewhere = offer?.channel !== channel;
  if (secondary && isElsewhere) {
    return null;
  }
  if (!offer) {
    return <Unavailable target={target} />;
  }
  return (
    <>
      <DownloadButton
        file={{ ...fromDownload(offer.file), meta: metaOf(offer, channel) }}
        label={label}
        prominent={!secondary}
        showChecksum={false}
      />
      {isElsewhere && (
        <p className="text-sm leading-relaxed text-muted">
          {ONLY_THERE[offer.channel]({ platform: TARGETS[target].label })}
        </p>
      )}
    </>
  );
}
