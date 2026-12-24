import { sharedStyle, styles, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { classes } from '../style/classed';
import { gradient } from '../style/css';
import { useLineGradient } from '../language/direction';
import { useKitSettings } from '../kit-settings';
import { StaticView } from '../host/static-view.component';
import { veilBitmap } from './veil-bitmap';

const sDefinition = styles({
  layer: { fill: true, pointerEvents: 'none' },
  clip: { overflow: 'hidden' },
  bitmap: {
    absolute: true,
    top: '-2%',
    start: '-2%',
    width: '104%',
    height: '104%',
    pointerEvents: 'none',
    willChange: 'transform',
  },
});

/** The ramp drawn once into a small bitmap stretched over the box when the kit's
 * `veilBitmap` asks for one, or as CSS otherwise and where it cannot be drawn.
 * The bitmap reaches past every side of the box: a compositor that stretches it
 * fades its outermost pixels, which let a line of the picture through. */
export function VeilLayer({ ramp: written }: Readonly<{ ramp: string }>) {
  const ramp = useLineGradient(written);
  const scope = useStyleScope();
  const s = useStyles(sDefinition);
  const { veilBitmap: drawsBitmap } = useKitSettings();
  const bitmap = drawsBitmap ? veilBitmap(ramp) : null;
  if (!bitmap) {
    return <StaticView style={[s.layer, sharedStyle(`veil:${ramp}`, gradient(ramp), scope)]} />;
  }
  return (
    <StaticView style={[s.layer, s.clip]}>
      <img src={bitmap} alt="" aria-hidden draggable={false} className={classes(s.bitmap)} />
    </StaticView>
  );
}
