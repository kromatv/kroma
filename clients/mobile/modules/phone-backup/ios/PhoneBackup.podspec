Pod::Spec.new do |s|
  s.name           = 'PhoneBackup'
  s.version        = '1.0.0'
  s.summary        = 'Which files the iPhone leaves out of its backup'
  s.description    = 'Marks the videos the app downloaded, which it can fetch again, so that iCloud and a computer do not back them up.'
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
