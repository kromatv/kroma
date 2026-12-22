import { type CallRefusal, callRefusal } from '@kromatv/core';

/** One recording device the browser opened: `stream` and its `track`, which
 * a connection sends, and `stop`, which closes it. */
export interface OpenedDevice {
  stream: MediaStream;
  track: MediaStreamTrack;
}

/** Opens the browser's device that answers `asked` and gives what `from` makes
 * of it, or says why it did not open: no secure address, where the browser
 * offers none, no such device, another app holding it, or a no from the person
 * or the browser. `lost` runs if the browser takes the device back, or it is
 * unplugged. */
export async function openDevice<T>(
  asked: MediaStreamConstraints,
  { from, lost }: { from: (opened: OpenedDevice) => T; lost: () => void },
): Promise<T | CallRefusal> {
  const devices: MediaDevices | undefined = globalThis.navigator.mediaDevices;
  if (!globalThis.isSecureContext || !devices) {
    return 'insecure';
  }
  try {
    const stream = await devices.getUserMedia(asked);
    const [track] = stream.getTracks();
    track?.addEventListener('ended', lost);
    return track ? from({ stream, track }) : 'missing';
  } catch (error) {
    return callRefusal(error, 'refused');
  }
}
