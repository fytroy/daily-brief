import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Download, LocateFixed, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import type {
  BriefSettings,
  CounterMetric,
  HabitItem,
  ThemePreference,
  WeatherLocation,
} from '../types';
import { searchCities } from '../services/apis';

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  settings: BriefSettings;
  habits: HabitItem[];
  metrics: CounterMetric[];
  themePreference: ThemePreference;
  systemIsDark: boolean;
  onChangeTheme: (pref: ThemePreference) => void;
  onUpdateSettings: (patch: Partial<BriefSettings>) => void;
  onAddHabit: (name: string, emoji: string) => void;
  onDeleteHabit: (id: string) => void;
  onAddMetric: (name: string, unit: string, step: number, target: number) => void;
  onDeleteMetric: (id: string) => void;
  onExportBackup: () => void;
  onImportBackup: (json: string) => boolean;
  onResetToday: () => void;
}

const EMOJI_CHOICES = ['💧', '🏃', '🎯', '📖', '🧘', '💊', '🥗', '💤', '✍️', '📵'];

let cachedDisplayTransitionSupport: boolean | undefined;

function canTransitionDisplay(): boolean {
  if (cachedDisplayTransitionSupport !== undefined) return cachedDisplayTransitionSupport;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  void getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedDisplayTransitionSupport = getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedDisplayTransitionSupport;
}

function supportsTopLayerExit(): boolean {
  return Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay();
}

