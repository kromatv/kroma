import { RoomId, Watcher } from '@kromatv/client/together';
import { describe, expect, it } from 'vitest';
import { chatOnDevice } from './chat-on-device';

const HERE = RoomId.parse('room-1');
const THERE = RoomId.parse('room-2');
const ANA = Watcher.parse({ userId: 'u-ana', name: 'Ana' });

describe('what is said in a room on one device', () => {
  it('is one conversation for every part that hears the room', () => {
    const server = {};

    const chats = [chatOnDevice(server, HERE), chatOnDevice(server, HERE)];

    expect(chats[0]).toBe(chats[1]);
  });

  it('starts empty in another room', () => {
    const server = {};
    chatOnDevice(server, HERE).heard({
      type: 'together.message',
      roomId: HERE,
      by: ANA,
      text: 'Hi',
      atMs: 1,
    });

    const next = chatOnDevice(server, THERE);

    expect(next.snapshot().entries).toEqual([]);
  });

  it('is not shared with another server', () => {
    const chats = [chatOnDevice({}, HERE), chatOnDevice({}, HERE)];

    expect(chats[0]).not.toBe(chats[1]);
  });
});
