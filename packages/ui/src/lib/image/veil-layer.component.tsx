import { View } from 'react-native';
import { sharedStyle, styles, useStyleScope } from '#ui/core';
import { gradient } from '../style/css';
import { useLineGradient } from '../language/direction';

const s = styles({ layer: { fill: true, pointerEvents: 'none' } });

/** The ramp as a gradient React Native draws itself. */
export function VeilLayer({ ramp: written }: Readonly<{ ramp: string }>) {
  const ramp = useLineGradient(written);
  const scope = useStyleScope();
  return <View style={[s.layer, sharedStyle(`veil:${ramp}`, gradient(ramp), scope)]} />;
}
