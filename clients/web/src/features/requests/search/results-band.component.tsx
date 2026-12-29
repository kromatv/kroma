import { classes, styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

const s = styles({
  band: {
    mb: 36,
    animationKeyframes: 'fade-in',
    animationDuration: 'var(--dur-base)',
    animationTimingFunction: 'var(--ease-out)',
  },
  heading: { m: 0 },
});

interface ResultsBandProps {
  heading: ReactNode;
  label?: string;
  children: ReactNode;
}

/** One part of what a search found, under its heading. */
export function ResultsBand({ heading, label, children }: Readonly<ResultsBandProps>) {
  return (
    <section className={classes(s.band)} aria-label={label}>
      <h2 className={classes(s.heading)}>{heading}</h2>
      {children}
    </section>
  );
}
