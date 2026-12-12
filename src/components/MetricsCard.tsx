import { useState, type FormEvent } from 'react';
import {
  Download,
  MessageSquareText,
  Minus,
  Plus,
  SlidersHorizontal,
  Trash2,
  Zap,
} from 'lucide-react';
import type { CounterMetric, SpendEntry } from '../types';

interface MetricsCardProps {
  metrics: CounterMetric[];
  todayKey: string;
  energyLevel: number | null;
  spendEntries: SpendEntry[];
  compact?: boolean;
  onAdjustMetric: (id: string, delta: number) => void;
  onSetEnergy: (level: number) => void;
  onParseSpendSms: (raw: string) => { ok: boolean; message: string };
  onDeleteSpendEntry: (id: string) => void;
  onExportSpendCsv: () => void;
  onOpenSettings: () => void;
}

const ENERGY_LABELS = ['Low', 'Calm', 'Steady', 'Sharp', 'Peak'];

function formatMetricValue(metric: CounterMetric, value: number): string {
  if (metric.kind === 'currency') {
    return `${metric.unit} ${value.toLocaleString()}`;
  }
  return `${value.toLocaleString()} ${metric.unit}`;
}

export function MetricsCard({
  metrics,
  todayKey,
  energyLevel,
  spendEntries,
  compact = false,
  onAdjustMetric,
  onSetEnergy,
  onParseSpendSms,
  onDeleteSpendEntry,
  onExportSpendCsv,
  onOpenSettings,
}: MetricsCardProps) {
  const [smsOpen, setSmsOpen] = useState(false);
  const [smsText, setSmsText] = useState('');
  const [smsFeedback, setSmsFeedback] = useState<string | null>(null);

  const todaySpendEntries = spendEntries.filter((e) => e.date === todayKey);

  function handleSmsSubmit(e: FormEvent) {
    e.preventDefault();
    const res = onParseSpendSms(smsText);
    setSmsFeedback(res.message);
    if (res.ok) {
      setSmsText('');
    }
  }

  return (
    <section className={`glass-card ${compact ? 'is-compact' : ''}`} aria-labelledby="metrics-heading">
      <div className="card-header">
        <h2 id="metrics-heading" className="card-title">
          Personal Metrics
        </h2>
        <div className="card-header-actions">
          <button
            type="button"
            className={`edit-chip-btn ${smsOpen ? 'is-active-chip' : ''}`}
            onClick={() => {
              setSmsOpen((v) => !v);
              setSmsFeedback(null);
            }}
            aria-expanded={smsOpen}
            title="Log M-Pesa / Bank SMS or quick spend"
          >
            <MessageSquareText size={12} aria-hidden="true" />
            <span>SMS Spend</span>
          </button>
          <button
            type="button"
            className="icon-btn icon-btn--subtle"
            onClick={onOpenSettings}
            aria-label="Customize metrics"
            title="Add or edit metrics"
          >
            <SlidersHorizontal size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      {smsOpen && (
        <div className="sms-spend-drawer">
          <form className="sms-spend-form" onSubmit={handleSmsSubmit}>
            <textarea
              className="daily-note-input sms-input"
              rows={2}
              value={smsText}
              onChange={(e) => setSmsText(e.target.value)}
              placeholder='Paste M-Pesa / Bank SMS (e.g. "Confirmed. Ksh450.00 paid to JAVA HOUSE...") or type "450 coffee"'
              aria-label="Paste M-Pesa SMS or quick expense"
            />
            <div className="sms-form-footer">
              <span className="card-meta">
                iOS Automation: <code>?sms=…</code>
              </span>
              <button
                type="submit"
                className="pill-btn pill-btn--sm pill-btn--accent"
                disabled={!smsText.trim()}
              >
                Parse &amp; Log
              </button>
            </div>
          </form>

          {smsFeedback && <p className="sms-feedback">{smsFeedback}</p>}

          {todaySpendEntries.length > 0 && (
            <div className="spend-ledger">
              <div className="spend-ledger-head">
                <span>Today’s Ledger ({todaySpendEntries.length})</span>
                <button
                  type="button"
                  className="icon-btn icon-btn--subtle"
                  onClick={onExportSpendCsv}
                  title="Export all logged spend as CSV"
                  aria-label="Export spend ledger as CSV"
                >
                  <Download size={13} aria-hidden="true" />
                </button>
              </div>
              <ul className="spend-ledger-list">
                {todaySpendEntries.slice(0, 5).map((entry) => (
                  <li key={entry.id} className="spend-ledger-row">
                    <div className="spend-ledger-info">
                      <strong>{entry.merchant}</strong>
                      <span>
                        {entry.category}
                        {entry.fee > 0 ? ` · +${entry.fee} fee` : ''}
                      </span>
                    </div>
                    <div className="spend-ledger-right">
                      <span className="tabular">
                        {entry.currency} {(entry.amount + entry.fee).toLocaleString()}
                      </span>
                      <button
                        type="button"
                        className="icon-btn icon-btn--subtle"
                        onClick={() => onDeleteSpendEntry(entry.id)}
                        aria-label={`Remove ${entry.merchant} expense`}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="metrics-grid">
        {metrics.map((metric) => {
          const current = metric.valuesByDate[todayKey] ?? 0;
          const pct = metric.target > 0 ? Math.min(100, Math.round((current / metric.target) * 100)) : 0;
          const isOverBudget = metric.kind === 'currency' && metric.target > 0 && current > metric.target;

          return (
            <div key={metric.id} className="metric-tile">
              <div className="metric-top">
                <span className="metric-name">{metric.name}</span>
                {!compact && metric.target > 0 && (
                  <span className={`metric-target tabular ${isOverBudget ? 'is-warn' : ''}`}>
                    / {metric.target.toLocaleString()}
                  </span>
                )}
              </div>

              <div className="metric-value tabular">{formatMetricValue(metric, current)}</div>

              {!compact && metric.target > 0 && (
                <div className="progress-track" aria-hidden="true">
                  <div
                    className={`progress-fill ${isOverBudget ? 'is-warn' : pct >= 100 ? 'is-complete' : ''}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              )}

              <div className="metric-controls">
                <button
                  type="button"
                  className="step-btn"
                  onClick={() => onAdjustMetric(metric.id, -metric.step)}
                  disabled={current <= 0}
                  aria-label={`Decrease ${metric.name} by ${metric.step}`}
                >
                  <Minus size={15} aria-hidden="true" />
                </button>
                <span className="step-hint tabular">±{metric.step}</span>
                <button
                  type="button"
                  className="step-btn step-btn--plus"
                  onClick={() => onAdjustMetric(metric.id, metric.step)}
                  aria-label={`Increase ${metric.name} by ${metric.step}`}
                >
                  <Plus size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {!compact && (
        <div className="energy-strip" role="group" aria-label="Today's energy level">
          <div className="energy-label">
            <Zap size={14} aria-hidden="true" />
            <span>Energy</span>
            {energyLevel !== null && (
              <strong className="energy-selected">{ENERGY_LABELS[energyLevel - 1]}</strong>
            )}
          </div>
          <div className="energy-dots">
            {ENERGY_LABELS.map((label, idx) => {
              const level = idx + 1;
              const active = energyLevel === level;
              return (
                <button
                  key={label}
                  type="button"
                  className={`energy-btn ${active ? 'is-active' : ''}`}
                  onClick={() => onSetEnergy(level)}
                  aria-pressed={active}
                  title={label}
                >
                  {level}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
