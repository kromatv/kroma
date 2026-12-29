import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { styles } from '#ui/core';
import { useTowardsEnd } from '#ui/lib/language/direction';
import { SoftWipe } from '#ui/lib/mask/soft-wipe.component';
import { MovingView } from '#ui/lib/motion/animated-host';
import { ease } from '#ui/lib/motion/ease';
import { GlideView } from '#ui/lib/motion/glide-view.component';
import { inSight, trackPages } from '#ui/lib/motion/page-track';
import { AWAY, driftTravel, fadedIn, pictureTravel, windowTravel } from './slide-travel';
import type { Slide } from './slides';
import { useSlideshow } from './slideshow-context';

const SOFT_SHARE = 0.72;
const PUSH_MS = 9000;
const AT_REST = 1.05;
const PUSHED = 1.1;
const DIMMED = 0.16;

const s = styles({
  frame: { fill: true, overflow: 'hidden' },
  dim: { fill: true, bg: 'black', pointerEvents: 'none' },
});

interface SlidePictureProps {
  slide: Slide;
  children: ReactNode;
}

function useTrack(place: number) {
  const { at } = useSlideshow('Pictures');
  const stops = AWAY.map((away) => place - away);
  return (valueAt: (away: number) => number) =>
    trackPages(at, stops, (page) => valueAt(place - page));
}

function Pushed({ slide, children }: Readonly<SlidePictureProps>) {
  const { place, still } = useSlideshow('Pictures');
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <GlideView
      scale={drawn && !still && slide.place === place ? PUSHED : AT_REST}
      ms={PUSH_MS}
      easing={ease.drift}
      still={still}
      style={StyleSheet.absoluteFill}
    >
      {children}
    </GlideView>
  );
}

function Dim({ place }: Readonly<{ place: number }>) {
  const opacity = useTrack(place)((away) => Math.max(0, -away) * DIMMED);
  return (
    <MovingView style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents="none">
      <Box style={s.dim} />
    </MovingView>
  );
}

function WipedPicture({ slide, children }: Readonly<SlidePictureProps>) {
  const { width } = useSlideshow('Pictures');
  const along = useTowardsEnd(1);
  const track = useTrack(slide.place);
  const room = { width, soft: Math.round(width * SOFT_SHARE) };
  const side = along === 1 ? 'left' : 'right';
  const windowX = track((away) => along * windowTravel(room, away));
  const pictureX = track((away) => along * (pictureTravel(room, away) - windowTravel(room, away)));

  return (
    <MovingView style={[StyleSheet.absoluteFill, { transform: [{ translateX: windowX }] }]}>
      <SoftWipe soft={room.soft} side={side}>
        <View style={[StyleSheet.absoluteFill, { [side]: room.soft }]}>
          <MovingView style={[StyleSheet.absoluteFill, { transform: [{ translateX: pictureX }] }]}>
            <Pushed slide={slide}>{children}</Pushed>
          </MovingView>
        </View>
        <Dim place={slide.place} />
      </SoftWipe>
    </MovingView>
  );
}

function FadedPicture({ slide, children }: Readonly<SlidePictureProps>) {
  const { width, still } = useSlideshow('Pictures');
  const along = useTowardsEnd(1);
  const track = useTrack(slide.place);
  const translateX = track((away) => (still ? 0 : along * driftTravel(width, away)));

  return (
    <MovingView
      style={[StyleSheet.absoluteFill, { opacity: track(fadedIn), transform: [{ translateX }] }]}
    >
      <Pushed slide={slide}>{children}</Pushed>
    </MovingView>
  );
}

/** A picture on its way in, at rest and on its way out, in the way the device can draw. */
export function SlidePicture(props: Readonly<SlidePictureProps>) {
  const { at, wipes } = useSlideshow('Pictures');
  const Picture = wipes ? WipedPicture : FadedPicture;

  return (
    <MovingView style={[s.frame, { opacity: inSight(at, props.slide.place) }]} pointerEvents="none">
      <Picture {...props} />
    </MovingView>
  );
}
