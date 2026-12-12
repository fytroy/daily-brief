import type {
  BriefState,
  CardId,
  CardLayoutItem,
  StackLayoutsByProfile,
  StackProfileKey,
  StackProfileMode,
  WeatherLocation,
} from '../types';
import { getDateKey } from './dates';

const STORAGE_KEY = 'brief-pwa-state-v1';

export const DEFAULT_LAYOUT: CardLayoutItem[] = [
  { id: 'weather', visible: true, compact: false, span: 'full' },
  { id: 'tasks', visible: true, compact: false, span: 'full' },
  { id: 'habits', visible: true, compact: false, span: 'half' },
  { id: 'metrics', visible: true, compact: false, span: 'half' },
  { id: 'feed', visible: true, compact: false, span: 'full' },
];

export const DEFAULT_PROFILE_LAYOUTS: StackLayoutsByProfile = {
  morning: [
    { id: 'weather', visible: true, compact: false, span: 'full' },
    { id: 'tasks', visible: true, compact: false, span: 'full' },
    { id: 'feed', visible: true, compact: false, span: 'full' },
    { id: 'habits', visible: true, compact: true, span: 'half' },
    { id: 'metrics', visible: true, compact: true, span: 'half' },
  ],
  workday: [
    { id: 'tasks', visible: true, compact: false, span: 'full' },
    { id: 'weather', visible: true, compact: true, span: 'half' },
    { id: 'metrics', visible: true, compact: true, span: 'half' },
    { id: 'feed', visible: true, compact: false, span: 'full' },
    { id: 'habits', visible: true, compact: true, span: 'full' },
  ],
  evening: [
    { id: 'habits', visible: true, compact: false, span: 'full' },
    { id: 'metrics', visible: true, compact: false, span: 'full' },
    { id: 'tasks', visible: true, compact: true, span: 'full' },
    { id: 'feed', visible: true, compact: false, span: 'full' },
    { id: 'weather', visible: true, compact: true, span: 'full' },
  ],
};

export const PROFILE_LABELS: Record<StackProfileKey, string> = {
  morning: 'Morning',
  workday: 'Workday',
  evening: 'Evening',
};

export const CARD_LABELS: Record<CardId, string> = {
  weather: 'Weather',
  tasks: 'Top 3 Tasks',
  habits: 'Habit Check-in',
  metrics: 'Personal Metrics',
  feed: 'Pulse & Digest',
};

export function resolveActiveProfile(mode: StackProfileMode, date = new Date()): StackProfileKey {
  if (mode !== 'auto') return mode;
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'workday';
  return 'evening';
}

function cloneLayout(items: CardLayoutItem[]): CardLayoutItem[] {
  return items.map((c) => ({ ...c }));
}

export function cloneDefaultLayouts(): StackLayoutsByProfile {
  return {
    morning: cloneLayout(DEFAULT_PROFILE_LAYOUTS.morning),
    workday: cloneLayout(DEFAULT_PROFILE_LAYOUTS.workday),
    evening: cloneLayout(DEFAULT_PROFILE_LAYOUTS.evening),
  };
}

function normalizeLayout(raw: unknown, fallback: CardLayoutItem[]): CardLayoutItem[] {
  if (!Array.isArray(raw)) return cloneLayout(fallback);
  const validIds = new Set<CardId>(['weather', 'tasks', 'habits', 'metrics', 'feed']);
  const seen = new Set<CardId>();
  const cleaned: CardLayoutItem[] = [];

  for (const item of raw) {
    if (item && typeof item === 'object' && 'id' in item) {
      const id = (item as CardLayoutItem).id;
      if (validIds.has(id) && !seen.has(id)) {
        seen.add(id);
        cleaned.push({
          id,
          visible: typeof (item as CardLayoutItem).visible === 'boolean' ? (item as CardLayoutItem).visible : true,
          compact: typeof (item as CardLayoutItem).compact === 'boolean' ? (item as CardLayoutItem).compact : false,
          span: (item as CardLayoutItem).span === 'half' ? 'half' : 'full',
        });
      }
    }
  }

  for (const def of fallback) {
    if (!seen.has(def.id)) {
      cleaned.push({ ...def });
    }
  }

  return cleaned;
}

function detectDefaultLocation(): WeatherLocation {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.includes('Nairobi')) {
      return { name: 'Nairobi', country: 'Kenya', latitude: -1.2864, longitude: 36.8172 };
    }
    if (tz.includes('London')) {
      return { name: 'London', country: 'UK', latitude: 51.5072, longitude: -0.1276 };
    }
    if (tz.includes('New_York')) {
      return { name: 'New York', country: 'USA', latitude: 40.7128, longitude: -74.006 };
    }
    if (tz.includes('Los_Angeles')) {
      return { name: 'Los Angeles', country: 'USA', latitude: 34.0522, longitude: -118.2437 };
    }
    if (tz.includes('Dubai')) {
      return { name: 'Dubai', country: 'UAE', latitude: 25.2048, longitude: 55.2708 };
    }
  } catch {
    // ignore timezone errors
  }
  return { name: 'Nairobi', country: 'Kenya', latitude: -1.2864, longitude: 36.8172 };
}

