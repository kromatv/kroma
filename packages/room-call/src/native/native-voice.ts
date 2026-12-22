import { type CallRefusal, type CallVoice, callRefusal } from '@kromatv/core';
import {
  type MediaStream,
  type MediaStreamTrack,
  mediaDevices,
} from '@livekit/react-native-webrtc';
import { z } from 'zod';

const SAMPLE_MS = 100;

const SourceLevel = z.object({
  type: z.literal('media-source'),
  kind: z.literal('audio'),
  audioLevel: z.number().min(0).max(1),
});

const Report = z.map(z.string(), z.unknown());

/** Where the level of a voice being sent is read: the stats of the sender of
 * a connection that sends it. */
export interface VoiceSender {
  getStats: () => Promise<unknown>;
}

function levelIn(stats: unknown): number | null {
  const report = Report.safeParse(stats);
  const entries = report.success ? [...report.data.values()] : [];
  const source = entries.map((entry) => SourceLevel.safeParse(entry)).find((read) => read.success);
  return source?.success ? source.data.audioLevel : null;
}

/** The person's voice as the phone records it, with the echo of the film taken
 * out by the system: `track` and `stream` are what a connection sends, and
 * `level` how loud it is, read ten times a second from the stats of a
 * connection that sends it, as the phone has no analyser of its own. Silent
 * while nobody listens. */
export class NativeVoice implements CallVoice {
  readonly stream: MediaStream;
  readonly track: MediaStreamTrack;
  private heard = 0;
  private readonly senders = new Set<VoiceSender>();
  private reading: ReturnType<typeof setInterval> | null = null;

  constructor(stream: MediaStream, track: MediaStreamTrack) {
    this.stream = stream;
    this.track = track;
  }

  level = (): number => this.heard;

  stop = (): void => {
    this.senders.clear();
    this.hush();
    this.stream.getTracks().forEach((track) => track.stop());
  };

  /** Reads the level from `sender`, which now sends this voice. */
  sentBy(sender: VoiceSender): void {
    this.senders.add(sender);
    this.reading ??= setInterval(() => void this.read(), SAMPLE_MS);
  }

  /** Stops reading from `sender`, which no longer sends this voice. */
  unsentBy(sender: VoiceSender): void {
    this.senders.delete(sender);
    if (this.senders.size === 0) {
      this.hush();
    }
  }

  private hush(): void {
    if (this.reading !== null) {
      clearInterval(this.reading);
    }
    this.reading = null;
    this.heard = 0;
  }

  private async read(): Promise<void> {
    const [sender] = this.senders;
    const stats: unknown = await sender?.getStats().catch(() => null);
    if (this.reading !== null) {
      this.heard = levelIn(stats) ?? this.heard;
    }
  }
}

/** Opens the phone's microphone, asking the person the first time, or says
 * why it did not: no microphone, or a no that the device's settings turn into
 * a yes. `lost` runs if the phone takes it back. */
export async function openNativeMicrophone(lost: () => void): Promise<CallVoice | CallRefusal> {
  try {
    const stream = await mediaDevices.getUserMedia({ audio: true });
    const [track] = stream.getAudioTracks();
    track?.addEventListener('ended', lost);
    return track ? new NativeVoice(stream, track) : 'missing';
  } catch (error) {
    return callRefusal(error, 'settings');
  }
}