async function closeDialogAnimated(dialog: HTMLDialogElement): Promise<void> {
  if (!dialog.open) return;
  if (!supportsTopLayerExit()) {
    if (dialog.hasAttribute('data-closing')) return;
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => window.setTimeout(r, 450)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  if (dialog.open) dialog.close();
}

export function SettingsDialog({
  open,
  onClose,
  settings,
  habits,
  metrics,
  themePreference,
  systemIsDark,
  onChangeTheme,
  onUpdateSettings,
  onAddHabit,
  onDeleteHabit,
  onAddMetric,
  onDeleteMetric,
  onExportBackup,
  onImportBackup,
  onResetToday,
}: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Location search state
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<WeatherLocation[]>([]);
  const [searchingCity, setSearchingCity] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  // New habit state
  const [habitName, setHabitName] = useState('');
  const [habitEmoji, setHabitEmoji] = useState('🧘');

  // New metric state
  const [metricName, setMetricName] = useState('');
  const [metricUnit, setMetricUnit] = useState('min');
  const [metricStep, setMetricStep] = useState('10');
  const [metricTarget, setMetricTarget] = useState('60');

  // FX & RSS state
  const [fxBase, setFxBase] = useState(settings.fxBase);
  const [fxTargetsText, setFxTargetsText] = useState(settings.fxTargets.join(', '));
  const [rssUrl, setRssUrl] = useState(settings.rssUrl);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  // Sync native <dialog> open state via showModal() with smooth top-layer exit fallback
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.removeAttribute('data-closing');
      setFxBase(settings.fxBase);
      setFxTargetsText(settings.fxTargets.join(', '));
      setRssUrl(settings.rssUrl);
      setImportFeedback(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      void closeDialogAnimated(dialog);
    }
  }, [open, settings.fxBase, settings.fxTargets, settings.rssUrl]);

  // Listen for native close/cancel events & attach closedby fallback where unsupported (e.g. Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.removeAttribute('data-closing');
      dialog.returnValue = '';
      onClose();
    };
    const handleCancel = (event: Event) => {
      if (!supportsTopLayerExit()) {
        event.preventDefault();
        void closeDialogAnimated(dialog);
      }
    };
    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);

    // Fallback for browsers without <dialog closedby="any"> support (e.g., Safari)
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) {
          void closeDialogAnimated(dialog);
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);

      return () => {
        dialog.removeEventListener('close', handleClose);
        dialog.removeEventListener('cancel', handleCancel);
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
    };
  }, [onClose]);

  async function handleCitySearch(e: FormEvent) {
    e.preventDefault();
    if (cityQuery.trim().length < 2) return;
    setSearchingCity(true);
    setGpsStatus(null);
    try {
      const results = await searchCities(cityQuery);
      setCityResults(results);
      if (results.length === 0) setGpsStatus('No matching cities found.');
    } catch {
      setGpsStatus('Could not search cities right now.');
    } finally {
      setSearchingCity(false);
    }
  }

  function handleUseGps() {
    if (!('geolocation' in navigator)) {
      setGpsStatus('Geolocation is unavailable on this browser.');
      return;
    }
    setGpsStatus('Locating…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onUpdateSettings({
          location: {
            name: 'Current Location',
            latitude: Number(pos.coords.latitude.toFixed(4)),
            longitude: Number(pos.coords.longitude.toFixed(4)),
          },
        });
        setCityResults([]);
        setGpsStatus('Location updated via GPS.');
      },
      () => {
        setGpsStatus('Location permission denied — search a city instead.');
      },
      { timeout: 8000 }
    );
  }

  function handleAddHabitSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = habitName.trim();
    if (!trimmed) return;
    onAddHabit(trimmed, habitEmoji);
    setHabitName('');
  }

  function handleAddMetricSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = metricName.trim();
    const unit = metricUnit.trim() || 'pts';
    const step = Math.max(1, Number(metricStep) || 1);
    const target = Math.max(0, Number(metricTarget) || 0);
    if (!trimmed) return;
    onAddMetric(trimmed, unit, step, target);
    setMetricName('');
  }

  function handleSaveFeeds(e: FormEvent) {
    e.preventDefault();
    const targets = fxTargetsText
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => /^[A-Z]{3}$/.test(s))
      .slice(0, 6);
    onUpdateSettings({
      fxBase: (fxBase.trim().toUpperCase() || 'USD').slice(0, 3),
      fxTargets: targets.length > 0 ? targets : ['KES', 'EUR', 'GBP'],
      rssUrl: rssUrl.trim(),
    });
  }

  async function handleImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const ok = onImportBackup(text);
    setImportFeedback(ok ? 'Backup restored!' : 'Invalid backup JSON file.');
    e.target.value = '';
  }

  return (
    <dialog
      ref={dialogRef}
      className="settings-dialog"
      aria-labelledby="settings-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1 id="settings-dialog-title" className="dialog-title">
          Customize Brief
        </h1>
        <button
          type="button"
          className="icon-btn"
          aria-label="Close settings"
          autoFocus
          onClick={() => {
            if (dialogRef.current) void closeDialogAnimated(dialogRef.current);
          }}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="dialog-body">
        {/* Appearance */}
        <section className="settings-section">
          <h2 className="settings-label">Appearance</h2>
          <div className="theme-options" role="radiogroup" aria-label="Color theme">
            {(
              [
                {
                  value: 'system',
                  label: `System (${systemIsDark ? 'Dark' : 'Light'})`,
                },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={themePreference === opt.value}
                className={`choice-chip ${themePreference === opt.value ? 'is-active' : ''}`}
                onClick={() => onChangeTheme(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        {/* Weather & Greeting */}
        <section className="settings-section">
          <h2 className="settings-label">Greeting &amp; Weather</h2>
          <div className="field-row">
            <input
              type="text"
              className="text-input"
              value={settings.name}
              onChange={(e) => onUpdateSettings({ name: e.target.value })}
              placeholder="Your first name (optional)"
              maxLength={30}
              aria-label="Your name"
            />
            <div className="segmented-control" role="group" aria-label="Temperature unit">
              <button
                type="button"
                className={`segment-btn ${settings.tempUnit === 'C' ? 'is-active' : ''}`}
                onClick={() => onUpdateSettings({ tempUnit: 'C' })}
              >
                °C
              </button>
              <button
                type="button"
                className={`segment-btn ${settings.tempUnit === 'F' ? 'is-active' : ''}`}
                onClick={() => onUpdateSettings({ tempUnit: 'F' })}
              >
                °F
              </button>
            </div>
          </div>

          <form className="field-row" onSubmit={handleCitySearch}>
            <input
              type="search"
              className="text-input"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder={`Search city (currently ${settings.location.name})`}
              aria-label="Search weather city"
            />
            <button type="submit" className="pill-btn" disabled={searchingCity}>
              <Search size={15} aria-hidden="true" />
              <span>Find</span>
            </button>
            <button
              type="button"
              className="pill-btn"
              onClick={handleUseGps}
              title="Use current GPS location"
              aria-label="Use current GPS location"
            >
              <LocateFixed size={15} aria-hidden="true" />
            </button>
          </form>

          {gpsStatus && <p className="settings-hint">{gpsStatus}</p>}

          {cityResults.length > 0 && (
            <ul className="city-results">
              {cityResults.map((c) => (
                <li key={`${c.latitude}-${c.longitude}`}>
                  <button
                    type="button"
                    className="city-result-btn"
                    onClick={() => {
                      onUpdateSettings({ location: c });
                      setCityResults([]);
                      setCityQuery('');
                      setGpsStatus(`Switched to ${c.name}.`);
                    }}
                  >
                    <strong>{c.name}</strong>
                    <span>{[c.admin, c.country].filter(Boolean).join(', ')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Habits */}
        <section className="settings-section">
          <h2 className="settings-label">Habits</h2>
          <ul className="manage-list">
            {habits.map((h) => (
              <li key={h.id} className="manage-row">
                <span>
                  {h.emoji} {h.name}
                </span>
                <button
                  type="button"
                  className="icon-btn icon-btn--subtle"
                  onClick={() => onDeleteHabit(h.id)}
                  aria-label={`Remove habit ${h.name}`}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>

          <div className="emoji-picker" role="radiogroup" aria-label="Pick habit icon">
            {EMOJI_CHOICES.map((em) => (
              <button
                key={em}
                type="button"
                className={`emoji-chip ${habitEmoji === em ? 'is-active' : ''}`}
                onClick={() => setHabitEmoji(em)}
                aria-pressed={habitEmoji === em}
              >
                {em}
              </button>
            ))}
          </div>

          <form className="field-row" onSubmit={handleAddHabitSubmit}>
            <input
              type="text"
              className="text-input"
              value={habitName}
              onChange={(e) => setHabitName(e.target.value)}
              placeholder="New habit name…"
              maxLength={32}
              aria-label="New habit name"
            />
            <button type="submit" className="pill-btn pill-btn--accent" disabled={!habitName.trim()}>
              <Plus size={15} aria-hidden="true" />
              <span>Add</span>
            </button>
          </form>
        </section>

        {/* Metrics */}
        <section className="settings-section">
          <h2 className="settings-label">Personal Metrics</h2>
          <ul className="manage-list">
            {metrics.map((m) => (
              <li key={m.id} className="manage-row">
                <span>
                  {m.name} <small className="muted">({m.unit}, ±{m.step})</small>
                </span>
                <button
                  type="button"
                  className="icon-btn icon-btn--subtle"
                  onClick={() => onDeleteMetric(m.id)}
                  aria-label={`Remove metric ${m.name}`}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>

          <form className="metric-add-grid" onSubmit={handleAddMetricSubmit}>
            <input
              type="text"
              className="text-input"
              value={metricName}
              onChange={(e) => setMetricName(e.target.value)}
              placeholder="Metric (e.g. Coffee, Focus)"
              maxLength={28}
              aria-label="Metric name"
            />
            <input
              type="text"
              className="text-input"
              value={metricUnit}
              onChange={(e) => setMetricUnit(e.target.value)}
              placeholder="Unit (cups, min)"
              maxLength={12}
              aria-label="Metric unit"
            />
            <input
              type="number"
              className="text-input"
              value={metricStep}
              onChange={(e) => setMetricStep(e.target.value)}
              placeholder="Step"
              min={1}
              aria-label="Increment step"
            />
            <input
              type="number"
              className="text-input"
              value={metricTarget}
              onChange={(e) => setMetricTarget(e.target.value)}
              placeholder="Daily goal"
              min={0}
              aria-label="Daily target"
            />
            <button
              type="submit"
              className="pill-btn pill-btn--accent metric-add-submit"
              disabled={!metricName.trim()}
            >
              <Plus size={15} aria-hidden="true" />
              <span>Add Metric</span>
            </button>
          </form>
        </section>

        {/* Feeds & FX */}
        <section className="settings-section">
          <h2 className="settings-label">Live Feed &amp; FX Watchlist</h2>
          <form className="stack-form" onSubmit={handleSaveFeeds}>
            <div className="field-row">
              <input
                type="text"
                className="text-input input-narrow"
                value={fxBase}
                onChange={(e) => setFxBase(e.target.value)}
                placeholder="USD"
                maxLength={3}
                aria-label="FX base currency"
              />
              <input
                type="text"
                className="text-input"
                value={fxTargetsText}
                onChange={(e) => setFxTargetsText(e.target.value)}
                placeholder="KES, EUR, GBP"
                aria-label="Target currency codes separated by commas"
              />
            </div>
            <input
              type="url"
              className="text-input"
              value={rssUrl}
              onChange={(e) => setRssUrl(e.target.value)}
              placeholder="Optional RSS URL (blank = Hacker News top)"
              aria-label="Custom RSS feed URL"
            />
            <button type="submit" className="pill-btn">
              Save Feed &amp; FX
            </button>
          </form>
        </section>

        {/* Data & Backup */}
        <section className="settings-section">
          <h2 className="settings-label">Data &amp; Backup</h2>
          <div className="field-row field-row--wrap">
            <button type="button" className="pill-btn" onClick={onExportBackup}>
              <Download size={14} aria-hidden="true" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              className="pill-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={14} aria-hidden="true" />
              <span>Import</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              hidden
              onChange={handleImportFile}
            />
            <button type="button" className="pill-btn pill-btn--danger" onClick={onResetToday}>
              Reset Today
            </button>
          </div>
          {importFeedback && <p className="settings-hint">{importFeedback}</p>}
        </section>
      </div>
    </dialog>
  );
}
