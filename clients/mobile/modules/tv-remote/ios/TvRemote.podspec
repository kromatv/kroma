Pod::Spec.new do |s|
  s.name           = 'TvRemote'
  s.version        = '1.0.0'
  s.summary        = 'Drives a television from the Lock Screen and the Dynamic Island'
  s.description    = 'Carries out the buttons of the remote\'s Live Activity on a KROMA television, through its server, or on a Google Cast device, over the local network, while the app sleeps or is closed.'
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

  s.source_files = "Sources/**/*.swift"
end
