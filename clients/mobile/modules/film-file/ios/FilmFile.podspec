Pod::Spec.new do |s|
  s.name           = 'FilmFile'
  s.version        = '1.0.0'
  s.summary        = 'The one file a downloaded film is kept in'
  s.description    = 'Gives the player a name that says a .kmov is an MP4, and cuts what a write stopped halfway left at its end.'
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
