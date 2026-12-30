import { crashReport } from '@kromatv/core';
import type { DeviceStore } from '@kromatv/ui/device-store';
import { Platform } from 'react-native';
import ExceptionsManager, {
  type ExceptionData,
} from 'react-native/Libraries/Core/ExceptionsManager';
import { buildInfo } from '../build-info';
import { hardware } from '../device';
import { keepCrash } from './crash-log';

function reportOf({ message, originalMessage, componentStack, extraData }: ExceptionData) {
  const { version, commit } = buildInfo;
  return crashReport(
    { message: originalMessage ?? message, stack: extraData?.rawStack, componentStack },
    {
      platform: Platform.OS,
      capturedAt: Date.now(),
      build: { version, commit },
      device: hardware(),
    },
  );
}

/** From now on, each error React Native is told of is kept in `store`, once. React Native closes
 *  the app only after that, so the error that does it is kept as well. */
export function keepCrashes(store: DeviceStore): void {
  const seen = new Set<string>();
  ExceptionsManager.unstable_setExceptionDecorator((data) => {
    if (data.name !== 'console.error' && !seen.has(data.message)) {
      seen.add(data.message);
      keepCrash(store, reportOf(data));
    }
    return data;
  });
}
