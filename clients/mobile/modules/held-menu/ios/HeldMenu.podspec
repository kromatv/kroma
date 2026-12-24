Pod::Spec.new do |s|
  s.name           = 'HeldMenu'
  s.version        = '1.0.0'
  s.summary        = 'The system menu of a held tile'
  s.description    = 'Lifts a React Native view into the context menu of iOS, its actions asked for once it is held.'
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
