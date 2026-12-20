Pod::Spec.new do |s|
  s.name           = 'SpotlightTaps'
  s.version        = '1.0.0'
  s.summary        = 'Opens the title a tapped Spotlight result stands for'
  s.description    = 'Hands the catalog id of a tapped Spotlight result to the app as an ask to open that title.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.dependency 'ExpoAppIntents'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
