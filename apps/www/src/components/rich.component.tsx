import { L } from '#site/components/localized-link';
import { textLink } from '#site/components/text-link';
import { parseRich, type RichToken } from '#site/lib/rich';

const CLASS: Record<Exclude<RichToken['kind'], 'text' | 'link'>, string> = {
  code: 'font-mono text-[0.92em] text-text',
  bright: 'text-text',
};

export interface RichProps {
  children: string;
  /** Where the words in brackets lead: a page of the site, a place on this one (`#here`), or a full
   *  address. */
  to?: string;
}

function Way({ to, children }: Readonly<{ to: string; children: string }>) {
  if (to.startsWith('https://')) {
    return (
      <a href={to} target="_blank" rel="noreferrer noopener" className={textLink}>
        {children}
      </a>
    );
  }
  if (to.startsWith('#')) {
    return (
      <a href={to} className={textLink}>
        {children}
      </a>
    );
  }
  return (
    <L to={to} className={textLink}>
      {children}
    </L>
  );
}

const OPTION = /(--\S+)/;

function Code({ children }: Readonly<{ children: string }>) {
  return (
    <bdi dir="ltr" className={CLASS.code}>
      {children.split(OPTION).map((part, index) =>
        OPTION.test(part) ? (
          // oxlint-disable-next-line react/no-array-index-key -- parts are positional within one immutable string
          <span key={index} className="whitespace-nowrap">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </bdi>
  );
}

function Run({ token, to }: Readonly<{ token: RichToken; to?: string }>) {
  if (token.kind === 'link' && to) {
    return <Way to={to}>{token.value}</Way>;
  }
  if (token.kind === 'code') {
    return <Code>{token.value}</Code>;
  }
  if (token.kind === 'bright') {
    return <span className={CLASS[token.kind]}>{token.value}</span>;
  }
  return token.value;
}

export function Rich({ children, to }: Readonly<RichProps>) {
  return parseRich(children).map((token, i) => (
    // oxlint-disable-next-line react/no-array-index-key -- runs are positional within one immutable string
    <Run key={i} token={token} to={to} />
  ));
}
