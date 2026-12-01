import type { Source } from '@lifecache/engine';
import * as React from 'react';
import { clearRecent, readRecent, saveRecent } from './db/repo';

const LIMIT = 6;

/** A question asked before, with enough of its answer to show as a card. */
export type RecentQuestion = {
  question: string;
  askedAt: number;
  /** How the time was understood, e.g. "Thursday, 26 November". */
  when?: string;
  events: number;
  conflicts: number;
  /** The most telling kinds of evidence behind the answer. */
  sources: Source[];
};

type RecentState = {
  items: RecentQuestion[];
  remember: (item: RecentQuestion) => void;
  clearAll: () => void;
};

const RecentContext = React.createContext<RecentState | null>(null);

/** Recently asked questions, newest first, kept in the app's database. */
export function RecentProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState(() => readRecent<RecentQuestion>(LIMIT));

  // Stable callbacks: screens call remember() from effects, so it must not change when the list does.
  // Asking the same question again moves it to the top instead of repeating it.
  const remember = React.useCallback((item: RecentQuestion) => {
    saveRecent(item.question, item.askedAt, item, LIMIT);
    setItems(readRecent<RecentQuestion>(LIMIT));
  }, []);
  const clearAll = React.useCallback(() => {
    clearRecent();
    setItems([]);
  }, []);

  const value = React.useMemo<RecentState>(
    () => ({ items, remember, clearAll }),
    [items, remember, clearAll]
  );
  return <RecentContext.Provider value={value}>{children}</RecentContext.Provider>;
}

export function useRecent(): RecentState {
  const ctx = React.useContext(RecentContext);
  if (!ctx) throw new Error('useRecent must be used inside <RecentProvider>');
  return ctx;
}
