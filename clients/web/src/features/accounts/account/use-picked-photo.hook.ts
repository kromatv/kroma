import { useState } from 'react';

interface PickedPhoto {
  file: File;
  url: string;
}

/** The photo picked from the device and a local address to show it at, which is
 *  released once the photo is let go of. */
export function usePickedPhoto() {
  const [picked, setPicked] = useState<PickedPhoto | null>(null);

  const pick = (file: File | undefined) => {
    if (file) {
      setPicked({ file, url: URL.createObjectURL(file) });
    }
  };

  const close = () => {
    if (picked) {
      URL.revokeObjectURL(picked.url);
    }
    setPicked(null);
  };

  return { picked, pick, close };
}
