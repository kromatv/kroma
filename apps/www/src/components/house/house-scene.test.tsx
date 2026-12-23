// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deviceByHand } from '#site/lib/device.fixture';
import type { Looking } from '#site/lib/house/look';
import { watchByHand } from '#site/lib/watcher.fixture';
import { m } from '#site/paraglide/messages';
import { HouseScene } from './house-scene.component';
import { moveTag, restTag, type Tags } from './name-tags.component';

let held: { looking: Looking; tags: Tags } | undefined;

vi.mock('#site/components/house/live-house.component', () => ({
  LiveHouse: (props: { looking: Looking; tags: Tags }) => {
    held = props;
    return <p>live</p>;
  },
}));

const AN_AGE = 100;

async function open() {
  const watcher = watchByHand();
  const { container } = render(<HouseScene />);
  act(() => watcher.enter());
  await screen.findByText('live');
  const box = container.firstElementChild ?? expect.unreachable('there is no house');
  vi.spyOn(box, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 100));
  return { box, live: held ?? expect.unreachable('the house is not live') };
}

function moved(how: Record<string, unknown>): Event {
  const event = new MouseEvent('pointermove', { bubbles: true });
  for (const [name, value] of Object.entries(how)) {
    Object.defineProperty(event, name, { value });
  }
  return event;
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  deviceByHand();
  Element.prototype.setPointerCapture = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('HouseScene', () => {
  it('names the server and every screen, also on the still picture', () => {
    watchByHand();

    render(<HouseScene />);

    expect(screen.getByRole('img', { name: m.home_house_alt() })).toBeDefined();
    for (const name of [m.home_house_server(), m.home_house_tablet(), m.home_house_phone()]) {
      expect(screen.getByText(name).style.getPropertyValue('--wide-x')).toMatch(/%$/);
    }
  });

  it('turns with a finger, and leans after the mouse', async () => {
    const { box, live } = await open();

    const { yaw } = live.looking.step(AN_AGE);
    fireEvent.pointerDown(box, { pointerId: 1 });
    fireEvent(box, moved({ buttons: 1, movementX: 40 }));
    const turned = live.looking.step(1).yaw;
    live.looking.step(AN_AGE);
    fireEvent(box, moved({ clientX: 200, clientY: 50, pointerType: 'mouse' }));

    expect(turned).toBeCloseTo(yaw - 15, 1);
    expect(live.looking.step(AN_AGE).yaw).toBeCloseTo(yaw + 5);
  });

  it('moves a name with what it names, and puts it back', async () => {
    const { live } = await open();
    const tag = live.tags.current.get('server') ?? expect.unreachable('the server has no name');

    moveTag(tag, { x: 0.25, y: 0.5 });
    expect(tag.style.getPropertyValue('--x')).toBe('25.0%');
    restTag(tag);

    expect(tag.style.getPropertyValue('--x')).toBe('');
  });
});
