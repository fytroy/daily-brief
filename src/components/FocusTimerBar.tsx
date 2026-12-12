import { useEffect, useRef } from 'react';
import { Check, Pause, Play, RotateCcw, Timer, X } from 'lucide-react';

export interface FocusSession {
  taskId: string;
  taskText: string;
  durationSec: number;
  remainingSec: number;
  running: boolean;
  endAt: number | null;
  completed: boolean;
}

interface FocusTimerBarProps {
  session: FocusSession;
  onToggleRun: () => void;
  onChangeDuration: (minutes: number) => void;
  onReset: () => void;
  onCompleteTask: () => void;
  onDismiss: () => void;
}

const PRESETS = [15, 25, 50];

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.09, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.48);
    });
  } catch {
    // Ignore autoplay / audio context restrictions
  }
}

export function FocusTimerBar({
  session,
  onToggleRun,
  onChangeDuration,
  onReset,
  onCompleteTask,
  onDismiss,
}: FocusTimerBarProps) {
  const chimedRef = useRef(false);

  useEffect(() => {
    if (session.completed && !chimedRef.current) {
      chimedRef.current = true;
      playGentleChime();
    } else if (!session.completed) {
      chimedRef.current = false;
    }
  }, [session.completed]);

  const progressPct =
    session.durationSec > 0
      ? Math.min(100, Math.max(0, ((session.durationSec - session.remainingSec) / session.durationSec) * 100))
      : 0;

  return (
    <section
      className={`focus-island glass-card ${session.completed ? 'is-complete' : ''}`}
      aria-label="Active focus timer"
    >
      <div className="focus-island-top">
        <div className="focus-island-meta">
          <span className={`focus-dot ${session.running ? 'is-pulsing' : ''}`} aria-hidden="true" />
          <Timer size={14} aria-hidden="true" />
          <span className="focus-task-label">{session.taskText}</span>
        </div>
        <button
          type="button"
          className="icon-btn icon-btn--subtle"
          onClick={onDismiss}
          aria-label="Close focus timer"
          title="Close timer"
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>

      <div className="focus-island-main">
        <div className="focus-clock tabular">
          {session.completed ? 'Done' : formatClock(session.remainingSec)}
        </div>

        <div className="focus-presets" role="group" aria-label="Focus duration presets">
          {PRESETS.map((mins) => {
            const active = session.durationSec === mins * 60;
            return (
              <button
                key={mins}
                type="button"
                className={`focus-preset-btn ${active ? 'is-active' : ''}`}
                onClick={() => onChangeDuration(mins)}
                aria-pressed={active}
              >
                {mins}m
              </button>
            );
          })}
        </div>

        <div className="focus-actions">
          <button
            type="button"
            className="pill-btn pill-btn--sm pill-btn--accent"
            onClick={onToggleRun}
            aria-label={session.running ? 'Pause timer' : 'Start timer'}
          >
            {session.running ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
            <span>{session.running ? 'Pause' : session.completed ? 'Again' : 'Start'}</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={onReset}
            aria-label="Reset timer"
            title="Reset"
          >
            <RotateCcw size={14} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="icon-btn focus-done-btn"
            onClick={onCompleteTask}
            aria-label="Complete focused task"
            title="Mark task done"
          >
            <Check size={15} strokeWidth={2.75} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="focus-progress-track" aria-hidden="true">
        <div className="focus-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>
    </section>
  );
}
