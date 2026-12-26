Pod::Spec.new do |s|
  s.name           = 'GlFilm'
  s.version        = '0.1.0'
  s.summary        = 'Plays a film that the graphics chip draws from shaders'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '16.4',
    :tvos => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'OpenGLES', 'QuartzCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++20',
    'GCC_PREPROCESSOR_DEFINITIONS' => '$(inherited) GLES_SILENCE_DEPRECATION=1',
  }

  s.source_files = 'ios/**/*.swift', 'common/*.{h,cpp}'
  s.public_header_files = 'common/glfilm.h'
end
