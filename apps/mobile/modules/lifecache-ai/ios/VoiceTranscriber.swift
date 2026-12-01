import Foundation
import Speech

/// Turns a voice note into text with Apple's on-device speech recognition. The audio never
/// leaves the phone: recognition that would need Apple's servers is refused.
/// Kept free of Expo and UIKit so it can be compiled and tested on a Mac.
enum VoiceTranscriber {
  enum Failure: Error {
    case notAllowed
    case unavailable
    case noSpeech
  }

  struct Result {
    let text: String
    let confidence: Float
  }

  static func authorize() async -> Bool {
    if SFSpeechRecognizer.authorizationStatus() == .authorized { return true }
    return await withCheckedContinuation { done in
      SFSpeechRecognizer.requestAuthorization { done.resume(returning: $0 == .authorized) }
    }
  }

  /// The words in an audio file (m4a, wav, caf…). `locale` defaults to the phone's language.
  static func transcribe(fileURL: URL, locale: Locale = .current) async throws -> Result {
    guard await authorize() else { throw Failure.notAllowed }
    guard let recognizer = SFSpeechRecognizer(locale: locale) ?? SFSpeechRecognizer(locale: Locale(identifier: "en-US")),
          recognizer.isAvailable, recognizer.supportsOnDeviceRecognition else { throw Failure.unavailable }

    let request = SFSpeechURLRecognitionRequest(url: fileURL)
    request.requiresOnDeviceRecognition = true
    request.shouldReportPartialResults = false
    request.addsPunctuation = true

    return try await withCheckedThrowingContinuation { done in
      var finished = false
      recognizer.recognitionTask(with: request) { result, error in
        guard !finished else { return }
        if let result, result.isFinal {
          finished = true
          let best = result.bestTranscription
          let text = best.formattedString.trimmingCharacters(in: .whitespacesAndNewlines)
          guard !text.isEmpty else { return done.resume(throwing: Failure.noSpeech) }
          let scores = best.segments.map(\.confidence)
          let confidence = scores.isEmpty ? 0 : scores.reduce(0, +) / Float(scores.count)
          done.resume(returning: Result(text: text, confidence: confidence))
        } else if let error {
          finished = true
          done.resume(throwing: error)
        }
      }
    }
  }
}
