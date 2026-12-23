import { useEffect, useEffectEvent, useState } from 'react';

interface CrossFade {
  loaded: boolean;
  errored: boolean;
  under: string | null;
  markLoaded: () => void;
  markErrored: () => void;
}

interface CrossFadeOptions {
  crossFade: boolean;
  watched: boolean;
}

interface Fade {
  src: string | null;
  loaded: boolean;
  errored: boolean;
  /** The image that leaves, kept under the one that comes until it covers it. */
  under: string | null;
  /** The last image that was seen to load. */
  loadedSrc: string | null;
}

/** The fade once `src` replaces the image on show: from nothing, unless the
 *  image before it is there to be faded from. */
function fadeTo(src: string | null, { loadedSrc }: Fade, { crossFade }: CrossFadeOptions): Fade {
  const covers = crossFade && Boolean(src) && loadedSrc !== src;
  return { src, loaded: false, errored: false, under: covers ? loadedSrc : null, loadedSrc };
}

function useCrossFade(src: string | null, duration: number, options: CrossFadeOptions): CrossFade {
  const [fade, setFade] = useState<Fade>({
    src,
    loaded: false,
    errored: false,
    under: null,
    loadedSrc: null,
  });
  // Adjusted during render, not in an effect: a post-commit update would paint
  // one frame of the new (transparent) image over nothing, which reads as a
  // flicker.
  if (fade.src !== src) {
    setFade(fadeTo(src, fade, options));
  }
  const { loaded, errored, under } = fade;

  useEffect(() => {
    if (!loaded || under === null) {
      return undefined;
    }
    const id = setTimeout(() => setFade((was) => ({ ...was, under: null })), duration);
    return () => clearTimeout(id);
  }, [loaded, under, duration]);

  const markLoaded = useEffectEvent(() => {
    if (options.crossFade || options.watched) {
      setFade((was) =>
        was.loaded && was.loadedSrc === src ? was : { ...was, loaded: true, loadedSrc: src },
      );
    }
  });

  const markErrored = useEffectEvent(() => {
    setFade((was) => ({ ...was, errored: true, under: null }));
  });

  return { loaded, errored, under, markLoaded, markErrored };
}

export { useCrossFade };
