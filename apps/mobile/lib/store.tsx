import {
  ENGINE_VERSION,
  reconstruct,
  suggestPlaces,
  type Correction,
  type EngineConfig,
  type ExperienceGraph,
  type KnownPlace,
  type Observation,
  type PlaceSuggestion,
} from '@lifecache/engine';
import * as React from 'react';
import { Alert, AppState } from 'react-native';
import * as repo from './db/repo';
import { ADAPTERS, pickFile, type AdapterId, type Ask, type Progress } from './ingest';

/** The bundled synthetic demo day: observations only, never the answer key. */
type DemoDay = {
  format: 'lifecache-demo-day';
  synthetic: true;
  persona: string;
  config: EngineConfig;
  observations: Observation[];
};

const DEMO = 'demo';
const PHONE = repo.PHONE;
const ACTIVE_KEY = 'timeline.dataset';
const DAY = 86_400_000;

/** The user's answer to "did LifeCache get this right?" for one conflict. */
export type Answer = { verdict: Correction['verdict']; at: number };

type Built = {
  dataset: repo.Dataset;
  config: EngineConfig;
  /** The engine's input, kept for features that read records directly (place suggestions). */
  observations: Observation[];
  graph: ExperienceGraph;
  /** How long the on-device reconstruction took, in milliseconds. */
  reconstructMs: number;
  /** True when the graph came from the database instead of being rebuilt just now. */
  fromCache: boolean;
};

/** A source being indexed right now. */
export type Syncing = { id: AdapterId } & Progress;

type StoreState = {
  built: Built | null;
  corrections: Correction[];
  demoLoaded: boolean;
  loading: boolean;
  sources: Record<string, repo.SourceState>;
  syncing: Syncing | null;
  errors: Partial<Record<AdapterId, string>>;
  access: Partial<Record<AdapterId, boolean>>;
  checking: boolean;
  checkedAt: number | null;
  checkAll: () => Promise<void>;
  loadDemo: () => Promise<void>;
  clearDemo: () => void;
  show: (dataset: typeof DEMO | typeof PHONE) => void;
  connect: (id: AdapterId) => Promise<'connected' | 'denied'>;
  sync: (id: AdapterId) => Promise<void>;
  importFile: (id: AdapterId, ask: Ask) => Promise<string | undefined>;
  saveRecords: (id: AdapterId, observations: Observation[]) => void;
  disconnect: (id: AdapterId) => Promise<void>;
  deleteEverything: () => Promise<void>;
  answer: (key: string, verdict: Answer['verdict']) => void;
  forget: (key: string) => void;
  savePlace: (place: KnownPlace) => void;
  removePlace: (id: string) => void;
};

/**
 * Build a dataset's graph with the user's answers applied, reusing the cached graph
 * while nothing that affects it has changed (records, places, answers, engine version).
 */
function build(dataset: repo.Dataset, corrections: Correction[]): Built {
  const fingerprint = [
    ENGINE_VERSION,
    dataset.importedAt,
    `data:${dataset.dataRevision}`,
    `places:${dataset.placesRevision}`,
    ...corrections.map((c) => `${c.key}=${c.verdict}@${c.at}`),
  ].join('|');
  const { config, observations } = repo.readDataset(dataset);
  const cached = repo.readGraph(dataset.id, fingerprint);
  if (cached)
    return {
      dataset,
      config,
      observations,
      graph: cached.graph,
      reconstructMs: cached.reconstructMs,
      fromCache: true,
    };
  const started = performance.now();
  const graph = reconstruct(observations, config, { corrections });
  const reconstructMs = performance.now() - started;
  repo.writeGraph(dataset.id, fingerprint, graph, reconstructMs);
  return { dataset, config, observations, graph, reconstructMs, fromCache: false };
}

/** The dataset the timeline shows: the last one chosen, else whichever exists. */
function initialDataset(): repo.Dataset | undefined {
  const chosen = repo.getSetting(ACTIVE_KEY);
  return (chosen && repo.getDataset(chosen)) || repo.getDataset(DEMO) || repo.getDataset(PHONE);
}

const StoreContext = React.createContext<StoreState | null>(null);

