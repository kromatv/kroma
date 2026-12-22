import type { CallMedia } from '@kromatv/core';
import {
  AudioDeviceModule,
  type AutomaticAudioSessionConfiguration,
  permissions,
} from '@livekit/react-native-webrtc';
import { Platform } from 'react-native';
import { openNativeCamera } from './native-camera';
import { NativeConnection } from './native-connection';
import { openNativeMicrophone } from './native-voice';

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

/** A native app's sound and pictures in a room's call, through its WebRTC module:
 * the microphone and the front camera, each asked for the first time it opens,
 * and one connection per listener and per talker. On an iPhone, iPad or Mac the
 * film stays on the speaker, not the earpiece, while the microphone is open,
 * and the system lowers it only while someone talks
 * (docs/reference/phone-call.md). */
export const nativeCallMedia: Required<CallMedia> = {
  allowed: async (device) => (await permissions.query({ name: device })) === 'granted',
  microphone: (lost) => {
    tuneAppleAudio();
    return openNativeMicrophone(lost);
  },
  camera: openNativeCamera,
  connect: (iceServers) => {
    tuneAppleAudio();
    return new NativeConnection(iceServers);
  },
};
