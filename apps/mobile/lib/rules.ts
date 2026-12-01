/**
 * Plain-language names for the engine's rules, so every claim can say how it
 * was worked out. Keys are the `rule` values the engine puts on claims.
 */
export const RULE_LABELS: Record<string, string> = {
  // Evidence: one trustworthy record says so.
  'exif-capture': 'Camera time',
  'screenshot-file': 'Screenshot time',
  'recording-start': 'Recording time',
  'usage-event': 'App usage record',
  'file-modified': 'File edit time',
  'message-timestamp': 'Message time',
  'received-media': 'WhatsApp arrival time',
  'calendar-entry': 'Calendar entry',
  // Inference: worked out from several records.
  'place-model': 'From where the phone was',
  'stay-boundary': 'From when readings changed place',
  'move-segmentation': 'From movement between places',
  'bridge-gap': 'Gap in location data bridged',
  'unseen-trip': 'Trip while the phone recorded nothing',
  'plan-supported': 'Matches your calendar',
  'plan-unsupported': 'Calendar plan without support',
  'plan-unverified': 'Calendar plan, unconfirmed',
  'plan-split': 'From your timetable',
  'caption-place': 'From the photo caption',
  'forwarded-capture-window': 'Forwarded media',
  'file-time': 'File time',
  // The user's own answer to a conflict.
  'user-correction': 'Your correction',
};

export function ruleLabel(rule: string): string {
  return RULE_LABELS[rule] ?? rule;
}

/**
 * How each rule turns records into a claim and a score, in plain words.
 * Numbers here are the engine's own (packages/engine/src/claims.ts, confidence.ts).
 */
export const RULE_EXPLAINED: Record<string, string> = {
  'exif-capture':
    'The camera writes the time into the photo the moment it is taken. Camera clocks are trusted at 98%.',
  'screenshot-file': 'The phone stamps a screenshot the moment it is taken.',
  'recording-start': 'The phone records the moment a voice note starts.',
  'usage-event': 'Android logs when an app comes onto the screen and when it leaves.',
  'file-modified':
    "A file's last-edited time. Copying or syncing a file can change it, so it is trusted at 70%.",
  'message-timestamp': 'The chat app stamps every message when it is sent or received.',
  'received-media': 'The time the photo arrived over WhatsApp. That is all the file can say.',
  'calendar-entry':
    'Your calendar entry, exactly as written. It records a plan, not what happened.',
  'place-model':
    'A model of how people move weighs every location reading and geotagged photo, and how accurate each one was, against your known places, then picks the most likely place minute by minute. The score is how sure it was across this stay.',
  'stay-boundary':
    'The moment sits between the last reading at one place and the first reading at the next. The narrower that window, the higher the score: within 3 minutes is very sure; over 15 minutes the time is shown as a range.',
  'move-segmentation':
    'Readings moving steadily between two known places, without a long stop, mark a journey.',
  'bridge-gap':
    'There were no location readings for a while, but you were at the same place before and after. The score falls the longer the gap lasts, and rises when the phone was in use during it (busy, not travelling).',
  'unseen-trip':
    'You were recorded at two places more than 1 km apart with nothing in between, so you must have travelled. The phone was probably off or had no signal.',
  'plan-supported':
    'A calendar entry matched where you were, and notes or messages about the same topic back it up. Each matching record adds to the score.',
  'plan-unsupported':
    'Nothing on the phone shows this plan happening: you were somewhere else, or a message called it off.',
  'plan-unverified':
    'The phone recorded nothing that confirms this plan or rules it out, so LifeCache shows it as planned and leaves it open. Name the place, or connect location, to check it.',
  'plan-split':
    'These rooms are too close together for GPS to tell apart, so the stay is divided along your timetable. This part rests on the calendar.',
  'caption-place':
    'A forwarded photo has no camera data, but the message that came with it names a place, so it is placed there.',
  'forwarded-capture-window':
    'Messaging apps strip camera data from forwarded photos. All that is certain is that it was taken before it arrived.',
  'file-time':
    'The photo has no camera time, so its file time is used instead. Files can be copied, so this is weaker.',
  'user-correction':
    'You answered a conflict and said LifeCache was wrong. You were there, so your answer is trusted above the records, which are kept and shown against it. Change your answer from the conflict to undo this.',
};
