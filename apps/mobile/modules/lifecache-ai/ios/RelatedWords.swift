import NaturalLanguage

/// Which of some words mean something close to a given word, using Apple's on-device word
/// embeddings (NaturalLanguage). Nothing is downloaded or sent anywhere.
/// Kept free of Expo and UIKit so it can be compiled and tested on a Mac.
enum RelatedWords {
  struct Match {
    let word: String
    /// 0.8 for a near-synonym, falling to 0.3 at the cut-off: always below an exact word (1).
    let weight: Double
  }

  private static let embedding = NLEmbedding.wordEmbedding(for: .english)
  /// Cosine distances (0 = same meaning, 2 = opposite). Measured on this embedding: related
  /// pairs (eat/meal, exercise/gym, lesson/lecture, hospital/clinic) fall between 0.8 and 1.1,
  /// unrelated ones (food/report, lesson/fort) above 1.23.
  private static let closeDistance = 0.8
  private static let maxDistance = 1.12

  static var available: Bool { embedding != nil }

  /// Candidates whose meaning is close to `word`, closest first. The word itself is left out.
  static func related(to word: String, among candidates: [String], limit: Int = 6) -> [Match] {
    guard let embedding, embedding.contains(word.lowercased()) else { return [] }
    let target = word.lowercased()
    return candidates
      .map { $0.lowercased() }
      .filter { $0 != target && embedding.contains($0) }
      .map { ($0, embedding.distance(between: target, and: $0, distanceType: .cosine)) }
      .filter { $0.1 < maxDistance }
      .sorted { $0.1 < $1.1 }
      .prefix(limit)
      .map { Match(word: $0.0, weight: 0.3 + 0.5 * min(1, (maxDistance - $0.1) / (maxDistance - closeDistance))) }
  }
}
