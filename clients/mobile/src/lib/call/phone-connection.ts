import { type CallVoice, PeerCallConnection } from '@kromatv/core';
import { RTCPeerConnection } from '@livekit/react-native-webrtc';
import { PhoneVoice, type VoiceSender } from '#mobile/lib/call/phone-voice';

/** One connection of a room's call on the phone: it carries one person's
 * voice to one listener, and the voice it brings plays by itself until it
 * closes. */
export class PhoneConnection extends PeerCallConnection<RTCPeerConnection> {
  private sending: { voice: PhoneVoice; sender: VoiceSender } | null = null;

  constructor(iceServers: readonly RTCIceServer[]) {
    super(new RTCPeerConnection({ iceServers: [...iceServers] }));
  }

  override close(): void {
    this.sending?.voice.unsentBy(this.sending.sender);
    this.sending = null;
    super.close();
  }

  protected send(voice: CallVoice): void {
    if (voice instanceof PhoneVoice) {
      const sender = this.peer.addTrack(voice.track, voice.stream);
      voice.sentBy(sender);
      this.sending = { voice, sender };
    }
  }
}
