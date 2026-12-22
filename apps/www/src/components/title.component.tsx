import type { ReactNode } from 'react';

export interface TitleProps {
  children: ReactNode;
  className?: string;
}

const joined = (...names: (string | undefined)[]) => names.filter(Boolean).join(' ');

/** The name of a page, once, at its top. */
export function PageTitle({ children, className }: Readonly<TitleProps>) {
  return (
    <h1
      className={joined(
        'max-w-[14em] text-[clamp(2.75rem,6.7vw,6rem)] font-extrabold leading-[0.95] tracking-[-0.045em]',
        className,
      )}
    >
      {children}
    </h1>
  );
}

/** The heading of a band, at the size every band of the site uses. */
export function Title({ children, className }: Readonly<TitleProps>) {
  return (
    <h2
      className={joined(
        'text-[clamp(2.125rem,4.6vw,4rem)] font-extrabold leading-none tracking-[-0.035em]',
        className,
      )}
    >
      {children}
    </h2>
  );
}

/** What a band says under its title. */
export function Lead({ children, className }: Readonly<TitleProps>) {
  return (
    <p className={joined('text-pretty text-lg leading-relaxed text-muted', className)}>
      {children}
    </p>
  );
}
