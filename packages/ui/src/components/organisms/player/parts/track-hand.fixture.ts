import { fireEvent } from '@testing-library/react';

/** A mouse held on a drag track: it goes down on `track`, then moves and lifts
 * wherever the page says. Each event gets a time of its own, since the gesture
 * system drops a move that shares one with the event before it. */
export function handOn(track: Element) {
  const { body } = track.ownerDocument;
  const clock = { at: 1000 };
  const send = (kind: string, node: Element, init: MouseEventInit) => {
    const event = new MouseEvent(kind, { bubbles: true, cancelable: true, ...init });
    clock.at += 10;
    Object.defineProperty(event, 'timeStamp', { value: clock.at });
    fireEvent(node, event);
  };
  return {
    press: (clientX: number) => send('mousedown', track, { clientX, buttons: 1 }),
    move: (clientX: number) => send('mousemove', body, { clientX, buttons: 1 }),
    lift: (clientX: number) => send('mouseup', body, { clientX }),
    interrupt: () => send('contextmenu', body, {}),
  };
}
