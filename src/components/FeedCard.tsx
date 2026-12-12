import { useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  BellRing,
  Check,
  ClipboardPaste,
  Coins,
  ListPlus,
  Newspaper,
  PenLine,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { DigestItem, FeedTab, FxSnapshot, HeadlineItem } from '../types';
import { formatUpdatedTime } from '../utils/dates';
import { summarizeDigest } from '../utils/digest';

interface FeedCardProps {
  activeTab: FeedTab;
  onSelectTab: (tab: FeedTab) => void;
  digestItems: DigestItem[];
  onImportDigestText: (raw: string) => void;
  onToggleDigestItem: (id: string) => void;
  onClearDoneDigest: () => void;
  onPromoteDigestToTask: (text: string) => void;
  canAddTask: boolean;
  headlines: HeadlineItem[];
  headlinesLoading: boolean;
  headlinesError: string | null;
  isCustomRss: boolean;
  fx: FxSnapshot | null;
  fxLoading: boolean;
  fxError: string | null;
  note: string;
  compact?: boolean;
  onChangeNote: (text: string) => void;
  onRefreshFeed: () => void;
}

const PRIORITY_LABELS: Record<DigestItem['priority'], string> = {
  urgent: 'Reply',
  dm: 'DM',
  social: 'Social',
  info: 'Info',
};

export function FeedCard({
  activeTab,
  onSelectTab,
  digestItems,
  onImportDigestText,
  onToggleDigestItem,
  onClearDoneDigest,
  onPromoteDigestToTask,
  canAddTask,
  headlines,
  headlinesLoading,
  headlinesError,
  isCustomRss,
  fx,
  fxLoading,
  fxError,
  note,
  compact = false,
  onChangeNote,
  onRefreshFeed,
}: FeedCardProps) {
  const [pasteOpen, setPasteOpen] = useState(false);
  const [rawDump, setRawDump] = useState('');
  const summary = summarizeDigest(digestItems);

  const visibleHeadlines = compact ? headlines.slice(0, 3) : headlines;
  const visibleDigest = compact ? digestItems.filter((i) => !i.done).slice(0, 4) : digestItems;

  function handleImportSubmit(e: FormEvent) {
    e.preventDefault();
    if (!rawDump.trim()) return;
    onImportDigestText(rawDump);
    setRawDump('');
    setPasteOpen(false);
  }

  return (
    <section className={`glass-card ${compact ? 'is-compact' : ''}`} aria-labelledby="feed-heading">
      <div className="card-header card-header--wrap">
        <h2 id="feed-heading" className="card-title">
          Pulse &amp; Digest
        </h2>
        <div className="card-header-actions">
          <div className="segmented-control" role="tablist" aria-label="Briefing feed view">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'digest'}
              className={`segment-btn ${activeTab === 'digest' ? 'is-active' : ''}`}
              onClick={() => onSelectTab('digest')}
            >
              <BellRing size={13} aria-hidden="true" />
              <span>Digest</span>
              {summary.totalActive > 0 && (
                <span className="segment-badge tabular">{summary.totalActive}</span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'headlines'}
              className={`segment-btn ${activeTab === 'headlines' ? 'is-active' : ''}`}
              onClick={() => onSelectTab('headlines')}
            >
              <Newspaper size={13} aria-hidden="true" />
              <span>Feed</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'fx'}
              className={`segment-btn ${activeTab === 'fx' ? 'is-active' : ''}`}
              onClick={() => onSelectTab('fx')}
            >
              <Coins size={13} aria-hidden="true" />
              <span>FX</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'note'}
              className={`segment-btn ${activeTab === 'note' ? 'is-active' : ''}`}
              onClick={() => onSelectTab('note')}
            >
              <PenLine size={13} aria-hidden="true" />
              <span>Note</span>
            </button>
          </div>
          {(activeTab === 'headlines' || activeTab === 'fx') && (
            <button
              type="button"
              className="icon-btn icon-btn--subtle"
              onClick={onRefreshFeed}
              aria-label="Refresh feed"
              title="Refresh"
            >
              <RefreshCw
                size={14}
                className={headlinesLoading || fxLoading ? 'spin' : ''}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      </div>

      {activeTab === 'digest' && (
        <div className="feed-panel" role="tabpanel">
          <div className="digest-summary-bar">
            <div className="digest-summary-text">
              <Sparkles size={14} className="digest-spark" aria-hidden="true" />
              <span>{summary.headline}</span>
            </div>
            <div className="digest-summary-actions">
              <button
                type="button"
                className="pill-btn pill-btn--sm"
                onClick={() => setPasteOpen((v) => !v)}
              >
                <ClipboardPaste size={13} aria-hidden="true" />
                <span>{pasteOpen ? 'Cancel' : 'Paste / OCR'}</span>
              </button>
              {digestItems.some((i) => i.done) && (
                <button
                  type="button"
                  className="icon-btn icon-btn--subtle"
                  onClick={onClearDoneDigest}
                  title="Clear dismissed notifications"
                  aria-label="Clear dismissed notifications"
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {summary.byApp.length > 0 && (
            <div className="digest-app-pills" aria-label="Notifications by app">
              {summary.byApp.map(({ app, count }) => (
                <span key={app} className="app-count-chip">
                  <span>{app}</span>
                  <strong className="tabular">{count}</strong>
                </span>
              ))}
            </div>
          )}

          {pasteOpen && (
            <form className="digest-paste-form" onSubmit={handleImportSubmit}>
              <textarea
                className="daily-note-input"
                rows={4}
                value={rawDump}
                onChange={(e) => setRawDump(e.target.value)}
                placeholder={
                  'Paste iPhone Lock Screen OCR or Shortcut summary, one per line:\nWhatsApp: Alex: Are we still on for 3pm?\nInstagram: @studio mentioned you in a story\nLinkedIn: New message from Sarah'
                }
                aria-label="Paste notification text to summarize"
              />
              <div className="digest-paste-footer">
                <span className="card-meta">
                  Tip: iOS Shortcut URL bridge supported via <code>?digest=...</code>
                </span>
                <button
                  type="submit"
                  className="pill-btn pill-btn--sm pill-btn--accent"
                  disabled={!rawDump.trim()}
                >
                  Summarize
                </button>
              </div>
            </form>
          )}

          {visibleDigest.length > 0 ? (
            <ul className="digest-list">
              {visibleDigest.map((item) => (
                <li key={item.id} className={`digest-row ${item.done ? 'is-done' : ''}`}>
                  <button
                    type="button"
                    className="digest-check"
                    onClick={() => onToggleDigestItem(item.id)}
                    aria-pressed={item.done}
                    aria-label={`Mark notification from ${item.app} as ${item.done ? 'unread' : 'done'}`}
                  >
                    {item.done && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                  </button>

                  <div className="digest-body">
                    <div className="digest-row-top">
                      <span className="digest-app-tag">{item.app}</span>
                      {item.sender !== item.app && (
                        <span className="digest-sender">{item.sender}</span>
                      )}
                      <span className={`priority-tag priority-tag--${item.priority}`}>
                        {PRIORITY_LABELS[item.priority]}
                      </span>
                    </div>
                    <div className="digest-text">{item.text}</div>
                  </div>

                  {!item.done && canAddTask && (
                    <button
                      type="button"
                      className="icon-btn icon-btn--subtle"
                      onClick={() => {
                        onPromoteDigestToTask(`${item.app}: ${item.text}`);
                        onToggleDigestItem(item.id);
                      }}
                      title="Promote to Top 3 Tasks"
                      aria-label={`Add "${item.text}" to Top 3 Tasks`}
                    >
                      <ListPlus size={15} aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            !pasteOpen && (
              <p className="card-footnote">
                iOS sandboxes cross-app notifications. Use <strong>Paste / OCR</strong> (from a Lock
                Screen screenshot via Live Text) or trigger your iOS Shortcut with{' '}
                <code>?digest=…</code> to summarize WhatsApp, IG, X &amp; LinkedIn here.
              </p>
            )
          )}
        </div>
      )}

      {activeTab === 'headlines' && (
        <div className="feed-panel" role="tabpanel">
          {visibleHeadlines.length > 0 ? (
            <ul className="headline-list">
              {visibleHeadlines.map((item) => (
                <li key={item.id} className="headline-item">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="headline-link"
                  >
                    <span className="headline-title">{item.title}</span>
                    <span className="headline-meta">
                      <span>{item.source}</span>
                      {typeof item.points === 'number' && (
                        <span className="tabular">{item.points} pts</span>
                      )}
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="card-footnote">
              {headlinesLoading
                ? `Loading ${isCustomRss ? 'RSS feed' : 'Hacker News headlines'}…`
                : headlinesError || 'No headlines loaded yet.'}
            </p>
          )}
        </div>
      )}

      {activeTab === 'fx' && (
        <div className="feed-panel" role="tabpanel">
          {fx && Object.keys(fx.rates).length > 0 ? (
            <>
              <div className="fx-grid">
                {Object.entries(fx.rates).map(([code, rate]) => (
                  <div key={code} className="fx-tile">
                    <span className="fx-pair">
                      1 {fx.base} → {code}
                    </span>
                    <span className="fx-rate tabular">
                      {rate >= 100
                        ? rate.toLocaleString(undefined, { maximumFractionDigits: 2 })
                        : rate.toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 4,
                          })}
                    </span>
                  </div>
                ))}
              </div>
              <p className="card-footnote">
                Open Exchange Snapshot · Updated {formatUpdatedTime(fx.fetchedAt)}
              </p>
            </>
          ) : (
            <p className="card-footnote">
              {fxLoading ? 'Loading FX snapshot…' : fxError || 'No currency pairs configured.'}
            </p>
          )}
        </div>
      )}

      {activeTab === 'note' && (
        <div className="feed-panel" role="tabpanel">
          <textarea
            className="daily-note-input"
            rows={compact ? 2 : 4}
            value={note}
            onChange={(e) => onChangeNote(e.target.value)}
            placeholder="Morning intention, quick reminder, or one thing to remember today…"
            aria-label="Daily scratchpad note"
          />
          <p className="card-footnote">Saved automatically on this iPhone for today.</p>
        </div>
      )}
    </section>
  );
}
