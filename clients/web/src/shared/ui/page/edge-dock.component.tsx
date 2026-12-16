import type { EdgeDockProps } from '@kromatv/app';
import { classes, styles, useStyles } from '@kromatv/ui/kit';

const sDefinition = styles({
  dock: {
    position: 'fixed',
    top: 0,
    bottom: 0,
    end: 10,
    zIndex: 30,
    marginTop: 'auto',
    marginBottom: 'auto',
    height: 'fit-content',
    userSelect: 'none',
    touchAction: 'none',
  },
});

/** Pins its children to the window's end edge, centred down it, over the document as it scrolls. */
export function EdgeDock({ children }: Readonly<EdgeDockProps>) {
  const s = useStyles(sDefinition);

  return <div className={classes(s.dock)}>{children}</div>;
}
