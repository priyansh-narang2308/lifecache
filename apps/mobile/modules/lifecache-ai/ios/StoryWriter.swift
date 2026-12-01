import Foundation
import FoundationModels

/// Writes an account of a day with Apple's on-device language model (Apple Intelligence).
/// Nothing is sent anywhere. Kept free of Expo and UIKit so it can be tested on a Mac.
@available(iOS 26.0, macOS 26.0, *)
enum StoryWriter {
  enum Failure: Error {
    case unavailable(String)
  }

  /// The on-device model, set up to rewrite the user's own content. With the default
  /// guardrails it refuses ordinary days ("Detected content likely to be unsafe") over
  /// quoted messages and notes; this setting is Apple's for transforming content the user
  /// already has, which is all LifeCache asks of it.
  private static let transforming = SystemLanguageModel(guardrails: .permissiveContentTransformations)

  /// Whether the model can run here, and if not, why (in plain words).
  static var availability: (available: Bool, reason: String?) {
    switch SystemLanguageModel.default.availability {
    case .available:
      return (true, nil)
    case .unavailable(let reason):
      switch reason {
      case .deviceNotEligible: return (false, "This phone can't run Apple Intelligence.")
      case .appleIntelligenceNotEnabled: return (false, "Apple Intelligence is turned off in Settings.")
      case .modelNotReady: return (false, "Apple Intelligence is still downloading.")
      @unknown default: return (false, "Apple Intelligence isn't available.")
      }
    }
  }

  /// Low temperature: an account of facts, not creative writing.
  private static let options = GenerationOptions(temperature: 0.2, maximumResponseTokens: 300)

  static func write(instructions: String, prompt: String) async throws -> String {
    let (available, reason) = availability
    guard available else { throw Failure.unavailable(reason ?? "") }
    do {
      return try await respond(transforming, instructions: instructions, prompt: prompt)
    } catch {
      // Where that setting's assets can't be loaded (the Simulator does this), use the
      // standard model; if it refuses too, the app keeps its rule-written story.
      return try await respond(.default, instructions: instructions, prompt: prompt)
    }
  }

  private static func respond(_ model: SystemLanguageModel, instructions: String, prompt: String) async throws -> String {
    let session = LanguageModelSession(model: model, instructions: instructions)
    return try await session.respond(to: prompt, options: options).content
  }
}
