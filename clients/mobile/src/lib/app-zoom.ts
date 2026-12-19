import * as Device from 'expo-device';
import { Platform } from 'react-native';

const MAC_SCALE = 0.77;

/** How many times larger the app draws itself. macOS shows an iPhone and iPad
 *  app at 77% of its size, so on a Mac the app undoes that and one of its
 *  points is one point of the Mac. Everywhere else, 1. */
export const APP_ZOOM =
  Platform.OS === 'ios' && Device.deviceType === Device.DeviceType.DESKTOP ? 1 / MAC_SCALE : 1;
