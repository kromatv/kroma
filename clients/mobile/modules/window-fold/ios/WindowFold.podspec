Pod::Spec.new do |s|
  s.name           = 'WindowFold'
  s.version        = '1.0.0'
  s.summary        = 'Where a partly folded screen bends'
  s.description    = 'Reports the fold iOS reserves in the window while a foldable iPhone is partly open.'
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
