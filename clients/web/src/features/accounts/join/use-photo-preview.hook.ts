import { useEffect, useState } from 'react';

/** The address a picked photo is drawn from, let go of once another photo takes
 * its place or the page closes. */
export function usePhotoPreview() {
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(
    () => () => {
      if (preview) {
        URL.revokeObjectURL(preview);
      }
    },
    [preview],
  );
  const show = (photo: File | null) => setPreview(photo ? URL.createObjectURL(photo) : null);
  return { preview, show };
}
