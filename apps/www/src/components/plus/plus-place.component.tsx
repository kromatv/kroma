import type { ReactNode } from 'react';

/** The name of a thing in a scene, in a pill over it. */
export function Place({
  children,
  className,
}: Readonly<{ children: ReactNode; className: string }>) {
  return (
    <p
      dir="auto"
      className={`absolute whitespace-nowrap rounded-full border border-white/12 bg-black/70 px-3.5 py-2 text-xs font-semibold text-text shadow-pop backdrop-blur-md sm:text-sm ${className}`}
    >
      {children}
    </p>
  );
}
