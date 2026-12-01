import { requireOptionalNativeModule } from 'expo';

type LifeCacheAi = {
  /** The words in a voice note (file:// URI), recognised on the phone. */
  transcribe(uri: string): Promise<{ text: string; confidence: number }>;
  /** Which of `candidates` mean something close to `word`. iPhone only (Apple's word embeddings). */
  related?(word: string, candidates: string[]): { word: string; weight: number }[];
  /** Whether Apple's on-device language model can write here, and if not, why. iPhone only. */
  storyAvailability?(): { available: boolean; reason?: string };
  /** An account written by Apple's on-device model from LifeCache's prompt. iPhone only. */
  writeStory?(instructions: string, prompt: string): Promise<string>;
};

/**
 * LifeCache's on-device AI (ios/LifeCacheAiModule.swift, android/…/LifeCacheAiModule.kt):
 * Apple's frameworks on iPhone, the phone's own on-device services on Android. Undefined in
 * Expo Go, which can't load custom modules.
 */
export const ai = requireOptionalNativeModule<LifeCacheAi>('LifeCacheAi') ?? undefined;
