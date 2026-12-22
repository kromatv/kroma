Pod::Spec.new do |s|
  s.name           = 'PushSeal'
  s.version        = '1.0.0'
  s.summary        = 'Keeps the keys sealed notifications are opened with'
  s.description    = 'Writes the keys the app agreed on with its servers to the keychain group the notification service extension reads, and draws the random bytes they are made from.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.dependency 'KromaWidgets'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
