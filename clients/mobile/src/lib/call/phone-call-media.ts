import type { CallMedia } from '@kromatv/core';
import {
  AudioDeviceModule,
  type AutomaticAudioSessionConfiguration,
  permissions,
} from '@livekit/react-native-webrtc';
import { Platform } from 'react-native';
import { PhoneConnection } from '#mobile/lib/call/phone-connection';
import { openPhoneMicrophone } from '#mobile/lib/call/phone-voice';

const CALL_AUDIO: AutomaticAudioSessionConfiguration = {
  recording: {
    audioCategory: 'playAndRecord',
    audioMode: 'voiceChat',
    audioCategoryOptions: ['allowBluetoothA2DP', 'allowAirPlay', 'defaultToSpeaker'],
  },
  playout: { audioCategory: 'playback', audioMode: 'moviePlayback', audioCategoryOptions: [] },
  deactivateOnStop: false,
};

function tuneAppleAudio(): void {
  if (Platform.OS !== 'ios') {
    return;
  }
  AudioDeviceModule.setAutomaticAudioSessionConfiguration(CALL_AUDIO);
  AudioDeviceModule.setAdvancedDuckingEnabled(true);
}

/** The phone's sound in a room's call, through its WebRTC module: the
 * microphone, asked for the first time it opens, and one connection per
 * listener and per talker. On an iPhone, iPad or Mac the film stays on the
 * speaker, not the earpiece, while the microphone is open, and the system
 * lowers it only while someone talks (docs/reference/phone-voice.md). */
export const phoneCallMedia: CallMedia = {
  allowed: async (device) => (await permissions.query({ name: device })) === 'granted',
  microphone: (lost) => {
    tuneAppleAudio();
    return openPhoneMicrophone(lost);
  },
  connect: (iceServers) => {
    tuneAppleAudio();
    return new PhoneConnection(iceServers);
  },
};
