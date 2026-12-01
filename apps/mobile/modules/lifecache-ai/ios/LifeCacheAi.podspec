Pod::Spec.new do |s|
  s.name           = 'LifeCacheAi'
  s.version        = '1.0.0'
  s.summary        = 'On-device AI for LifeCache (Apple Speech, NaturalLanguage, Foundation Models)'
  s.description    = 'Transcribes voice notes, embeds text and writes narration on the phone.'
  s.author         = 'LifeCache'
  s.homepage       = 'https://github.com/priyanshnarang/lifecache'
  s.license        = 'MIT'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Speech', 'NaturalLanguage'
  # Apple's on-device model (iOS 26+); linked weakly so the app still runs on older iOS.
  s.weak_frameworks = 'FoundationModels'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
