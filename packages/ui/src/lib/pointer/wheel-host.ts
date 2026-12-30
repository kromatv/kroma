import { Platform } from 'react-native';

const COMPUTERS = ['linux', 'macos', 'windows'];

// The wheel of an LG remote turns one way only.
const TURNING_HOSTS: Record<'x' | 'y', ReadonlySet<string>> = {
  x: new Set(COMPUTERS),
  y: new Set([...COMPUTERS, 'webos']),
};

/** Whether a wheel, a trackpad or a finger turns a `ScrollView` along `axis` and tells nothing else
 *  of it, as it does under the runtime of the LG and computer apps. */
export const scrollersTurn = (axis: 'x' | 'y'): boolean =>
  Platform.isTV && TURNING_HOSTS[axis].has(Platform.OS);
