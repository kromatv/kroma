import { useEffect, useState } from 'react';

/** Whether the page is in fullscreen, from the first render on. */
export function useFullscreenState(): boolean {
  const [fullscreen, setFullscreen] = useState(() => Boolean(document.fullscreenElement));
  useEffect(() => {
    const read = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', read);
    return () => document.removeEventListener('fullscreenchange', read);
  }, []);
  return fullscreen;
}
