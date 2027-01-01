import { ArchiveLink } from '#site/components/download/archive-link.component';
import { useDownloadChannel, useOffer } from '#site/components/download/channel';
import { MainAction } from '#site/components/download/main-action.component';
import { textLink } from '#site/components/text-link';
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

function noteOf(offer: Offer, chosen: DownloadChannel): string {
  const facts = leftToRight(factsOf(offer).join(' · '));
  return offer.channel === chosen ? facts : `${CHANNEL_NAMES[offer.channel]()} · ${facts}`;
}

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
      <MainAction href={offer.file.url} kind="file" label={label} note={noteOf(offer, channel)} />
      {offer.channel !== channel && (
        <p className="text-sm leading-relaxed text-muted">
          {ONLY_THERE[offer.channel]({ platform })}
        </p>
      )}
    </>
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
  return (
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-muted">
      <a href={offer.file.url} className={`text-text ${textLink}`}>
        {name}
      </a>
      <bdi dir="ltr" className="tabular-nums">
        {facts}
      </bdi>
    </p>
  );
}
