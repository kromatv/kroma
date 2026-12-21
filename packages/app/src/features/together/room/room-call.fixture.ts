import type { UserId } from '@kromatv/client/accounts';
import type { MicState, RoomCallState } from '@kromatv/core';
import { act } from '@testing-library/react';
import type { HeardCall } from '#app/features/together/room/room-call-context.component';

/** A room's call a test speaks for: open, its microphone answering `answer`
 *  when turned on, and `hear` marking who is heard. */
export class FakeCall implements HeardCall {
  answer: MicState = 'on';
  talks = 0;
  mutes = 0;
  private state: RoomCallState = { open: true, mic: 'off', speaking: new Set() };
  private readonly watchers = new Set<() => void>();

  subscribe = (watcher: () => void) => {
    this.watchers.add(watcher);
    return () => {
      this.watchers.delete(watcher);
    };
  };

  snapshot = () => this.state;

  talk = () => {
    this.talks += 1;
    this.change({ mic: this.answer });
    return Promise.resolve();
  };

  mute = () => {
    this.mutes += 1;
    this.change({ mic: 'off' });
  };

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
