import { keywords, placeMentions } from "./text";
import type { KnownPlace, Millis } from "./types";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** A clock time in a question ("at 10:30") becomes a window this wide, centred on it. */
const TIME_WINDOW = 90 * MINUTE;

export interface QuestionContext {
  /** The moment the question is asked. */
  now: Millis;
  utcOffsetMinutes: number;
  places: KnownPlace[];
  /** Names of people that can appear in questions (from events and chats). */
  people?: string[];
}

export interface TimeWindow {
  from: Millis;
  /** Exclusive. */
  to: Millis;
  /** How the question was understood, e.g. "Thursday, 26 November · afternoon". */
  label: string;
}

export interface ParsedQuestion {
  text: string;
  /** When the question is about; absent when it names no time. */
  window?: TimeWindow;
  /** Places the question is about. */
  placeIds: string[];
  /** Places ruled out: "when was I not at home". */
  excludedPlaceIds: string[];
  people: string[];
  /** Remaining content words, e.g. ["presentation"]. */
  topics: string[];
  /** The kind of answer wanted. */
  asks: "what" | "where" | "when" | "who";
}

type DayPart = "morning" | "afternoon" | "evening" | "night";
/** Local hours each part of the day covers; night runs past midnight. */
const PARTS: Record<DayPart, [number, number]> = {
  morning: [5, 12],
  afternoon: [12, 17],
  evening: [17, 21],
  night: [21, 29],
};

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
// No "sat" or "sun": "I sat in the library" is not about Saturday.
const WEEKDAY_ALIASES: Record<string, number> = {
  mon: 1, tue: 2, tues: 2, wed: 3, weds: 3, thu: 4, thur: 4, thurs: 4, fri: 5,
  ...Object.fromEntries(WEEKDAYS.map((d, i) => [d, i])),
};
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH_ALIASES: Record<string, number> = {
  ...Object.fromEntries(MONTHS.map((m, i) => [m.slice(0, 3), i])),
  sept: 8,
  ...Object.fromEntries(MONTHS.map((m, i) => [m, i])),
};
const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

const WEEKDAY = Object.keys(WEEKDAY_ALIASES).sort((a, b) => b.length - a.length).join("|");
const MONTH = Object.keys(MONTH_ALIASES).sort((a, b) => b.length - a.length).join("|");
const COUNT = `\\d+|${Object.keys(NUMBER_WORDS).join("|")}`;
const ORDINAL = "(?:st|nd|rd|th)?";

/** Words that carry no topic in a question about your own day. */
const FILLER = new Set(
  "after again all also any anything around at before by can could day days doing done else ever everything get go going gone got had has have here into it just know like many much near not out over please same see show since some something spend spent stuff tell than then there these they thing things those through time today too up us was went which while will would yesterday ago week weeks weekend tonight morning afternoon evening night am pm noon midday midnight".split(" "),
);

const pad = (n: number) => String(n).padStart(2, "0");
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/**
 * Understand a question about your own past, entirely on the phone:
 * when ("last Thursday afternoon", "26/11", "3 days ago", "around 3pm"),
 * where (known places and their aliases), who (known people), and what about.
 */
