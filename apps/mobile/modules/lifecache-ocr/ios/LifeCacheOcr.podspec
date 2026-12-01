Pod::Spec.new do |s|
  s.name           = 'LifeCacheOcr'
  s.version        = '1.0.0'
  s.summary        = 'On-device text recognition for LifeCache (Apple Vision)'
  s.description    = 'Reads the text in screenshots on the phone with the Vision framework.'
  s.author         = 'LifeCache'
  s.homepage       = 'https://github.com/priyanshnarang/lifecache'
  s.license        = 'MIT'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Vision', 'Photos', 'ImageIO'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
