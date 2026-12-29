import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, sizedBy, windowWidth } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { Suspense } from 'react';
import { vi } from 'vitest';
import type { IconDesign } from '../design/icon-design';
import { iconSvg } from '../design/icon-svg';
import { readIcon } from '../design/read-icon';
import type { TablerIcons } from '../library/tabler';
import { type Desk, SavedIcon } from '../wire';
import { StudioPage } from './studio-page.component';

/** Half the canvas's edge: a pixel of the stage is two of the design. */
const STAGE = 256;

/** Measures every box as wide as the stage and the space around it. */
export const measured = () => sizedBy(() => ({ width: STAGE + 40, height: STAGE + 40 }));

const ICONS: TablerIcons = {
  outline: { bell: 'M1 1h2', movie: 'M2 2h2', plus: 'M3 3h2' },
  filled: { bell: 'M4 4h2' },
  words: { movie: 'film cinema' },
};

interface Opened {
  loose?: boolean;
  design?: IconDesign;
  svg?: string;
  server?: string;
  tagline?: string;
  width?: number;
  answers?: (url: string) => Response | Promise<Response>;
}

const deskOf = ({ loose, design, svg, server, tagline = '' }: Opened): Desk => ({
  id: loose ? null : 'tv.acme.notes',
  name: 'Notes',
  tagline,
  svg: design ? iconSvg(design, 'Notes') : (svg ?? null),
  server: server ?? null,
});

export const { render } = createInputTestHost({
  wrapper: ({ children }) => (
    <KitProvider config={{ formFactor: 'browser', ground: 'dark' }}>
      <I18nProvider locale="en">
        <Suspense>{children}</Suspense>
      </I18nProvider>
    </KitProvider>
  ),
});

export async function openPage(desk: Desk | null) {
  const page = <StudioPage desk={Promise.resolve(desk)} icons={Promise.resolve(ICONS)} />;
  await act(() => Promise.resolve(render(page)));
}

/** The studio on a module, with a clock of its own. `saved` holds each icon the
 *  page sent, and `design` reads the last one. */
export async function openStudio(opened: Opened = {}) {
  vi.useFakeTimers();
  windowWidth(opened.width ?? 1440);
  const desk = deskOf(opened);
  const saved: string[] = [];
  const other = opened.answers ?? (() => new Response('', { status: 503 }));
  const fetched = vi.fn(async (url: string, init?: RequestInit) => {
    if (typeof init?.body !== 'string') {
      return other(url);
    }
    saved.push(SavedIcon.parse(JSON.parse(init.body)).svg);
    return Response.json({ saved: true });
  });
  vi.stubGlobal('fetch', fetched);
  await openPage(desk);
  await pause();
  return {
    desk,
    saved,
    fetched,
    design: async () => {
      await pause();
      return readIcon(saved.at(-1) ?? '');
    },
  };
}

/** Lets the page save, search and answer. */
export const pause = () => act(() => vi.advanceTimersByTimeAsync(400));

export const press = async (name: string) => {
  await act(() => Promise.resolve(fireEvent.click(screen.getByRole('button', { name }))));
};

export function slide(name: string, key: string) {
  fireEvent.keyDown(screen.getByRole('slider', { name }), { key });
}

const CORNER = { x: 0, y: 0 };

export function drag(node: Element, [x, y]: readonly [number, number], from = CORNER) {
  fireEvent.mouseDown(node, { clientX: from.x, clientY: from.y, buttons: 1 });
  fireEvent.mouseMove(document.body, { clientX: from.x + x, clientY: from.y + y, buttons: 1 });
  fireEvent.mouseUp(document.body, { clientX: from.x + x, clientY: from.y + y });
}