/** The phone's data, the user's answers, and the timeline rebuilt from both. Everything lives in the database. */
export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [corrections, setCorrections] = React.useState<Correction[]>(() => repo.readCorrections());
  const [built, setBuilt] = React.useState<Built | null>(() => {
    // Whatever was shown in an earlier session comes straight back, answers and all.
    const dataset = initialDataset();
    return dataset ? build(dataset, repo.readCorrections()) : null;
  });
  const [demoLoaded, setDemoLoaded] = React.useState(() => Boolean(repo.getDataset(DEMO)));
  const [loading, setLoading] = React.useState(false);
  const [sources, setSources] = React.useState(() => repo.readSources(PHONE));
  const [syncing, setSyncing] = React.useState<Syncing | null>(null);
  const [errors, setErrors] = React.useState<StoreState['errors']>({});
  // Whether each connected source still has access (it can be turned off in Settings).
  const [access, setAccess] = React.useState<Partial<Record<AdapterId, boolean>>>({});
  const [checking, setChecking] = React.useState(false);
  const [checkedAt, setCheckedAt] = React.useState<number | null>(null);

  /** Rebuild a dataset (from the database, so it reflects every change) and show it. */
  const showDataset = React.useCallback((id: string) => {
    const dataset = repo.getDataset(id);
    if (!dataset) return;
    repo.setSetting(ACTIVE_KEY, id);
    setBuilt(build(dataset, repo.readCorrections()));
  }, []);

  /** Rebuild whatever is shown, after its records, places or answers changed. */
  const refresh = React.useCallback(() => {
    setBuilt((current) => {
      const dataset = current ? repo.getDataset(current.dataset.id) : undefined;
      return dataset ? build(dataset, repo.readCorrections()) : null;
    });
  }, []);

  const loadDemo = React.useCallback(async () => {
    setLoading(true);
    // Let the button's pressed state render before the import and the engine run.
    await new Promise((resolve) => setTimeout(resolve, 16));
    try {
      const demo = require('@/assets/demo/presentation-day.json') as DemoDay;
      repo.importDataset(
        {
          id: DEMO,
          label: demo.persona,
          synthetic: true,
          utcOffsetMinutes: demo.config.utcOffsetMinutes,
        },
        demo.config,
        demo.observations
      );
      setDemoLoaded(true);
      showDataset(DEMO);
    } catch (e) {
      Alert.alert("Couldn't load the demo day", e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [showDataset]);

  const clearDemo = React.useCallback(() => {
    repo.deleteDataset(DEMO);
    repo.clearCorrections();
    setCorrections([]);
    setDemoLoaded(false);
    const phone = repo.getDataset(PHONE);
    if (phone) showDataset(PHONE);
    else setBuilt(null);
  }, [showDataset]);

  const show = React.useCallback(
    (id: typeof DEMO | typeof PHONE) => showDataset(id),
    [showDataset]
  );

  // ---------- The phone's own sources ----------

  // One source indexes at a time; a second request while one runs is dropped, not queued.
  const running = React.useRef(false);

  /** After records changed: rebuild the phone's timeline if it is shown (or nothing is). */
  const phoneChanged = React.useCallback((revisionBefore: number) => {
    setSources(repo.readSources(PHONE));
    const phone = repo.getDataset(PHONE)!;
    if (phone.dataRevision !== revisionBefore)
      setBuilt((current) =>
        !current || current.dataset.id === PHONE ? build(phone, repo.readCorrections()) : current
      );
  }, []);

  const sync = React.useCallback(
    async (id: AdapterId) => {
      const adapter = ADAPTERS[id];
      if (adapter.kind !== 'sync' || running.current) return;
      running.current = true;
      setErrors((e) => ({ ...e, [id]: undefined }));
      setSyncing({ id, done: 0 });
      try {
        const before = repo.ensurePhone().dataRevision;
        const from = repo.readSources(PHONE)[id]?.cursor ?? null;
        await adapter.index(from, (batch, cursor, progress, replaceFrom) => {
          // Saved batch by batch, with its cursor: an interrupted index resumes where it stopped.
          repo.addRecords(PHONE, id, batch, cursor, replaceFrom);
          setSyncing({ id, ...progress });
        });
        phoneChanged(before);
      } catch (e) {
        setErrors((x) => ({ ...x, [id]: e instanceof Error ? e.message : String(e) }));
      } finally {
        running.current = false;
        setSyncing(null);
      }
    },
    [phoneChanged]
  );

  const connect = React.useCallback(
    async (id: AdapterId) => {
      const adapter = ADAPTERS[id];
      if (adapter.kind !== 'sync') return 'denied' as const;
      if ((await adapter.requestAccess()) === 'denied') return 'denied' as const;
      setAccess((a) => ({ ...a, [id]: true }));
      await sync(id);
      showDataset(PHONE);
      return 'connected' as const;
    },
    [sync, showDataset]
  );

  /** Add records made outside a sync (an import, a recording) and show the phone's timeline. */
  const saveRecords = React.useCallback(
    (id: AdapterId, observations: Observation[]) => {
      const before = repo.ensurePhone().dataRevision;
      repo.addRecords(PHONE, id, observations, Date.now());
      phoneChanged(before);
      if (observations.length) showDataset(PHONE);
    },
    [phoneChanged, showDataset]
  );

  /**
   * Bring in a file for a source (a Timeline export…): pick, parse on this phone, save.
   * Resolves to a summary of what was read, or undefined when the user cancelled;
   * rejects with a readable message when the file isn't what was expected.
   */
  const importFile = React.useCallback(
    async (id: AdapterId, ask: Ask): Promise<string | undefined> => {
      const adapter = ADAPTERS[id];
      if (adapter.kind !== 'import') return undefined;
      const file = await pickFile(adapter.importFile.types);
      if (!file) return undefined;
      const { observations, summary } = await adapter.importFile.parse(file, ask);
      saveRecords(id, observations);
      return summary;
    },
    [saveRecords]
  );

  /**
   * Delete everything: each connected source cleans up first (stops recording, deletes
   * its kept files and logs), then every stored record, answer and setting goes.
   */
  const deleteEverything = React.useCallback(async () => {
    for (const adapter of Object.values(ADAPTERS)) await adapter.disconnect?.().catch(() => {});
    repo.deleteEverything();
    setCorrections([]);
    setSources({});
    setAccess({});
    setErrors({});
    setCheckedAt(null);
    setDemoLoaded(false);
    setBuilt(null);
  }, []);

  const disconnect = React.useCallback(
    async (id: AdapterId) => {
      await ADAPTERS[id].disconnect?.();
      repo.removeSource(PHONE, id);
      setSources(repo.readSources(PHONE));
      refresh();
    },
    [refresh]
  );

  // Connected sources catch up at launch and whenever the app comes back to the
  // foreground: new photos, edited calendar entries, and location recording restarts.
  // A source whose access was turned off in Settings is marked, not read.
  const sourcesRef = React.useRef(sources);
  sourcesRef.current = sources;
  const checkAll = React.useCallback(async () => {
    setChecking(true);
    try {
      for (const id of Object.keys(sourcesRef.current) as AdapterId[]) {
        const adapter = ADAPTERS[id];
        if (adapter?.kind !== 'sync') continue;
        const granted = await adapter.hasAccess();
        setAccess((a) => ({ ...a, [id]: granted }));
        if (granted) await sync(id);
      }
      setCheckedAt(Date.now());
    } finally {
      setChecking(false);
    }
  }, [sync]);
  React.useEffect(() => {
    checkAll();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkAll();
    });
    return () => subscription.remove();
  }, [checkAll]);

  // ---------- Answers and places ----------

  const rebuildWith = React.useCallback(
    (next: Correction[]) => {
      setCorrections(next);
      refresh();
    },
    [refresh]
  );

  const answer = React.useCallback(
    (key: string, verdict: Answer['verdict']) => {
      repo.saveCorrection({ key, verdict, at: Date.now() });
      rebuildWith(repo.readCorrections());
    },
    [rebuildWith]
  );

  const forget = React.useCallback(
    (key: string) => {
      repo.deleteCorrection(key);
      rebuildWith(repo.readCorrections());
    },
    [rebuildWith]
  );

  // Places belong to the shown dataset; any change rebuilds its timeline.
  const savePlace = React.useCallback(
    (place: KnownPlace) => {
      if (!built) return;
      repo.savePlace(built.dataset.id, place);
      refresh();
    },
    [built, refresh]
  );

  const removePlace = React.useCallback(
    (id: string) => {
      if (!built) return;
      repo.deletePlace(built.dataset.id, id);
      refresh();
    },
    [built, refresh]
  );

  const value = React.useMemo(
    () => ({
      built,
      corrections,
      demoLoaded,
      loading,
      sources,
      syncing,
      errors,
      access,
      checking,
      checkedAt,
      checkAll,
      loadDemo,
      clearDemo,
      show,
      connect,
      sync,
      importFile,
      saveRecords,
      disconnect,
      deleteEverything,
      answer,
      forget,
      savePlace,
      removePlace,
    }),
    [
      built,
      corrections,
      demoLoaded,
      loading,
      sources,
      syncing,
      errors,
      access,
      checking,
      checkedAt,
      checkAll,
      loadDemo,
      clearDemo,
      show,
      connect,
      sync,
      importFile,
      saveRecords,
      disconnect,
      deleteEverything,
      answer,
      forget,
      savePlace,
      removePlace,
    ]
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

function useStore(): StoreState {
  const ctx = React.useContext(StoreContext);
  if (!ctx) throw new Error('LifeCache hooks must be used inside <StoreProvider>');
  return ctx;
}

/**
 * "Now" for questions about the demo: 18:00 six days after the demo day, so it
 * reads as "last Thursday". The phone's own data uses the phone's clock.
 */
function demoClock(graph: ExperienceGraph, config: EngineConfig): number | null {
  const first = graph.events[0];
  if (!first) return null;
  const tz = config.utcOffsetMinutes * 60_000;
  const midnight = Math.floor((first.start + tz) / DAY) * DAY - tz;
  return midnight + 6 * DAY + 18 * 3_600_000;
}

/** The timeline being shown (the demo day or the phone's own data) and its reconstruction. */
export function useTimeline() {
  const { built } = useStore();
  const now = React.useMemo(() => {
    if (!built) return null;
    return built.dataset.synthetic ? demoClock(built.graph, built.config) : Date.now();
  }, [built]);
  return {
    graph: built?.graph ?? null,
    config: built?.config ?? null,
    /** Which data this is; synthetic for the demo day. */
    dataset: built
      ? { id: built.dataset.id, label: built.dataset.label, synthetic: built.dataset.synthetic }
      : null,
    reconstructMs: built?.reconstructMs ?? null,
    fromCache: built?.fromCache ?? false,
    now,
  };
}

/** The bundled demo day: load it, show it, or delete it with every answer given about it. */
export function useDemo() {
  const { built, demoLoaded, loading, loadDemo, clearDemo, show } = useStore();
  return {
    loaded: demoLoaded,
    shown: built?.dataset.id === DEMO,
    loading,
    load: loadDemo,
    show: () => show(DEMO),
    clear: clearDemo,
  };
}

/** The phone's own sources: what is connected, what is indexing, and the actions. */
export function useSources() {
  const {
    built,
    sources,
    syncing,
    errors,
    access,
    checking,
    checkedAt,
    checkAll,
    connect,
    sync,
    importFile,
    saveRecords,
    disconnect,
    show,
  } = useStore();
  return {
    sources,
    syncing,
    errors,
    /** False for a connected source whose access was turned off in Settings. */
    access,
    /** Every connected source is being checked for new records. */
    checking,
    checkedAt,
    checkAll,
    connect,
    sync,
    importFile,
    saveRecords,
    disconnect,
    /** True when the timeline shows the phone's own data. */
    shown: built?.dataset.id === PHONE,
    show: () => show(PHONE),
  };
}

/** Delete everything LifeCache stored on this phone. */
export function useDeleteEverything() {
  return useStore().deleteEverything;
}

/** The user's answers to conflicts, by conflictKey. Answering rebuilds the timeline. */
export function useCorrections() {
  const { corrections, answer, forget } = useStore();
  const answers = React.useMemo(
    () =>
      Object.fromEntries(
        corrections.map((c): [string, Answer] => [c.key, { verdict: c.verdict, at: c.at }])
      ),
    [corrections]
  );
  return { answers, answer, forget };
}

/** The shown dataset's places, where you spent time without a name, and how to edit them. */
export function usePlaces() {
  const { built, savePlace, removePlace } = useStore();
  const places = built?.config.places ?? [];
  const suggestions = React.useMemo<PlaceSuggestion[]>(
    () => (built ? suggestPlaces(built.observations, built.config.places) : []),
    [built]
  );
  // How many separate stays the timeline has at each place.
  const visits = React.useMemo(() => {
    const n = new Map<string, number>();
    for (const e of built?.graph.events ?? [])
      if (e.kind === 'stay' && e.placeId) n.set(e.placeId, (n.get(e.placeId) ?? 0) + 1);
    return n;
  }, [built]);
  const utcOffsetMinutes = built?.config.utcOffsetMinutes ?? 0;
  return {
    loaded: Boolean(built),
    places,
    suggestions,
    visits,
    utcOffsetMinutes,
    savePlace,
    removePlace,
  };
}
