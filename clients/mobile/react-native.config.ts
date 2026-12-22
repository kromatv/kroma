export default {
  dependencies: {
    '@livekit/react-native-webrtc': {
      platforms: {
        android: { packageInstance: 'new expo.modules.roomcall.CallEnginePackage()' },
      },
    },
  },
};