export function parseQuestion(text: string, ctx: QuestionContext): ParsedQuestion {
  const tz = ctx.utcOffsetMinutes * MINUTE;
  const local = (t: Millis) => new Date(t + tz);
  /** Start of a local calendar day, as UTC milliseconds. */
  const dayStart = (y: number, m: number, d: number) => Date.UTC(y, m, d) - tz;
  const nowLocal = local(ctx.now);
  const today = dayStart(nowLocal.getUTCFullYear(), nowLocal.getUTCMonth(), nowLocal.getUTCDate());
  const todayWeekday = nowLocal.getUTCDay();

  let lower = text.toLowerCase();
  /** Blank out what a rule understood, so it is neither matched twice nor taken as a topic. */
  const take = (re: RegExp): RegExpExecArray | null => {
    const m = re.exec(lower);
    if (m) lower = lower.slice(0, m.index) + " ".repeat(m[0].length) + lower.slice(m.index + m[0].length);
    return m;
  };

  let day: Millis | undefined;
  let range: { from: Millis; to: Millis; label: string } | undefined;
  let part: DayPart | undefined;

  // Ranges of days.
  if (take(/\blast weekend\b/)) {
    const saturday = today - ((todayWeekday + 1) % 7 || 7) * DAY;
    range = { from: saturday, to: saturday + 2 * DAY, label: `Last weekend · ${spanLabel(saturday, saturday + 2 * DAY)}` };
  } else if (take(/\blast week\b/)) {
    const monday = today - (((todayWeekday + 6) % 7) + 7) * DAY;
    range = { from: monday, to: monday + 7 * DAY, label: `Last week · ${spanLabel(monday, monday + 7 * DAY)}` };
  } else if (take(/\bthis week\b/)) {
    const monday = today - ((todayWeekday + 6) % 7) * DAY;
    range = { from: monday, to: today + DAY, label: `This week · ${spanLabel(monday, today + DAY)}` };
  }

  // Single days, most specific first.
  if (!range) {
    if (take(/\blast night\b/)) {
      day = today - DAY;
      part = "night";
    } else if (take(/\btonight\b/)) {
      day = today;
      part = "night";
    } else if (take(/\b(?:the )?day before yesterday\b/)) {
      day = today - 2 * DAY;
    } else if (take(/\byesterday\b/)) {
      day = today - DAY;
    } else if (take(/\btoday\b/)) {
      day = today;
    }
  }
  if (!range && day === undefined) {
    const ago = take(new RegExp(`\\b(${COUNT}) (day|week)s? ago\\b`));
    if (ago) day = today - count(ago[1]!) * (ago[2] === "week" ? 7 : 1) * DAY;
  }
  if (!range && day === undefined) {
    const weekday = take(new RegExp(`\\b(?:(last|this|on|past)\\s+)?(${WEEKDAY})\\b`));
    if (weekday) {
      const target = WEEKDAY_ALIASES[weekday[2]!]!;
      let back = (todayWeekday - target + 7) % 7;
      if (weekday[1] === "last" && back === 0) back = 7;
      day = today - back * DAY;
    }
  }
  if (!range && day === undefined) day = writtenDate();

  // Part of the day and clock time.
  const partWord = take(/\b(?:this |in the |during the )?(morning|afternoon|evening|night)\b/);
  if (partWord) part ??= partWord[1] as DayPart;
  const clock = clockTime();

  let window: TimeWindow | undefined;
  if (range) {
    window = range;
  } else if (day !== undefined || part || clock !== undefined) {
    const base = day ?? today;
    if (clock !== undefined) {
      const at = base + clock;
      window = { from: at - TIME_WINDOW / 2, to: at + TIME_WINDOW / 2, label: `${dayLabel(base)} · around ${pad(Math.floor(clock / HOUR))}:${pad((clock % HOUR) / MINUTE)}` };
    } else if (part) {
      const [h1, h2] = PARTS[part];
      window = { from: base + h1 * HOUR, to: base + h2 * HOUR, label: `${dayLabel(base)} · ${part}` };
    } else {
      window = { from: base, to: base + DAY, label: dayLabel(base) };
    }
  }

  // Places, people, intent, topics.
  const mentions = placeMentions(text, ctx.places);
  const placeIds = mentions.filter((m) => !m.negated).map((m) => m.placeId);
  const excludedPlaceIds = mentions.filter((m) => m.negated).map((m) => m.placeId);
  const placeWords = new Set(
    ctx.places
      .filter((p) => mentions.some((m) => m.placeId === p.id))
      .flatMap((p) => [p.name, ...(p.aliases ?? [])])
      .flatMap((name) => keywords(name)),
  );
  const people = (ctx.people ?? []).filter((name) => new RegExp(`\\b${escape(name.toLowerCase())}\\b`).test(text.toLowerCase()));
  const peopleWords = new Set(people.flatMap((name) => keywords(name)));
  const topics = [...new Set(keywords(lower))].filter(
    (w) => !FILLER.has(w) && !placeWords.has(w) && !peopleWords.has(w) && !/^\d+$/.test(w) && !WEEKDAYS.includes(w) && !MONTHS.includes(w),
  );

  return { text, window, placeIds, excludedPlaceIds, people, topics, asks: intent(text) };

  /** "26 Nov", "Nov 26th, 2026", "26/11", "2026-11-26", "the 26th". A date without a year is the most recent one. */
  function writtenDate(): Millis | undefined {
    const iso = take(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
    if (iso) return validDate(+iso[1]!, +iso[2]! - 1, +iso[3]!);
    const numeric = take(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
    if (numeric) return validDate(year(numeric[3]), +numeric[2]! - 1, +numeric[1]!, numeric[3] === undefined);
    const dayFirst = take(new RegExp(`\\b(?:the )?(\\d{1,2})${ORDINAL}(?: of)? (${MONTH})\\.?(?:,? (\\d{4}))?\\b`));
    if (dayFirst) return validDate(year(dayFirst[3]), MONTH_ALIASES[dayFirst[2]!]!, +dayFirst[1]!, dayFirst[3] === undefined);
    const monthFirst = take(new RegExp(`\\b(${MONTH})\\.? (\\d{1,2})${ORDINAL}(?:,? (\\d{4}))?\\b`));
    if (monthFirst) return validDate(year(monthFirst[3]), MONTH_ALIASES[monthFirst[1]!]!, +monthFirst[2]!, monthFirst[3] === undefined);
    const dayOnly = take(/\bthe (\d{1,2})(?:st|nd|rd|th)\b/);
    if (dayOnly) {
      // This month's, or last month's if that day hasn't come yet.
      const y = nowLocal.getUTCFullYear();
      const m = nowLocal.getUTCMonth();
      const thisMonth = validDate(y, m, +dayOnly[1]!);
      if (thisMonth !== undefined && thisMonth <= today) return thisMonth;
      return m === 0 ? validDate(y - 1, 11, +dayOnly[1]!) : validDate(y, m - 1, +dayOnly[1]!);
    }
    return undefined;
  }

  function year(written: string | undefined): number {
    if (!written) return nowLocal.getUTCFullYear();
    return written.length === 2 ? 2000 + +written : +written;
  }

  /** The day, or undefined for dates that don't exist (31/02). Without a year, a future date means last year's. */
  function validDate(y: number, m: number, d: number, yearGuessed = false): Millis | undefined {
    if (m < 0 || m > 11 || d < 1 || new Date(Date.UTC(y, m, d)).getUTCDate() !== d) return undefined;
    const start = dayStart(y, m, d);
    return yearGuessed && start > today ? validDate(y - 1, m, d) : start;
  }

  /** "10:30", "3pm", "at 10", "12 am", "noon", "midnight" → milliseconds after local midnight. Bare 1–6 o'clock means afternoon. */
  function clockTime(): number | undefined {
    const named = take(/\b(?:at |around |about |by )?(noon|midday|midnight)\b/);
    if (named) return named[1] === "midnight" ? 0 : 12 * HOUR;
    const m =
      take(/\b(?:at |around |about |by )?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/) ??
      take(/\b(?:at |around |about |by )?(\d{1,2}):(\d{2})\b/) ??
      take(/\b(?:at|around|about|by) (\d{1,2})\b/);
    if (!m) return undefined;
    let h = +m[1]!;
    const min = m[2] ? +m[2] : 0;
    const suffix = m[3];
    if (h > 23 || min > 59) return undefined;
    if (suffix === "am" && h === 12) h = 0;
    else if (suffix === "pm" && h < 12) h += 12;
    else if (!suffix && h >= 1 && h <= 6) h += 12;
    return h * HOUR + min * MINUTE;
  }

  function dayLabel(start: Millis): string {
    const d = local(start);
    return `${cap(WEEKDAYS[d.getUTCDay()]!)}, ${d.getUTCDate()} ${cap(MONTHS[d.getUTCMonth()]!)}`;
  }

  /** "23–29 November" or "30 November – 6 December" for [from, to). */
  function spanLabel(from: Millis, to: Millis): string {
    const a = local(from);
    const b = local(to - DAY);
    return a.getUTCMonth() === b.getUTCMonth()
      ? `${a.getUTCDate()}–${b.getUTCDate()} ${cap(MONTHS[a.getUTCMonth()]!)}`
      : `${a.getUTCDate()} ${cap(MONTHS[a.getUTCMonth()]!)} – ${b.getUTCDate()} ${cap(MONTHS[b.getUTCMonth()]!)}`;
  }
}

function count(word: string): number {
  return /^\d+$/.test(word) ? +word : (NUMBER_WORDS[word] ?? 1);
}

function intent(text: string): ParsedQuestion["asks"] {
  const t = text.trim().toLowerCase();
  if (/^(where|which (?:place|room|hall|building|location))\b/.test(t)) return "where";
  if (/^(when|what time|how long|(?:at|around|about) what time)\b/.test(t)) return "when";
  if (/^(who|with whom)\b/.test(t)) return "who";
  return "what";
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
