import type { ImageSourcePropType } from 'react-native';
import asleep from '../../../assets/images/kromies/asleep.webp';
import holiday from '../../../assets/images/kromies/holiday.webp';
import popcorn from '../../../assets/images/kromies/popcorn.webp';

/** Each scene as a picture, drawn as large and from as far as the live one. */
export const STILLS = { asleep, holiday, popcorn } satisfies Record<string, ImageSourcePropType>;

/** `popcorn` eats, `holiday` lies in the sun with a coconut, `asleep` wakes up when it is tapped. */
export type KromieScene = keyof typeof STILLS;