function detectDefaultCurrency(): { currency: string; fxBase: string; fxTargets: string[] } {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.includes('Nairobi')) {
      return { currency: 'KES', fxBase: 'USD', fxTargets: ['KES', 'EUR', 'GBP'] };
    }
  } catch {
    // ignore
  }
  return { currency: 'USD', fxBase: 'USD', fxTargets: ['EUR', 'GBP', 'JPY'] };
}

export function createDefaultState(): BriefState {
  const today = getDateKey();
  const { currency, fxBase, fxTargets } = detectDefaultCurrency();
  const isKes = currency === 'KES';

  return {
    lastActiveDate: today,
    profileMode: 'auto',
    layouts: cloneDefaultLayouts(),
    tasks: [
      { id: 't1', text: 'Ship today’s #1 priority', done: false, createdDate: today },
      { id: 't2', text: 'Clear inbox & messages in 15m', done: false, createdDate: today },
    ],
    habits: [
      { id: 'h1', name: 'Hydrate', emoji: '💧', completedDates: [] },
      { id: 'h2', name: 'Move 30m', emoji: '🏃', completedDates: [] },
      { id: 'h3', name: 'Deep Work', emoji: '🎯', completedDates: [] },
      { id: 'h4', name: 'Read 15m', emoji: '📖', completedDates: [] },
    ],
    metrics: [
      {
        id: 'm-water',
        name: 'Water',
        unit: 'cups',
        step: 1,
        target: 8,
        kind: 'counter',
        valuesByDate: { [today]: 0 },
      },
      {
        id: 'm-spend',
        name: 'Daily Spend',
        unit: currency,
        step: isKes ? 250 : 10,
        target: isKes ? 2500 : 80,
        kind: 'currency',
        valuesByDate: { [today]: 0 },
      },
    ],
    spendEntries: [],
    energyByDate: {},
    notesByDate: {},
    digestItems: [],
    settings: {
      name: '',
      tempUnit: 'C',
      currency,
      location: detectDefaultLocation(),
      fxBase,
      fxTargets,
      rssUrl: '',
      defaultFeedTab: 'digest',
    },
    cachedWeather: null,
    cachedHeadlines: [],
    cachedFx: null,
  };
}

export function loadBriefState(): BriefState {
  const today = getDateKey();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw) as Partial<BriefState> & { layout?: CardLayoutItem[] };
    const defaults = createDefaultState();

    const validModes = new Set<StackProfileMode>(['auto', 'morning', 'workday', 'evening']);
    const profileMode: StackProfileMode =
      parsed.profileMode && validModes.has(parsed.profileMode) ? parsed.profileMode : 'auto';

    // Migrate legacy single `layout` array smoothly if `layouts` doesn't exist yet
    const legacyLayout = Array.isArray(parsed.layout) ? parsed.layout : null;
    const rawLayouts = parsed.layouts as Partial<StackLayoutsByProfile> | undefined;
    const layouts: StackLayoutsByProfile = {
      morning: normalizeLayout(rawLayouts?.morning ?? legacyLayout, DEFAULT_PROFILE_LAYOUTS.morning),
      workday: normalizeLayout(rawLayouts?.workday, DEFAULT_PROFILE_LAYOUTS.workday),
      evening: normalizeLayout(rawLayouts?.evening, DEFAULT_PROFILE_LAYOUTS.evening),
    };

    const merged: BriefState = {
      ...defaults,
      ...parsed,
      profileMode,
      layouts,
      settings: {
        ...defaults.settings,
        ...(parsed.settings ?? {}),
        location: {
          ...defaults.settings.location,
          ...(parsed.settings?.location ?? {}),
        },
      },
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : defaults.tasks,
      habits: Array.isArray(parsed.habits) ? parsed.habits : defaults.habits,
      metrics: Array.isArray(parsed.metrics) ? parsed.metrics : defaults.metrics,
      spendEntries: Array.isArray(parsed.spendEntries) ? parsed.spendEntries : [],
      energyByDate: parsed.energyByDate ?? {},
      notesByDate: parsed.notesByDate ?? {},
      digestItems: Array.isArray(parsed.digestItems) ? parsed.digestItems : [],
      cachedHeadlines: Array.isArray(parsed.cachedHeadlines) ? parsed.cachedHeadlines : [],
    };

    // Automatic daily rollover: clear completed tasks/digests from prior days, preserve unfinished tasks
    if (merged.lastActiveDate !== today) {
      merged.tasks = merged.tasks.filter((task) => !task.done).slice(0, 3);
      merged.digestItems = merged.digestItems.filter((item) => !item.done);
      merged.lastActiveDate = today;
    }

    return merged;
  } catch {
    return createDefaultState();
  }
}

export function saveBriefState(state: BriefState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private-browsing write failures
  }
}
