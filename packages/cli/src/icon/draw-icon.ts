import {
  drawingOf,
  type Fetcher,
  type Glyph,
  type Ground,
  GROUNDS,
  groundCalled,
  type IconDesign,
  iconifyDrawing,
  inkOn,
  isTabler,
  Letters,
  type TablerIcons,
  tablerDrawing,
  withGlyph,
  withStroke,
} from '@kromatv/icon-studio';
import type { IconRequest } from './icon-request';

/** Where the glyph a request names comes from. */
export interface GlyphSources {
  tabler: () => Promise<TablerIcons>;
  fetcher: Fetcher;
  drawing: (path: string) => string;
}

const HEX = /^#[\da-f]{6}$/i;
const USUAL_ANGLE = 45;

function inkFrom(option: string, typed: string): string {
  if (!HEX.test(typed)) {
    throw new Error(`--${option} takes a colour like #3F5EFB, not ${typed}`);
  }
  return typed.toUpperCase();
}

const groundInk = (typed: string) => inkFrom('ground', typed.trim());

function groundFrom(typed: string): Ground {
  const named = groundCalled(typed);
  if (named) {
    return named;
  }
  if (!typed.startsWith('#')) {
    const names = GROUNDS.map(({ id }) => id).join(', ');
    throw new Error(`--ground takes colours like #3F5EFB,#FC466B or one of ${names}`);
  }
  if (!typed.includes(',')) {
    return { kind: 'plain', ink: groundInk(typed) };
  }
  const inks = typed.split(',').map(groundInk);
  const stops = inks.map((ink, place) => ({ ink, at: place / (inks.length - 1) }));
  return { kind: 'linear', stops, angle: USUAL_ANGLE };
}

const turned = (ground: Ground, angle: number | undefined): Ground =>
  ground.kind === 'linear' && angle !== undefined ? { ...ground, angle } : ground;

async function iconCalled(name: string, sources: GlyphSources): Promise<Glyph> {
  const drawing = isTabler(name)
    ? tablerDrawing(await sources.tabler(), name)
    : await iconifyDrawing(name, sources.fetcher);
  if (!drawing) {
    throw new Error(`no icon is called ${name}: look for one with kroma icon --search <words>`);
  }
  return drawing;
}

function lettersFrom(typed: string): Glyph {
  const read = Letters.safeParse(typed);
  if (!read.success) {
    throw new Error('--letters takes one to three letters without accents, or digits');
  }
  return { kind: 'letters', text: read.data, weight: '700' };
}

async function glyphFrom(request: IconRequest, sources: GlyphSources): Promise<Glyph | null> {
  if (request.icon !== undefined) {
    return await iconCalled(request.icon, sources);
  }
  if (request.letters !== undefined) {
    return lettersFrom(request.letters);
  }
  return request.drawing === undefined
    ? null
    : drawingOf(sources.drawing(request.drawing), request.drawing);
}

const share = (percent: number | undefined, before: number) =>
  percent === undefined ? before : percent / 100;

function stroked(design: IconDesign, stroke: number | undefined): IconDesign {
  const { glyph } = design;
  return stroke === undefined || glyph.kind === 'letters'
    ? design
    : { ...design, glyph: withStroke(glyph, stroke) };
}

/** `design` with what `request` asks for, and everything else as it was. On
 *  another ground the glyph turns white or near black, whichever reads, unless
 *  the request names its ink. */
export async function drawIcon(
  design: IconDesign,
  request: IconRequest,
  sources: GlyphSources,
): Promise<IconDesign> {
  const ground = request.ground === undefined ? design.ground : groundFrom(request.ground);
  const readable = request.ground === undefined ? design.ink : inkOn(ground);
  const glyph = await glyphFrom(request, sources);
  const drawn = glyph ? withGlyph(design, glyph) : design;
  return {
    ...stroked(drawn, request.stroke),
    ground: turned(ground, request.angle),
    ink: request.ink === undefined ? readable : inkFrom('ink', request.ink),
    size: share(request.size, drawn.size),
    turn: request.turn ?? design.turn,
    shadow: share(request.shadow, design.shadow),
    gloss: share(request.gloss, design.gloss),
    grain: share(request.grain, design.grain),
  };
}
