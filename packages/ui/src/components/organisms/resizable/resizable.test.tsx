import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { I18nProvider } from '#ui/services/i18n';
import { onScreen } from '#ui/testing';
import { sizedBy } from '#ui/testing-sizes';
import { mouse } from '#ui/mouse.fixture';
import { mapStore } from '#ui/map-store.fixture';
import { Resizable, type ResizableLayoutDetails } from './index';

// One handle takes 16, so the panels share exactly 1000.
const GROUP = 1016;

beforeAll(() => sizedBy(() => ({ width: GROUP, height: GROUP })));

interface Sizes {
  min?: number | `${number}px`;
  collapsible?: boolean;
}

// react-native-web measures a view a task after the observer fires.
async function show(
  props: Parameters<typeof Resizable.Root>[0] = {},
  panels: Readonly<Sizes> = {},
): Promise<ReturnType<typeof vi.fn>> {
  const changed = vi.fn();
  render(
    onScreen(
      <Resizable.Root onLayoutChange={changed} {...props}>
        <Resizable.Panel minSize={panels.min} collapsible={panels.collapsible}>
          <Text>One</Text>
        </Resizable.Panel>
        <Resizable.Handle label="Resize" />
        <Resizable.Panel>
          <Text>Two</Text>
        </Resizable.Panel>
      </Resizable.Root>,
    ),
  );
  await act(async () => {
    await new Promise((settled) => setTimeout(settled, 0));
  });
  return changed;
}

const lastLayout = (changed: ReturnType<typeof vi.fn>): number[] =>
  changed.mock.calls.at(-1)?.[0] as number[];

const lastDetails = (changed: ReturnType<typeof vi.fn>): ResizableLayoutDetails =>
  changed.mock.calls.at(-1)?.[1] as ResizableLayoutDetails;

// PanResponder tells moves apart by their timestamp, whole milliseconds in jsdom.

const across = (by: number) => ({ clientX: 100 + by, clientY: 100 });
const down = (by: number) => ({ clientX: 100, clientY: 100 + by });

function drag(by: number, upTo = true, at = across) {
  const strip = screen.getByLabelText('Resize').parentElement as HTMLElement;
  const claimed = Math.sign(by) * 6;
  mouse('mousedown', strip, { ...at(0), button: 0, stamp: 1000 });
  mouse('mousemove', strip, { ...at(claimed), buttons: 1, stamp: 1010 });
  mouse('mousemove', document.body, { ...at(by), buttons: 1, stamp: 1020 });
  if (upTo) {
    mouse('mouseup', document.body, { ...at(by), stamp: 1030 });
  }
}

const grab = () => fireEvent.click(screen.getByLabelText('Resize'));

// `false` from fireEvent means that preventDefault was called.
const key = (name: string) => fireEvent.keyDown(document, { key: name });

const rule = () => document.querySelector('style[data-kroma-resize]')?.textContent ?? '';

