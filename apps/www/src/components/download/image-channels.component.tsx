import { release } from 'virtual:kroma-releases';
import { m } from '#site/paraglide/messages';

export const IMAGE = 'ghcr.io/kromatv/kroma';

/** The two tags of the server's image, and what each one gives. */
export function ImageChannels() {
  return (
    <dl className="mt-6 space-y-5">
      <Channel
        tag={release ? release.version : 'X.Y.Z'}
        title={m.download_image_pinned_title()}
        body={m.download_image_pinned_body()}
      />
      <Channel
        tag="latest"
        title={m.download_image_canary_title()}
        body={m.download_image_canary_body()}
      />
    </dl>
  );
}

interface ChannelProps {
  tag: string;
  title: string;
  body: string;
}

function Channel({ tag, title, body }: Readonly<ChannelProps>) {
  return (
    <div>
      <dt className="font-semibold">
        {title}{' '}
        <code className="ms-1 break-all font-mono text-sm font-normal text-muted">
          {IMAGE}:{tag}
        </code>
      </dt>
      <dd className="mt-1 leading-relaxed text-muted">{body}</dd>
    </div>
  );
}
