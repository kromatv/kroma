import { type RefObject, useCallback, useEffect, useState } from 'react';

/** Whether the AirPlay picker may be offered, whether an AirPlay screen has the
 *  picture, and the picker, which Safari opens only from inside the press that
 *  asked for it. */
export interface AirPlay {
  available: boolean;
  active: boolean;
  show: () => void;
}

/** The `<video>` element's mount: the key it is mounted under, and whether it
 *  plays a source an AirPlay screen can carry (a file, or Safari's own HLS). */
export interface AirPlaySurface {
  key: string;
  native: boolean;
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

function useSafariTarget(videoRef: RefObject<HTMLVideoElement | null>, surfaceKey: string) {
  const [available, setAvailable] = useState(false);
  const [wireless, setWireless] = useState({ surfaceKey, on: false });
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !hasPicker(v)) {
      return undefined;
    }
    v.setAttribute('x-webkit-airplay', 'allow');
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
  return { available, wireless: wireless.surfaceKey === surfaceKey && wireless.on };
}

/**
 * AirPlay over the `<video>` in `videoRef`, through Safari's own API. A
 * remounted element is not on AirPlay until it says so. Another browser has no
 * picker, and the hook reports nothing there.
 */
export function useAirPlay(
  videoRef: RefObject<HTMLVideoElement | null>,
  surface: AirPlaySurface,
): AirPlay {
  const target = useSafariTarget(videoRef, surface.key);
  const show = useCallback(() => {
    const v = videoRef.current;
    if (v && hasPicker(v)) {
      v.webkitShowPlaybackTargetPicker();
    }
  }, [videoRef]);
  return { available: target.available && surface.native, active: target.wireless, show };
}
