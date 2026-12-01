/**
 * Version of the reconstruction output. Bump it whenever the same input would
 * give a different graph, so apps rebuild cached graphs instead of showing stale ones.
 */
export const ENGINE_VERSION = "0.10.0";

export { reconstruct, type ReconstructOptions } from "./reconstruct";
export { calibrate, fitPlatt, uncalibrate, type PlattParams } from "./calibration";
export { FITTED as CALIBRATION } from "./calibration.generated";
export { band, combine, CLOCK_RELIABILITY, type ConfidenceBand } from "./confidence";
export { placeMentions, resolvePlace, keywords } from "./text";
export { parseQuestion, type ParsedQuestion, type QuestionContext, type TimeWindow } from "./question";
export { answerQuestion, knownPeople, type Answer, type AnswerOptions } from "./answer";
export { builtinRelated, combineRelated, stem, type RelatedMatch, type RelatedWords } from "./related";
export { applyCorrections, conflictKey } from "./corrections";
export { suggestPlaces, type PlaceSuggestion } from "./places";
export { narrate, templateNarration, validateNarration, type Narration, type NarrationGenerator, type NarrationInput, type Sentence } from "./narrate";
export { localClock, localDate } from "./format";
export { distanceM } from "./geo";
export type * from "./types";
export { parseGoogleTimeline, parseLatLng, type TimelineImport } from "./importers/google-timeline";
export { chatNameFromFile, parseWhatsAppChat, type ChatImport, type ChatOptions } from "./importers/whatsapp";
export { USAGE_EVENT, usageSessions, type UsageEvent, type UsageOptions } from "./importers/app-usage";
export { notificationRecords, type LoggedNotification, type NotificationOptions } from "./importers/notifications";
export { cleanScreenText } from "./importers/screen-text";
export { hedgeInferences, narrationPrompt, parseNarration, type NarrationPrompt } from "./model-narration";
