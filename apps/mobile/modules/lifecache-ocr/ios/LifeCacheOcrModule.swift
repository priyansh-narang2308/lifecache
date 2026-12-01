import ExpoModulesCore
import ImageIO
import Photos

/// On-device text recognition for screenshots (Apple Vision). Nothing leaves the phone.
public class LifeCacheOcrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LifeCacheOcr")

    /// The text in an image at a file:// URL or a photo library ph:// id, line by line.
    AsyncFunction("recognize") { (uri: String) -> [String: Any] in
      guard let image = Self.loadImage(uri) else {
        throw ImageUnreadableException(uri)
      }
      let lines = try TextRecognizer.recognize(image)
      return [
        "lines": lines.map { $0.text },
        "confidence": lines.isEmpty ? 0 : lines.map { Double($0.confidence) }.reduce(0, +) / Double(lines.count),
      ]
    }
  }

  private static func loadImage(_ uri: String) -> CGImage? {
    if uri.hasPrefix("ph://") {
      return libraryImage(localIdentifier: String(uri.dropFirst("ph://".count)))
    }
    let url = uri.hasPrefix("file://") ? URL(string: uri) : URL(fileURLWithPath: uri)
    guard let url, let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
    return CGImageSourceCreateImageAtIndex(source, 0, nil)
  }

  /// The original image of a photo library item, from this phone only (never iCloud).
  private static func libraryImage(localIdentifier: String) -> CGImage? {
    guard let asset = PHAsset.fetchAssets(withLocalIdentifiers: [localIdentifier], options: nil).firstObject else {
      return nil
    }
    let options = PHImageRequestOptions()
    options.isSynchronous = true
    options.isNetworkAccessAllowed = false
    options.deliveryMode = .highQualityFormat
    var image: CGImage?
    PHImageManager.default().requestImageDataAndOrientation(for: asset, options: options) { data, _, _, _ in
      guard let data, let source = CGImageSourceCreateWithData(data as CFData, nil) else { return }
      image = CGImageSourceCreateImageAtIndex(source, 0, nil)
    }
    return image
  }
}

internal final class ImageUnreadableException: GenericException<String> {
  override var reason: String {
    "Couldn't open the image at \(param)"
  }
}
