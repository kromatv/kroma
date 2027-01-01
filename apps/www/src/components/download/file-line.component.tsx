import { textLink } from '#site/components/text-link';

export interface FileLineProps {
  url: string;
  name: string;
  facts: string;
}

/** A file on a line of its own: what it is called, then its facts. */
export function FileLine({ url, name, facts }: Readonly<FileLineProps>) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-muted">
      <a href={url} className={`text-text ${textLink}`}>
        {name}
      </a>
      <bdi dir="ltr" className="tabular-nums">
        {facts}
      </bdi>
    </p>
  );
}
