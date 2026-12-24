Pod::Spec.new do |s|
  s.name           = 'IconShortcuts'
  s.version        = '1.0.0'
  s.summary        = "The lines a long press on the app's icon shows"
  s.description    = "Sets the Home Screen quick actions of the app and hands the one pressed to JavaScript."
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
