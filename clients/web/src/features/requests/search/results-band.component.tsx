import { classes, styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

const s = styles({
  band: {
    mb: 36,
    animationKeyframes: 'fade-in',
    animationDuration: '250ms',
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
      {/* Still an <h2>: <Text accessibilityRole="header"> can only render an h1. */}
      <h2 className={classes(s.heading)}>{heading}</h2>
      {children}
    </section>
  );
}
