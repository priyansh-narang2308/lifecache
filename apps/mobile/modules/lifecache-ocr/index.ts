import { requireOptionalNativeModule } from 'expo';

type LifeCacheOcr = {
  /** The text in an image (file:// or content:// URI, or a ph:// library id on iPhone), line by line. */
  recognize(uri: string): Promise<{ lines: string[]; confidence: number }>;
};

/**
 * On-device text recognition: Apple Vision on iPhone, ML Kit on Android
 * (ios/LifeCacheOcrModule.swift, android/…/LifeCacheOcrModule.kt). Undefined in
 * Expo Go, which can't load custom modules.
 */
export const ocr = requireOptionalNativeModule<LifeCacheOcr>('LifeCacheOcr') ?? undefined;
