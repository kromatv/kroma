import type { ReactNode } from 'react';
import { resolveStyles, type StyleScope, sharedStyle, styles } from '#ui/core';
import type { ArtLayersInput } from '#ui/lib/image/art-layers-types';
import { markImageReady } from '#ui/lib/image/image-ready';
import { awaitReveal, REVEAL, reveal } from '#ui/lib/image/image-reveal';
import { classes } from '#ui/lib/style/classed';

type Layer = Parameters<typeof classes>;

// Chrome doesn't reliably clip a border-radius on a composited descendant, and
// an <img> is exactly that, so the image rounds itself too.
const sDefinition = styles({
  layer: { fill: true, width: '100%', height: '100%' },
  cover: { objectFit: 'cover' },
  contain: { objectFit: 'contain' },
  layered: { willChange: 'opacity' },
});

const fadeIn = (duration: number, scope: StyleScope) =>
  sharedStyle(
    `img:reveal:${duration}`,
    {
      transitionProperty: 'opacity',
      transitionDuration: `${duration}ms`,
      transitionTimingFunction: 'ease',
    },
    scope,
  );

function layerOf({ fit, position, radius, layered }: ArtLayersInput, scope: StyleScope): Layer {
  const s = resolveStyles(sDefinition, scope);
  return [
    s.layer,
    s[fit],
    sharedStyle(`img:position:${position}`, { objectPosition: position }, scope),
    radius === undefined ? null : sharedStyle(`img:radius:${radius}`, { radius }, scope),
    layered ? s.layered : null,
  ];
}

function heldLayer(src: string, className: string | undefined): ReactNode {
  return <img key="under" src={src} alt="" aria-hidden draggable={false} className={className} />;
}

function artLayer(
  at: Readonly<ArtLayersInput>,
  src: string,
  className: string | undefined,
): ReactNode {
  const covered = () => at.onCovered?.(src);
  const shown = () => {
    at.markLoaded();
    covered();
  };
  return (
    <img
      key={src}
      src={src}
      alt={at.alt}
      {...{ [REVEAL]: 'wait' }}
      ref={(img) => (img ? awaitReveal(img, src, shown) : undefined)}
      loading={at.priority ? 'eager' : 'lazy'}
      fetchPriority={at.priority ? 'high' : undefined}
      decoding="async"
      draggable={false}
      onLoad={(event) => {
        markImageReady(src);
        reveal(event.currentTarget);
        at.markLoaded();
        if (at.onCovered) {
          setTimeout(covered, at.duration);
        }
        at.onLoad?.();
      }}
      onError={at.onError}
      className={className}
    />
  );
}

function webLayers(at: Readonly<ArtLayersInput>, scope: StyleScope): ReactNode {
  const layer = layerOf(at, scope);
  const { src, under } = at;
  return (
    <>
      {under && under !== src ? heldLayer(under, classes(...layer)) : null}
      {src && !at.errored ? artLayer(at, src, classes(...layer, fadeIn(at.duration, scope))) : null}
    </>
  );
}

export { webLayers };
