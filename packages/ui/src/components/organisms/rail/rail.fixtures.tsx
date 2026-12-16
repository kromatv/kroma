import { useState } from 'react';

import { Focusable } from '#ui/components/atoms/focusable';

import { Box } from '#ui/components/atoms/box';

import { Text } from '#ui/components/atoms/text';

import { MediaCard } from '#ui/components/molecules/media-card';

import { styles } from '#ui/core';

import { useStyles } from '#ui/core/styles';

import { stillArt } from '#ui/lib/image/sample-art';

import { Rail } from './rail.component';

export const TINT = ['#3A2E4F', '#1B1524'] as const;

export function SelectableRail({
  title,
  count,
  virtualised,
  gap,
  inset,
}: Readonly<{
  title: string;
  count: number;
  virtualised: boolean;
  gap: number;
  inset: number;
}>) {
  const [picked, setPicked] = useState<string | null>(null);
  const cards = Array.from({ length: count }, (_, index) => `Title ${index + 1}`).map(
    (name, index) => (
      <MediaCard
        key={name}
        title={name}
        overline="Science fiction"
        art={stillArt(index)}
        tint={TINT}
        progress={index === 0 ? 0.35 : null}
        watched={index === 1}
        onPress={() => setPicked(name)}
      />
    ),
  );
  return (
    <Box gap={14}>
      {virtualised ? (
        // The row is a part, so the windowed one is named rather than switched
        // on by a prop.
        <Rail.Root gap={gap} inset={inset}>
          <Rail.Title variant="subheadingTv">{title}</Rail.Title>
          {/* The pitch is the tile width PLUS the gap after it. */}
          <Rail.List pitch={320 + gap} height={180}>
            {cards}
          </Rail.List>
        </Rail.Root>
      ) : (
        <Rail.Root gap={gap} inset={inset}>
          <Rail.Title>{title}</Rail.Title>
          {cards}
        </Rail.Root>
      )}
      <Text variant="meta" color="textDim">
        {picked ? `Selected: ${picked}` : 'Select a tile - remote, tap or click.'}
      </Text>
    </Box>
  );
}

const SLIDES = [1, 2, 3, 4, 5];

const sDefinition = styles({
  slide: { h: '100%', radius: 'xl', bg: 'surface2', border: 'border', center: true },
});

export function Slide({ n, onPress }: Readonly<{ n: number; onPress?: () => void }>) {
  const s = useStyles(sDefinition);
  return (
    <Focusable label={`Slide ${n}`} onPress={onPress} style={s.slide}>
      <Text variant="hero">{n}</Text>
    </Focusable>
  );
}

export function Slides({
  width,
  perView = 1,
  gap = 8,
  onValueChange,
}: Readonly<{
  width: number;
  perView?: number;
  gap?: number;
  onValueChange?: (next: number) => void;
}>) {
  const pitch = width / perView;
  return (
    <Box w={width}>
      <Rail.Root gap={gap} inset={0} onValueChange={onValueChange}>
        <Rail.List pitch={pitch} height={pitch - gap}>
          {SLIDES.map((n) => (
            <Slide key={n} n={n} />
          ))}
        </Rail.List>
      </Rail.Root>
    </Box>
  );
}

export function SlideCounter() {
  const [current, setCurrent] = useState(0);
  return (
    <Box gap={8} align="center">
      <Slides width={320} onValueChange={setCurrent} />
      <Text variant="meta" color="textMuted">
        Slide {current + 1} of {SLIDES.length}
      </Text>
    </Box>
  );
}

export function SlideEvents() {
  const [events, setEvents] = useState<readonly { id: number; slide: number }[]>([]);
  const hear = (next: number) =>
    setEvents((all) => [{ id: (all[0]?.id ?? 0) + 1, slide: next + 1 }, ...all].slice(0, 3));
  return (
    <Box gap={8}>
      <Slides width={320} onValueChange={hear} />
      {events.map((event) => (
        <Text key={event.id} variant="meta" color="textMuted">
          Selected slide {event.slide}
        </Text>
      ))}
    </Box>
  );
}

export function VerticalSlides() {
  return (
    <Box w={320} h={270}>
      <Rail.Root orientation="vertical" gap={8} inset={0}>
        {SLIDES.map((n) => (
          <Box key={n} h={120}>
            <Slide n={n} />
          </Box>
        ))}
      </Rail.Root>
    </Box>
  );
}
