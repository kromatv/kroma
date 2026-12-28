import { TO_THE_CORNERS } from './ground';
import type { Ground } from './icon-design';

export interface NamedGround {
  id: string;
  ground: Ground;
}

const spread = (inks: readonly string[]) =>
  inks.map((ink, place) => ({ ink, at: place / (inks.length - 1) }));

const linear = (id: string, angle: number, ...inks: string[]): NamedGround => ({
  id,
  ground: { kind: 'linear', stops: spread(inks), angle },
});

const radial = (id: string, ...inks: string[]): NamedGround => ({
  id,
  ground: { kind: 'radial', stops: spread(inks), x: 0.5, y: 0.5, reach: TO_THE_CORNERS },
});

const plain = (id: string, ink: string): NamedGround => ({ id, ground: { kind: 'plain', ink } });

/** The grounds to pick from, by the name the page and the command both use. */
export const GROUNDS: readonly [NamedGround, ...NamedGround[]] = [
  linear('kroma', 45, '#B4380A', '#F59E0B'),
  linear('iris', 45, '#3F5EFB', '#FC466B'),
  linear('berry', 45, '#4A00E0', '#8E2DE2'),
  linear('sunset', 45, '#FF512F', '#F09819'),
  linear('cherry', 45, '#EB3349', '#F45C43'),
  linear('candy', 45, '#FC5C7D', '#6A82FB'),
  linear('blush', 45, '#DD5E89', '#F7BBA7'),
  linear('grape', 45, '#7F00FF', '#E100FF'),
  linear('nebula', 135, '#7303C0', '#EC38BC', '#FDEFF9'),
  linear('lavender', 120, '#9796F0', '#FBC7D4'),
  linear('sky', 45, '#2F80ED', '#56CCF2'),
  linear('ocean', 45, '#2193B0', '#6DD5ED'),
  linear('deepsea', 200, '#2C3E50', '#4CA1AF'),
  linear('aurora', 160, '#00C9FF', '#92FE9D', '#F9F871'),
  linear('forest', 45, '#11998E', '#38EF7D'),
  linear('emerald', 135, '#0F3443', '#34E89E'),
  linear('mint', 45, '#00B09B', '#96C93D'),
  linear('citrus', 60, '#FDC830', '#F37335'),
  linear('gold', 45, '#F7971E', '#FFD200'),
  linear('magma', 25, '#200122', '#6F0000'),
  linear('dawn', 0, '#0F2027', '#203A43', '#2C5364'),
  linear('royal', 30, '#141E30', '#243B55'),
  linear('steel', 45, '#29323C', '#485563'),
  linear('midnight', 45, '#232526', '#414345'),
  radial('ember', '#F27121', '#8A2387'),
  radial('halo', '#56CCF2', '#0B3866'),
  radial('supernova', '#FFD200', '#F7971E', '#411E0E'),
  radial('void', '#434343', '#000000'),
  plain('indigo', '#4F46E5'),
  plain('crimson', '#DC2626'),
  plain('graphite', '#18181B'),
  plain('paper', '#F4F4F5'),
];

export const groundCalled = (id: string): Ground | undefined =>
  GROUNDS.find((named) => named.id === id)?.ground;
