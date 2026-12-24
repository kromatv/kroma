// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deviceByHand } from '#site/lib/device.fixture';
import { watchByHand } from '#site/lib/watcher.fixture';
import type { Drawn } from '#site/lib/workshop/drawn';
import type { Groomed } from '#site/lib/workshop/fur-ball';
import type { Outfit } from '#site/lib/workshop/wardrobe';
import { DressingRoom } from './dressing-room.component';
import { Family } from './family.component';
import { FarAway } from './far-away.component';
import { FurBall } from './fur-ball.component';
import { Layers } from './layers.component';

vi.mock('#site/components/workshop/live-family.component', () => ({
  LiveFamily: () => <p>six of them</p>,
}));

vi.mock('#site/components/workshop/live-layers.component', () => ({
  LiveLayers: ({ upTo }: { upTo: string }) => <p>up to {upTo}</p>,
}));

vi.mock('#site/components/workshop/live-fur-ball.component', () => ({
  LiveFurBall: ({ hairs, comb }: Groomed) => <p>{`${hairs} hairs, combed ${comb}`}</p>,
}));

vi.mock('#site/components/workshop/live-far-away.component', () => ({
  LiveFarAway: ({ away, onDrawn }: { away: number; onDrawn: (drawn: Drawn) => void }) => (
    <button type="button" onClick={() => onDrawn({ hairs: 1234, triangles: 45_678 })}>
      {`${away.toFixed(2)} metres`}
    </button>
  ),
}));

vi.mock('#site/components/workshop/live-dressing-room.component', () => ({
  LiveDressingRoom: ({ outfit }: { outfit: Outfit }) => <p>{Object.values(outfit).join(' ')}</p>,
}));

const WORDS = { label: 'A Kromie', caption: 'This is a Kromie.' };

const LAYERS = (
  <Layers
    {...WORDS}
    choice="How much"
    names={{ bones: 'Bones', mesh: 'Model', skin: 'Skin', fur: 'Fur', light: 'Light' }}
  />
);

const FUR = (
  <FurBall {...WORDS} names={{ hairs: 'Hairs', long: 'Length', tufts: 'Tufts', comb: 'Comb' }} />
);

const FAR = (
  <FarAway {...WORDS} names={{ away: 'Distance', hairs: 'hairs', triangles: 'triangles' }} />
);

const KINDS = {
  glad: 'Glad',
  fond: 'Fond',
  playful: 'Playful',
  quiet: 'Quiet',
  uneasy: 'Uneasy',
  unhappy: 'Unhappy',
  everyday: 'Every day',
  joys: 'Joy',
  dances: 'Dances',
  music: 'Music',
  pastimes: 'Evenings',
  sorrows: 'Bad days',
  fun: 'For fun',
  seated: 'In an armchair',
};

const ROOM = (
  <DressingRoom
    {...WORDS}
    names={{
      who: 'Colour',
      mood: 'Mood',
      move: 'Move',
      head: 'Head',
      face: 'Face',
      neck: 'Neck',
      hand: 'Hand',
      around: 'Around',
      nothing: 'nothing',
      surprise: 'Surprise me',
      ...KINDS,
    }}
  />
);

function open(exhibit: ReactElement) {
  const { enter } = watchByHand();
  const { container } = render(exhibit);
  act(() => enter());
  return container;
}

const turn = (dial: string, to: number) =>
  fireEvent.change(screen.getByRole('slider', { name: dial }), { target: { value: to } });

const pick = (rack: string, value: string) =>
  fireEvent.change(screen.getByRole('combobox', { name: rack }), { target: { value } });

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  deviceByHand();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Family', () => {
  it('says what it shows, to those who see it and to those who hear the page', async () => {
    open(<Family {...WORDS} />);

    expect(await screen.findByText('six of them')).toBeDefined();
    expect(screen.getByRole('img', { name: 'A Kromie' })).toBeDefined();
    expect(screen.getByRole('figure').textContent).toContain('This is a Kromie.');
  });
});

