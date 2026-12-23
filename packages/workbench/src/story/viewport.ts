// The frames a story can be viewed in, and the arithmetic behind the stage:
// how wide a story is drawn, how far a frame is scaled, and how thick a border
// has to be asked for to come out one pixel after that. `canvas.component.tsx` draws it.

import type { IconName } from '@kromatv/ui/kit';
import { CANVAS, type ColorToken } from '@kromatv/ui/tokens';
import type { StoryWidth } from './story';

interface Size {
  width: number;
  height: number;
}

interface Viewport {
  label: string;
  glyph: IconName;
  // `null` on `fit`: the component at its authored size.
  size: Size | null;
  rotatable: boolean;
}

// The frames a story can be viewed in; the toolbar menu, the frame and its
// caption all read from here.
const VIEWPORTS: Record<string, Viewport> = {
  fit: { label: 'Fit', glyph: 'frame', size: null, rotatable: false },
  tv: {
    label: 'TV',
    glyph: 'device-tv',
    size: { width: CANVAS.width, height: CANVAS.height },
    rotatable: false,
  },
  phone: {
    label: 'Phone',
    glyph: 'device-mobile',
    size: { width: 390, height: 844 },
    rotatable: true,
  },
  tablet: {
    label: 'Tablet',
    glyph: 'device-ipad',
    size: { width: 834, height: 1112 },
    rotatable: true,
  },
};

type ViewportName = 'fit' | 'tv' | 'phone' | 'tablet';

const SURFACES = ['bg', 'surface1', 'surface2'] as const satisfies readonly ColorToken[];

// How much casing is drawn around a device frame.
const BEZEL = 10;

function frameSize(viewport: ViewportName, rotate: boolean): Size | null {
  const size = VIEWPORTS[viewport]?.size;
  if (!size) {
    return null;
  }
  return rotate ? { width: size.height, height: size.width } : size;
}

function canRotate(viewport: ViewportName): boolean {
  return VIEWPORTS[viewport]?.rotatable === true;
}

// A border width that comes out one real pixel after the stage's scale transform, clamped so a
// very small stage does not ask for a 6px border.
function hairline(scale: number): number {
  return Math.min(3, 1 / Math.max(scale, 0.2));
}

const FRAME_MARGIN = 64;

function fitting(room: number, size: number): number {
  return room ? (room - FRAME_MARGIN) / (size + BEZEL * 2) : 1;
}

/** How far a device and its casing shrink to fit the area. Never above 1, and 1
 * while the area is still to be measured. */
function frameScale(area: Size, device: Size): number {
  return Math.min(1, fitting(area.width, device.width), fitting(area.height, device.height));
}

/** What a component wider than its room shrinks to, or null when it fits. */
function shrunkTo(natural: Size, room: number): ({ scale: number } & Partial<Size>) | null {
  if (room <= 0 || natural.width <= room) {
    return null;
  }
  const scale = room / natural.width;
  return {
    scale,
    width: Math.round(natural.width * scale),
    height: natural.height ? Math.round(natural.height * scale) : undefined,
  };
}

interface WidthBounds {
  min?: number;
  max?: number;
}

const UNMEASURED = Number.POSITIVE_INFINITY;

// `min` wins over the room there is, and the overflow becomes a scroll.
function widthWithin({ min, max }: WidthBounds, room: number): number | undefined {
  return room === UNMEASURED ? min : Math.max(Math.min(room, max ?? room), min ?? 0);
}

// The width to give a story and whether the stage has to scroll to fit it. A story that
// declares a width is never scaled: react-native-web implements `onLayout` with
// `getBoundingClientRect`, which is post-transform, so a self-measuring component inside a
// `scale(0.8)` reads 0.8 of its real width while its children lay out against the full one.
function stageWidth(
  spec: StoryWidth | undefined,
  available: number,
): { width?: number; scroll: boolean } {
  if (spec === undefined) {
    return { scroll: false };
  }
  const room = available > 0 ? available : UNMEASURED;
  const bounds = spec === 'fill' ? {} : spec;
  const width = typeof bounds === 'number' ? bounds : widthWithin(bounds, room);
  return { width, scroll: width !== undefined && width > room };
}

export type { Size, ViewportName };
export {
  BEZEL,
  canRotate,
  frameScale,
  frameSize,
  hairline,
  shrunkTo,
  SURFACES,
  stageWidth,
  VIEWPORTS,
};
