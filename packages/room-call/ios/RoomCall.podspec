Pod::Spec.new do |s|
  s.name           = 'RoomCall'
  s.version        = '1.0.0'
  s.summary        = 'Sets the call engine up before the first call'
  s.description    = 'Tells the WebRTC engine, before anything starts it, to offer keys a quantum computer cannot work out.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '16.4',
    :tvos => '17.0'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.dependency 'livekit-react-native-webrtc'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