describe('Resizable', () => {
  it('names the seam in the language of the screen it is on', async () => {
    render(
      onScreen(
        <I18nProvider locale="fr">
          <Resizable.Root>
            <Resizable.Panel>
              <Text>One</Text>
            </Resizable.Panel>
            <Resizable.Handle />
            <Resizable.Panel>
              <Text>Two</Text>
            </Resizable.Panel>
          </Resizable.Root>
        </I18nProvider>,
      ),
    );

    expect(screen.getByLabelText('Redimensionner')).toBeTruthy();
  });

  it('opens on the layout the panels themselves describe', async () => {
    const changed = await show();
    expect(lastLayout(changed)).toEqual([50, 50]);
    expect(lastDetails(changed)).toEqual({ committed: true, user: false });
    expect(screen.getByText('One')).toBeTruthy();
  });

  it('announces the share it has given the panel before it', async () => {
    const changed = await show();
    const seam = screen.getByLabelText('Resize');
    expect(seam.getAttribute('role')).toBe('slider');
    expect(seam.getAttribute('aria-valuenow')).toBe('50');
    drag(-206);
    expect(lastLayout(changed)).toEqual([30, 70]);
    expect(screen.getByLabelText('Resize').getAttribute('aria-valuenow')).toBe('30');
  });

  // A drag is measured from where the responder was granted.
  it('moves the seam with the pointer', async () => {
    const changed = await show();
    drag(100);
    expect(lastLayout(changed)).toEqual([59.4, 40.6]);
    expect(lastDetails(changed).committed).toBe(true);
  });

  it('moves the seam of a column down its height', async () => {
    const changed = await show({ orientation: 'vertical' });

    drag(100, true, down);

    expect(lastLayout(changed)).toEqual([59.4, 40.6]);
  });

  it('says nothing for a move that leaves the seam where it is', async () => {
    const changed = await show();
    drag(100, false);
    const told = changed.mock.calls.length;

    mouse('mousemove', document.body, { ...across(100), buttons: 1, stamp: 1025 });

    expect(changed).toHaveBeenCalledTimes(told);
  });

  it('reports every frame of a drag before it reports the end of one', async () => {
    const changed = await show();
    drag(100, false);
    expect(lastDetails(changed)).toEqual({ committed: false, user: true });
    mouse('mouseup', document.body, { clientX: 200, clientY: 100, stamp: 1030 });
    expect(lastDetails(changed)).toEqual({ committed: true, user: true });
  });

  it('stops where the panel it is taking from runs out', async () => {
    const changed = await show({}, { min: 30 });
    drag(-400);
    expect(lastLayout(changed)).toEqual([30, 70]);
  });

  it('reads a floor stated in points against the group it was measured for', async () => {
    const changed = await show({}, { min: '400px' });
    drag(-400);
    expect(lastLayout(changed)).toEqual([40, 60]);
  });

  it('holds the resize cursor over every element for the length of a drag', async () => {
    await show();
    expect(rule()).toBe('');
    drag(100, false);
    expect(rule()).toContain('col-resize !important');
    expect(rule()).toMatch(/^\*, \*::before, \*::after/);
    mouse('mouseup', document.body, { clientX: 200, clientY: 100, stamp: 1030 });
    expect(document.querySelector('style[data-kroma-resize]')).toBeNull();
  });

  it('gives the page back when a drag is cut short by an unmount', async () => {
    await show();
    drag(100, false);
    expect(document.querySelector('style[data-kroma-resize]')).not.toBeNull();
    cleanup();
    expect(document.querySelector('style[data-kroma-resize]')).toBeNull();
  });

  it('takes the arrow keys once the seam is pressed, and moves on them', async () => {
    const changed = await show();
    grab();
    expect(key('ArrowRight')).toBe(false);
    expect(lastLayout(changed)).toEqual([52.4, 47.6]);
  });

  it('leaves the keys alone until the seam is taken', async () => {
    const changed = await show();
    expect(key('ArrowRight')).toBe(true);
    expect(lastLayout(changed)).toEqual([50, 50]);
  });

  it('swallows the cross axis while held rather than moving on it', async () => {
    const changed = await show();
    grab();
    expect(key('ArrowUp')).toBe(false);
    expect(lastLayout(changed)).toEqual([50, 50]);
  });

  it('leaves a key it does not act on to the page, so focus can still leave', async () => {
    await show();
    grab();
    expect(key('Tab')).toBe(true);
  });

  it('gives the keys back on Escape', async () => {
    await show();
    grab();
    key('Escape');
    expect(key('ArrowRight')).toBe(true);
  });

  it('puts its two panels back on a second press', async () => {
    const changed = await show();
    grab();
    key('ArrowRight');
    expect(lastLayout(changed)).toEqual([52.4, 47.6]);
    grab();
    expect(lastLayout(changed)).toEqual([50, 50]);
    expect(key('ArrowRight')).toBe(true);
  });

  it('fixes every seam in a disabled group', async () => {
    const changed = await show({ disabled: true });
    drag(100);
    grab();
    expect(key('ArrowRight')).toBe(true);
    expect(lastLayout(changed)).toEqual([50, 50]);
  });

  it('keeps a dragged layout under the arrangement it was dragged in', async () => {
    const store = mapStore();
    const changed = await show({ autoSaveId: 'panes', storage: store });
    drag(100);
    expect(store.held.get('panes')).toBe(JSON.stringify({ 'horizontal:2': lastLayout(changed) }));
  });

  it('opens on what the last visit left', async () => {
    const store = mapStore();
    store.held.set('panes', JSON.stringify({ 'horizontal:2': [70, 30] }));
    expect(lastLayout(await show({ autoSaveId: 'panes', storage: store }))).toEqual([70, 30]);
  });

  it('ignores a stored layout that is not a list of sizes', async () => {
    const store = mapStore();
    store.held.set('panes', '{"horizontal:2":["wide","narrow"]}');
    expect(lastLayout(await show({ autoSaveId: 'panes', storage: store }))).toEqual([50, 50]);
  });

  it('takes a layout from its caller, and never writes one of its own', async () => {
    const changed = await show({ layout: [80, 20] });
    expect(lastLayout(changed)).toEqual([80, 20]);
    drag(100);
    expect(lastDetails(changed).user).toBe(true);
    expect(lastLayout(changed)).toEqual([89.4, 10.6]);
    expect(screen.getByLabelText('Resize')).toBeTruthy();
  });

  it('shuts a collapsible panel a drag takes past halfway, and opens it again', async () => {
    const changed = await show({}, { min: 30, collapsible: true });
    drag(-400);
    expect(lastLayout(changed)).toEqual([0, 100]);
    drag(200);
    expect(lastLayout(changed)).toEqual([30, 70]);
  });

  it('refuses a panel that is not a direct child of the Root', () => {
    expect(() =>
      render(
        <Resizable.Panel>
          <Text>Liste</Text>
        </Resizable.Panel>,
      ),
    ).toThrow('<Resizable.Panel> must be a direct child of <Resizable.Root>');
  });

  it('refuses a handle that is not a direct child of the Root', () => {
    expect(() => render(<Resizable.Handle label="Resize" />)).toThrow(
      '<Resizable.Handle> must be a direct child of <Resizable.Root>',
    );
  });
});
