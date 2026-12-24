/// <reference path="../types/react-native-tv.d.ts" />
import { TVEventControl } from 'react-native';
import { sharedLease } from '#ui/core/shared-lease';

/** An app host owns the native Menu switch; nested consumers take leases. */
export function createMenuKeys() {
  return {
    hold: sharedLease(() => {
      TVEventControl?.enableTVMenuKey?.();
      return () => TVEventControl?.disableTVMenuKey?.();
    }),
  };
}