describe('Layers', () => {
  it('shows a whole Kromie, then only as much of it as the reader asks for', async () => {
    open(LAYERS);
    expect(await screen.findByText('up to light')).toBeDefined();

    fireEvent.click(screen.getByRole('radio', { name: 'Skin' }));

    expect(screen.getByText('up to skin')).toBeDefined();
  });

  it.each([
    ['has no graphics card', { hasCard: false }, false],
    ['was asked for less motion', {}, true],
  ])('is a picture, with nothing to move, on a device that %s', (_, device, isCalm) => {
    vi.stubGlobal('matchMedia', () => ({ matches: isCalm }));
    deviceByHand(device);

    const container = open(LAYERS);

    expect(screen.queryByRole('radio')).toBeNull();
    expect(container.querySelector('.scene-picture img')).not.toBeNull();
  });
});

describe('FurBall', () => {
  it('counts the hairs, and grooms them as the dials say', async () => {
    open(FUR);
    await screen.findByText(/hairs, combed/);

    turn('Hairs', 1);
    turn('Comb', 0);

    expect(screen.getByText('60000 hairs, combed 0')).toBeDefined();
    expect(screen.getByText('60,000')).toBeDefined();
    expect(screen.getByRole('slider', { name: 'Hairs' }).getAttribute('aria-valuetext')).toBe(
      '60,000',
    );
  });
});

describe('FarAway', () => {
  it('goes as far as the reader sends it', async () => {
    open(FAR);
    await screen.findByText(/metres/);
    expect(screen.getByText('2.5 m')).toBeDefined();

    turn('Distance', 1);

    expect(screen.getByText('24.00 metres')).toBeDefined();
    expect(screen.getByText('24 m')).toBeDefined();
  });

  it('counts what is drawn from there', async () => {
    open(FAR);
    expect(screen.getByText('90,000')).toBeDefined();

    fireEvent.click(await screen.findByText(/metres/));

    expect(screen.getByText('1,234')).toBeDefined();
    expect(screen.getByText('45,678')).toBeDefined();
  });
});

describe('DressingRoom', () => {
  it('dresses it, and writes the code of what it wears', async () => {
    const container = open(ROOM);
    expect(await screen.findByText('coco joy wave Cap Popcorn', { exact: false })).toBeDefined();

    fireEvent.click(screen.getByRole('radio', { name: 'vio' }));
    pick('Mood', 'sad');
    pick('Move', 'sit');
    pick('Head', 'Crown');
    pick('Face', 'Shades');
    pick('Neck', 'Cape');
    pick('Hand', '');
    pick('Around', 'Stars');

    expect(screen.getByText('vio sad sit Crown Shades Cape Stars')).toBeDefined();
    expect(container.querySelector('pre')?.textContent).toBe(
      [
        '<Kromie.Root who="vio" mood="sad" move="sit">',
        '  <Kromie.Crown />',
        '  <Kromie.Shades />',
        '  <Kromie.Cape />',
        '  <Kromie.Stars />',
        '</Kromie.Root>',
      ].join('\n'),
    );
  });

  it('dresses it by chance', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    open(ROOM);
    await screen.findByText(/^coco/);

    fireEvent.click(screen.getByRole('button', { name: 'Surprise me' }));

    expect(screen.getByText('vio grumpy nap Headphones Shades Cape Wand Steam')).toBeDefined();
  });

  it('calls the choice of nothing by its name', () => {
    open(ROOM);

    expect(screen.getAllByRole('option', { name: 'nothing' })).toHaveLength(5);
  });

  it('keeps the moods and the moves of one kind together, under their name', () => {
    open(ROOM);

    const kinds = screen.getAllByRole('group').map((kind) => kind.getAttribute('label'));

    expect(kinds.filter((kind) => kind !== null)).toEqual(Object.values(KINDS));
    expect(
      within(screen.getByRole('group', { name: 'Fond' })).getByRole('option', { name: 'purr' }),
    ).toBeDefined();
  });
});
