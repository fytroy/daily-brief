import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  LayoutGrid,
  Moon,
  RefreshCw,
  Settings,
  Sparkles,
  Sunrise,
  WifiOff,
} from 'lucide-react';
import type {
  BriefSettings,
  BriefState,
  CardId,
  CardLayoutItem,
  FeedTab,
  StackProfileMode,
  TaskItem,
  ThemePreference,
} from './types';
import { formatHeaderDate, formatUtcClock, getDateKey, getGreeting } from './utils/dates';
import {
  createDefaultState,
  DEFAULT_PROFILE_LAYOUTS,
  loadBriefState,
  PROFILE_LABELS,
  resolveActiveProfile,
  saveBriefState,
} from './utils/storage';
import { parseNotificationDump } from './utils/digest';
import { createSpendEntry, exportSpendCsv, parseSpendText } from './utils/spendParser';
import { describeWeatherCode, fetchFxRates, fetchHeadlines, fetchWeather } from './services/apis';
import { WeatherCard } from './components/WeatherCard';
import { TasksCard } from './components/TasksCard';
import { HabitsCard } from './components/HabitsCard';
import { MetricsCard } from './components/MetricsCard';
import { FeedCard } from './components/FeedCard';
import { EditableStackList } from './components/EditableStackList';
import { FocusTimerBar, type FocusSession } from './components/FocusTimerBar';
import { SettingsDialog } from './components/SettingsDialog';

const COLOR_SCHEME_KEY = 'color-scheme';

function readStoredTheme(): ThemePreference {
  try {
    const val = localStorage.getItem(COLOR_SCHEME_KEY);
    if (val === 'light' || val === 'dark') return val;
  } catch {
    // ignore
  }
  return 'system';
}

function applyThemeMeta(pref: ThemePreference) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = pref === 'system' ? 'light dark' : pref;
  }
}

