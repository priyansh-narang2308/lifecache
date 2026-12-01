import type { Answer } from "./answer";
import { localClock } from "./format";
import type { Sentence } from "./narrate";
import type { Claim, EngineConfig, ExperienceGraph } from "./types";

/**
 * Narration by a language model, kept honest: the model sees only the answer's
 * claims, numbered, and must cite them in every sentence. Its reply is parsed into
 * sentences with those citations and then goes through `narrate`, whose validator
 * rejects anything the cited claims don't support; the rule-written story is used then.
 */

/** Claims beyond this many are left out of the prompt (a small on-device model's context). */
const MAX_CLAIMS = 40;

export interface NarrationPrompt {
  /** Standing rules for the model. */
  instructions: string;
  /** The question and the numbered claims. */
  prompt: string;
  /** Claim id for each number used in the prompt. */
  numbered: Map<number, string>;
}

const INSTRUCTIONS = [
  "You write a short account of someone's day for them, from facts their phone recorded.",
  "Use only the numbered facts. Never add places, people, times or events that aren't in them.",
  "Write 2 to 5 short sentences in the second person (\"You…\"), in time order.",
  "End every sentence with the numbers of the facts it uses, in square brackets, like [2][5].",
  "Facts marked (guess) were worked out, not recorded. A sentence that cites only (guess) facts must say \"probably\" or \"around\", e.g. \"You probably arrived around 09:58.\"",
  "Copy times exactly as written (24-hour, like 09:58).",
  "Only put words in quotation marks if they appear in a fact you cite, copied exactly.",
].join("\n");

function line(n: number, claim: Claim, tz: number): string {
  const when = claim.end && claim.end !== claim.at ? `${localClock(claim.at, tz)}–${localClock(claim.end, tz)}` : localClock(claim.at, tz);
  return `[${n}] ${when} ${claim.statement}${claim.label === "inference" ? " (guess)" : ""}`;
}

/** The prompt for an answer: the question, then its events' claims in time order, numbered. */
export function narrationPrompt(answer: Answer, graph: ExperienceGraph, config: EngineConfig): NarrationPrompt {
  const events = new Set(answer.eventIds);
  const claims = graph.claims
    .filter((c) => events.has(c.eventId))
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_CLAIMS);
  const numbered = new Map(claims.map((c, i) => [i + 1, c.id]));
  const facts = claims.map((c, i) => line(i + 1, c, config.utcOffsetMinutes)).join("\n");
  return {
    instructions: INSTRUCTIONS,
    prompt: `Question: ${answer.question.text}\n\nFacts:\n${facts}\n\nAccount:`,
    numbered,
  };
}

/**
 * The model's reply as sentences with the claims they cite. Sentences without a
 * citation, or citing numbers that weren't in the prompt, are dropped here, so the
 * validator only ever sees cited text.
 */
export function parseNarration(reply: string, numbered: Map<number, string>): Sentence[] {
  const sentences: Sentence[] = [];
  // A sentence ends at ".", "!" or "?" followed by a space, its citations or the end, so the
  // dots inside "Final_Presentation_v3.pdf" or "10.30" don't split it.
  const parts = reply.replace(/\r/g, "").match(/(?:[^.!?\n]|[.!?](?=[^\s[]))+[.!?]?(?:[ \t]*\[\d+\])*/g) ?? [];
  for (const part of parts) {
    const ids = [...part.matchAll(/\[(\d+)\]/g)].map((m) => numbered.get(Number(m[1])));
    const text = part.replace(/\s*\[\d+\]/g, "").trim();
    if (!text || !ids.length || ids.some((id) => id === undefined)) continue;
    sentences.push({ text, claimIds: [...new Set(ids as string[])] });
  }
  return sentences;
}

/** Wording that already marks a sentence as a judgement (kept in step with the validator's). */
const HEDGED = /\b(probably|likely|seems?|appears?|around|about|sometime|roughly)\b/i;

/**
 * Mark guesses as guesses: a sentence that rests only on inferences and says nothing
 * like "probably" gets "probably" after its opening "You" ("You arrived…" → "You
 * probably arrived…"). This only ever weakens a statement, so it is safe to do for the
 * model; everything else is still for the validator to judge.
 */
export function hedgeInferences(sentences: Sentence[], graph: ExperienceGraph): Sentence[] {
  const claimById = new Map(graph.claims.map((c) => [c.id, c]));
  return sentences.map((s) => {
    const claims = s.claimIds.map((id) => claimById.get(id));
    const onlyGuesses = claims.length > 0 && claims.every((c) => c?.label === "inference");
    if (!onlyGuesses || HEDGED.test(s.text) || !/^You \w/.test(s.text)) return s;
    // "You were at…" → "You were probably at…"; "You arrived…" → "You probably arrived…".
    const text = /^You (were|was) /.test(s.text)
      ? s.text.replace(/^You (were|was) /, "You $1 probably ")
      : s.text.replace(/^You /, "You probably ");
    return { ...s, text };
  });
}
