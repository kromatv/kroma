import { classes, styles, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

const sDefinition = styles({
  hero: {
    paddingStart: 'var(--gutter-web)',
    paddingEnd: 'var(--gutter-web)',
    position: 'relative',
    pt: 36,
  },
  washClip: { fill: true, overflow: 'hidden', pointerEvents: 'none' },
  wash: {
    position: 'absolute',
    start: 0,
    end: 0,
    top: -80,
    height: 288,
    backgroundImage:
      'radial-gradient(48% 60% at 28% 20%, color-mix(in srgb, var(--kroma-accent-wash) 10%, transparent), transparent 70%)',
  },
  aboveWash: { position: 'relative' },
});

/** The head of the search page, under a wash of the accent. */
export function SearchHero({ children }: Readonly<{ children: ReactNode }>) {
  const s = useStyles(sDefinition);
  return (
    <div className={classes(s.hero)}>
      <div className={classes(s.washClip)}>
        <div className={classes(s.wash)} />
      </div>
      <div className={classes(s.aboveWash)}>{children}</div>
    </div>
  );
}
