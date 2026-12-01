import { ai } from '@/modules/lifecache-ai';
import {
  hedgeInferences,
  narrate,
  narrationPrompt,
  parseNarration,
  type Answer,
  type EngineConfig,
  type ExperienceGraph,
  type Narration,
} from '@lifecache/engine';
import * as React from 'react';

/** Whether this phone has an on-device language model LifeCache can use (iPhone, iOS 26+). */
export function modelAvailable(): boolean {
  return Boolean(ai?.storyAvailability?.().available);
}

/**
 * The narration of an answer. The rule-written story is shown at once; where the phone
 * has an on-device model, it then writes its own account, and that replaces the story
 * only if every sentence passes the citation validator. Anything else (no model, an
 * error, a sentence the evidence doesn't support) keeps the rule-written story.
 */
export function useNarration(
  answer: Answer | null,
  graph: ExperienceGraph | null,
  config: EngineConfig | null
): Narration | null {
  const template = React.useMemo(
    () =>
      graph && config && answer && answer.status !== 'nothing-then'
        ? narrate(answer, graph, config)
        : null,
    [graph, config, answer]
  );
  const [written, setWritten] = React.useState<Narration | null>(null);

  React.useEffect(() => {
    setWritten(null);
    if (!template || !answer || !graph || !config || !ai?.writeStory || !modelAvailable()) return;
    let current = true;
    const { instructions, prompt, numbered } = narrationPrompt(answer, graph, config);
    ai.writeStory(instructions, prompt)
      .then((reply) => {
        const sentences = hedgeInferences(parseNarration(reply, numbered), graph);
        const result = narrate(answer, graph, config, () => sentences);
        if (current && result.source === 'model') setWritten(result);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [template, answer, graph, config]);

  return written ?? template;
}
