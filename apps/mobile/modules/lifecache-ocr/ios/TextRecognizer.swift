import CoreGraphics
import Vision

/// Reads the text in an image with Apple's on-device Vision framework.
/// Kept free of Expo and UIKit so it can be compiled and tested on a Mac.
enum TextRecognizer {
  struct Line {
    let text: String
    let confidence: Float
  }

  /// Lines of text in reading order: top to bottom, then left to right.
  static func recognize(_ image: CGImage) throws -> [Line] {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    if #available(iOS 16.0, macOS 13.0, *) {
      request.automaticallyDetectsLanguage = true
    }
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])

    let observations = request.results ?? []
    // Vision's boxes are normalised with the origin at the bottom left.
    let ordered = observations.sorted { a, b in
      let ay = a.boundingBox.midY
      let by = b.boundingBox.midY
      // Within half a line height, treat as the same row and read left to right.
      if abs(ay - by) < min(a.boundingBox.height, b.boundingBox.height) / 2 {
        return a.boundingBox.minX < b.boundingBox.minX
      }
      return ay > by
    }
    return ordered.compactMap { observation in
      guard let best = observation.topCandidates(1).first else { return nil }
      return Line(text: best.string, confidence: best.confidence)
    }
  }
}
