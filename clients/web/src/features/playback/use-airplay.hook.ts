import { type RefObject, useCallback, useEffect, useState } from 'react';

/** Whether Safari reports an AirPlay screen in reach, whether one has the
 *  picture, and its picker, which Safari opens only from inside the press that
 *  asked for it. */
export interface AirPlay {
  available: boolean;
  active: boolean;
  show: () => void;
}

interface AirPlayPicker {
  webkitShowPlaybackTargetPicker: () => void;
}

const AVAILABILITY_CHANGED = 'webkitplaybacktargetavailabilitychanged';
const WIRELESS_CHANGED = 'webkitcurrentplaybacktargetiswirelesschanged';

function hasPicker(v: HTMLVideoElement): v is HTMLVideoElement & AirPlayPicker {
  return (
    'webkitShowPlaybackTargetPicker' in v && typeof v.webkitShowPlaybackTargetPicker === 'function'
  );
}

function isWireless(v: HTMLVideoElement): boolean {
  return (
    'webkitCurrentPlaybackTargetIsWireless' in v && v.webkitCurrentPlaybackTargetIsWireless === true
  );
}

function reportsAvailable(event: Event): boolean {
  return 'availability' in event && event.availability === 'available';
}

/**
 * AirPlay over the `<video>` in `videoRef`, through Safari's own API.
 * `surfaceKey` is the key the element is mounted under: a remounted element is
 * not on AirPlay until it says so. Another browser has no picker, and the hook
 * reports nothing there.
 */
export function useAirPlay(
  videoRef: RefObject<HTMLVideoElement | null>,
  surfaceKey: string,
): AirPlay {
  const [available, setAvailable] = useState(false);
  const [wireless, setWireless] = useState({ surfaceKey, on: false });
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !hasPicker(v)) {
      return undefined;
    }
    const onAvailability = (event: Event) => setAvailable(reportsAvailable(event));
    const onWireless = () => setWireless({ surfaceKey, on: isWireless(v) });
    onWireless();
    v.addEventListener(AVAILABILITY_CHANGED, onAvailability);
    v.addEventListener(WIRELESS_CHANGED, onWireless);
    return () => {
      v.removeEventListener(AVAILABILITY_CHANGED, onAvailability);
      v.removeEventListener(WIRELESS_CHANGED, onWireless);
    };
  }, [videoRef, surfaceKey]);
  const show = useCallback(() => {
    const v = videoRef.current;
    if (v && hasPicker(v)) {
      v.webkitShowPlaybackTargetPicker();
    }
  }, [videoRef]);
  return { available, active: wireless.surfaceKey === surfaceKey && wireless.on, show };
}
