// React Native has one text shadow, so each CEA-708 stroke gets an approximation. The background
// is a layer of its own (subtitle-appearance.ts).

import type { TextStyle } from 'react-native';
import type { SubEdge } from '#ui/components/organisms/player/lib/subtitle-appearance';

const HARD = '#000000';
// Not 0: Android's Paint drops a shadow of radius 0.
const HARD_EDGE = 0.01;

export function edgeStyle(edge: SubEdge): TextStyle {
  if (edge === 'shadow') {
    return {
      textShadowColor: 'rgba(0, 0, 0, 0.92)',
      textShadowOffset: { width: 0, height: 2 },
      textShadowRadius: 10,
    };
  }
  if (edge === 'uniform') {
    return {
      textShadowColor: HARD,
      textShadowOffset: { width: 0, height: 0 },
      textShadowRadius: 3,
    };
  }
  if (edge === 'raised') {
    return {
      textShadowColor: HARD,
      textShadowOffset: { width: 2, height: 2 },
      textShadowRadius: HARD_EDGE,
    };
  }
  if (edge === 'depressed') {
    return {
      textShadowColor: HARD,
      textShadowOffset: { width: -2, height: -2 },
      textShadowRadius: HARD_EDGE,
    };
  }
  return {};
}
