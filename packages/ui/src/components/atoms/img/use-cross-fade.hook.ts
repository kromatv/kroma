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
  under: string | null;
  loadedSrc: string | null;
}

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
  // While drawing and not in an effect, which would paint one frame of the new image over nothing.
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
