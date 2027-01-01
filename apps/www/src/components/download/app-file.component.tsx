import { ArchiveLink } from '#site/components/download/archive-link.component';
import { useDownloadChannel, useOffer } from '#site/components/download/channel';
import { FileLine } from '#site/components/download/file-line.component';
import { MainAction } from '#site/components/download/main-action.component';
import type { DownloadChannel, Offer } from '#site/lib/download-channel';
import { leftToRight } from '#site/lib/left-to-right';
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

const factsOf = ({ file }: Offer) => [TARGETS[file.target].ext, megabytes(file.bytes)];

const withChannel = (facts: string, offer: Offer, chosen: DownloadChannel) =>
  offer.channel === chosen ? facts : `${CHANNEL_NAMES[offer.channel]()} · ${facts}`;

export interface AppFileProps {
  target: TargetId;
  label: string;
}

/**
 * The file to install on a device. A device whose app is only in the other
 * channel is offered that one, and told so.
 */
export function AppFile({ target, label }: Readonly<AppFileProps>) {
  const { channel } = useDownloadChannel();
  const offer = useOffer(target);
  const platform = TARGETS[target].label;
  if (!offer) {
    return (
      <p className="leading-relaxed text-muted">
        {m.download_unavailable({ platform })} <ArchiveLink />
      </p>
    );
  }
  return (
    <>
      <MainAction
        href={offer.file.url}
        kind="file"
        label={label}
        note={withChannel(leftToRight(factsOf(offer).join(' · ')), offer, channel)}
      />
      {offer.channel !== channel && (
        <p className="text-sm leading-relaxed text-muted">
          {ONLY_THERE[offer.channel]({ platform })}
        </p>
      )}
    </>
  );
}

/** The file another tool installs, from whichever channel has the app. */
export function InstalledFile({ target }: Readonly<Pick<AppFileProps, 'target'>>) {
  const { channel } = useDownloadChannel();
  const offer = useOffer(target);
  if (!offer) {
    return null;
  }
  return (
    <FileLine
      url={offer.file.url}
      name={fileName(target)}
      facts={withChannel(megabytes(offer.file.bytes), offer, channel)}
    />
  );
}

const fileName = (target: TargetId) =>
  `${m.download_ui_download()} ${leftToRight(TARGETS[target].ext)}`;

/**
 * Another file for the same device, for the few who need it, called by its
 * extension when it has no label. Left out when the channel has none.
 */
export function OtherFile({
  target,
  label,
}: Readonly<Pick<AppFileProps, 'target'> & Partial<AppFileProps>>) {
  const { channel } = useDownloadChannel();
  const offer = useOffer(target);
  if (offer?.channel !== channel) {
    return null;
  }
  const [name, facts] = label
    ? [label, factsOf(offer).join(' · ')]
    : [fileName(target), megabytes(offer.file.bytes)];
  return <FileLine url={offer.file.url} name={name} facts={facts} />;
}
