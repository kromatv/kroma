// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { filled, outline } from './path-glyph';
import { sent } from './svg-hosts.fixture';

vi.mock('react-native-svg', () => import('./svg-hosts.fixture'));

const { default: extractProps } = await vi.importActual<{
  default: (props: object, ref: object) => { propList: string[]; fill: object };
}>('react-native-svg/src/lib/extract/extractProps');
const { default: extractViewBox } = await vi.importActual<{
  default: (props: { viewBox: string }) => object;
}>('react-native-svg/src/lib/extract/extractViewBox');

beforeEach(() => {
  sent.svg.length = 0;
  sent.path.length = 0;
});

const PEN = { strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

describe('a path glyph on a device', () => {
  it('sends the frame react-native-svg would', () => {
    const Check = outline('check', 'M5 12l5 5');

    render(<Check size={32} opacity={0.5} style={{ marginTop: 1 }} />);

    expect(sent.svg).toEqual([
      {
        ...extractViewBox({ viewBox: '0 0 24 24' }),
        bbWidth: 32,
        bbHeight: 32,
        style: [{ width: 32, height: 32, opacity: 0.5 }, { marginTop: 1 }],
      },
    ]);
  });

  it('sends the paint react-native-svg would for an outline', () => {
    const Check = outline('check', 'M5 12l5 5');

    render(<Check color="#ff0000" strokeWidth={1.5} />);

    const { propList, ...paint } = extractProps(
      { fill: 'none', stroke: '#ff0000', strokeWidth: 1.5, ...PEN },
      {},
    );
    expect(sent.path).toEqual([
      { ...paint, propList: expect.arrayContaining(propList), d: 'M5 12l5 5' },
    ]);
  });

  it('sends the paint react-native-svg would for solid shapes', () => {
    const Heart = filled('heart-filled', 'M1 1h2v2z', 'M4 4h2v2z');

    render(<Heart color="#ff0000" />);

    const paint = extractProps({ fill: '#ff0000', stroke: 'none' }, {});
    expect(sent.path).toEqual([
      { ...paint, d: 'M1 1h2v2z' },
      { ...paint, d: 'M4 4h2v2z' },
    ]);
  });

  it('keeps the paint a path has of its own, in the colour of the glyph', () => {
    const dot = { d: 'M1 1h1', fill: 'currentColor', stroke: 'none', opacity: '.5' };
    const Dot = outline('dot', 'M0 0h2', dot);

    render(<Dot color="#ff0000" />);

    const own = extractProps({ fill: '#ff0000', stroke: 'none', opacity: 0.5 }, {});
    expect(sent.path[1]).toMatchObject({ fill: own.fill, stroke: null, opacity: 0.5 });
  });
});
