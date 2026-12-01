import ExpoModulesCore
import Foundation

/// LifeCache's on-device AI on iPhone: Apple's own frameworks, so nothing is downloaded
/// and nothing leaves the phone.
public class LifeCacheAiModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LifeCacheAi")

    /// The words in a voice note (file:// URI), recognised on the phone.
    AsyncFunction("transcribe") { (uri: String) async throws -> [String: Any] in
      guard let url = URL(string: uri), url.isFileURL else { throw InvalidUriException(uri) }
      do {
        let result = try await VoiceTranscriber.transcribe(fileURL: url)
        return ["text": result.text, "confidence": Double(result.confidence)]
      } catch VoiceTranscriber.Failure.notAllowed {
        throw SpeechNotAllowedException()
      } catch VoiceTranscriber.Failure.unavailable {
        throw SpeechUnavailableException()
      } catch VoiceTranscriber.Failure.noSpeech {
        return ["text": "", "confidence": 0.0]
      }
    }

    /// Which of `candidates` mean something close to `word` (on-device word embeddings).
    /// Synchronous: a few vector lookups, fast enough to run while answering a question.
    Function("related") { (word: String, candidates: [String]) -> [[String: Any]] in
      RelatedWords.related(to: word, among: candidates).map { ["word": $0.word, "weight": $0.weight] }
    }

    /// Whether Apple's on-device language model can write here, and if not, why.
    Function("storyAvailability") { () -> [String: Any] in
      guard #available(iOS 26.0, *) else {
        return ["available": false, "reason": "Needs iOS 26 or later."]
      }
      let (available, reason) = StoryWriter.availability
      return ["available": available, "reason": reason as Any]
    }

    /// An account of an answer, written by Apple's on-device model from LifeCache's prompt.
    /// The app checks every sentence against the evidence before showing it.
    AsyncFunction("writeStory") { (instructions: String, prompt: String) async throws -> String in
      guard #available(iOS 26.0, *) else { throw StoryUnavailableException("Needs iOS 26 or later.") }
      do {
        return try await StoryWriter.write(instructions: instructions, prompt: prompt)
      } catch StoryWriter.Failure.unavailable(let reason) {
        throw StoryUnavailableException(reason)
      } catch {
        // Keep the model's own reason ("guardrailViolation", "exceededContextWindowSize", …).
        throw StoryFailedException(String(describing: error))
      }
    }
  }
}

internal final class InvalidUriException: GenericException<String> {
  override var reason: String { "Not a file on this phone: \(param)" }
}

internal final class SpeechNotAllowedException: Exception {
  override var reason: String { "Speech recognition is off for LifeCache. Allow it in Settings." }
}

internal final class StoryUnavailableException: GenericException<String> {
  override var reason: String { param }
}

internal final class StoryFailedException: GenericException<String> {
  override var reason: String { "The on-device model couldn't write this: \(param)" }
}

internal final class SpeechUnavailableException: Exception {
  override var reason: String { "On-device speech recognition isn't available for this language on this phone." }
}
