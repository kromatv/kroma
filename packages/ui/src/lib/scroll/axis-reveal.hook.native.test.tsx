// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { useContext, useRef } from 'react';
import { Pressable, type View } from 'react-native';
import { beforeAll, expect, it, vi } from 'vitest';
import { layout, press } from '#ui/testing';
import { type NodeBox, sizedBy } from '#ui/testing-sizes';
import { FocusScope } from '../focus/focus-scope.component';
import { FocusScroll } from './focus-scroll.component';
import { PageScrollContext } from './reveal-contexts';

vi.mock('#ui/lib/pointer/wheel-host', () => ({ scrollersTurn: () => true }));

const geometry = new WeakMap<Element, NodeBox>();

beforeAll(() => sizedBy((node) => geometry.get(node)));

function Row() {
  const row = useRef<View>(null);
  const reveal = useContext(PageScrollContext);
  return <Pressable ref={row} aria-label="Row" role="button" onPress={() => reveal?.(row)} />;
}

const FRAME = 20;

const frame = () => new Promise((resolve) => setTimeout(resolve, FRAME));

function page() {
  render(
    <FocusScope>
      <FocusScroll>
        <Row />
      </FocusScroll>
    </FocusScope>,
  );
  const row = screen.getByRole('button', { name: 'Row' });
  const content = row.parentElement;
  const scroller = content?.parentElement;
  if (!content || !scroller) {
    throw new Error('nothing scrolls the row');
  }
  const scroll = vi.fn();
  Object.assign(scroller, { scroll });
  layout(scroller, { height: 400 });
  geometry.set(row, { top: 300, height: 50 });
  return { scroller, scroll, grows: (height: number) => layout(content, { height }) };
}

it('shows its row again as the content grows, until a hand moves the page', async () => {
  const { scroller, scroll, grows } = page();
  press('Row');
  await vi.waitFor(() => expect(scroll).toHaveBeenCalledTimes(1));
  grows(1000);
  await vi.waitFor(() => expect(scroll).toHaveBeenCalledTimes(2));

  fireEvent.scroll(scroller, { target: { scrollTop: 300 } });
  await frame();
  fireEvent.scroll(scroller, { target: { scrollTop: 500 } });
  grows(1200);
  await frame();

  expect(scroll).toHaveBeenCalledTimes(2);
});
