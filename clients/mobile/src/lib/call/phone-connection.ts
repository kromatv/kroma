import { type CallSending, PeerCallConnection } from '@kromatv/core';
import {
  MediaStream,
  type MediaStreamTrack,
  RTCPeerConnection,
} from '@livekit/react-native-webrtc';
import { Platform } from 'react-native';
import { hardwareFirst } from '#mobile/lib/call/hardware-first';
import { PhoneCamera } from '#mobile/lib/call/phone-camera';
import { PhonePicture } from '#mobile/lib/call/phone-picture';
import { PhoneVoice, type VoiceSender } from '#mobile/lib/call/phone-voice';

/** One connection of a room's call on the phone: it carries one person's
 * voice and face to one listener, and the voice it brings plays by itself
 * until it closes. */
export class PhoneConnection extends PeerCallConnection<MediaStreamTrack, RTCPeerConnection> {
  private sending: { voice: PhoneVoice; sender: VoiceSender } | null = null;

  constructor(iceServers: readonly RTCIceServer[]) {
    super(new RTCPeerConnection({ iceServers: [...iceServers], bundlePolicy: 'max-bundle' }));
  }

  override answer(sdp: string, sending: CallSending): Promise<string> {
    return super.answer(Platform.OS === 'ios' ? hardwareFirst(sdp) : sdp, sending);
  }

  override async send(sending: CallSending): Promise<void> {
    await super.send(sending);
    const sender = this.sender('audio');
    this.readLevelOf(sending.voice instanceof PhoneVoice ? sending.voice : null, sender);
  }

  override close(): void {
    this.readLevelOf(null);
    super.close();
  }

  protected trackOf(sent: CallSending['voice' | 'camera']): MediaStreamTrack | null {
    return sent instanceof PhoneVoice || sent instanceof PhoneCamera ? sent.track : null;
  }

  protected play(track: MediaStreamTrack): void {
    track.enabled = true;
  }

  protected picture(track: MediaStreamTrack): PhonePicture {
    return new PhonePicture(new MediaStream([track]), track);
  }

  private readLevelOf(voice: PhoneVoice | null, sender?: VoiceSender): void {
    if (this.sending?.voice === voice) {
      return;
    }
    this.sending?.voice.unsentBy(this.sending.sender);
    this.sending = voice && sender ? { voice, sender } : null;
    this.sending?.voice.sentBy(this.sending.sender);
  }
}
