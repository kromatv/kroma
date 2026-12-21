// @vitest-environment jsdom

import type { RoomMessage, RoomSession } from '@kromatv/core';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawn, member, press, watcher } from '#app/features/together/room/room-chrome.fixture';
import { RoomMessagesSheet } from '#app/features/together/room/room-messages-sheet.component';
import { startedSession } from '#app/features/together/room/room.fixture';

const MAX = member('u-max', 'Max');

const SAID: RoomMessage[] = [
  { id: 1, by: watcher('u-ana', 'Ana'), text: 'Popcorn?', atMs: 5 },
  { id: 2, by: MAX, text: 'Salted', atMs: 9 },
];

const running: RoomSession[] = [];

function sheet(messages: readonly RoomMessage[] = SAID) {
  const started = startedSession();
  running.push(started.session);
  const onClose = vi.fn();
  drawn(
    <RoomMessagesSheet session={started.session} me={MAX} messages={messages} onClose={onClose} />,
  );
  return { onClose, ...started };
}

const send = () => screen.getByRole('button', { name: 'Send' });

const write = (text: string) => {
  fireEvent.change(screen.getByRole('textbox', { name: 'Write a message' }), {
    target: { value: text },
  });
};

const edge = () => {
  const shell = screen.getByRole('textbox').parentElement;
  return shell ? getComputedStyle(shell).borderTopColor : null;
};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('the sheet of the messages of a room', () => {
  it('names someone else above what they wrote', () => {
    sheet();

    expect([screen.getByText('Ana'), screen.getByText('Popcorn?')]).toEqual([
      expect.anything(),
      expect.anything(),
    ]);
  });

  it('names nobody above what the viewer wrote', () => {
    sheet();

    expect([screen.getByText('Salted'), screen.queryByText('Max')]).toEqual([
      expect.anything(),
      null,
    ]);
  });

  it('says when nothing was written yet', () => {
    sheet([]);

    expect(screen.getByText('No messages yet.')).toBeTruthy();
  });

  it('keeps Send off while nothing is written', () => {
    sheet();

    write('   ');

    expect(send().getAttribute('aria-disabled')).toBe('true');
  });

  it('keeps Send off past 200 characters', () => {
    sheet();

    write('a'.repeat(201));

    expect(send().getAttribute('aria-disabled')).toBe('true');
  });

  it('tints the field once what is written is past 200 characters', () => {
    sheet();
    write('a'.repeat(200));
    const fits = edge();

    write('a'.repeat(201));

    expect(edge()).not.toBe(fits);
  });

  it('leaves the field untinted while only spaces are written', () => {
    sheet();
    write('Popcorn?');
    const fits = edge();

    write('   ');

    expect(edge()).toBe(fits);
  });

  it('sends what is written to the room, trimmed', async () => {
    const { together } = sheet();
    write(' Popcorn? ');

    press(send());

    await waitFor(() => {
      expect(together.message.mock.calls).toEqual([['room-1', 'Popcorn?']]);
    });
  });

  it('sends what is written on Enter', async () => {
    const { together } = sheet();
    write('Popcorn?');

    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });

    await waitFor(() => {
      expect(together.message).toHaveBeenCalledTimes(1);
    });
  });

  it('sends nothing on Enter while nothing is written', () => {
    const { together } = sheet();

    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });

    expect(together.message).not.toHaveBeenCalled();
  });

  it('empties the field once the message is sent', async () => {
    sheet();
    write('Popcorn?');

    press(send());

    await waitFor(() => {
      expect(screen.getByRole('textbox').getAttribute('value')).toBe('');
    });
  });

  it('says when a message could not be sent, and keeps it written', async () => {
    const { together } = sheet();
    together.message.mockRejectedValueOnce(new Error('refused'));
    write('Popcorn?');

    press(send());

    expect([
      await screen.findByText("Couldn't send the message. Try again."),
      screen.getByRole('textbox').getAttribute('value'),
    ]).toEqual([expect.anything(), 'Popcorn?']);
  });

  it('closes when it is dismissed', () => {
    const { onClose } = sheet();

    press(screen.getByLabelText('Close'));

    expect(onClose).toHaveBeenCalled();
  });
});
