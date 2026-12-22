import { L } from '#site/components/localized-link';
import { parseRich, type RichToken } from '#site/lib/rich';

const CLASS: Record<Exclude<RichToken['kind'], 'text' | 'link'>, string> = {
  code: 'font-mono text-[0.92em] text-text',
  bright: 'text-text',
};

export interface RichProps {
  children: string;
  /** Where the words in brackets lead. */
  to?: string;
}

function Run({ token, to }: Readonly<{ token: RichToken; to?: string }>) {
  if (token.kind === 'link' && to) {
    return <L to={to}>{token.value}</L>;
  }
  if (token.kind === 'code' || token.kind === 'bright') {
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
