import type { ReactNode } from 'react';

export interface ContainerProps {
  children: ReactNode;
  className?: string;
}

/** The width of the page, and its margins. */
export function Container({ children, className = '' }: Readonly<ContainerProps>) {
  return (
    <div className={`mx-auto w-full max-w-[75rem] px-(--gutter-web) ${className}`}>{children}</div>
  );
}
