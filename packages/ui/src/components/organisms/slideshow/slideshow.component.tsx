import { type ReactNode, useMemo, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, useWindowDimensions } from 'react-native';
import { Box, type BoxProps } from '#ui/components/atoms/box';
import { styles, useBreakpoint } from '#ui/core';
import { useTowardsEnd } from '#ui/lib/language/direction';
import { SOFT_WIPES } from '#ui/lib/mask/soft-wipe.component';
import { MovingView } from '#ui/lib/motion/animated-host';
import { ease } from '#ui/lib/motion/ease';
import { usePageMotion } from '#ui/lib/motion/page-motion.hook';
import { trackPages } from '#ui/lib/motion/page-track';
import { useReducedMotion } from '#ui/lib/motion/reduced-motion.hook';
import { PressArea } from '#ui/lib/pointer/press-area.component';
import { SlidePicture } from './slide-picture.component';
import { atRest, movedTo, settled, turnedTo } from './slides';
import { SlideContext, SlideshowContext, useSlide, useSlideshow } from './slideshow-context';

const TURN = { ms: 1400, easing: ease.turn } as const;
const STILL_TURN = { ms: 160, easing: ease.out } as const;
const GONE_AT = 0.48;

const s = styles({
  root: { overflow: 'hidden', touchAction: 'pan-y' },
});

interface SlideshowRootProps extends Omit<BoxProps, 'children'> {
  /** How many slides there are. After the last comes the first. */
  count: number;
  page: number;
  /** A swipe turned the slideshow. */
  onPageChange: (page: number) => void;
  /** The pictures, the words over them, and what stays in place while they turn. */
  children?: ReactNode;
}

type Turns = Pick<SlideshowRootProps, 'count' | 'page' | 'onPageChange'>;

function useStand({ count, page, onPageChange }: Readonly<Turns>) {
  const [stand, setStand] = useState(() => atRest({ place: 0, index: page }, count));
  if (stand.count !== count) {
    setStand(atRest({ place: stand.place, index: page }, count));
  } else if (stand.index !== page) {
    setStand(turnedTo(stand, page));
  }
  const swipeTo = (place: number) => {
    const next = movedTo(stand, place);
    setStand(next);
    onPageChange(next.index);
  };
  const settle = () => setStand(settled);
  return { stand, swipeTo, settle };
}

function useWidth(onLayout: BoxProps['onLayout']) {
  const { width: page } = useWindowDimensions();
  const [measured, setMeasured] = useState(0);
  const measure = (event: LayoutChangeEvent) => {
    setMeasured(event.nativeEvent.layout.width);
    onLayout?.(event);
  };
  return { width: measured || page, measure };
}

function useTurning(turns: Readonly<Turns>, width: number) {
  const { count } = turns;
  const still = useReducedMotion();
  const television = useBreakpoint() === 'tv';
  const { stand, swipeTo, settle } = useStand(turns);
  const reach = count > 1 ? 1 : 0;
  const { at, host, handlers } = usePageMotion({
    page: stand.place,
    stride: width,
    reach: [stand.place - reach, stand.place + reach],
    glide: still ? STILL_TURN : TURN,
    onLetGo: swipeTo,
    onGrab: settle,
    onRest: settle,
  });
  const wipes = SOFT_WIPES && !still && !television;
  const state = useMemo(
    () => ({ at, slides: stand.drawn, place: stand.place, width, wipes, still }),
    [at, stand, width, wipes, still],
  );
  return { state, host, handlers };
}

/** Pictures as wide as their page that turn into one another at a swipe, the words over them faster than the picture under. */
function Root(props: Readonly<SlideshowRootProps>) {
  const { count, page, onPageChange, onLayout, style, children, ...box } = props;
  const { width, measure } = useWidth(onLayout);
  const { state, host, handlers } = useTurning({ count, page, onPageChange }, width);

  return (
    <SlideshowContext value={state}>
      <Box ref={host} {...box} {...handlers} onLayout={measure} style={[s.root, style]}>
        {children}
      </Box>
    </SlideshowContext>
  );
}

interface SlideshowPicturesProps {
  /** A press on the picture in view, for a page a control over it opens too. */
  onPress?: () => void;
  /** Draws the picture of the slide `index`, filling the slideshow. */
  children: (index: number) => ReactNode;
}

/** The pictures, under everything else. */
function Pictures({ onPress, children }: Readonly<SlideshowPicturesProps>) {
  const { slides } = useSlideshow('Pictures');

  return (
    <>
      {slides.map((slide) => (
        <SlidePicture key={slide.place} slide={slide}>
          {children(slide.index)}
        </SlidePicture>
      ))}
      {onPress ? <PressArea onPress={onPress} style={StyleSheet.absoluteFill} /> : null}
    </>
  );
}

interface SlideshowWordsProps extends Omit<BoxProps, 'children'> {
  /** Draws the words of the slide `index`, in `Drift`s for them to travel. */
  children: (index: number) => ReactNode;
}

/** What is written over each picture. Only the slide in view is read aloud. */
function Words({ children, style, ...box }: Readonly<SlideshowWordsProps>) {
  const { slides, place } = useSlideshow('Words');
  return slides.map((slide) => (
    <SlideContext key={slide.place} value={slide}>
      <Box
        {...box}
        style={[StyleSheet.absoluteFill, style]}
        pointerEvents="none"
        aria-hidden={slide.place !== place}
      >
        {children(slide.index)}
      </Box>
    </SlideContext>
  ));
}

interface SlideshowDriftProps {
  /** How fast it goes: at 1 it keeps up with the finger, over 1 it runs ahead of it. */
  speed: number;
  children: ReactNode;
}

/** Words that travel at a speed of their own, and are gone half way to the next slide. */
function Drift({ speed, children }: Readonly<SlideshowDriftProps>) {
  const { at, width, still } = useSlideshow('Drift');
  const { place } = useSlide('Drift');
  const along = useTowardsEnd(1);
  const stops = [place - 1, place - GONE_AT, place, place + GONE_AT, place + 1];
  const opacity = trackPages(at, stops, (page) =>
    Math.max(0, 1 - Math.abs(place - page) / GONE_AT),
  );
  const translateX = trackPages(at, stops, (page) =>
    still ? 0 : along * (place - page) * width * speed,
  );

  return <MovingView style={{ opacity, transform: [{ translateX }] }}>{children}</MovingView>;
}

export type {
  SlideshowDriftProps,
  SlideshowPicturesProps,
  SlideshowRootProps,
  SlideshowWordsProps,
};

/** A slideshow whose picture, words and controls each move at their own speed. */
export const Slideshow = { Root, Pictures, Words, Drift };
