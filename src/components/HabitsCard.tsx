import { Check, Flame, SlidersHorizontal } from 'lucide-react';
import type { HabitItem } from '../types';
import { computeStreak, getLastNDays } from '../utils/dates';

interface HabitsCardProps {
  habits: HabitItem[];
  todayKey: string;
  compact?: boolean;
  onToggle: (id: string) => void;
  onOpenSettings: () => void;
}

export function HabitsCard({
  habits,
  todayKey,
  compact = false,
  onToggle,
  onOpenSettings,
}: HabitsCardProps) {
  const days = getLastNDays(7);
  const doneToday = habits.filter((h) => h.completedDates.includes(todayKey)).length;

  return (
    <section className={`glass-card ${compact ? 'is-compact' : ''}`} aria-labelledby="habits-heading">
      <div className="card-header">
        <h2 id="habits-heading" className="card-title">
          Habit Check-in
        </h2>
        <div className="card-header-actions">
          <span className="card-meta tabular">
            {doneToday}/{habits.length} today
          </span>
          <button
            type="button"
            className="icon-btn icon-btn--subtle"
            onClick={onOpenSettings}
            aria-label="Customize habits"
            title="Edit habits"
          >
            <SlidersHorizontal size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      {habits.length === 0 ? (
        <p className="card-footnote">No habits configured yet. Tap the icon above to add one.</p>
      ) : compact ? (
        <div className="habits-compact-row">
          {habits.map((habit) => {
            const isDone = habit.completedDates.includes(todayKey);
            const streak = computeStreak(habit.completedDates);
            return (
              <button
                key={habit.id}
                type="button"
                className={`habit-pill ${isDone ? 'is-done' : ''}`}
                onClick={() => onToggle(habit.id)}
                aria-pressed={isDone}
              >
                <span aria-hidden="true">{habit.emoji}</span>
                <span>{habit.name}</span>
                {streak > 0 && <span className="habit-pill-streak tabular">{streak}d</span>}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="habits-grid">
          {habits.map((habit) => {
            const isDone = habit.completedDates.includes(todayKey);
            const streak = computeStreak(habit.completedDates);
            const completedSet = new Set(habit.completedDates);

            return (
              <button
                key={habit.id}
                type="button"
                className={`habit-tile ${isDone ? 'is-done' : ''}`}
                onClick={() => onToggle(habit.id)}
                aria-pressed={isDone}
              >
                <div className="habit-tile-top">
                  <span className="habit-emoji" aria-hidden="true">
                    {habit.emoji}
                  </span>
                  <span className={`habit-check-indicator ${isDone ? 'is-checked' : ''}`}>
                    {isDone && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                  </span>
                </div>

                <div className="habit-name">{habit.name}</div>

                <div className="habit-bottom">
                  <span className={`habit-streak ${streak > 0 ? 'has-streak' : ''}`}>
                    <Flame size={12} aria-hidden="true" />
                    <span className="tabular">{streak}d</span>
                  </span>
                  <span className="habit-week-dots" aria-hidden="true">
                    {days.map((d) => (
                      <span
                        key={d.key}
                        className={`week-dot ${completedSet.has(d.key) ? 'is-filled' : ''} ${d.isToday ? 'is-today' : ''}`}
                      />
                    ))}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
