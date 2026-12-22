import type { UserId } from '@kromatv/client/accounts';
import type { MemberReport, PeerId, Room, RoomId } from '@kromatv/client/together';
import { deviceNamed, newName } from './device-name';
import type { RoomSessionClient } from './room-session-options';

/** The place one player holds for `viewer` in a room. A person watches on one
 * device, the last that took its seat: a report from any other, or its closing,
 * changes nothing for them. A server from before seats takes none, and goes by
 * the account alone. */
export class RoomSeat {
  private readonly together: RoomSessionClient['together'];
  private readonly roomId: RoomId;
  private readonly viewer: UserId | null;
  private readonly name: PeerId = deviceNamed('s', newName());
  private takenAt: number | null = null;
  private taking: Promise<unknown> = Promise.resolve();

  constructor(together: RoomSessionClient['together'], roomId: RoomId, viewer: UserId | null) {
    this.together = together;
    this.roomId = roomId;
    this.viewer = viewer;
  }

  /** Asks for the seat, and hands the room after it to `then`. */
  take(then: (room: Room) => void): void {
    this.taking = this.together.sit(this.roomId, this.name).then(
      (room) => {
        this.takenAt = room.seq;
        then(room);
      },
      () => undefined,
    );
  }

  taken(): boolean {
    return this.takenAt !== null;
  }

  /** Whether the person watches on another device by `room`. */
  lostIn(room: Room): boolean {
    const held = room.members.find(({ userId }) => userId === this.viewer)?.seat;
    const later = this.takenAt !== null && room.seq > this.takenAt;
    return later && held != null && held !== this.name;
  }

  /** Sends `report` once the server has answered for the seat. */
  async report(report: MemberReport): Promise<void> {
    await this.taking;
    await this.together.report(this.roomId, { ...report, seat: this.name });
  }

  async leave(): Promise<void> {
    await this.together.leave(this.roomId, this.name).catch(() => undefined);
  }
}
