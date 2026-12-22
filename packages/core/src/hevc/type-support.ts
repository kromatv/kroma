/** Whether this runtime says it plays a MIME type with its codecs, through Media
 * Source Extensions or in a `<video>` element. */
export function supportsType(type: string): boolean {
  return mediaSourceTakes(type) || videoElementTakes(type);
}

function mediaSourceTakes(type: string): boolean {
  return (
    typeof MediaSource !== 'undefined' &&
    typeof MediaSource.isTypeSupported === 'function' &&
    MediaSource.isTypeSupported(type)
  );
}

function videoElementTakes(type: string): boolean {
  return (
    typeof document !== 'undefined' && document.createElement('video').canPlayType(type) !== ''
  );
}
