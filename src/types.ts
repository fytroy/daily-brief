export type ThemePreference = 'system' | 'light' | 'dark';
export type TempUnit = 'C' | 'F';
export type FeedTab = 'digest' | 'headlines' | 'fx' | 'note';
export type CardId = 'weather' | 'tasks' | 'habits' | 'metrics' | 'feed';
export type CardSpan = 'full' | 'half';
export type StackProfileKey = 'morning' | 'workday' | 'evening';
export type StackProfileMode = 'auto' | StackProfileKey;

export interface CardLayoutItem {
  id: CardId;
  visible: boolean;
  compact: boolean;
  span: CardSpan;
}

export type StackLayoutsByProfile = Record<StackProfileKey, CardLayoutItem[]>;

export interface SpendEntry {
  id: string;
  date: string;
  amount: number;
  fee: number;
  currency: string;
  merchant: string;
  category: string;
  reference?: string;
  source: 'mpesa' | 'sms' | 'manual';
  createdAt: string;
}

export interface DigestItem {
  id: string;
  app: string;
  sender: string;
  text: string;
  priority: 'urgent' | 'dm' | 'social' | 'info';
  receivedAt: string;
  done: boolean;
}

export interface WeatherLocation {
  name: string;
  admin?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

export interface HourlyPoint {
  timeLabel: string;
  temp: number;
  weatherCode: number;
}

export interface WeatherSnapshot {
  locationName: string;
  temperature: number;
  apparentTemperature: number;
  weatherCode: number;
  windSpeed: number;
  high: number;
  low: number;
  precipProbability: number;
  hourly: HourlyPoint[];
  fetchedAt: string;
}

export interface TaskItem {
  id: string;
  text: string;
  done: boolean;
  createdDate: string;
}

export interface HabitItem {
  id: string;
  name: string;
  emoji: string;
  completedDates: string[];
}

export interface CounterMetric {
  id: string;
  name: string;
  unit: string;
  step: number;
  target: number;
  kind: 'counter' | 'currency';
  valuesByDate: Record<string, number>;
}

export interface HeadlineItem {
  id: string;
  title: string;
  url: string;
  source: string;
  points?: number;
  publishedAt?: string;
}

export interface FxSnapshot {
  base: string;
  rates: Record<string, number>;
  fetchedAt: string;
}

export interface BriefSettings {
  name: string;
  tempUnit: TempUnit;
  currency: string;
  location: WeatherLocation;
  fxBase: string;
  fxTargets: string[];
  rssUrl: string;
  defaultFeedTab: FeedTab;
}

export interface BriefState {
  lastActiveDate: string;
  profileMode: StackProfileMode;
  layouts: StackLayoutsByProfile;
  tasks: TaskItem[];
  habits: HabitItem[];
  metrics: CounterMetric[];
  spendEntries: SpendEntry[];
  energyByDate: Record<string, number>;
  notesByDate: Record<string, string>;
  digestItems: DigestItem[];
  settings: BriefSettings;
  cachedWeather: WeatherSnapshot | null;
  cachedHeadlines: HeadlineItem[];
  cachedFx: FxSnapshot | null;
}