export function App() {
  const [state, setState] = useState<BriefState>(() => loadBriefState());
  const [activeFeedTab, setActiveFeedTab] = useState<FeedTab>(() => state.settings.defaultFeedTab);
  const [editMode, setEditMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [nowTick, setNowTick] = useState(() => new Date());
  const [focusSession, setFocusSession] = useState<FocusSession | null>(null);

  // Theme preference state (synced with <meta name="color-scheme"> and localStorage)
  const [themePreference, setThemePreference] = useState<ThemePreference>(() => readStoredTheme());
  const [systemIsDark, setSystemIsDark] = useState(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  // Live API loading / error states
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [headlinesLoading, setHeadlinesLoading] = useState(false);
  const [headlinesError, setHeadlinesError] = useState<string | null>(null);
  const [fxLoading, setFxLoading] = useState(false);
  const [fxError, setFxError] = useState<string | null>(null);

  const todayKey = getDateKey(nowTick);
  const activeProfile = resolveActiveProfile(state.profileMode, nowTick);
  const activeLayout = state.layouts[activeProfile];

  // Keep header UTC clock & auto profile fresh
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Persist app state
  useEffect(() => {
    saveBriefState(state);
  }, [state]);

  // Focus timer countdown loop (wall-clock anchored so iOS tab suspend stays accurate)
  useEffect(() => {
    if (!focusSession || !focusSession.running || !focusSession.endAt) return;
    const id = window.setInterval(() => {
      setFocusSession((prev) => {
        if (!prev || !prev.running || !prev.endAt) return prev;
        const left = (prev.endAt - Date.now()) / 1000;
        if (left <= 0) {
          return { ...prev, remainingSec: 0, running: false, endAt: null, completed: true };
        }
        return { ...prev, remainingSec: left };
      });
    }, 500);
    return () => window.clearInterval(id);
  }, [focusSession?.running, focusSession?.endAt]);

  // Helper to apply a parsed spend entry into state (dedupes M-Pesa ref & increments Daily Spend)
  const applySpendEntry = useCallback(
    (rawText: string): { ok: boolean; message: string } => {
      const parsed = parseSpendText(rawText, state.settings.currency);
      if (!parsed) {
        return { ok: false, message: 'Could not detect an amount. Try "450 coffee" or paste an M-Pesa SMS.' };
      }

      const today = getDateKey();
      const duplicate =
        parsed.reference &&
        state.spendEntries.some((entry) => entry.reference === parsed.reference);
      if (duplicate) {
        return { ok: false, message: `Ref ${parsed.reference} was already logged.` };
      }

      const entry = createSpendEntry(parsed, today);
      const totalDelta = Math.round((entry.amount + entry.fee) * 100) / 100;

      setState((prev) => ({
        ...prev,
        spendEntries: [entry, ...prev.spendEntries].slice(0, 120),
        metrics: prev.metrics.map((m) => {
          if (m.kind !== 'currency') return m;
          const prevVal = m.valuesByDate[today] ?? 0;
          return {
            ...m,
            valuesByDate: { ...m.valuesByDate, [today]: Math.round((prevVal + totalDelta) * 100) / 100 },
          };
        }),
      }));

      return {
        ok: true,
        message: `Logged ${entry.currency} ${totalDelta.toLocaleString()} · ${entry.merchant} (${entry.category})`,
      };
    },
    [state.settings.currency, state.spendEntries]
  );

  // Receive iOS Shortcut URL deep links (?digest=..., ?sms=..., ?logSpend=..., ?addTask=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const incomingDigest = params.get('digest');
    const incomingSource = params.get('source') || undefined;
    const incomingTask = params.get('addTask');
    const incomingSms = params.get('sms');
    const incomingSpend = params.get('logSpend');
    const incomingMerchant = params.get('merchant') || 'Quick Spend';

    if (!incomingDigest && !incomingTask && !incomingSms && !incomingSpend) return;

    const today = getDateKey();

    setState((prev) => {
      let next = prev;

      if (incomingDigest) {
        const parsed = parseNotificationDump(incomingDigest, incomingSource);
        if (parsed.length > 0) {
          next = {
            ...next,
            digestItems: [...parsed, ...next.digestItems].slice(0, 30),
          };
        }
      }

      if (incomingTask && incomingTask.trim() && next.tasks.length < 3) {
        next = {
          ...next,
          tasks: [
            ...next.tasks,
            {
              id: `t-${Date.now()}`,
              text: incomingTask.trim().slice(0, 120),
              done: false,
              createdDate: today,
            },
          ],
        };
      }

      const spendSourceText = incomingSms || (incomingSpend ? `${incomingSpend} ${incomingMerchant}` : '');
      if (spendSourceText) {
        const parsedSpend = parseSpendText(spendSourceText, next.settings.currency);
        if (parsedSpend) {
          const isDup =
            parsedSpend.reference &&
            next.spendEntries.some((e) => e.reference === parsedSpend.reference);
          if (!isDup) {
            const entry = createSpendEntry(parsedSpend, today);
            const totalDelta = Math.round((entry.amount + entry.fee) * 100) / 100;
            next = {
              ...next,
              spendEntries: [entry, ...next.spendEntries].slice(0, 120),
              metrics: next.metrics.map((m) =>
                m.kind !== 'currency'
                  ? m
                  : {
                      ...m,
                      valuesByDate: {
                        ...m.valuesByDate,
                        [today]: Math.round(((m.valuesByDate[today] ?? 0) + totalDelta) * 100) / 100,
                      },
                    }
              ),
            };
          }
        }
      }

      return next;
    });

    if (incomingDigest) {
      setActiveFeedTab('digest');
    }

    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
  }, []);

  // Listen to online/offline status
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Sync system prefers-color-scheme changes for UI label & cross-tab storage sync
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = (e: MediaQueryListEvent) => setSystemIsDark(e.matches);
    mq.addEventListener('change', handleMediaChange);

    const handleStorage = (e: StorageEvent) => {
      if (e.key === COLOR_SCHEME_KEY) {
        const next = readStoredTheme();
        setThemePreference(next);
        applyThemeMeta(next);
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      mq.removeEventListener('change', handleMediaChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const handleChangeTheme = useCallback((pref: ThemePreference) => {
    setThemePreference(pref);
    applyThemeMeta(pref);
    try {
      if (pref === 'system') {
        localStorage.removeItem(COLOR_SCHEME_KEY);
      } else {
        localStorage.setItem(COLOR_SCHEME_KEY, pref);
      }
    } catch {
      // Theme still applies to document even if localStorage is blocked
    }
  }, []);

  const refreshWeather = useCallback(async () => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const snapshot = await fetchWeather(state.settings.location, state.settings.tempUnit);
      setState((prev) => ({ ...prev, cachedWeather: snapshot }));
    } catch {
      setWeatherError('Unable to reach weather service');
    } finally {
      setWeatherLoading(false);
    }
  }, [state.settings.location, state.settings.tempUnit]);

  const refreshHeadlines = useCallback(async () => {
    setHeadlinesLoading(true);
    setHeadlinesError(null);
    try {
      const items = await fetchHeadlines(state.settings.rssUrl);
      setState((prev) => ({ ...prev, cachedHeadlines: items }));
    } catch {
      setHeadlinesError('Could not load headlines (offline or feed unavailable)');
    } finally {
      setHeadlinesLoading(false);
    }
  }, [state.settings.rssUrl]);

  const refreshFx = useCallback(async () => {
    setFxLoading(true);
    setFxError(null);
    try {
      const snapshot = await fetchFxRates(state.settings.fxBase, state.settings.fxTargets);
      setState((prev) => ({ ...prev, cachedFx: snapshot }));
    } catch {
      setFxError('Could not load FX rates');
    } finally {
      setFxLoading(false);
    }
  }, [state.settings.fxBase, state.settings.fxTargets]);

  const refreshAll = useCallback(() => {
    void refreshWeather();
    void refreshHeadlines();
    void refreshFx();
  }, [refreshWeather, refreshHeadlines, refreshFx]);

  useEffect(() => {
    void refreshWeather();
  }, [refreshWeather]);

  useEffect(() => {
    void refreshHeadlines();
  }, [refreshHeadlines]);

  useEffect(() => {
    void refreshFx();
  }, [refreshFx]);

  // Combined daily progress ring (Top 3 tasks + daily habits)
  const progress = useMemo(() => {
    const tasksDone = state.tasks.filter((t) => t.done).length;
    const habitsDone = state.habits.filter((h) => h.completedDates.includes(todayKey)).length;
    const total = state.tasks.length + state.habits.length;
    const done = tasksDone + habitsDone;
    const ratio = total > 0 ? done / total : 0;
    return { done, total, ratio };
  }, [state.tasks, state.habits, todayKey]);

  // Smart Stack Profile switcher
  const handleSelectProfileMode = useCallback((mode: StackProfileMode) => {
    setState((prev) => ({ ...prev, profileMode: mode }));
    const resolved = resolveActiveProfile(mode);
    if (resolved === 'evening') {
      setActiveFeedTab('note');
    }
  }, []);

  // Per-profile layout mutators
  const updateActiveLayout = useCallback(
    (updater: (current: CardLayoutItem[]) => CardLayoutItem[]) => {
      setState((prev) => {
        const key = resolveActiveProfile(prev.profileMode);
        return {
          ...prev,
          layouts: {
            ...prev.layouts,
            [key]: updater(prev.layouts[key]),
          },
        };
      });
    },
    []
  );

  const handleMoveCard = useCallback(
    (fromId: CardId, toIndexInVisible: number) => {
      updateActiveLayout((layout) => {
        const visible = layout.filter((c) => c.visible);
        const hidden = layout.filter((c) => !c.visible);
        const fromIndex = visible.findIndex((c) => c.id === fromId);
        if (fromIndex < 0) return layout;
        const clampedTarget = Math.max(0, Math.min(toIndexInVisible, visible.length - 1));
        if (fromIndex === clampedTarget) return layout;
        const nextVisible = [...visible];
        const [moved] = nextVisible.splice(fromIndex, 1);
        nextVisible.splice(clampedTarget, 0, moved);
        return [...nextVisible, ...hidden];
      });
    },
    [updateActiveLayout]
  );

  const handleStepCard = useCallback(
    (id: CardId, direction: -1 | 1) => {
      updateActiveLayout((layout) => {
        const visible = layout.filter((c) => c.visible);
        const hidden = layout.filter((c) => !c.visible);
        const idx = visible.findIndex((c) => c.id === id);
        const target = idx + direction;
        if (idx < 0 || target < 0 || target >= visible.length) return layout;
        const nextVisible = [...visible];
        const [moved] = nextVisible.splice(idx, 1);
        nextVisible.splice(target, 0, moved);
        return [...nextVisible, ...hidden];
      });
    },
    [updateActiveLayout]
  );

  const handleToggleCompact = useCallback(
    (id: CardId) => {
      updateActiveLayout((layout) =>
        layout.map((c) => (c.id === id ? { ...c, compact: !c.compact } : c))
      );
    },
    [updateActiveLayout]
  );

  const handleToggleSpan = useCallback(
    (id: CardId) => {
      updateActiveLayout((layout) =>
        layout.map((c) => (c.id === id ? { ...c, span: c.span === 'half' ? 'full' : 'half' } : c))
      );
    },
    [updateActiveLayout]
  );

  const handleToggleVisible = useCallback(
    (id: CardId) => {
      updateActiveLayout((layout) => {
        const visibleCount = layout.filter((c) => c.visible).length;
        const target = layout.find((c) => c.id === id);
        if (!target || (target.visible && visibleCount <= 1)) return layout;
        return layout.map((c) => (c.id === id ? { ...c, visible: !c.visible } : c));
      });
    },
    [updateActiveLayout]
  );

  const handleResetLayout = useCallback(() => {
    setState((prev) => {
      const key = resolveActiveProfile(prev.profileMode);
      return {
        ...prev,
        layouts: {
          ...prev.layouts,
          [key]: DEFAULT_PROFILE_LAYOUTS[key].map((c) => ({ ...c })),
        },
      };
    });
  }, []);

  // Tasks & Focus Timer
  const handleAddTask = (text: string) => {
    setState((prev) => {
      if (prev.tasks.length >= 3) return prev;
      return {
        ...prev,
        tasks: [
          ...prev.tasks,
          { id: `t-${Date.now()}`, text, done: false, createdDate: todayKey },
        ],
      };
    });
  };

  const handleToggleTask = (id: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    }));
    setFocusSession((prev) => (prev && prev.taskId === id ? null : prev));
  };

  const handleDeleteTask = (id: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
    }));
    setFocusSession((prev) => (prev && prev.taskId === id ? null : prev));
  };

  const handleStartFocus = (task: TaskItem) => {
    const durationSec = 25 * 60;
    setFocusSession({
      taskId: task.id,
      taskText: task.text,
      durationSec,
      remainingSec: durationSec,
      running: true,
      endAt: Date.now() + durationSec * 1000,
      completed: false,
    });
  };

  const handleToggleFocusRun = () => {
    setFocusSession((prev) => {
      if (!prev) return null;
      if (prev.completed) {
        return {
          ...prev,
          remainingSec: prev.durationSec,
          running: true,
          endAt: Date.now() + prev.durationSec * 1000,
          completed: false,
        };
      }
      if (prev.running) {
        const left = prev.endAt ? Math.max(0, (prev.endAt - Date.now()) / 1000) : prev.remainingSec;
        return { ...prev, remainingSec: left, running: false, endAt: null };
      }
      return {
        ...prev,
        running: true,
        endAt: Date.now() + prev.remainingSec * 1000,
      };
    });
  };

  const handleChangeFocusDuration = (minutes: number) => {
    const durationSec = minutes * 60;
    setFocusSession((prev) =>
      prev
        ? {
            ...prev,
            durationSec,
            remainingSec: durationSec,
            running: true,
            endAt: Date.now() + durationSec * 1000,
            completed: false,
          }
        : null
    );
  };

  const handleResetFocus = () => {
    setFocusSession((prev) =>
      prev
        ? {
            ...prev,
            remainingSec: prev.durationSec,
            running: false,
            endAt: null,
            completed: false,
          }
        : null
    );
  };

  const handleCompleteFocusedTask = () => {
    if (!focusSession) return;
    const taskId = focusSession.taskId;
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, done: true } : t)),
    }));
    setFocusSession(null);
  };

  // Habits & Metrics
  const handleToggleHabit = (id: string) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => {
        if (h.id !== id) return h;
        const exists = h.completedDates.includes(todayKey);
        return {
          ...h,
          completedDates: exists
            ? h.completedDates.filter((d) => d !== todayKey)
            : [...h.completedDates, todayKey],
        };
      }),
    }));
  };

  const handleAdjustMetric = (id: string, delta: number) => {
    setState((prev) => ({
      ...prev,
      metrics: prev.metrics.map((m) => {
        if (m.id !== id) return m;
        const nextVal = Math.max(0, Math.round(((m.valuesByDate[todayKey] ?? 0) + delta) * 100) / 100);
        return {
          ...m,
          valuesByDate: { ...m.valuesByDate, [todayKey]: nextVal },
        };
      }),
    }));
  };

  const handleDeleteSpendEntry = (id: string) => {
    setState((prev) => {
      const target = prev.spendEntries.find((e) => e.id === id);
      if (!target) return prev;
      const refund = Math.round((target.amount + target.fee) * 100) / 100;
      return {
        ...prev,
        spendEntries: prev.spendEntries.filter((e) => e.id !== id),
        metrics: prev.metrics.map((m) => {
          if (m.kind !== 'currency') return m;
          const prevVal = m.valuesByDate[target.date] ?? 0;
          return {
            ...m,
            valuesByDate: {
              ...m.valuesByDate,
              [target.date]: Math.max(0, Math.round((prevVal - refund) * 100) / 100),
            },
          };
        }),
      };
    });
  };

  const handleExportSpendCsv = () => {
    const csv = exportSpendCsv(state.spendEntries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `brief-spend-${todayKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSetEnergy = (level: number) => {
    setState((prev) => ({
      ...prev,
      energyByDate: { ...prev.energyByDate, [todayKey]: level },
    }));
  };

  const handleChangeNote = (text: string) => {
    setState((prev) => ({
      ...prev,
      notesByDate: { ...prev.notesByDate, [todayKey]: text },
    }));
  };

  const handleImportDigestText = (raw: string) => {
    const parsed = parseNotificationDump(raw);
    if (parsed.length === 0) return;
    setState((prev) => ({
      ...prev,
      digestItems: [...parsed, ...prev.digestItems].slice(0, 30),
    }));
  };

  const handleToggleDigestItem = (id: string) => {
    setState((prev) => ({
      ...prev,
      digestItems: prev.digestItems.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      ),
    }));
  };

  const handleClearDoneDigest = () => {
    setState((prev) => ({
      ...prev,
      digestItems: prev.digestItems.filter((item) => !item.done),
    }));
  };

  const handleUpdateSettings = (patch: Partial<BriefSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleAddHabit = (name: string, emoji: string) => {
    setState((prev) => ({
      ...prev,
      habits: [...prev.habits, { id: `h-${Date.now()}`, name, emoji, completedDates: [] }],
    }));
  };

  const handleDeleteHabit = (id: string) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.filter((h) => h.id !== id),
    }));
  };

  const handleAddMetric = (name: string, unit: string, step: number, target: number) => {
    setState((prev) => ({
      ...prev,
      metrics: [
        ...prev.metrics,
        {
          id: `m-${Date.now()}`,
          name,
          unit,
          step,
          target,
          kind: 'counter',
          valuesByDate: { [todayKey]: 0 },
        },
      ],
    }));
  };

  const handleDeleteMetric = (id: string) => {
    setState((prev) => ({
      ...prev,
      metrics: prev.metrics.filter((m) => m.id !== id),
    }));
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `brief-backup-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (json: string): boolean => {
    try {
      const parsed = JSON.parse(json) as Partial<BriefState>;
      if (!parsed || !parsed.settings || !Array.isArray(parsed.habits)) return false;
      const fallback = createDefaultState();
      setState({
        ...fallback,
        ...parsed,
        settings: { ...fallback.settings, ...parsed.settings },
      });
      return true;
    } catch {
      return false;
    }
  };

  const handleResetToday = () => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => ({ ...t, done: false })),
      habits: prev.habits.map((h) => ({
        ...h,
        completedDates: h.completedDates.filter((d) => d !== todayKey),
      })),
      metrics: prev.metrics.map((m) => ({
        ...m,
        valuesByDate: { ...m.valuesByDate, [todayKey]: 0 },
      })),
      spendEntries: prev.spendEntries.filter((e) => e.date !== todayKey),
      energyByDate: { ...prev.energyByDate, [todayKey]: 0 },
      digestItems: [],
    }));
  };

  // Derive living atmosphere from live weather condition + solar time of day
  const atmosphere = useMemo(() => {
    const hour = nowTick.getHours();
    const code = state.cachedWeather?.weatherCode;
    if (typeof code === 'number') {
      const icon = describeWeatherCode(code).icon;
      if (icon === 'storm') return 'storm';
      if (icon === 'rain' || icon === 'snow') return 'rain';
      if (icon === 'cloud' || icon === 'fog') return 'overcast';
    }
    if (hour >= 5 && hour < 9) return 'dawn';
    if (hour >= 17 && hour < 20) return 'dusk';
    if (hour >= 20 || hour < 5) return 'night';
    return 'clear';
  }, [state.cachedWeather?.weatherCode, nowTick]);

  useEffect(() => {
    document.documentElement.dataset.atmosphere = atmosphere;
    return () => {
      delete document.documentElement.dataset.atmosphere;
    };
  }, [atmosphere]);

  const renderCard = (item: CardLayoutItem) => {
    const isCompact = item.compact || item.span === 'half';
    switch (item.id) {
      case 'weather':
        return (
          <WeatherCard
            weather={state.cachedWeather}
            locationName={state.settings.location.name}
            unit={state.settings.tempUnit}
            loading={weatherLoading}
            error={weatherError}
            compact={isCompact}
            onOpenLocationSettings={() => setSettingsOpen(true)}
          />
        );
      case 'tasks':
        return (
          <TasksCard
            tasks={state.tasks}
            compact={isCompact}
            activeFocusTaskId={focusSession?.taskId ?? null}
            onAdd={handleAddTask}
            onToggle={handleToggleTask}
            onDelete={handleDeleteTask}
            onStartFocus={handleStartFocus}
          />
        );
      case 'habits':
        return (
          <HabitsCard
            habits={state.habits}
            todayKey={todayKey}
            compact={isCompact}
            onToggle={handleToggleHabit}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        );
      case 'metrics':
        return (
          <MetricsCard
            metrics={state.metrics}
            todayKey={todayKey}
            energyLevel={state.energyByDate[todayKey] || null}
            spendEntries={state.spendEntries}
            compact={isCompact}
            onAdjustMetric={handleAdjustMetric}
            onSetEnergy={handleSetEnergy}
            onParseSpendSms={applySpendEntry}
            onDeleteSpendEntry={handleDeleteSpendEntry}
            onExportSpendCsv={handleExportSpendCsv}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        );
      case 'feed':
        return (
          <FeedCard
            activeTab={activeFeedTab}
            onSelectTab={setActiveFeedTab}
            digestItems={state.digestItems}
            onImportDigestText={handleImportDigestText}
            onToggleDigestItem={handleToggleDigestItem}
            onClearDoneDigest={handleClearDoneDigest}
            onPromoteDigestToTask={handleAddTask}
            canAddTask={state.tasks.length < 3}
            headlines={state.cachedHeadlines}
            headlinesLoading={headlinesLoading}
            headlinesError={headlinesError}
            isCustomRss={Boolean(state.settings.rssUrl.trim())}
            fx={state.cachedFx}
            fxLoading={fxLoading}
            fxError={fxError}
            note={state.notesByDate[todayKey] ?? ''}
            compact={isCompact}
            onChangeNote={handleChangeNote}
            onRefreshFeed={activeFeedTab === 'fx' ? refreshFx : refreshHeadlines}
          />
        );
    }
  };

  const greetingText = state.settings.name.trim()
    ? `${getGreeting(nowTick)}, ${state.settings.name.trim()}`
    : getGreeting(nowTick);

  const ringRadius = 15;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progress.ratio);
  const anyLoading = weatherLoading || headlinesLoading || fxLoading;

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="greeting-block">
          <p className="date-kicker tabular">
            {formatHeaderDate(nowTick)} · {formatUtcClock(nowTick)}
          </p>
          <h1 className="greeting-title">{greetingText}</h1>
        </div>

        <div className="top-actions">
          <div
            className="progress-pill liquid-pill"
            title={`${progress.done} of ${progress.total} tasks & habits done today`}
            aria-label={`Daily progress: ${progress.done} of ${progress.total} complete`}
          >
            <svg width="34" height="34" viewBox="0 0 36 36" className="progress-ring" aria-hidden="true">
              <circle className="ring-track" cx="18" cy="18" r={ringRadius} />
              <circle
                className="ring-fill"
                cx="18"
                cy="18"
                r={ringRadius}
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <span className="progress-count tabular">
              {progress.done}/{progress.total}
            </span>
          </div>

          <div className="glass-dock" role="toolbar" aria-label="Briefing actions">
            <button
              type="button"
              className={`dock-btn ${editMode ? 'is-active' : ''}`}
              onClick={() => setEditMode((v) => !v)}
              aria-pressed={editMode}
              aria-label={editMode ? 'Finish editing layout' : 'Edit stack layout'}
              title={editMode ? 'Done editing layout' : 'Edit layout'}
            >
              <LayoutGrid size={16} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="dock-btn"
              onClick={refreshAll}
              aria-label="Refresh weather and feeds"
              title="Refresh all"
            >
              <RefreshCw size={16} className={anyLoading ? 'spin' : ''} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="dock-btn"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open settings"
              title="Customize Brief"
            >
              <Settings size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Smart Stack Time-of-Day Profile Bar */}
      <nav className="profile-bar liquid-pill" aria-label="Smart stack layout profile">
        {(
          [
            {
              key: 'auto',
              label: `Auto · ${PROFILE_LABELS[activeProfile]}`,
              icon: Sparkles,
            },
            { key: 'morning', label: 'Morning', icon: Sunrise },
            { key: 'workday', label: 'Workday', icon: Briefcase },
            { key: 'evening', label: 'Evening', icon: Moon },
          ] as const
        ).map(({ key, label, icon: Icon }) => {
          const active = state.profileMode === key;
          return (
            <button
              key={key}
              type="button"
              className={`profile-tab ${active ? 'is-active' : ''}`}
              onClick={() => handleSelectProfileMode(key)}
              aria-pressed={active}
            >
              <Icon size={12} aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {focusSession && (
        <FocusTimerBar
          session={focusSession}
          onToggleRun={handleToggleFocusRun}
          onChangeDuration={handleChangeFocusDuration}
          onReset={handleResetFocus}
          onCompleteTask={handleCompleteFocusedTask}
          onDismiss={() => setFocusSession(null)}
        />
      )}

      {!isOnline && (
        <div className="offline-banner" role="status">
          <WifiOff size={14} aria-hidden="true" />
          <span>Offline mode — tasks, habits &amp; metrics stay saved on your iPhone.</span>
        </div>
      )}

      <EditableStackList
        layout={activeLayout}
        activeProfileLabel={PROFILE_LABELS[activeProfile]}
        editMode={editMode}
        onMoveCard={handleMoveCard}
        onStepCard={handleStepCard}
        onToggleCompact={handleToggleCompact}
        onToggleSpan={handleToggleSpan}
        onToggleVisible={handleToggleVisible}
        onResetLayout={handleResetLayout}
        onDoneEditing={() => setEditMode(false)}
        renderCard={renderCard}
      />

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={state.settings}
        habits={state.habits}
        metrics={state.metrics}
        themePreference={themePreference}
        systemIsDark={systemIsDark}
        onChangeTheme={handleChangeTheme}
        onUpdateSettings={handleUpdateSettings}
        onAddHabit={handleAddHabit}
        onDeleteHabit={handleDeleteHabit}
        onAddMetric={handleAddMetric}
        onDeleteMetric={handleDeleteMetric}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onResetToday={handleResetToday}
      />
    </div>
  );
}

export default App;
