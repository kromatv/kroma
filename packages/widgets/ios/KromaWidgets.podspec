Pod::Spec.new do |s|
  s.name           = 'KromaWidgets'
  s.version        = '1.0.0'
  s.summary        = 'Hands Home Screen and Lock Screen widgets their data and images'
  s.description    = 'Writes each widget\'s data file and the images it names to the App Group the KROMA widget extension reads, and asks WidgetKit to redraw.'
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
