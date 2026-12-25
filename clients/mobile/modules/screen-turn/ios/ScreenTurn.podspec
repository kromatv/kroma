Pod::Spec.new do |s|
  s.name           = 'ScreenTurn'
  s.version        = '1.0.0'
  s.summary        = 'Which side iOS would turn the screen to'
  s.description    = 'Tells the player how iOS says the phone is held, which stays upright while the rotation lock is on.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
