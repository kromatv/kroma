import type { UserId } from '@kromatv/client/accounts';
import {
  type CallPicture,
  CLOSED_CALL,
  type DeviceState,
  type RoomCallState,
} from '../../together';
import { act } from '@testing-library/react';
import { vi } from 'vitest';
import type { HeardCall } from './room-call-now';

/** A room's call a test speaks for: open, its microphone and its camera
 *  answering `answer` when turned on, `hear` marking who is heard and `see`
 *  whose face shows. */
export class FakeCall implements HeardCall {
  answer: DeviceState = 'on';
  private state: RoomCallState = { ...CLOSED_CALL, open: true };
  private readonly watchers = new Set<() => void>();

  subscribe = (watcher: () => void) => {
    this.watchers.add(watcher);
    return () => {
      this.watchers.delete(watcher);
    };
  };

  snapshot = () => this.state;

  readonly talk = vi.fn(() => Promise.resolve(this.change({ mic: this.answer })));

  readonly mute = vi.fn(() => this.change({ mic: 'off' }));

  readonly show = vi.fn(() => Promise.resolve(this.change({ camera: this.answer })));

  readonly hide = vi.fn(() => this.change({ camera: 'off' }));

  /** Shows `faces`, each under the person it is of. */
  see(faces: ReadonlyMap<UserId, CallPicture>): void {
    act(() => this.change({ faces }));
  }

  /** Marks `userIds` as the ones heard now. */
  hear(...userIds: UserId[]): void {
    act(() => this.change({ speaking: new Set(userIds) }));
  }

  /** Closes the call, as a server that takes no calls leaves it. */
  close(): void {
    act(() => this.change({ open: false }));
  }

  private change(over: Partial<RoomCallState>): void {
    this.state = { ...this.state, ...over };
    this.watchers.forEach((watcher) => watcher());
  }
}
