Pod::Spec.new do |s|
  s.name           = 'LagLab'
  s.version        = '1.0.0'
  s.summary        = 'Measures frames, threads and scripts'
  s.description    = 'Measures frames, threads and scripts while a lab scrolls the app.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++20',
  }
  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
  s.public_header_files = "KMLagProbe.h"
  install_modules_dependencies(s)
end
