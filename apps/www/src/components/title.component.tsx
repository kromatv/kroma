import type { ReactNode } from 'react';

export interface TitleProps {
  children: ReactNode;
  className?: string;
}

function set(Tag: 'h1' | 'h2' | 'h3' | 'p', look: string) {
  return ({ children, className = '' }: Readonly<TitleProps>) => (
    <Tag className={`${look} ${className}`.trimEnd()}>{children}</Tag>
  );
}

/** The name of a page, once, at its top. */
export const PageTitle = set(
  'h1',
  'max-w-[14em] text-[clamp(2.75rem,6.7vw,6rem)] font-extrabold leading-[0.95] tracking-[-0.045em]',
);

/** The heading of a band, at the size every band of the site uses. */
export const Title = set(
  'h2',
  'text-[clamp(2.125rem,4.6vw,4rem)] font-extrabold leading-none tracking-[-0.035em]',
);

/** The heading of one panel or one column inside a band. */
export const PanelTitle = set(
  'h3',
  'text-[clamp(1.5rem,2.4vw,2.125rem)] font-extrabold leading-[1.08] tracking-[-0.03em]',
);

/** What a band says under its title. */
export const Lead = set('p', 'text-pretty text-lg leading-relaxed text-muted');
