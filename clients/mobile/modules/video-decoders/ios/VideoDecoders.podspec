Pod::Spec.new do |s|
  s.name           = 'VideoDecoders'
  s.version        = '1.0.0'
  s.summary        = 'Which video codecs the chip of this phone decodes'
  s.description    = 'Asks VideoToolbox whether the device decodes AV1 in hardware.'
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
